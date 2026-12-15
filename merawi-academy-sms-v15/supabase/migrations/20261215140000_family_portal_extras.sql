-- Additional family portal features: student diary, document/feedback requests and transport trip alerts.
CREATE TABLE IF NOT EXISTS student_diary_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  student_id uuid REFERENCES students(id) ON DELETE CASCADE,
  entry_date date NOT NULL DEFAULT current_date,
  title text NOT NULL,
  content text NOT NULL,
  homework text,
  created_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS student_service_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  requested_by uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('feedback','complaint','suggestion','certificate','support_letter')),
  subject text NOT NULL,
  message text NOT NULL,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','in_progress','approved','rejected','resolved')),
  admin_response text,
  responded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS student_diary_class_date_idx ON student_diary_entries(class_id, entry_date DESC);
CREATE INDEX IF NOT EXISTS student_service_requests_student_idx ON student_service_requests(student_id, created_at DESC);

CREATE TABLE IF NOT EXISTS transport_trip_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (event_type IN ('boarded','arrived','not_boarded')),
  event_time timestamptz NOT NULL DEFAULT now(),
  location text,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS transport_trip_updates_student_time_idx ON transport_trip_updates(student_id, event_time DESC);

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['student_diary_entries','student_service_requests','transport_trip_updates'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('DROP POLICY IF EXISTS admin_all ON public.%I', t);
    EXECUTE format('CREATE POLICY admin_all ON public.%I FOR ALL TO authenticated USING (my_role() = ''admin'') WITH CHECK (my_role() = ''admin'')', t);
  END LOOP;
END $$;

-- Diary entries can be read by the relevant student or linked parent; teachers publish to their classes.
CREATE POLICY diary_family_read ON student_diary_entries FOR SELECT TO authenticated
USING (
  (my_role() = 'student' AND (student_id = my_student_id() OR (student_id IS NULL AND class_id = my_class_id()))) OR
  (my_role() = 'parent' AND (is_my_child(student_id) OR (student_id IS NULL AND parent_has_class(class_id)))) OR
  (my_role() = 'teacher' AND teaches_class(class_id))
);
CREATE POLICY diary_teacher_insert ON student_diary_entries FOR INSERT TO authenticated
WITH CHECK (my_role() = 'teacher' AND teaches_class(class_id) AND created_by = my_user_id() AND (student_id IS NULL OR teaches_student(student_id)));
CREATE POLICY diary_teacher_update ON student_diary_entries FOR UPDATE TO authenticated
USING (my_role() = 'teacher' AND teaches_class(class_id))
WITH CHECK (my_role() = 'teacher' AND teaches_class(class_id));

-- Students and parents can submit requests only for the student account / linked child.
CREATE POLICY service_request_family_read ON student_service_requests FOR SELECT TO authenticated
USING ((my_role() = 'student' AND student_id = my_student_id()) OR (my_role() = 'parent' AND is_my_child(student_id)));
CREATE POLICY service_request_family_insert ON student_service_requests FOR INSERT TO authenticated
WITH CHECK (
  ((my_role() = 'student' AND student_id = my_student_id() AND requested_by = my_user_id()) OR
   (my_role() = 'parent' AND is_my_child(student_id) AND requested_by = my_user_id()))
  AND status = 'new' AND admin_response IS NULL AND responded_at IS NULL
);

-- Trip alerts are private to the student and their linked parent.
CREATE POLICY transport_update_family_read ON transport_trip_updates FOR SELECT TO authenticated
USING ((my_role() = 'student' AND student_id = my_student_id()) OR (my_role() = 'parent' AND is_my_child(student_id)));

-- Notify administrators when a student/parent submits a request.
CREATE OR REPLACE FUNCTION public.trg_student_service_request_notify() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM notify_admins('student_service_request', 'New ' || NEW.kind || ' request', NEW.subject);
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS student_service_request_notify ON student_service_requests;
CREATE TRIGGER student_service_request_notify AFTER INSERT ON student_service_requests
FOR EACH ROW EXECUTE FUNCTION public.trg_student_service_request_notify();
REVOKE EXECUTE ON FUNCTION public.trg_student_service_request_notify() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.trg_transport_trip_notify() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE msg text;
BEGIN
  msg := CASE NEW.event_type
    WHEN 'boarded' THEN 'Student boarded the school transport'
    WHEN 'arrived' THEN 'Student arrived at the destination'
    ELSE 'Student was not recorded as boarded'
  END;
  PERFORM notify_student_circle(NEW.student_id, 'transport', msg, coalesce(NEW.location, '') || CASE WHEN NEW.note IS NULL THEN '' ELSE ' · ' || NEW.note END);
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS transport_trip_notify ON transport_trip_updates;
CREATE TRIGGER transport_trip_notify AFTER INSERT ON transport_trip_updates
FOR EACH ROW EXECUTE FUNCTION public.trg_transport_trip_notify();
REVOKE EXECUTE ON FUNCTION public.trg_transport_trip_notify() FROM PUBLIC, anon, authenticated;
