-- Student and parent portal services: assignments, absence requests, teacher messages and quizzes.
CREATE TABLE IF NOT EXISTS student_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  teacher_id uuid REFERENCES teachers(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text,
  due_date date,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS assignment_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL REFERENCES student_assignments(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  submitted_by uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  response_text text NOT NULL,
  grade numeric(5,2),
  teacher_feedback text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS absence_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  requested_by uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  from_date date NOT NULL,
  to_date date NOT NULL,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  reviewed_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  review_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (to_date >= from_date)
);
CREATE TABLE IF NOT EXISTS teacher_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  sender_profile_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS quizzes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  teacher_id uuid REFERENCES teachers(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS quiz_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id uuid NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  question text NOT NULL,
  options jsonb NOT NULL DEFAULT '[]'::jsonb,
  correct_answer text,
  position integer NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS quiz_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id uuid NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  submitted_by uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  answers jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (quiz_id, student_id)
);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['student_assignments','assignment_submissions','absence_requests','teacher_messages','quizzes','quiz_questions','quiz_attempts'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('DROP POLICY IF EXISTS admin_all ON public.%I', t);
    EXECUTE format('CREATE POLICY admin_all ON public.%I FOR ALL TO authenticated USING (my_role() = ''admin'') WITH CHECK (my_role() = ''admin'')', t);
  END LOOP;
END $$;

-- Assignments: class members can read; teachers assigned to the class and admins can publish.
CREATE POLICY assignment_class_read ON student_assignments FOR SELECT TO authenticated
USING (
  (my_role() = 'student' AND class_id = my_class_id()) OR
  (my_role() = 'parent' AND parent_has_class(class_id)) OR
  (my_role() = 'teacher' AND teaches_class(class_id))
);
CREATE POLICY assignment_teacher_write ON student_assignments FOR ALL TO authenticated
USING (my_role() = 'teacher' AND teaches_class(class_id))
WITH CHECK (my_role() = 'teacher' AND teaches_class(class_id));

-- A student or linked parent can submit and read their own child's work.
CREATE POLICY submission_family_read ON assignment_submissions FOR SELECT TO authenticated
USING ((my_role() = 'student' AND student_id = my_student_id()) OR (my_role() = 'parent' AND is_my_child(student_id)) OR (my_role() = 'teacher' AND teaches_student(student_id)));
CREATE POLICY submission_family_insert ON assignment_submissions FOR INSERT TO authenticated
WITH CHECK (
  ((my_role() = 'student' AND student_id = my_student_id() AND submitted_by = (SELECT id FROM my_profile())) OR
   (my_role() = 'parent' AND is_my_child(student_id) AND submitted_by = (SELECT id FROM my_profile())))
);
CREATE POLICY submission_teacher_update ON assignment_submissions FOR UPDATE TO authenticated
USING (my_role() = 'teacher' AND teaches_student(student_id))
WITH CHECK (my_role() = 'teacher' AND teaches_student(student_id));

-- Absence requests are created by the student or linked parent; teachers can review requests for their class.
CREATE POLICY absence_family_read ON absence_requests FOR SELECT TO authenticated
USING ((my_role() = 'student' AND student_id = my_student_id()) OR (my_role() = 'parent' AND is_my_child(student_id)) OR (my_role() = 'teacher' AND teaches_student(student_id)));
CREATE POLICY absence_family_insert ON absence_requests FOR INSERT TO authenticated
WITH CHECK (
  ((my_role() = 'student' AND student_id = my_student_id() AND requested_by = (SELECT id FROM my_profile())) OR
   (my_role() = 'parent' AND is_my_child(student_id) AND requested_by = (SELECT id FROM my_profile()))
));
CREATE POLICY absence_teacher_update ON absence_requests FOR UPDATE TO authenticated
USING (my_role() = 'teacher' AND teaches_student(student_id))
WITH CHECK (my_role() = 'teacher' AND teaches_student(student_id));

-- Messages are visible only to the student/parent and the assigned class teacher.
CREATE POLICY messages_family_read ON teacher_messages FOR SELECT TO authenticated
USING ((my_role() = 'student' AND student_id = my_student_id()) OR (my_role() = 'parent' AND is_my_child(student_id)) OR (my_role() = 'teacher' AND student_has_teacher(teacher_id)));
CREATE POLICY messages_family_insert ON teacher_messages FOR INSERT TO authenticated
WITH CHECK (
  ((my_role() = 'student' AND student_id = my_student_id() AND sender_profile_id = (SELECT id FROM my_profile())) OR
   (my_role() = 'parent' AND is_my_child(student_id) AND sender_profile_id = (SELECT id FROM my_profile()))
));
CREATE POLICY messages_teacher_insert ON teacher_messages FOR INSERT TO authenticated
WITH CHECK (my_role() = 'teacher' AND student_has_teacher(teacher_id) AND sender_profile_id = (SELECT id FROM my_profile()));

-- Quizzes and questions: class students/parents can read active quizzes; teachers can manage their class quizzes.
CREATE POLICY quiz_class_read ON quizzes FOR SELECT TO authenticated
USING ((my_role() = 'student' AND class_id = my_class_id() AND active) OR
       (my_role() = 'parent' AND parent_has_class(class_id) AND active) OR
       (my_role() = 'teacher' AND teaches_class(class_id)));
CREATE POLICY quiz_teacher_write ON quizzes FOR ALL TO authenticated
USING (my_role() = 'teacher' AND teaches_class(class_id))
WITH CHECK (my_role() = 'teacher' AND teaches_class(class_id));
CREATE POLICY quiz_question_read ON quiz_questions FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM quizzes q WHERE q.id = quiz_id AND (
  (my_role() = 'student' AND q.class_id = my_class_id() AND q.active) OR
  (my_role() = 'parent' AND parent_has_class(q.class_id) AND q.active) OR
  (my_role() = 'teacher' AND teaches_class(q.class_id))
)));
CREATE POLICY quiz_question_teacher_write ON quiz_questions FOR ALL TO authenticated
USING (my_role() = 'teacher' AND EXISTS (SELECT 1 FROM quizzes q WHERE q.id = quiz_id AND teaches_class(q.class_id)))
WITH CHECK (my_role() = 'teacher' AND EXISTS (SELECT 1 FROM quizzes q WHERE q.id = quiz_id AND teaches_class(q.class_id)));
CREATE POLICY quiz_attempt_family_read ON quiz_attempts FOR SELECT TO authenticated
USING ((my_role() = 'student' AND student_id = my_student_id()) OR (my_role() = 'parent' AND is_my_child(student_id)) OR
       (my_role() = 'teacher' AND EXISTS (SELECT 1 FROM quizzes q WHERE q.id = quiz_id AND teaches_class(q.class_id))));
CREATE POLICY quiz_attempt_family_insert ON quiz_attempts FOR INSERT TO authenticated
WITH CHECK (
  ((my_role() = 'student' AND student_id = my_student_id() AND submitted_by = (SELECT id FROM my_profile())) OR
   (my_role() = 'parent' AND is_my_child(student_id) AND submitted_by = (SELECT id FROM my_profile()))
));

-- Publish the existing examination timetable and school calendar to authenticated families.
DROP POLICY IF EXISTS family_exam_read ON exam_schedule;
CREATE POLICY family_exam_read ON exam_schedule FOR SELECT TO authenticated
USING ((my_role() = 'student' AND class_id = my_class_id()) OR (my_role() = 'parent' AND parent_has_class(class_id)));
DROP POLICY IF EXISTS family_event_read ON school_events;
CREATE POLICY family_event_read ON school_events FOR SELECT TO authenticated
USING (my_role() IN ('student','parent'));

-- Keep answer keys private: students must never receive correct answers in the quiz payload.
ALTER TABLE quiz_questions DROP COLUMN IF EXISTS correct_answer;
CREATE TABLE IF NOT EXISTS quiz_answer_keys (
  question_id uuid PRIMARY KEY REFERENCES quiz_questions(id) ON DELETE CASCADE,
  correct_answer text NOT NULL
);
ALTER TABLE quiz_answer_keys ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.quiz_answer_keys FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.quiz_answer_keys TO authenticated;
CREATE POLICY quiz_key_admin ON quiz_answer_keys FOR ALL TO authenticated
USING (my_role() = 'admin') WITH CHECK (my_role() = 'admin');
CREATE POLICY quiz_key_teacher ON quiz_answer_keys FOR ALL TO authenticated
USING (my_role() = 'teacher' AND EXISTS (
  SELECT 1 FROM quiz_questions qq JOIN quizzes q ON q.id = qq.quiz_id
  WHERE qq.id = question_id AND teaches_class(q.class_id)
))
WITH CHECK (my_role() = 'teacher' AND EXISTS (
  SELECT 1 FROM quiz_questions qq JOIN quizzes q ON q.id = qq.quiz_id
  WHERE qq.id = question_id AND teaches_class(q.class_id)
));
