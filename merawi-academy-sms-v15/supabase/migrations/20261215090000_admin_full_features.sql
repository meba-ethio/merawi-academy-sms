/*
# Administrator – full feature set (round 2)

New tables (all admin-controlled through Row-Level Security; other roles get only the narrow access listed):
  branches, grade_locks, admission_requests, exam_schedule, inventory_items, library_books, library_loans,
  discipline_records, school_events, scholarships, alumni_records, teacher_evaluations, parent_feedback,
  substitutions, lesson_plans, ledger_entries, bulk_messages, sms_outbox

New functions (admin only, SECURITY DEFINER):
  approve_admission(id, section)      -> creates the student from an online application
  archive_student(...)                -> graduate / transfer a student and keep an archive record
  send_bulk_message(...)              -> queues SMS + in-app notifications for a chosen audience
Grade locking: a trigger on `marks` blocks insert / update / delete while (academic_year, term[, grade]) is locked.
*/

-- ---------- branches ----------
CREATE TABLE IF NOT EXISTS branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  address text, phone text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE students      ADD COLUMN IF NOT EXISTS branch_id uuid REFERENCES branches(id) ON DELETE SET NULL;
ALTER TABLE teachers      ADD COLUMN IF NOT EXISTS branch_id uuid REFERENCES branches(id) ON DELETE SET NULL;
ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS branch_id uuid REFERENCES branches(id) ON DELETE SET NULL;
ALTER TABLE payments      ADD COLUMN IF NOT EXISTS branch_id uuid REFERENCES branches(id) ON DELETE SET NULL;

-- ---------- grade locking ----------
CREATE TABLE IF NOT EXISTS grade_locks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academic_year text NOT NULL,
  term text NOT NULL,
  grade int,                               -- NULL = every grade
  locked boolean NOT NULL DEFAULT true,
  note text,
  locked_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (academic_year, term, grade)
);
CREATE UNIQUE INDEX IF NOT EXISTS grade_locks_all_grades_idx ON grade_locks(academic_year, term) WHERE grade IS NULL;

CREATE OR REPLACE FUNCTION public.enforce_grade_lock() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r marks; g int;
BEGIN
  r := CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  SELECT grade INTO g FROM students WHERE id = r.student_id;
  IF g IS NULL AND TG_OP = 'DELETE' THEN RETURN OLD; END IF;   -- student itself is being deleted (cascade)
  IF EXISTS (SELECT 1 FROM grade_locks l WHERE l.locked AND l.academic_year = r.academic_year AND l.term = r.term
             AND (l.grade IS NULL OR l.grade = g)) THEN
    RAISE EXCEPTION 'Grades for % (%) are locked by the administrator. Unlock them first.', r.term, r.academic_year;
  END IF;
  RETURN r;
END $$;
DROP TRIGGER IF EXISTS enforce_grade_lock ON marks;
CREATE TRIGGER enforce_grade_lock BEFORE INSERT OR UPDATE OR DELETE ON marks FOR EACH ROW EXECUTE FUNCTION public.enforce_grade_lock();

-- ---------- online admission requests ----------
CREATE TABLE IF NOT EXISTS admission_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  gender text CHECK (gender IN ('M','F')),
  grade int NOT NULL,
  date_of_birth date,
  guardian_name text, guardian_phone text, address text,
  previous_school text, note text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  admin_note text,
  student_id uuid REFERENCES students(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------- exams, inventory, library, discipline, calendar ----------
CREATE TABLE IF NOT EXISTS exam_schedule (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academic_year text, term text,
  class_id uuid REFERENCES classes(id) ON DELETE CASCADE,
  course_id uuid REFERENCES courses(id) ON DELETE SET NULL,
  exam_date date NOT NULL, start_time text, end_time text, room text, invigilator_id uuid REFERENCES teachers(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS inventory_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL, category text, quantity int NOT NULL DEFAULT 0, condition text, location text, note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS library_books (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL, author text, isbn text, shelf text, copies int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS library_loans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id uuid NOT NULL REFERENCES library_books(id) ON DELETE CASCADE,
  student_id uuid REFERENCES students(id) ON DELETE CASCADE,
  borrowed_at date NOT NULL DEFAULT current_date, due_date date, returned_at date,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS discipline_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  incident_date date NOT NULL DEFAULT current_date,
  kind text NOT NULL DEFAULT 'incident' CHECK (kind IN ('incident','warning','suspension','commendation')),
  description text NOT NULL, action_taken text,
  reported_by uuid REFERENCES teachers(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS school_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL, kind text NOT NULL DEFAULT 'event',
  event_date date NOT NULL, end_date date, description text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------- scholarships / discounts ----------
CREATE TABLE IF NOT EXISTS scholarships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'discount' CHECK (kind IN ('scholarship','discount')),
  percent numeric(5,2) CHECK (percent IS NULL OR (percent >= 0 AND percent <= 100)),
  amount numeric(12,2) CHECK (amount IS NULL OR amount >= 0),
  reason text, academic_year text, active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------- graduates / transfers archive ----------
CREATE TABLE IF NOT EXISTS alumni_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid REFERENCES students(id) ON DELETE SET NULL,
  full_name text NOT NULL, gender text, date_of_birth date,
  kind text NOT NULL CHECK (kind IN ('graduated','transferred')),
  last_grade int, academic_year text, exit_date date NOT NULL DEFAULT current_date,
  destination_school text, reason text, average numeric(5,2), note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------- teacher evaluation, substitutes, lesson plans ----------
CREATE TABLE IF NOT EXISTS teacher_evaluations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  academic_year text NOT NULL, term text NOT NULL,
  teaching int CHECK (teaching BETWEEN 0 AND 100), punctuality int CHECK (punctuality BETWEEN 0 AND 100),
  results int CHECK (results BETWEEN 0 AND 100), conduct int CHECK (conduct BETWEEN 0 AND 100),
  comments text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS substitutions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sub_date date NOT NULL, period int,
  class_id uuid REFERENCES classes(id) ON DELETE CASCADE,
  course_id uuid REFERENCES courses(id) ON DELETE SET NULL,
  absent_teacher_id uuid REFERENCES teachers(id) ON DELETE SET NULL,
  substitute_teacher_id uuid NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS lesson_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  class_id uuid REFERENCES classes(id) ON DELETE SET NULL,
  course_id uuid REFERENCES courses(id) ON DELETE SET NULL,
  title text NOT NULL, week text, content text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  admin_comment text, reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------- parent feedback & complaints ----------
CREATE TABLE IF NOT EXISTS parent_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  student_id uuid REFERENCES students(id) ON DELETE SET NULL,
  kind text NOT NULL DEFAULT 'feedback' CHECK (kind IN ('feedback','complaint','suggestion')),
  subject text NOT NULL, message text NOT NULL,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','in_review','resolved')),
  admin_response text, responded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------- income / expense ledger ----------
CREATE TABLE IF NOT EXISTS ledger_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('income','expense')),
  category text NOT NULL, amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  entry_date date NOT NULL DEFAULT current_date, description text,
  branch_id uuid REFERENCES branches(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------- bulk messages ----------
CREATE TABLE IF NOT EXISTS bulk_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  audience text NOT NULL, title text NOT NULL, body text NOT NULL, recipients int NOT NULL DEFAULT 0,
  created_by uuid, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sms_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid REFERENCES bulk_messages(id) ON DELETE CASCADE,
  phone text NOT NULL, recipient_name text, body text NOT NULL,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sent','failed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------- row-level security ----------
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['branches','grade_locks','admission_requests','exam_schedule','inventory_items','library_books','library_loans',
    'discipline_records','school_events','scholarships','alumni_records','teacher_evaluations','parent_feedback','substitutions',
    'lesson_plans','ledger_entries','bulk_messages','sms_outbox'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON %I FROM anon', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO authenticated', t);
    EXECUTE format('DROP POLICY IF EXISTS "%s_admin" ON %I', t, t);
    EXECUTE format('CREATE POLICY "%s_admin" ON %I FOR ALL TO authenticated USING (public.my_role() = ''admin'') WITH CHECK (public.my_role() = ''admin'')', t, t);
  END LOOP;
  -- readable by every signed-in user (the app narrows it to the person's own class)
  FOREACH t IN ARRAY ARRAY['branches','grade_locks','exam_schedule','school_events','library_books'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "%s_read" ON %I', t, t);
    EXECUTE format('CREATE POLICY "%s_read" ON %I FOR SELECT TO authenticated USING (true)', t, t);
  END LOOP;
END $$;

-- public online application form (anonymous visitors may only INSERT a pending request)
GRANT INSERT ON admission_requests TO anon;
DROP POLICY IF EXISTS "admission_requests_apply" ON admission_requests;
CREATE POLICY "admission_requests_apply" ON admission_requests FOR INSERT TO anon, authenticated
  WITH CHECK (status = 'pending' AND student_id IS NULL AND admin_note IS NULL AND reviewed_at IS NULL
              AND length(full_name) BETWEEN 2 AND 120 AND grade BETWEEN 1 AND 12);

-- students / parents read what concerns them
DROP POLICY IF EXISTS "scholarships_own" ON scholarships;
CREATE POLICY "scholarships_own" ON scholarships FOR SELECT TO authenticated
  USING (student_id = public.my_student_id() OR public.is_my_child(student_id));
DROP POLICY IF EXISTS "library_loans_own" ON library_loans;
CREATE POLICY "library_loans_own" ON library_loans FOR SELECT TO authenticated
  USING (student_id = public.my_student_id() OR public.is_my_child(student_id));

-- teachers: discipline for students they teach, own substitutions, own lesson plans
DROP POLICY IF EXISTS "discipline_teacher_read" ON discipline_records;
CREATE POLICY "discipline_teacher_read" ON discipline_records FOR SELECT TO authenticated USING (public.teaches_student(student_id));
DROP POLICY IF EXISTS "discipline_teacher_add" ON discipline_records;
CREATE POLICY "discipline_teacher_add" ON discipline_records FOR INSERT TO authenticated
  WITH CHECK (public.teaches_student(student_id) AND reported_by = public.my_teacher_id());
DROP POLICY IF EXISTS "substitutions_teacher" ON substitutions;
CREATE POLICY "substitutions_teacher" ON substitutions FOR SELECT TO authenticated
  USING (substitute_teacher_id = public.my_teacher_id() OR absent_teacher_id = public.my_teacher_id());
DROP POLICY IF EXISTS "lesson_plans_read_own" ON lesson_plans;
CREATE POLICY "lesson_plans_read_own" ON lesson_plans FOR SELECT TO authenticated USING (teacher_id = public.my_teacher_id());
DROP POLICY IF EXISTS "lesson_plans_submit" ON lesson_plans;
CREATE POLICY "lesson_plans_submit" ON lesson_plans FOR INSERT TO authenticated
  WITH CHECK (teacher_id = public.my_teacher_id() AND status = 'pending' AND admin_comment IS NULL AND reviewed_at IS NULL);
DROP POLICY IF EXISTS "lesson_plans_edit_pending" ON lesson_plans;
CREATE POLICY "lesson_plans_edit_pending" ON lesson_plans FOR UPDATE TO authenticated
  USING (teacher_id = public.my_teacher_id() AND status = 'pending')
  WITH CHECK (teacher_id = public.my_teacher_id() AND status = 'pending' AND admin_comment IS NULL AND reviewed_at IS NULL);

-- parents: own feedback / complaints (cannot write the admin response)
DROP POLICY IF EXISTS "parent_feedback_own_read" ON parent_feedback;
CREATE POLICY "parent_feedback_own_read" ON parent_feedback FOR SELECT TO authenticated USING (parent_id = public.my_user_id());
DROP POLICY IF EXISTS "parent_feedback_submit" ON parent_feedback;
CREATE POLICY "parent_feedback_submit" ON parent_feedback FOR INSERT TO authenticated
  WITH CHECK (public.my_role() = 'parent' AND parent_id = public.my_user_id() AND status = 'new' AND admin_response IS NULL
              AND (student_id IS NULL OR public.is_my_child(student_id)));

-- notify admins about new feedback / admission requests / lesson plans
CREATE OR REPLACE FUNCTION public.trg_inbox_notify() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_TABLE_NAME = 'parent_feedback' THEN PERFORM notify_admins('feedback', 'New parent ' || NEW.kind, NEW.subject);
  ELSIF TG_TABLE_NAME = 'admission_requests' THEN PERFORM notify_admins('admission', 'New admission request', NEW.full_name || ' – Grade ' || NEW.grade);
  ELSIF TG_TABLE_NAME = 'lesson_plans' THEN PERFORM notify_admins('lesson_plan', 'Lesson plan awaiting approval', NEW.title);
  END IF;
  RETURN NEW;
END $$;
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['parent_feedback','admission_requests','lesson_plans'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS inbox_notify ON %I', t);
    EXECUTE format('CREATE TRIGGER inbox_notify AFTER INSERT ON %I FOR EACH ROW EXECUTE FUNCTION public.trg_inbox_notify()', t);
  END LOOP;
END $$;

-- ---------- admin functions ----------
CREATE OR REPLACE FUNCTION public.approve_admission(req_id uuid, sec text DEFAULT 'A') RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r admission_requests; sid uuid;
BEGIN
  IF public.my_role() IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'Only an administrator can approve admissions.'; END IF;
  SELECT * INTO r FROM admission_requests WHERE id = req_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Admission request not found.'; END IF;
  IF r.status <> 'pending' THEN RAISE EXCEPTION 'This request was already reviewed.'; END IF;
  INSERT INTO students (full_name, gender, grade, section, date_of_birth, guardian_name, guardian_phone, address, status)
  VALUES (r.full_name, coalesce(r.gender, 'M'), r.grade, coalesce(nullif(sec, ''), 'A'), r.date_of_birth, r.guardian_name, r.guardian_phone, r.address, 'active')
  RETURNING id INTO sid;
  UPDATE admission_requests SET status = 'approved', student_id = sid, reviewed_at = now() WHERE id = req_id;
  RETURN sid;
END $$;

CREATE OR REPLACE FUNCTION public.archive_student(sid uuid, exit_kind text, dest text DEFAULT NULL, why text DEFAULT NULL, notes text DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s students; yr text; avg numeric; rid uuid;
BEGIN
  IF public.my_role() IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'Only an administrator can archive students.'; END IF;
  IF exit_kind NOT IN ('graduated','transferred') THEN RAISE EXCEPTION 'Kind must be graduated or transferred.'; END IF;
  SELECT * INTO s FROM students WHERE id = sid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Student not found.'; END IF;
  SELECT academic_year INTO yr FROM school_settings WHERE id = 1;
  SELECT round(avg(score)::numeric, 2) INTO avg FROM marks WHERE student_id = sid AND academic_year = yr;
  INSERT INTO alumni_records (student_id, full_name, gender, date_of_birth, kind, last_grade, academic_year, destination_school, reason, average, note)
  VALUES (sid, s.full_name, s.gender, s.date_of_birth, exit_kind, s.grade, yr, dest, why, avg, notes) RETURNING id INTO rid;
  UPDATE students SET status = exit_kind WHERE id = sid;
  RETURN rid;
END $$;

CREATE OR REPLACE FUNCTION public.send_bulk_message(aud text, msg_title text, msg_body text, aud_grade int DEFAULT NULL, aud_section text DEFAULT NULL) RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE mid uuid; n int := 0; rec record;
BEGIN
  IF public.my_role() IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'Only an administrator can send bulk messages.'; END IF;
  IF coalesce(trim(msg_body), '') = '' THEN RAISE EXCEPTION 'The message is empty.'; END IF;
  INSERT INTO bulk_messages (audience, title, body, created_by) VALUES (aud, msg_title, msg_body, public.my_user_id()) RETURNING id INTO mid;

  IF aud = 'teachers' THEN
    FOR rec IN SELECT id, full_name, phone FROM teachers WHERE status = 'active' LOOP
      IF coalesce(rec.phone, '') <> '' THEN
        INSERT INTO sms_outbox (message_id, phone, recipient_name, body) VALUES (mid, rec.phone, rec.full_name, msg_body); n := n + 1;
      END IF;
    END LOOP;
    INSERT INTO notifications (user_id, kind, title, body)
      SELECT u.id, 'message', msg_title, msg_body FROM app_users u WHERE u.active AND u.role = 'teacher';
  ELSE
    FOR rec IN
      SELECT s.id, s.full_name, s.guardian_phone FROM students s
      WHERE s.status = 'active'
        AND (aud IN ('all_parents') OR (aud = 'grade' AND s.grade = aud_grade AND (aud_section IS NULL OR aud_section = '' OR s.section = aud_section))
             OR (aud = 'unpaid' AND coalesce((SELECT sum(amount) FROM fees f WHERE f.student_id = s.id), 0)
                                   > coalesce((SELECT sum(amount) FROM payments p WHERE p.student_id = s.id), 0)))
    LOOP
      IF coalesce(rec.guardian_phone, '') <> '' THEN
        INSERT INTO sms_outbox (message_id, phone, recipient_name, body) VALUES (mid, rec.guardian_phone, rec.full_name, msg_body); n := n + 1;
      END IF;
      PERFORM notify_student_circle(rec.id, 'message', msg_title, msg_body);
    END LOOP;
  END IF;
  UPDATE bulk_messages SET recipients = n WHERE id = mid;
  RETURN n;
END $$;

REVOKE ALL ON FUNCTION public.enforce_grade_lock(), public.trg_inbox_notify() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.approve_admission(uuid, text), public.archive_student(uuid, text, text, text, text),
  public.send_bulk_message(text, text, text, int, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_admission(uuid, text), public.archive_student(uuid, text, text, text, text),
  public.send_bulk_message(text, text, text, int, text) TO authenticated;

-- ---------- audit trail on the new tables ----------
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['branches','grade_locks','admission_requests','exam_schedule','inventory_items','library_books','library_loans',
    'discipline_records','school_events','scholarships','alumni_records','teacher_evaluations','parent_feedback','substitutions',
    'lesson_plans','ledger_entries','bulk_messages'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS audit_%1$s ON public.%1$I', t);
    EXECUTE format('CREATE TRIGGER audit_%1$s AFTER INSERT OR UPDATE OR DELETE ON public.%1$I FOR EACH ROW EXECUTE FUNCTION public.audit_trigger()', t);
  END LOOP;
END $$;
