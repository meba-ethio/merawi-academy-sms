# Student / Parent Portal additions (v15)

This update extends the existing Merawi Academy SMS project. It preserves the existing fees/payments/receipts, announcements, class timetable, notification bell, and password-change component.

## New portal features
- Assignments and projects: teachers publish class tasks; students/parents submit written responses; teachers can view submissions.
- Absence permission: students/parents submit date-range requests; teachers can approve or reject requests for their classes.
- Teacher messaging: students/parents can message a teacher; teachers can reply in Teacher → Student Services.
- Exam timetable and school calendar: families can view published class exam dates and school events.
- Transport: students/parents can view the assigned route, pickup point, vehicle and driver information.
- Online quizzes: teachers can publish a one-question practice quiz with answer options and a private answer key; students/parents can submit an attempt.
- Password change: the existing password-change control is now available to all signed-in roles, not only administrators.

## Required deployment step
Apply the new Supabase migration:

`supabase/migrations/20261215120000_student_parent_portal_services.sql`

Run it after the existing migrations (including `20261215090000_admin_full_features.sql`). The migration creates the portal tables and row-level security policies. Without this migration, the new screens will show empty data or access errors.

## Teacher workflow
1. Open Teacher → Student Services.
2. Select the teacher and class in the Teacher Portal controls.
3. Publish assignments and practice quizzes.
4. Review student submissions and absence requests, and reply to family messages.

Exam dates and school events continue to be managed through the existing Admin features. Transport assignments continue to be managed through the existing Admin transport screens.

## Notes
- Quiz creation currently creates one question per quiz. Additional questions can be added in a later enhancement.
- Assignment submissions currently accept written text responses. File attachment support is not included in this update.
- Existing Supabase credentials/configuration in `.env` are retained from the supplied project. Keep that file private and do not commit it to a public repository.

## Additional family portal features (v15.1)
Apply the next migration after the existing portal-services migration:

`supabase/migrations/20261215140000_family_portal_extras.sql`

This adds:
- Library loan tracking using the existing `library_loans` and `library_books` records, including due dates and return status.
- An on-screen digital student ID card using the student's existing record ID and class details.
- A subject/term progress chart using recorded marks.
- Student and parent feedback, complaint and suggestion requests, with an admin response/status workflow.
- Certificate and support-letter requests, reviewed by administrators in Admin → Student Service Requests.
- Transport boarding, arrival and not-boarded updates. Admins record updates in Admin → Transport Trip Updates; database triggers send notifications to the student's notification circle.
- Daily diary entries. Administrators publish entries in Admin → Student Diary; entries can be class-wide or for one student.

The Admin portal now includes management screens for diary entries, transport trip updates and student service requests. Only authenticated users can access these records, and row-level policies restrict family views to their own student or linked children. The digital ID shown in the portal is an on-screen convenience; follow the school's existing rules for official physical identification.


## Additional family features (v15 Plus update)

The Student/Parent portal now includes:
- **Health & allergies:** save allergies, relevant medical conditions, medication instructions, and emergency contact details. This information is restricted by database row-level security to the student, their linked parent/guardian, and administrators; teachers do not have direct access through these tables.
- **School clubs:** view active clubs and submit or withdraw an enrolment request. Club supervisors and meeting details are shown where configured. Pending and approved enrolments count toward a club's capacity.
- **Teacher appointments:** request a meeting with a teacher connected to the student's class, view appointment status, and see the confirmed date/time or teacher response. Teachers can confirm or decline requests from Teacher → Student Services.

### Admin setup
Apply the additional migration after the previous portal migrations:

`supabase/migrations/20261215150000_health_clubs_teacher_appointments.sql`

Then open **Admin → School Clubs** to publish clubs, assign a supervisor, set meeting details, and optionally set a capacity. Only active clubs appear in the family portal. Admins can also review **Admin → Student Health Records**. Health information is deliberately not exposed to teacher accounts.

### Teacher workflow
Open **Teacher → Student Services** to review incoming appointment requests. Confirming or declining a request updates the family portal and sends a notification to the student and linked parent.

### Privacy note
Collect only health details the school needs to support student safety. Do not use the portal as an emergency channel; contact the school directly for urgent health concerns.
