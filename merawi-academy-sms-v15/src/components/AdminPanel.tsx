import { useCallback, useEffect, useState } from 'react';
import AuditLog from '@/components/AuditLog';
import { friendlyError, reportError } from '@/lib/errors';
import AccessManager from '@/components/AccessManager';
import PaymentVerification from '@/components/PaymentVerification';
import GradeLocking from '@/components/GradeLocking';
import Promotion from '@/components/Promotion';
import AdmissionRequests from '@/components/AdmissionRequests';
import BulkSms from '@/components/BulkSms';
import BackupExport from '@/components/BackupExport';
import FinanceReport from '@/components/FinanceReport';
import BranchOverview from '@/components/BranchOverview';
import IdCards from '@/components/IdCards';
import ArchiveManager from '@/components/ArchiveManager';
import FeedbackInbox from '@/components/FeedbackInbox';
import LessonPlans from '@/components/LessonPlans';
import Manager, { type Field } from '@/components/Manager';
import { getSettings, listRows, removeRow, saveRow, saveSettings, type Row, type TableName } from '@/lib/admin';
import { ETH_MONTHS, GRADES, SECTIONS, TERMS, ethMonthLabel, ethMonthOptions } from '@/lib/constants';
import { ethDate, toEthiopian } from '@/lib/ethDate';

type Custom = 'logins' | 'settings' | 'verification' | 'audit' | 'promotion' | 'locking' | 'admissions' | 'bulk' | 'backup' | 'finance' | 'branch_overview' | 'idcards' | 'archive' | 'feedback_inbox' | 'lesson_review';
type Sub = TableName | Custom;
const GROUPS: { title: string; items: { id: Sub; label: string }[] }[] = [
  { title: 'People & accounts', items: [
    { id: 'logins', label: 'Create Login' }, { id: 'app_users', label: 'User Accounts' }, { id: 'parent_students', label: 'Parent–Child Links' },
    { id: 'teachers', label: 'Teachers' }, { id: 'staff_members', label: 'Staff' }, { id: 'admissions', label: 'Admission Requests' },
    { id: 'idcards', label: 'ID Cards' }, { id: 'archive', label: 'Graduates & Transfers' } ] },
  { title: 'Academics', items: [
    { id: 'departments', label: 'Departments' }, { id: 'classes', label: 'Classes' }, { id: 'courses', label: 'Courses' }, { id: 'class_assignments', label: 'Assignments' },
    { id: 'class_schedule', label: 'Class Schedule' }, { id: 'exam_schedule', label: 'Exam Schedule' }, { id: 'school_events', label: 'School Calendar' },
    { id: 'substitutions', label: 'Substitute Teachers' }, { id: 'lesson_review', label: 'Lesson Plans' }, { id: 'locking', label: 'Grade Locking' },
    { id: 'promotion', label: 'Promotion' }, { id: 'class_syllabus_progress', label: 'Syllabus Coverage' }, { id: 'class_seating_assignments', label: 'Seating Charts' }, { id: 'class_participation_scores', label: 'Participation Scores' }, { id: 'discipline_records', label: 'Discipline & Conduct' }, { id: 'teacher_evaluations', label: 'Teacher Evaluation' } ] },
  { title: 'Finance', items: [
    { id: 'fees', label: 'Fees' }, { id: 'verification', label: 'Payment Verification' }, { id: 'payments', label: 'Payments' }, { id: 'scholarships', label: 'Scholarships & Discounts' },
    { id: 'payroll', label: 'Payroll' }, { id: 'ledger_entries', label: 'Finance Ledger' }, { id: 'finance', label: 'Income & Expense Report' } ] },
  { title: 'Student & family services', items: [
    { id: 'student_assignments', label: 'Homework & Projects' }, { id: 'assignment_submissions', label: 'Student Submissions' }, { id: 'absence_requests', label: 'Absence Requests' }, { id: 'teacher_messages', label: 'Teacher Messages' }, { id: 'quizzes', label: 'Online Quizzes' }, { id: 'quiz_questions', label: 'Quiz Questions' }, { id: 'quiz_attempts', label: 'Quiz Attempts' } ] },
  { title: 'School operations', items: [
    { id: 'transport_routes', label: 'Transport Routes' }, { id: 'student_transport', label: 'Student Transport' }, { id: 'inventory_items', label: 'Property / Inventory' },
    { id: 'library_books', label: 'Library Books' }, { id: 'library_loans', label: 'Library Loans' }, { id: 'student_diary_entries', label: 'Student Diary' }, { id: 'transport_trip_updates', label: 'Transport Trip Updates' }, { id: 'student_service_requests', label: 'Student Service Requests' }, { id: 'school_clubs', label: 'School Clubs' }, { id: 'student_health_profiles', label: 'Student Health Records' }, { id: 'teacher_leave_requests', label: 'Teacher Leave Requests' }, { id: 'teacher_resource_requests', label: 'Teacher Resource Requests' }, { id: 'teacher_library_requests', label: 'Teacher Library Requests' }, { id: 'teacher_colleague_messages', label: 'Teacher Messages' }, { id: 'grade_lock_requests', label: 'Grade Lock Requests' }, { id: 'teacher_attendance', label: 'Teacher Attendance' }, { id: 'bulk', label: 'Bulk SMS' }, { id: 'feedback_inbox', label: 'Parent Feedback' } ] },
  { title: 'System', items: [
    { id: 'branches', label: 'Branches' }, { id: 'branch_overview', label: 'Branch Overview' }, { id: 'settings', label: 'School Settings' },
    { id: 'backup', label: 'Backup & Export' }, { id: 'audit', label: 'Audit & Error Log' } ] },
];
const SUBS = GROUPS.flatMap((g) => g.items);

const opts = (rows: Row[], label: (r: Row) => string) => rows.map((r) => ({ value: String(r.id), label: label(r) }));
const className = (c?: Row) => (c ? `Grade ${c.grade}${c.section}` : '—');

export default function AdminPanel({ currentUserId, onDataChanged }: { currentUserId: string; onDataChanged: () => void }) {
  const [sub, setSub] = useState<Sub>('logins');
  const [data, setData] = useState<Record<string, Row[]>>({});
  const [settings, setSettings] = useState<Row>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    try {
      const names: TableName[] = ['departments', 'teachers', 'classes', 'courses', 'class_assignments', 'app_users', 'students', 'fees', 'payments', 'transport_routes', 'student_transport', 'staff_members', 'payroll', 'class_schedule', 'parent_students',
        'branches', 'exam_schedule', 'inventory_items', 'library_books', 'library_loans', 'discipline_records', 'school_events', 'scholarships', 'teacher_evaluations', 'substitutions', 'ledger_entries', 'student_assignments', 'assignment_submissions', 'absence_requests', 'teacher_messages', 'quizzes', 'quiz_questions', 'quiz_attempts', 'student_diary_entries', 'student_service_requests', 'transport_trip_updates', 'school_clubs', 'student_health_profiles', 'teacher_leave_requests', 'teacher_resource_requests', 'class_syllabus_progress', 'class_seating_assignments', 'class_participation_scores', 'grade_lock_requests', 'teacher_colleague_messages', 'teacher_attendance', 'teacher_library_requests'];
      const res = await Promise.allSettled(names.map(listRows));
      setData(Object.fromEntries(names.map((n, i) => [n, res[i].status === 'fulfilled' ? (res[i] as PromiseFulfilledResult<Row[]>).value : []])));
      const failed = names.filter((_, i) => res[i].status === 'rejected');
      if (failed.length > 0) { setError(failed.length === names.length ? 'Could not load admin data. Make sure the latest database migration has been applied.' : `Some tables are missing (${failed.join(', ')}). Apply the latest migrations, including 20261215150000_health_clubs_teacher_appointments.sql and 20261215160000_teacher_workbench.sql.`); return; }
      setSettings(await getSettings());
      setError(null);
    } catch (e) {
      reportError(e, 'AdminPanel.load');
      setError(friendlyError(e, 'Could not load admin data. Make sure the latest database migration has been applied.'));
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const d = (t: string) => data[t] ?? [];
  const find = (t: string, id: unknown) => d(t).find((r) => r.id === id);
  const status = [{ value: 'active', label: 'Active' }, { value: 'on_leave', label: 'On leave' }, { value: 'resigned', label: 'Resigned' }];
  const teacherOpts = opts(d('teachers'), (r) => String(r.full_name));
  const deptOpts = opts(d('departments'), (r) => String(r.name));
  const parentOpts = opts(d('app_users').filter((u) => u.role === 'parent'), (r) => `${r.full_name} (${r.email})`);
  const studentOpts = opts(d('students'), (r) => `${r.full_name} (Grade ${r.grade}${r.section})`);
  const classOpts = opts(d('classes'), (r) => className(r));
  const courseOpts = opts(d('courses'), (r) => String(r.name));
  const routeOpts = opts(d('transport_routes'), (r) => String(r.name));
  const staffOpts = opts(d('staff_members'), (r) => String(r.full_name));
  const money = (v: unknown) => (v == null ? '—' : Number(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const studentName = (v: unknown) => String(find('students', v)?.full_name ?? '—');
  const feeLookup = (v: unknown) => { const f = find('fees', v); return f ? String(f.title) : '—'; };
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((x) => ({ value: x, label: x }));
  const net = (r: Record<string, unknown>) => money(Number(r.base_salary ?? 0) + Number(r.allowances ?? 0) - Number(r.deductions ?? 0));
  const balances = d('students').map((s) => {
    const billed = d('fees').filter((f) => f.student_id === s.id).reduce((a, f) => a + Number(f.amount), 0);
    const paid = d('payments').filter((p) => p.student_id === s.id).reduce((a, p) => a + Number(p.amount), 0);
    return { s, billed, paid, bal: billed - paid };
  }).filter((b) => b.billed > 0 || b.paid > 0);

  const configs: Record<TableName, { fields: Field[]; lookup?: Record<string, (v: unknown) => string> }> = {
    departments: { fields: [{ key: 'name', label: 'Name', required: true }, { key: 'description', label: 'Description' }] },
    teachers: {
      fields: [
        { key: 'full_name', label: 'Full name', required: true },
        { key: 'gender', label: 'Gender', type: 'select', options: [{ value: 'M', label: 'Male' }, { value: 'F', label: 'Female' }] },
        { key: 'email', label: 'Email', type: 'email' },
        { key: 'phone', label: 'Phone' },
        { key: 'department_id', label: 'Department', type: 'select', options: deptOpts },
        { key: 'status', label: 'Status', type: 'select', options: status, required: true },
        { key: 'branch_id', label: 'Branch', type: 'select', options: opts(d('branches'), (r) => String(r.name)) },
      ],
      lookup: { branch_id: (v) => String(find('branches', v)?.name ?? '—'), department_id: (v) => String(find('departments', v)?.name ?? '—') },
    },
    classes: {
      fields: [
        { key: 'grade', label: 'Grade', type: 'select', options: GRADES.map((g) => ({ value: String(g), label: `Grade ${g}` })), required: true },
        { key: 'section', label: 'Section', type: 'select', options: SECTIONS.map((s) => ({ value: s, label: s })), required: true },
        { key: 'homeroom_teacher_id', label: 'Homeroom teacher', type: 'select', options: teacherOpts },
      ],
      lookup: { homeroom_teacher_id: (v) => String(find('teachers', v)?.full_name ?? '—') },
    },
    courses: {
      fields: [
        { key: 'name', label: 'Course / subject', required: true },
        { key: 'code', label: 'Code' },
        { key: 'department_id', label: 'Department', type: 'select', options: deptOpts },
      ],
      lookup: { department_id: (v) => String(find('departments', v)?.name ?? '—') },
    },
    class_assignments: {
      fields: [
        { key: 'teacher_id', label: 'Teacher', type: 'select', options: teacherOpts, required: true },
        { key: 'class_id', label: 'Class', type: 'select', options: opts(d('classes'), (r) => className(r)), required: true },
        { key: 'course_id', label: 'Course', type: 'select', options: opts(d('courses'), (r) => String(r.name)), required: true },
      ],
      lookup: {
        teacher_id: (v) => String(find('teachers', v)?.full_name ?? '—'),
        class_id: (v) => className(find('classes', v)),
        course_id: (v) => String(find('courses', v)?.name ?? '—'),
      },
    },
    app_users: {
      fields: [
        { key: 'full_name', label: 'Full name', required: true },
        { key: 'email', label: 'Email', type: 'email', required: true },
        { key: 'role', label: 'Role', type: 'select', required: true, lockedWhen: (row) => row?.id === currentUserId, hint: 'Admin: everything · Teacher: own classes · Student: own data · Parent: own children', options: [{ value: 'admin', label: 'Admin' }, { value: 'teacher', label: 'Teacher' }, { value: 'student', label: 'Student' }, { value: 'parent', label: 'Parent' }, { value: 'staff', label: 'Staff (read-only, legacy)' }] },
        { key: 'teacher_id', label: 'Linked teacher', type: 'select', options: teacherOpts, required: true, showIf: (v) => v.role === 'teacher' },
        { key: 'student_id', label: 'Linked student', type: 'select', options: studentOpts, required: true, showIf: (v) => v.role === 'student' },
        { key: 'active', label: 'Active (can sign in)', type: 'checkbox', lockedWhen: (row) => row?.id === currentUserId },
      ],
      lookup: { active: (v) => (v ? 'Yes' : 'No'), teacher_id: (v) => String(find('teachers', v)?.full_name ?? '—'), student_id: studentName },
    },
    parent_students: {
      fields: [
        { key: 'parent_id', label: 'Parent (user with Parent role)', type: 'select', options: parentOpts, required: true },
        { key: 'student_id', label: 'Child (student)', type: 'select', options: studentOpts, required: true },
        { key: 'relationship', label: 'Relationship (e.g. Mother, Father, Guardian)' },
      ],
      lookup: { parent_id: (v) => String(find('app_users', v)?.full_name ?? '—'), student_id: studentName },
    },
    students: { fields: [] },
    fees: {
      fields: [
        { key: 'student_id', label: 'Student', type: 'select', options: studentOpts, required: true },
        { key: 'title', label: 'Fee (e.g. Tuition)', required: true },
        { key: 'term', label: 'Term' },
        { key: 'amount', label: 'Amount', type: 'number', required: true },
        { key: 'due_date', label: 'Due date', type: 'date' },
      ],
      lookup: { student_id: studentName, amount: money },
    },
    payments: {
      fields: [
        { key: 'student_id', label: 'Student', type: 'select', options: studentOpts, required: true },
        { key: 'fee_id', label: 'For fee', type: 'select', options: opts(d('fees'), (r) => `${studentName(r.student_id)} — ${r.title}`) },
        { key: 'amount', label: 'Amount', type: 'number', required: true },
        { key: 'method', label: 'Method', type: 'select', required: true, options: ['cash', 'bank', 'mobile'].map((x) => ({ value: x, label: x })) },
        { key: 'paid_for_month', label: 'Month paid for', type: 'select', options: ETH_MONTHS.map((m) => ({ value: m, label: m })) },
        { key: 'academic_year', label: 'Academic year (e.g. 2019)' },
        { key: 'paid_at', label: 'Date paid', type: 'date', required: true },
        { key: 'receipt_no', label: 'Receipt no. (auto if empty)' },
        { key: 'branch_id', label: 'Branch', type: 'select', options: opts(d('branches'), (r) => String(r.name)) },
      ],
      lookup: { student_id: studentName, fee_id: feeLookup, amount: money, branch_id: (v) => String(find('branches', v)?.name ?? '—') },
    },
    transport_routes: {
      fields: [
        { key: 'name', label: 'Route name', required: true },
        { key: 'vehicle', label: 'Vehicle / plate' },
        { key: 'driver_name', label: 'Driver' },
        { key: 'driver_phone', label: 'Driver phone' },
        { key: 'monthly_fare', label: 'Monthly fare', type: 'number' },
      ],
      lookup: { monthly_fare: money },
    },
    student_transport: {
      fields: [
        { key: 'student_id', label: 'Student', type: 'select', options: studentOpts, required: true },
        { key: 'route_id', label: 'Route', type: 'select', options: routeOpts, required: true },
        { key: 'pickup_point', label: 'Pickup point' },
      ],
      lookup: { student_id: studentName, route_id: (v) => String(find('transport_routes', v)?.name ?? '—') },
    },
    staff_members: {
      fields: [
        { key: 'full_name', label: 'Full name', required: true },
        { key: 'position', label: 'Position' },
        { key: 'phone', label: 'Phone' },
        { key: 'base_salary', label: 'Base salary', type: 'number' },
        { key: 'teacher_id', label: 'Linked teacher (so the teacher can see their own payslips)', type: 'select', options: teacherOpts },
        { key: 'branch_id', label: 'Branch', type: 'select', options: opts(d('branches'), (r) => String(r.name)) },
        { key: 'status', label: 'Status', type: 'select', options: status, required: true },
      ],
      lookup: { base_salary: money, branch_id: (v) => String(find('branches', v)?.name ?? '—'), teacher_id: (v) => String(find('teachers', v)?.full_name ?? '—') },
    },
    payroll: {
      fields: [
        { key: 'staff_id', label: 'Staff', type: 'select', options: staffOpts, required: true },
        { key: 'month', label: 'Month (Ethiopian calendar)', type: 'select', options: ethMonthOptions(toEthiopian(new Date().getFullYear(), new Date().getMonth() + 1, new Date().getDate()).year), required: true },
        { key: 'base_salary', label: 'Base salary', type: 'number', required: true },
        { key: 'allowances', label: 'Allowances', type: 'number' },
        { key: 'deductions', label: 'Deductions', type: 'number' },
        { key: 'net', label: 'Net pay', computed: net },
        { key: 'paid', label: 'Paid', type: 'checkbox' },
      ],
      lookup: { staff_id: (v) => String(find('staff_members', v)?.full_name ?? '—'), month: ethMonthLabel, base_salary: money, allowances: money, deductions: money, paid: (v) => (v ? 'Yes' : 'No') },
    },
    class_schedule: {
      fields: [
        { key: 'class_id', label: 'Class', type: 'select', options: classOpts, required: true },
        { key: 'day', label: 'Day', type: 'select', options: DAYS, required: true },
        { key: 'period', label: 'Period #', type: 'number', required: true },
        { key: 'start_time', label: 'Start (e.g. 08:00)' },
        { key: 'end_time', label: 'End (e.g. 08:45)' },
        { key: 'course_id', label: 'Subject', type: 'select', options: courseOpts },
        { key: 'teacher_id', label: 'Teacher', type: 'select', options: teacherOpts },
      ],
      lookup: { class_id: (v) => className(find('classes', v)), course_id: (v) => String(find('courses', v)?.name ?? '—'), teacher_id: (v) => String(find('teachers', v)?.full_name ?? '—') },
    },
    branches: { fields: [{ key: 'name', label: 'Branch name', required: true }, { key: 'address', label: 'Address' }, { key: 'phone', label: 'Phone' }, { key: 'active', label: 'Active', type: 'checkbox' }], lookup: { active: (v) => (v ? 'Yes' : 'No') } },
    exam_schedule: {
      fields: [
        { key: 'academic_year', label: 'Academic year' }, { key: 'term', label: 'Term', type: 'select', options: TERMS.map((t) => ({ value: t, label: t })) },
        { key: 'class_id', label: 'Class', type: 'select', options: classOpts, required: true }, { key: 'course_id', label: 'Subject', type: 'select', options: courseOpts },
        { key: 'exam_date', label: 'Exam date', type: 'date', required: true }, { key: 'start_time', label: 'Start (e.g. 08:00)' }, { key: 'end_time', label: 'End' }, { key: 'room', label: 'Room' },
        { key: 'invigilator_id', label: 'Invigilator', type: 'select', options: teacherOpts },
      ],
      lookup: { class_id: (v) => className(find('classes', v)), course_id: (v) => String(find('courses', v)?.name ?? '—'), invigilator_id: (v) => String(find('teachers', v)?.full_name ?? '—'), exam_date: (v) => ethDate(v) },
    },
    inventory_items: { fields: [{ key: 'name', label: 'Item', required: true }, { key: 'category', label: 'Category (furniture, lab, sports…)' }, { key: 'quantity', label: 'Quantity', type: 'number', required: true }, { key: 'condition', label: 'Condition', type: 'select', options: ['new', 'good', 'fair', 'poor', 'broken'].map((x) => ({ value: x, label: x })) }, { key: 'location', label: 'Location' }, { key: 'note', label: 'Note' }] },
    library_books: { fields: [{ key: 'title', label: 'Title', required: true }, { key: 'author', label: 'Author' }, { key: 'isbn', label: 'ISBN' }, { key: 'shelf', label: 'Shelf' }, { key: 'copies', label: 'Copies', type: 'number', required: true }] },
    library_loans: {
      fields: [
        { key: 'book_id', label: 'Book', type: 'select', options: opts(d('library_books'), (r) => String(r.title)), required: true },
        { key: 'student_id', label: 'Borrower (student)', type: 'select', options: studentOpts, required: true },
        { key: 'borrowed_at', label: 'Borrowed on', type: 'date', required: true }, { key: 'due_date', label: 'Due date', type: 'date' }, { key: 'returned_at', label: 'Returned on (empty = still out)', type: 'date' },
      ],
      lookup: { book_id: (v) => String(find('library_books', v)?.title ?? '—'), student_id: studentName },
    },
    student_assignments: { fields: [{ key: 'class_id', label: 'Class', type: 'select', options: classOpts, required: true }, { key: 'title', label: 'Title', required: true }, { key: 'description', label: 'Instructions' }, { key: 'due_date', label: 'Due date', type: 'date' }] },
    assignment_submissions: { fields: [{ key: 'assignment_id', label: 'Assignment', required: true }, { key: 'student_id', label: 'Student', type: 'select', options: studentOpts, required: true }, { key: 'response_text', label: 'Submission', required: true }, { key: 'grade', label: 'Grade', type: 'number' }, { key: 'teacher_feedback', label: 'Teacher feedback' }] },
    absence_requests: { fields: [{ key: 'student_id', label: 'Student', type: 'select', options: studentOpts, required: true }, { key: 'from_date', label: 'From', type: 'date', required: true }, { key: 'to_date', label: 'To', type: 'date', required: true }, { key: 'reason', label: 'Reason', required: true }, { key: 'status', label: 'Status', type: 'select', options: ['pending','approved','rejected'].map((x) => ({ value: x, label: x })) }] },
    teacher_messages: { fields: [{ key: 'student_id', label: 'Student', type: 'select', options: studentOpts, required: true }, { key: 'teacher_id', label: 'Teacher', type: 'select', options: teacherOpts, required: true }, { key: 'body', label: 'Message', required: true }] },
    quizzes: { fields: [{ key: 'class_id', label: 'Class', type: 'select', options: classOpts, required: true }, { key: 'title', label: 'Quiz title', required: true }, { key: 'description', label: 'Description' }, { key: 'active', label: 'Active', type: 'checkbox' }] },
    quiz_questions: { fields: [{ key: 'quiz_id', label: 'Quiz ID', required: true }, { key: 'question', label: 'Question', required: true }, { key: 'options', label: 'Options JSON' }, { key: 'position', label: 'Position', type: 'number' }] },
    quiz_attempts: { fields: [{ key: 'quiz_id', label: 'Quiz ID', required: true }, { key: 'student_id', label: 'Student', type: 'select', options: studentOpts, required: true }, { key: 'answers', label: 'Answers JSON', required: true }] },
    quiz_answer_keys: { fields: [{ key: 'question_id', label: 'Question ID', required: true }, { key: 'correct_answer', label: 'Correct answer', required: true }] },
    student_diary_entries: { fields: [
      { key: 'class_id', label: 'Class', type: 'select', options: classOpts, required: true }, { key: 'student_id', label: 'Specific student (optional)', type: 'select', options: studentOpts },
      { key: 'entry_date', label: 'Date', type: 'date', required: true }, { key: 'title', label: 'Title', required: true }, { key: 'content', label: 'Daily notes', required: true }, { key: 'homework', label: 'Homework' }
    ], lookup: { class_id: (v) => className(find('classes', v)), student_id: studentName } },
    transport_trip_updates: { fields: [
      { key: 'student_id', label: 'Student', type: 'select', options: studentOpts, required: true }, { key: 'event_type', label: 'Event', type: 'select', required: true, options: ['boarded','arrived','not_boarded'].map((x) => ({ value: x, label: x })) },
      { key: 'event_time', label: 'Event time (ISO date/time)', required: true }, { key: 'location', label: 'Location' }, { key: 'note', label: 'Note' }
    ], lookup: { student_id: studentName } },
    student_service_requests: { fields: [
      { key: 'student_id', label: 'Student', type: 'select', options: studentOpts, required: true }, { key: 'kind', label: 'Request type', type: 'select', required: true, options: ['feedback','complaint','suggestion','certificate','support_letter'].map((x) => ({ value: x, label: x })) },
      { key: 'subject', label: 'Subject', required: true }, { key: 'message', label: 'Message / purpose', required: true }, { key: 'status', label: 'Status', type: 'select', options: ['new','in_progress','approved','rejected','resolved'].map((x) => ({ value: x, label: x })) }, { key: 'admin_response', label: 'School response' }
    ], lookup: { student_id: studentName } },
    teacher_leave_requests: { fields: [
      { key: 'teacher_id', label: 'Teacher', type: 'select', options: teacherOpts, required: true }, { key: 'from_date', label: 'From', type: 'date', required: true }, { key: 'to_date', label: 'To', type: 'date', required: true }, { key: 'reason', label: 'Reason', required: true }, { key: 'needs_substitute', label: 'Substitute needed', type: 'checkbox' }, { key: 'substitute_notes', label: 'Substitute notes' }, { key: 'status', label: 'Status', type: 'select', options: ['pending','approved','rejected'].map((x) => ({ value: x, label: x })) }, { key: 'admin_response', label: 'Admin response' }
    ], lookup: { teacher_id: (v) => String(find('teachers', v)?.full_name ?? '—') } },
    teacher_resource_requests: { fields: [
      { key: 'teacher_id', label: 'Teacher', type: 'select', options: teacherOpts, required: true }, { key: 'class_id', label: 'Class', type: 'select', options: classOpts, required: true }, { key: 'item_name', label: 'Resource', required: true }, { key: 'quantity', label: 'Quantity', type: 'number' }, { key: 'purpose', label: 'Purpose', required: true }, { key: 'status', label: 'Status', type: 'select', options: ['pending','approved','rejected','fulfilled'].map((x) => ({ value: x, label: x })) }, { key: 'admin_response', label: 'Admin response' }
    ], lookup: { teacher_id: (v) => String(find('teachers', v)?.full_name ?? '—'), class_id: (v) => className(find('classes', v)) } },
    class_syllabus_progress: { fields: [ { key: 'teacher_id', label: 'Teacher', type: 'select', options: teacherOpts }, { key: 'class_id', label: 'Class', type: 'select', options: classOpts }, { key: 'course_name', label: 'Course' }, { key: 'unit_title', label: 'Unit' }, { key: 'coverage_percent', label: 'Coverage %', type: 'number' }, { key: 'notes', label: 'Notes' } ] },
    class_seating_assignments: { fields: [ { key: 'class_id', label: 'Class', type: 'select', options: classOpts }, { key: 'student_id', label: 'Student', type: 'select', options: studentOpts }, { key: 'seat_label', label: 'Seat' } ], lookup: { student_id: studentName, class_id: (v) => className(find('classes', v)) } },
    class_participation_scores: { fields: [ { key: 'class_id', label: 'Class', type: 'select', options: classOpts }, { key: 'student_id', label: 'Student', type: 'select', options: studentOpts }, { key: 'teacher_id', label: 'Teacher', type: 'select', options: teacherOpts }, { key: 'score', label: 'Points', type: 'number' }, { key: 'reason', label: 'Reason' }, { key: 'score_date', label: 'Date', type: 'date' } ], lookup: { student_id: studentName, teacher_id: (v) => String(find('teachers', v)?.full_name ?? '—') } },
    grade_lock_requests: { fields: [ { key: 'class_id', label: 'Class', type: 'select', options: classOpts }, { key: 'teacher_id', label: 'Teacher', type: 'select', options: teacherOpts }, { key: 'term', label: 'Term' }, { key: 'reason', label: 'Reason' }, { key: 'status', label: 'Status', type: 'select', options: ['pending','approved','rejected','unlocked'].map((x) => ({ value: x, label: x })) }, { key: 'admin_response', label: 'Admin response' } ], lookup: { class_id: (v) => className(find('classes', v)), teacher_id: (v) => String(find('teachers', v)?.full_name ?? '—') } },
    teacher_attendance: { fields: [ { key: 'teacher_id', label: 'Teacher', type: 'select', options: teacherOpts }, { key: 'work_date', label: 'Work date', type: 'date' }, { key: 'check_in', label: 'Check-in (ISO date/time)' }, { key: 'check_out', label: 'Check-out (ISO date/time)' }, { key: 'status', label: 'Status', type: 'select', options: ['present','late','absent','on_leave'].map((x) => ({ value: x, label: x })) }, { key: 'note', label: 'Note' } ], lookup: { teacher_id: (v) => String(find('teachers', v)?.full_name ?? '—') } },
    teacher_library_requests: { fields: [ { key: 'teacher_id', label: 'Teacher', type: 'select', options: teacherOpts }, { key: 'book_id', label: 'Book', type: 'select', options: opts(d('library_books'), (r) => String(r.title)) }, { key: 'request_note', label: 'Note' }, { key: 'status', label: 'Status', type: 'select', options: ['pending','approved','rejected','issued','returned'].map((x) => ({ value: x, label: x })) }, { key: 'due_date', label: 'Due date', type: 'date' } ], lookup: { teacher_id: (v) => String(find('teachers', v)?.full_name ?? '—'), book_id: (v) => String(find('library_books', v)?.title ?? '—') } },
    teacher_colleague_messages: { fields: [ { key: 'sender_teacher_id', label: 'Sender', type: 'select', options: teacherOpts }, { key: 'receiver_teacher_id', label: 'Receiver', type: 'select', options: teacherOpts }, { key: 'subject', label: 'Subject' }, { key: 'body', label: 'Message' } ] },
    student_health_profiles: { fields: [
      { key: 'student_id', label: 'Student', type: 'select', options: studentOpts, required: true },
      { key: 'allergies', label: 'Allergies' },
      { key: 'medical_conditions', label: 'Medical conditions' },
      { key: 'medications', label: 'Medications / instructions' },
      { key: 'emergency_contact_name', label: 'Emergency contact name' },
      { key: 'emergency_contact_phone', label: 'Emergency contact phone' },
      { key: 'additional_notes', label: 'Additional notes' }
    ], lookup: { student_id: studentName } },
    school_clubs: { fields: [
      { key: 'name', label: 'Club name', required: true },
      { key: 'description', label: 'Description' },
      { key: 'teacher_id', label: 'Club supervisor', type: 'select', options: teacherOpts },
      { key: 'meeting_day', label: 'Meeting day' },
      { key: 'meeting_time', label: 'Meeting time' },
      { key: 'location', label: 'Meeting location' },
      { key: 'capacity', label: 'Capacity', type: 'number' },
      { key: 'active', label: 'Registration open', type: 'checkbox' }
    ], lookup: { teacher_id: (v) => String(find('teachers', v)?.full_name ?? '—') } },
    discipline_records: {
      fields: [
        { key: 'student_id', label: 'Student', type: 'select', options: studentOpts, required: true }, { key: 'incident_date', label: 'Date', type: 'date', required: true },
        { key: 'kind', label: 'Type', type: 'select', required: true, options: ['incident', 'warning', 'suspension', 'commendation'].map((x) => ({ value: x, label: x })) },
        { key: 'description', label: 'What happened', required: true }, { key: 'action_taken', label: 'Action taken' }, { key: 'reported_by', label: 'Reported by', type: 'select', options: teacherOpts },
      ],
      lookup: { student_id: studentName, reported_by: (v) => String(find('teachers', v)?.full_name ?? '—') },
    },
    school_events: {
      fields: [
        { key: 'title', label: 'Event', required: true }, { key: 'kind', label: 'Type', type: 'select', required: true, options: ['event', 'holiday', 'exam', 'meeting', 'deadline'].map((x) => ({ value: x, label: x })) },
        { key: 'event_date', label: 'Date', type: 'date', required: true }, { key: 'end_date', label: 'Until (optional)', type: 'date' }, { key: 'description', label: 'Details' },
      ],
      lookup: { event_date: (v) => ethDate(v), end_date: (v) => (v ? ethDate(v) : '—') },
    },
    scholarships: {
      fields: [
        { key: 'student_id', label: 'Student', type: 'select', options: studentOpts, required: true },
        { key: 'kind', label: 'Type', type: 'select', required: true, options: [{ value: 'scholarship', label: 'Scholarship (free education)' }, { value: 'discount', label: 'Fee discount' }] },
        { key: 'percent', label: 'Percent off (0–100)', type: 'number' }, { key: 'amount', label: 'Or fixed amount off', type: 'number' },
        { key: 'reason', label: 'Reason' }, { key: 'academic_year', label: 'Academic year' }, { key: 'active', label: 'Active', type: 'checkbox' },
      ],
      lookup: { student_id: studentName, amount: money, percent: (v) => (v == null ? '—' : `${v}%`), active: (v) => (v ? 'Yes' : 'No') },
    },
    teacher_evaluations: {
      fields: [
        { key: 'teacher_id', label: 'Teacher', type: 'select', options: teacherOpts, required: true }, { key: 'academic_year', label: 'Academic year', required: true },
        { key: 'term', label: 'Term', type: 'select', required: true, options: TERMS.map((t) => ({ value: t, label: t })) },
        { key: 'teaching', label: 'Teaching quality (0–100)', type: 'number' }, { key: 'punctuality', label: 'Punctuality (0–100)', type: 'number' },
        { key: 'results', label: 'Student results (0–100)', type: 'number' }, { key: 'conduct', label: 'Conduct (0–100)', type: 'number' },
        { key: 'overall', label: 'Overall', computed: (r) => { const v = [r.teaching, r.punctuality, r.results, r.conduct].filter((x) => x != null).map(Number); return v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) : '—'; } },
        { key: 'comments', label: 'Comments' },
      ],
      lookup: { teacher_id: (v) => String(find('teachers', v)?.full_name ?? '—') },
    },
    substitutions: {
      fields: [
        { key: 'sub_date', label: 'Date', type: 'date', required: true }, { key: 'period', label: 'Period #', type: 'number' },
        { key: 'class_id', label: 'Class', type: 'select', options: classOpts }, { key: 'course_id', label: 'Subject', type: 'select', options: courseOpts },
        { key: 'absent_teacher_id', label: 'Absent teacher', type: 'select', options: teacherOpts }, { key: 'substitute_teacher_id', label: 'Substitute teacher', type: 'select', options: teacherOpts, required: true },
        { key: 'reason', label: 'Reason' },
      ],
      lookup: { class_id: (v) => className(find('classes', v)), course_id: (v) => String(find('courses', v)?.name ?? '—'), absent_teacher_id: (v) => String(find('teachers', v)?.full_name ?? '—'), substitute_teacher_id: (v) => String(find('teachers', v)?.full_name ?? '—'), sub_date: (v) => ethDate(v) },
    },
    ledger_entries: {
      fields: [
        { key: 'kind', label: 'Type', type: 'select', required: true, options: [{ value: 'income', label: 'Income' }, { value: 'expense', label: 'Expense' }] },
        { key: 'category', label: 'Category (e.g. Donation, Utilities, Repairs)', required: true }, { key: 'amount', label: 'Amount', type: 'number', required: true },
        { key: 'entry_date', label: 'Date', type: 'date', required: true }, { key: 'description', label: 'Description' }, { key: 'branch_id', label: 'Branch', type: 'select', options: opts(d('branches'), (r) => String(r.name)) },
      ],
      lookup: { amount: money, branch_id: (v) => String(find('branches', v)?.name ?? '—') },
    },
  };

  async function submitSettings(e: React.FormEvent) {
    e.preventDefault();
    try {
      await saveSettings(settings);
      onDataChanged();
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      setError(friendlyError(e, 'Could not save settings.'));
    }
  }

  const sField = (key: string, label: string) => (
    <label key={key} className="block text-sm font-medium text-slate-700">
      <span className="block mb-1">{label}</span>
      <input
        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
        value={String(settings[key] ?? '')}
        onChange={(e) => setSettings({ ...settings, [key]: e.target.value })}
      />
    </label>
  );

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {GROUPS.map((g) => (
          <div key={g.title} className="flex flex-wrap items-center gap-2">
            <span className="w-full sm:w-36 shrink-0 text-[11px] font-bold uppercase tracking-wide text-slate-400">{g.title}</span>
            {g.items.map((s) => (
              <button key={s.id} onClick={() => setSub(s.id)} className={`px-3 py-1.5 rounded-lg text-sm font-semibold ${sub === s.id ? 'bg-teal-600 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'}`}>
                {s.label}
              </button>
            ))}
          </div>
        ))}
      </div>
      {error && <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl px-5 py-4 text-sm">{error}</div>}
      {sub === 'audit' ? (
        <AuditLog />
      ) : sub === 'promotion' ? (
        <Promotion onDone={() => { load(); onDataChanged(); }} />
      ) : sub === 'locking' ? (
        <GradeLocking />
      ) : sub === 'admissions' ? (
        <AdmissionRequests onDone={() => { load(); onDataChanged(); }} />
      ) : sub === 'bulk' ? (
        <BulkSms />
      ) : sub === 'backup' ? (
        <BackupExport />
      ) : sub === 'finance' ? (
        <FinanceReport />
      ) : sub === 'branch_overview' ? (
        <BranchOverview />
      ) : sub === 'idcards' ? (
        <IdCards />
      ) : sub === 'archive' ? (
        <ArchiveManager onDone={() => { load(); onDataChanged(); }} />
      ) : sub === 'feedback_inbox' ? (
        <FeedbackInbox />
      ) : sub === 'lesson_review' ? (
        <LessonPlans />
      ) : sub === 'logins' ? (
        <AccessManager teachers={d('teachers')} students={d('students')} users={d('app_users')} onChanged={load} />
      ) : sub === 'verification' ? (
        <PaymentVerification />
      ) : sub === 'settings' ? (
        <form onSubmit={submitSettings} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 max-w-xl space-y-4">
          <h2 className="font-semibold text-slate-900">School Settings</h2>
          {sField('school_name', 'School name')}
          {sField('address', 'Address')}
          {sField('phone', 'Phone')}
          {sField('academic_year', 'Academic year (e.g. 2019) — change it only when a new year starts')}
          <label className="block text-sm font-medium text-slate-700">
            <span className="block mb-1">Current term</span>
            <select className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" value={String(settings.current_term ?? 'Term 1')} onChange={(e) => setSettings({ ...settings, current_term: e.target.value })}>
              {['Term 1', 'Term 2', 'Term 3'].map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
          <button className="px-4 py-2 rounded-lg text-sm font-semibold text-white bg-teal-600 hover:bg-teal-500">{saved ? 'Saved ✓' : 'Save settings'}</button>
        </form>
      ) : (
        <Manager
          key={sub}
          title={SUBS.find((s) => s.id === sub)!.label}
          rows={d(sub)}
          canDelete={sub === 'app_users' ? (r) => r.id !== currentUserId : undefined}
          fields={configs[sub].fields}
          display={(r, k) => {
            const v = r[k];
            const lk = configs[sub].lookup?.[k];
            if (lk) return lk(v);
            const f = configs[sub].fields.find((x) => x.key === k);
            if (f?.type === 'select' && f.options) return f.options.find((o) => o.value === String(v))?.label ?? (v == null ? '—' : String(v));
            return v == null || v === '' ? '—' : String(v);
          }}
          onSave={async (values, id) => {
            if (sub === 'classes') values.grade = Number(values.grade);
            if (sub === 'payments') { values.amount = Number(values.amount); if (!values.receipt_no) delete values.receipt_no; if (!values.paid_for_month) values.paid_for_month = null; if (!values.academic_year) delete values.academic_year; }
            if (sub === 'payroll') { values.allowances = Number(values.allowances ?? 0); values.deductions = Number(values.deductions ?? 0); }
            if (sub === 'staff_members' || sub === 'transport_routes') { for (const k of ['base_salary', 'monthly_fare']) if (k in values) values[k] = Number(values[k] ?? 0); }
            if (sub === 'inventory_items' || sub === 'library_books') for (const k of ['quantity', 'copies']) if (k in values) values[k] = Number(values[k] ?? 0);
            if (sub === 'library_loans' && !values.due_date) values.due_date = null;
            await saveRow(sub, values, id);
            await load();
            if (sub === 'courses') onDataChanged();
          }}
          onDelete={async (id) => {
            await removeRow(sub, id);
            await load();
            if (sub === 'courses') onDataChanged();
          }}
        />
      )}
      {sub === 'fees' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 overflow-x-auto">
          <h3 className="font-semibold text-slate-900 mb-3">Student fee balances</h3>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-slate-500 border-b"><th className="py-2">Student</th><th>Billed</th><th>Paid</th><th>Balance</th></tr></thead>
            <tbody>
              {balances.map((b) => (
                <tr key={String(b.s.id)} className="border-b border-slate-50">
                  <td className="py-2">{String(b.s.full_name)}</td><td>{money(b.billed)}</td><td>{money(b.paid)}</td>
                  <td className={b.bal > 0 ? 'text-rose-600 font-semibold' : 'text-emerald-600 font-semibold'}>{money(b.bal)}</td>
                </tr>
              ))}
              {balances.length === 0 && <tr><td colSpan={4} className="py-6 text-center text-slate-400">No fees recorded yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
