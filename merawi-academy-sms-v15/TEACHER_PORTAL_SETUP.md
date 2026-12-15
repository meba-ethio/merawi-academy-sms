# Merawi Academy SMS — Teacher Portal Workbench

This update extends the existing Teacher Portal while preserving the previously implemented student/parent features.

## Existing Teacher Portal capabilities retained
- My Students, assigned class and course scoping
- Attendance entry/edit through AttendanceTracker
- Grades & Marks entry/edit through GradeEntry
- Class performance summary and student ranking
- Learning material upload/delete and class announcements
- My Payroll and payslip printing
- Lesson plan submission
- Homework/project publishing and submission review
- One-question online practice quiz creation
- Absence request review, parent/student messaging and teacher appointment responses
- Global notification bell, password change and sign out remain part of the main application shell

## Added under Teacher Portal → More Teacher Tools
- At-risk student indicators (average below 50 or at least five recorded absences)
- Attendance history by student, class summary chart, CSV export and browser Print/Save as PDF
- Exam and invigilation timetable view, plus class timetable
- Daily class diary / notes publishing (whole class or one student)
- Behavior and discipline records
- Individual report-card feedback
- Teacher leave request with substitute-teacher-needed flag
- Teacher work attendance check-in/check-out and approved-leave day summary
- Syllabus coverage tracking
- Class seating chart
- Participation / bonus points
- Grade lock/unlock request workflow
- Assigned school club coordination and enrollment approval
- Parent meeting appointment review
- Teaching/laboratory resource requests
- CSV bulk grade import and CSV grade export
- Teacher-to-teacher messages
- Teacher library book requests and request-status tracking

## Admin screens added
- Teacher Leave Requests
- Teacher Resource Requests
- Teacher Library Requests
- Teacher Messages
- Grade Lock Requests
- Teacher Attendance
- Syllabus Coverage
- Seating Charts
- Participation Scores

Admins review and update request statuses in the corresponding Admin screens.

## Database migration
Apply `supabase/migrations/20261215160000_teacher_workbench.sql` after all previous migrations, including the student/parent portal and health/clubs/appointments migrations.

## Bulk grade CSV format
Required headers: `student_id,subject,term,score`

Only student IDs in the currently selected class are imported. Scores must be numeric and between 0 and 100. Matching `(student_id, subject, term)` records are updated.

## Notes and limitations
- Attendance and grade exports are CSV. Use the browser Print dialog and choose “Save as PDF” for printable PDF output.
- The at-risk indicator is a simple configurable threshold, not a formal student assessment.
- The grade lock feature submits a request to Admin; it does not independently lock the marks table. Admin must process the request through Grade Lock Requests / Grade Locking.
- Teacher library borrowing is a request workflow. The library/admin team issues the book and records the due date/status.
- Historical class archive browsing is not implemented because this project currently has no dedicated teacher-facing archive dataset/workflow.
- Teacher work attendance is recorded through the teacher's own check-in/check-out controls. Existing historic attendance records must be entered by an administrator if they are to appear in the summary.
- Full dependency-based build and live Supabase testing require installing project dependencies and applying the migrations in the target Supabase project.
