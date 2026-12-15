-- Student/parent health profile, extracurricular club enrollment, and teacher appointment requests.
-- Health records are intentionally restricted to the student, linked parent, and administrators.
CREATE TABLE IF NOT EXISTS student_health_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL UNIQUE REFERENCES students(id) ON DELETE CASCADE,
  allergies text,
  medical_conditions text,
  medications text,
  emergency_contact_name text,
  emergency_contact_phone text,
  additional_notes text,
  updated_by uuid NOT NULL DEFAULT my_user_id() REFERENCES app_users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS school_clubs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  teacher_id uuid REFERENCES teachers(id) ON DELETE SET NULL,
  meeting_day text,
  meeting_time text,
  location text,
  capacity integer CHECK (capacity IS NULL OR capacity > 0),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS club_enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES school_clubs(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  requested_by uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','withdrawn')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (club_id, student_id)
);

CREATE TABLE IF NOT EXISTS teacher_appointment_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  requested_by uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  preferred_date date NOT NULL,
  preferred_time text NOT NULL,
  topic text NOT NULL,
  message text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','rejected','completed','cancelled')),
  teacher_response text,
  confirmed_date date,
  confirmed_time text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS club_enrollments_student_idx ON club_enrollments(student_id, created_at DESC);
CREATE INDEX IF NOT EXISTS teacher_appointments_teacher_idx ON teacher_appointment_requests(teacher_id, preferred_date, status);
CREATE INDEX IF NOT EXISTS teacher_appointments_student_idx ON teacher_appointment_requests(student_id, created_at DESC);

ALTER TABLE student_health_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE school_clubs ENABLE ROW LEVEL SECURITY;
ALTER TABLE club_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE teacher_appointment_requests ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.student_health_profiles, public.school_clubs, public.club_enrollments, public.teacher_appointment_requests FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_health_profiles, public.school_clubs, public.club_enrollments, public.teacher_appointment_requests TO authenticated;

-- Health: no teacher access. Students see their own record; parents see only linked children.
CREATE POLICY health_admin_all ON student_health_profiles FOR ALL TO authenticated
USING (my_role() = 'admin') WITH CHECK (my_role() = 'admin');
CREATE POLICY health_family_read ON student_health_profiles FOR SELECT TO authenticated
USING ((my_role() = 'student' AND student_id = my_student_id()) OR (my_role() = 'parent' AND is_my_child(student_id)));
CREATE POLICY health_family_insert ON student_health_profiles FOR INSERT TO authenticated
WITH CHECK (
  ((my_role() = 'student' AND student_id = my_student_id()) OR (my_role() = 'parent' AND is_my_child(student_id)))
  AND updated_by = my_user_id()
);
CREATE POLICY health_family_update ON student_health_profiles FOR UPDATE TO authenticated
USING ((my_role() = 'student' AND student_id = my_student_id()) OR (my_role() = 'parent' AND is_my_child(student_id)))
WITH CHECK (
  ((my_role() = 'student' AND student_id = my_student_id()) OR (my_role() = 'parent' AND is_my_child(student_id)))
  AND updated_by = my_user_id()
);

-- Club catalogue: families and teachers can see active clubs; admins manage the catalogue.
CREATE POLICY clubs_family_read ON school_clubs FOR SELECT TO authenticated
USING (active OR my_role() IN ('admin','teacher'));
CREATE POLICY clubs_admin_write ON school_clubs FOR ALL TO authenticated
USING (my_role() = 'admin') WITH CHECK (my_role() = 'admin');

-- Family members can see and request enrolment for their own student only.
CREATE POLICY club_enrollment_admin_all ON club_enrollments FOR ALL TO authenticated
USING (my_role() = 'admin') WITH CHECK (my_role() = 'admin');
CREATE POLICY club_enrollment_family_read ON club_enrollments FOR SELECT TO authenticated
USING ((my_role() = 'student' AND student_id = my_student_id()) OR (my_role() = 'parent' AND is_my_child(student_id)) OR
       (my_role() = 'teacher' AND EXISTS (SELECT 1 FROM school_clubs c WHERE c.id = club_id AND c.teacher_id = my_teacher_id())));
CREATE POLICY club_enrollment_family_insert ON club_enrollments FOR INSERT TO authenticated
WITH CHECK (
  ((my_role() = 'student' AND student_id = my_student_id()) OR (my_role() = 'parent' AND is_my_child(student_id)))
  AND requested_by = my_user_id() AND status = 'pending'
  AND EXISTS (SELECT 1 FROM school_clubs c WHERE c.id = club_id AND c.active)
);
CREATE POLICY club_enrollment_family_withdraw ON club_enrollments FOR UPDATE TO authenticated
USING ((my_role() = 'student' AND student_id = my_student_id()) OR (my_role() = 'parent' AND is_my_child(student_id)))
WITH CHECK (
  ((my_role() = 'student' AND student_id = my_student_id()) OR (my_role() = 'parent' AND is_my_child(student_id)))
  AND requested_by = my_user_id() AND status = 'withdrawn'
);
CREATE POLICY club_teacher_review ON club_enrollments FOR UPDATE TO authenticated
USING (my_role() = 'teacher' AND EXISTS (SELECT 1 FROM school_clubs c WHERE c.id = club_id AND c.teacher_id = my_teacher_id()))
WITH CHECK (my_role() = 'teacher' AND EXISTS (SELECT 1 FROM school_clubs c WHERE c.id = club_id AND c.teacher_id = my_teacher_id()));

-- Appointment requests: family can request and view only their own; the selected teacher can review.
CREATE POLICY appointment_admin_all ON teacher_appointment_requests FOR ALL TO authenticated
USING (my_role() = 'admin') WITH CHECK (my_role() = 'admin');
CREATE POLICY appointment_family_read ON teacher_appointment_requests FOR SELECT TO authenticated
USING ((my_role() = 'student' AND student_id = my_student_id()) OR (my_role() = 'parent' AND is_my_child(student_id)));
CREATE POLICY appointment_family_insert ON teacher_appointment_requests FOR INSERT TO authenticated
WITH CHECK (
  ((my_role() = 'student' AND student_id = my_student_id()) OR (my_role() = 'parent' AND is_my_child(student_id)))
  AND requested_by = my_user_id() AND status = 'pending'
  AND ((my_role() = 'student' AND student_has_teacher(teacher_id)) OR
       (my_role() = 'parent' AND parent_has_teacher(teacher_id)))
);
CREATE POLICY appointment_family_cancel ON teacher_appointment_requests FOR UPDATE TO authenticated
USING ((my_role() = 'student' AND student_id = my_student_id()) OR (my_role() = 'parent' AND is_my_child(student_id)))
WITH CHECK (
  ((my_role() = 'student' AND student_id = my_student_id()) OR (my_role() = 'parent' AND is_my_child(student_id)))
  AND requested_by = my_user_id() AND status = 'cancelled'
);
CREATE POLICY appointment_teacher_review ON teacher_appointment_requests FOR UPDATE TO authenticated
USING (my_role() = 'teacher' AND teacher_id = my_teacher_id())
WITH CHECK (my_role() = 'teacher' AND teacher_id = my_teacher_id());

-- updated_at maintenance
CREATE OR REPLACE FUNCTION public.set_family_extra_updated_at() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;
DROP TRIGGER IF EXISTS health_profile_updated_at ON student_health_profiles;
CREATE TRIGGER health_profile_updated_at BEFORE UPDATE ON student_health_profiles FOR EACH ROW EXECUTE FUNCTION public.set_family_extra_updated_at();
DROP TRIGGER IF EXISTS club_enrollment_updated_at ON club_enrollments;
CREATE TRIGGER club_enrollment_updated_at BEFORE UPDATE ON club_enrollments FOR EACH ROW EXECUTE FUNCTION public.set_family_extra_updated_at();
DROP TRIGGER IF EXISTS teacher_appointment_updated_at ON teacher_appointment_requests;
CREATE TRIGGER teacher_appointment_updated_at BEFORE UPDATE ON teacher_appointment_requests FOR EACH ROW EXECUTE FUNCTION public.set_family_extra_updated_at();
REVOKE EXECUTE ON FUNCTION public.set_family_extra_updated_at() FROM PUBLIC, anon, authenticated;

-- The selected teacher can see appointment requests addressed to them.
CREATE POLICY appointment_teacher_read ON teacher_appointment_requests FOR SELECT TO authenticated
USING (my_role() = 'teacher' AND teacher_id = my_teacher_id());

-- Notify the student and linked parent when a teacher confirms or declines a meeting.
CREATE OR REPLACE FUNCTION public.trg_teacher_appointment_notify() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    PERFORM notify_student_circle(
      NEW.student_id,
      'teacher_appointment',
      CASE NEW.status WHEN 'confirmed' THEN 'Teacher meeting confirmed'
                      WHEN 'rejected' THEN 'Teacher meeting request declined'
                      ELSE 'Teacher meeting status updated' END,
      coalesce(NEW.teacher_response, '') ||
      CASE WHEN NEW.confirmed_date IS NULL THEN '' ELSE ' · ' || NEW.confirmed_date::text || ' ' || coalesce(NEW.confirmed_time, '') END
    );
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS teacher_appointment_notify ON teacher_appointment_requests;
CREATE TRIGGER teacher_appointment_notify AFTER UPDATE ON teacher_appointment_requests
FOR EACH ROW EXECUTE FUNCTION public.trg_teacher_appointment_notify();
REVOKE EXECUTE ON FUNCTION public.trg_teacher_appointment_notify() FROM PUBLIC, anon, authenticated;

-- Record which signed-in administrator last changed a health profile.
CREATE OR REPLACE FUNCTION public.set_health_profile_actor() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.updated_by := my_user_id();
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS health_profile_actor ON student_health_profiles;
CREATE TRIGGER health_profile_actor BEFORE INSERT OR UPDATE ON student_health_profiles
FOR EACH ROW EXECUTE FUNCTION public.set_health_profile_actor();
REVOKE EXECUTE ON FUNCTION public.set_health_profile_actor() FROM PUBLIC, anon, authenticated;

-- Enforce club capacity atomically; pending requests reserve a place until reviewed.
CREATE OR REPLACE FUNCTION public.check_club_capacity() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE cap integer; used integer; is_active boolean;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(NEW.club_id::text));
  SELECT capacity, active INTO cap, is_active FROM school_clubs WHERE id = NEW.club_id;
  IF NOT coalesce(is_active, false) THEN RAISE EXCEPTION 'This club is not accepting registrations'; END IF;
  IF TG_OP = 'INSERT' THEN
    SELECT count(*) INTO used FROM club_enrollments
      WHERE club_id = NEW.club_id AND status IN ('pending','approved');
    IF cap IS NOT NULL AND used >= cap THEN RAISE EXCEPTION 'This club has reached its capacity'; END IF;
  ELSIF OLD.club_id IS DISTINCT FROM NEW.club_id OR OLD.status = 'withdrawn' THEN
    SELECT count(*) INTO used FROM club_enrollments
      WHERE club_id = NEW.club_id AND status IN ('pending','approved') AND id <> NEW.id;
    IF cap IS NOT NULL AND used >= cap THEN RAISE EXCEPTION 'This club has reached its capacity'; END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS club_capacity_check ON club_enrollments;
CREATE TRIGGER club_capacity_check BEFORE INSERT OR UPDATE ON club_enrollments
FOR EACH ROW EXECUTE FUNCTION public.check_club_capacity();
REVOKE EXECUTE ON FUNCTION public.check_club_capacity() FROM PUBLIC, anon, authenticated;
