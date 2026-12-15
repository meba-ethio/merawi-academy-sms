-- Teacher workbench: leave, resources, syllabus, seating, participation, grade lock and colleague communication.
CREATE TABLE IF NOT EXISTS teacher_leave_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), teacher_id uuid NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
 from_date date NOT NULL, to_date date NOT NULL, reason text NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
 admin_response text, needs_substitute boolean NOT NULL DEFAULT false, substitute_notes text, created_at timestamptz NOT NULL DEFAULT now(), CHECK(to_date>=from_date)
);
CREATE TABLE IF NOT EXISTS teacher_resource_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), teacher_id uuid NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
 class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE, item_name text NOT NULL, quantity integer NOT NULL DEFAULT 1 CHECK(quantity>0),
 purpose text NOT NULL, status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','fulfilled')),
 admin_response text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS class_syllabus_progress (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), teacher_id uuid NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
 class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE, course_name text NOT NULL, unit_title text NOT NULL,
 coverage_percent numeric(5,2) NOT NULL CHECK(coverage_percent BETWEEN 0 AND 100), notes text,
 updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(teacher_id,class_id,course_name,unit_title)
);
CREATE TABLE IF NOT EXISTS class_seating_assignments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
 student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE, seat_label text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(class_id,student_id), UNIQUE(class_id,seat_label)
);
CREATE TABLE IF NOT EXISTS class_participation_scores (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
 student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE, teacher_id uuid NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
 score numeric(6,2) NOT NULL CHECK(score>=0), reason text, score_date date NOT NULL DEFAULT current_date,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS grade_lock_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
 teacher_id uuid NOT NULL REFERENCES teachers(id) ON DELETE CASCADE, term text NOT NULL, reason text NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','unlocked')),
 admin_response text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS teacher_colleague_messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), sender_teacher_id uuid NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
 receiver_teacher_id uuid NOT NULL REFERENCES teachers(id) ON DELETE CASCADE, subject text NOT NULL, body text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), CHECK(sender_teacher_id<>receiver_teacher_id)
);

DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['teacher_leave_requests','teacher_resource_requests','class_syllabus_progress','class_seating_assignments','class_participation_scores','grade_lock_requests','teacher_colleague_messages'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON public.%I FROM anon',t);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON public.%I TO authenticated',t);
  EXECUTE format('DROP POLICY IF EXISTS admin_all ON public.%I',t);
  EXECUTE format('CREATE POLICY admin_all ON public.%I FOR ALL TO authenticated USING (my_role()=''admin'') WITH CHECK (my_role()=''admin'')',t);
 END LOOP;
END $$;

CREATE POLICY teacher_leave_read ON teacher_leave_requests FOR SELECT TO authenticated USING(my_role()='teacher' AND teacher_id=my_teacher_id());
CREATE POLICY teacher_leave_insert ON teacher_leave_requests FOR INSERT TO authenticated WITH CHECK(my_role()='teacher' AND teacher_id=my_teacher_id());
CREATE POLICY teacher_resource_read ON teacher_resource_requests FOR SELECT TO authenticated USING(my_role()='teacher' AND teacher_id=my_teacher_id() AND teaches_class(class_id));
CREATE POLICY teacher_resource_insert ON teacher_resource_requests FOR INSERT TO authenticated WITH CHECK(my_role()='teacher' AND teacher_id=my_teacher_id() AND teaches_class(class_id));
CREATE POLICY teacher_syllabus_own ON class_syllabus_progress FOR ALL TO authenticated
 USING(my_role()='teacher' AND teacher_id=my_teacher_id() AND teaches_class(class_id)) WITH CHECK(my_role()='teacher' AND teacher_id=my_teacher_id() AND teaches_class(class_id));
CREATE POLICY teacher_seating_class ON class_seating_assignments FOR ALL TO authenticated
 USING(my_role()='teacher' AND teaches_class(class_id) AND teaches_student(student_id)) WITH CHECK(my_role()='teacher' AND teaches_class(class_id) AND teaches_student(student_id));
CREATE POLICY teacher_participation_class ON class_participation_scores FOR ALL TO authenticated
 USING(my_role()='teacher' AND teacher_id=my_teacher_id() AND teaches_class(class_id) AND teaches_student(student_id))
 WITH CHECK(my_role()='teacher' AND teacher_id=my_teacher_id() AND teaches_class(class_id) AND teaches_student(student_id));
CREATE POLICY teacher_grade_lock_own ON grade_lock_requests FOR SELECT TO authenticated
 USING(my_role()='teacher' AND teacher_id=my_teacher_id());
CREATE POLICY teacher_grade_lock_insert ON grade_lock_requests FOR INSERT TO authenticated
 WITH CHECK(my_role()='teacher' AND teacher_id=my_teacher_id() AND teaches_class(class_id));
CREATE POLICY colleague_message_read ON teacher_colleague_messages FOR SELECT TO authenticated
 USING(my_role()='teacher' AND (sender_teacher_id=my_teacher_id() OR receiver_teacher_id=my_teacher_id()));
CREATE POLICY colleague_message_send ON teacher_colleague_messages FOR INSERT TO authenticated
 WITH CHECK(my_role()='teacher' AND sender_teacher_id=my_teacher_id());

-- Teacher records daily class diary entries under their own authenticated profile.
DROP POLICY IF EXISTS diary_teacher_insert ON student_diary_entries;
CREATE POLICY diary_teacher_insert ON student_diary_entries FOR INSERT TO authenticated
 WITH CHECK(my_role()='teacher' AND teaches_class(class_id) AND created_by=my_user_id() AND (student_id IS NULL OR teaches_student(student_id)));

CREATE INDEX IF NOT EXISTS teacher_leave_teacher_idx ON teacher_leave_requests(teacher_id,created_at DESC);
CREATE INDEX IF NOT EXISTS teacher_resource_teacher_idx ON teacher_resource_requests(teacher_id,created_at DESC);
CREATE INDEX IF NOT EXISTS syllabus_class_idx ON class_syllabus_progress(class_id,updated_at DESC);
CREATE INDEX IF NOT EXISTS participation_student_idx ON class_participation_scores(student_id,score_date DESC);
CREATE INDEX IF NOT EXISTS colleague_messages_receiver_idx ON teacher_colleague_messages(receiver_teacher_id,created_at DESC);

CREATE TABLE IF NOT EXISTS teacher_attendance (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), teacher_id uuid NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
 work_date date NOT NULL DEFAULT current_date, check_in timestamptz, check_out timestamptz,
 status text NOT NULL DEFAULT 'present' CHECK(status IN ('present','late','absent','on_leave')),
 note text, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(teacher_id,work_date)
);
CREATE TABLE IF NOT EXISTS teacher_library_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), teacher_id uuid NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
 book_id uuid NOT NULL REFERENCES library_books(id) ON DELETE CASCADE, request_note text,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','issued','returned')),
 requested_at timestamptz NOT NULL DEFAULT now(), due_date date
);
ALTER TABLE teacher_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE teacher_library_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.teacher_attendance,public.teacher_library_requests FROM anon;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.teacher_attendance,public.teacher_library_requests TO authenticated;
CREATE POLICY teacher_attendance_self ON teacher_attendance FOR ALL TO authenticated
 USING(my_role()='teacher' AND teacher_id=my_teacher_id()) WITH CHECK(my_role()='teacher' AND teacher_id=my_teacher_id());
CREATE POLICY teacher_attendance_admin ON teacher_attendance FOR ALL TO authenticated USING(my_role()='admin') WITH CHECK(my_role()='admin');
CREATE POLICY teacher_library_read ON teacher_library_requests FOR SELECT TO authenticated USING(my_role()='teacher' AND teacher_id=my_teacher_id());
CREATE POLICY teacher_library_insert ON teacher_library_requests FOR INSERT TO authenticated WITH CHECK(my_role()='teacher' AND teacher_id=my_teacher_id());
CREATE POLICY teacher_library_admin ON teacher_library_requests FOR ALL TO authenticated
 USING(my_role()='admin') WITH CHECK(my_role()='admin');
CREATE INDEX IF NOT EXISTS teacher_attendance_date_idx ON teacher_attendance(teacher_id,work_date DESC);

ALTER TABLE class_syllabus_progress ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE quiz_questions ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE teacher_library_requests ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE teacher_leave_requests ADD COLUMN IF NOT EXISTS needs_substitute boolean NOT NULL DEFAULT false;
ALTER TABLE teacher_leave_requests ADD COLUMN IF NOT EXISTS substitute_notes text;


-- Alert administrators when teacher requests need review.
CREATE OR REPLACE FUNCTION public.trg_teacher_request_notify() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM notify_admins('teacher_request', 'New teacher ' || TG_ARGV[0] || ' request', coalesce(to_jsonb(NEW)->>'reason', to_jsonb(NEW)->>'item_name', to_jsonb(NEW)->>'term', 'Please review the request'));
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS teacher_leave_request_notify ON teacher_leave_requests;
CREATE TRIGGER teacher_leave_request_notify AFTER INSERT ON teacher_leave_requests FOR EACH ROW EXECUTE FUNCTION public.trg_teacher_request_notify('leave');
DROP TRIGGER IF EXISTS teacher_resource_request_notify ON teacher_resource_requests;
CREATE TRIGGER teacher_resource_request_notify AFTER INSERT ON teacher_resource_requests FOR EACH ROW EXECUTE FUNCTION public.trg_teacher_request_notify('resource');
DROP TRIGGER IF EXISTS teacher_grade_lock_notify ON grade_lock_requests;
CREATE TRIGGER teacher_grade_lock_notify AFTER INSERT ON grade_lock_requests FOR EACH ROW EXECUTE FUNCTION public.trg_teacher_request_notify('grade lock');
DROP TRIGGER IF EXISTS teacher_library_request_notify ON teacher_library_requests;
CREATE TRIGGER teacher_library_request_notify AFTER INSERT ON teacher_library_requests FOR EACH ROW EXECUTE FUNCTION public.trg_teacher_request_notify('library');
REVOKE EXECUTE ON FUNCTION public.trg_teacher_request_notify() FROM PUBLIC, anon, authenticated;
