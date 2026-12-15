# Administrator dashboard – feature map

Admin → every item below is a button in the Admin tab (grouped). Apply `supabase/migrations/20261215090000_admin_full_features.sql` first.

| Your requirement (Amharic) | Where |
|---|---|
| ስታቲስቲክስና ቻርቶች | Analytics tab (existing) |
| ተማሪ መመዝገብ/ማስተካከል/መሰረዝ | Students tab |
| ውጤት ማስገባት/ማስተካከል፣ መገኘት | Grades, Attendance tabs |
| የውጤት ካርድ ማየት/ማተም/አስተያየት | Reports tab |
| መምህራንን መከታተል | Teacher tab |
| መግቢያ መለያ፣ Reset፣ የይለፍ ቃል | Admin → Create Login, User Accounts; header key icon |
| መምህራን፣ Departments፣ ክፍሎች፣ ትምህርቶች፣ ምደባ | Admin → People / Academics |
| የክፍል የጊዜ ሰሌዳ | Admin → Class Schedule |
| ክፍያ መመደብ፣ ማስረጃ ማረጋገጥ፣ ደረሰኝ | Admin → Fees, Payment Verification, Payments |
| ትራንስፖርት | Admin → Transport Routes, Student Transport |
| ደመወዝ | Admin → Staff, Payroll |
| ሚና መቀየር/መለያ ማጥፋት፣ ወላጅ ማገናኘት | Admin → User Accounts, Parent–Child Links |
| የትምህርት ቤት ቅንብር | Admin → School Settings |
| Audit Log እና ስህተቶች | Admin → Audit & Error Log |
| ማሳወቂያ፣ ቁሳቁስ፣ ማስታወቂያ | Notification bell; teachers post materials/announcements |
| **Backup / Export** | Admin → Backup & Export (full JSON + CSV per table) |
| **Bulk SMS** | Admin → Bulk SMS |
| **ወደ ቀጣይ ክፍል ማሳደግ** | Admin → Promotion |
| **ውጤት መቆለፍ** | Admin → Grade Locking (enforced by a database trigger) |
| **የኦንላይን ምዝገባ ጥያቄ** | Public home page → Apply for admission; Admin → Admission Requests |
| **የፈተና የጊዜ ሰሌዳ** | Admin → Exam Schedule |
| **ንብረት / ቤተ-መጻሕፍት** | Admin → Property / Inventory, Library Books, Library Loans |
| **ዲሲፕሊን** | Admin → Discipline & Conduct |
| **ካላንደር** | Admin → School Calendar |
| **ነፃ ትምህርት / ቅናሽ** | Admin → Scholarships & Discounts |
| **ተመራቂ/ተዛዋሪ ማህደር + መሸኛ** | Admin → Graduates & Transfers (print letter / certificate) |
| **የመምህር አፈጻጸም ግምገማ** | Admin → Teacher Evaluation |
| **መታወቂያ ካርድ** | Admin → ID Cards (print) |
| **የወላጅ አስተያየት/ቅሬታ** | Parent portal → Feedback & Complaints; Admin → Parent Feedback |
| **ተተኪ መምህር** | Admin → Substitute Teachers (the teacher sees it) |
| **የትምህርት ዕቅድ ማጽደቅ** | Teacher → Lesson Plans (submit); Admin → Lesson Plans (approve) |
| **የወጪና ገቢ ሪፖርት** | Admin → Finance Ledger + Income & Expense Report |
| **ባለብዙ ቅርንጫፍ** | Admin → Branches, Branch Overview |

## Things to know
- **Bulk SMS** queues every SMS in `sms_outbox` and also sends an in-app notification to recipients with a login. A web page cannot send real SMS by itself: use “Open in SMS app” per row, or connect an SMS provider (an Edge Function that reads `sms_outbox where status='queued'`, sends it, and sets `status='sent'`).
- **Grade locking** blocks everybody, including the admin, until the lock is switched off.
- **Online applications** are public (anonymous INSERT only, status forced to `pending`). If you get spam, add a CAPTCHA or remove the `admission_requests_apply` policy.
- **Promotion**: promote the highest grade first. Students without marks are skipped. Grade 8 graduates and is archived.
- Security: every new table is admin-only by RLS; teachers/parents/students get only the narrow policies in the migration. Every change is in the audit log.
