# Merawi Academy School Management System

A React + TypeScript + Vite school management application backed by Supabase.

## Requirements

- Node.js 20.19+ or 22.12+
- npm
- A Supabase project

## Local setup

1. Extract the project ZIP.
2. Install dependencies:

   ```bash
   npm ci
   ```

3. Create a `.env` file beside `package.json` using `env-example.txt` as a template. Set:

   ```dotenv
   VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_PUBLIC_KEY
   ```

   Use the Project URL and anon/public key from Supabase Project Settings → API. Never put a service-role key in a browser app or commit your `.env` file.

4. Apply every SQL migration in `supabase/migrations/` to the Supabase project, in filename order (oldest to newest). The newest portal migrations are:
   - `20261215120000_student_parent_portal_services.sql`
   - `20261215140000_family_portal_extras.sql`
   - `20261215150000_health_clubs_teacher_appointments.sql`
   - `20261215160000_teacher_workbench.sql`

5. Start the development server:

   ```bash
   npm run dev
   ```

6. Verify the production bundle and source types:

   ```bash
   npm run typecheck
   npm run lint
   npm run build
   ```

## Main application areas

- **Administration:** student and staff records, classes, course assignments, fees/payments, payroll, schedules, exams, library, discipline, admissions, reports, backups and system configuration.
- **Teacher Portal:** class rosters, attendance, marks, class performance, learning materials, announcements, lesson plans, homework/submissions, quizzes, absence reviews, family messages, diary entries, discipline notes, report feedback, leave requests, syllabus tracking, seating plans, participation points, grade-lock requests, colleague messages, attendance history, resource requests and library requests.
- **Student/Parent Portal:** fees and receipts, announcements, timetable, transport, homework, absence permissions, teacher messages, exams, calendar, practice quizzes, library loans, digital student ID, progress chart, feedback/service requests, daily diary, health/allergy details, club enrollment and teacher appointments.

## Supabase and security

- The browser uses only the Supabase anon/public key. Row-level security policies protect authenticated data.
- Run migrations in order; later migrations depend on tables and helper functions created earlier.
- Review `supabase/tests/role_access_tests.sql` against a test database after applying migrations.
- `supabase/fix_admin_login.sql` is a targeted recovery script, not a replacement for the ordered migrations.

## Notes and current limitations

- Online quizzes currently support one question per quiz in the teacher creation screen.
- Student and teacher written submissions do not include file attachments.
- Teacher PDF exports open a print-ready browser window; choose **Save as PDF** in the browser print dialog.
- The teacher at-risk list is a simple review indicator based on marks/absences, not a formal diagnosis or automated decision.
- Historical class archive browsing and GPS-based transport tracking are not included.
- Teacher grade-lock actions create an Admin review request; the existing Admin grade-lock workflow controls actual grade locking.
- Teacher library borrowing is a request workflow; library staff/admin must issue the book and update its due date/status.

## Useful commands

```bash
npm run dev       # development server
npm run typecheck # TypeScript check
npm run lint      # ESLint
npm run build     # production build
npm run preview   # preview production build
```
