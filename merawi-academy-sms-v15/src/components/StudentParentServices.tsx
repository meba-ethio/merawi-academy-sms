import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Student } from '@/lib/types';

type Role = 'student' | 'parent';
type Row = Record<string, any> & { id: string };
const field = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500';
const panel = 'bg-white rounded-2xl border border-slate-200 shadow-sm p-5';
const dateLabel = (v?: string | null) => v ? new Date(`${v}T00:00:00`).toLocaleDateString() : '—';

interface Props { student: Student; role: Role; userId: string; classId?: string; }

export default function StudentParentServices({ student, role, userId, classId }: Props) {
  const [tab, setTab] = useState('assignments');
  const [tasks, setTasks] = useState<Row[]>([]);
  const [submissions, setSubmissions] = useState<Row[]>([]);
  const [leaves, setLeaves] = useState<Row[]>([]);
  const [messages, setMessages] = useState<Row[]>([]);
  const [teachers, setTeachers] = useState<Row[]>([]);
  const [exams, setExams] = useState<Row[]>([]);
  const [events, setEvents] = useState<Row[]>([]);
  const [transport, setTransport] = useState<Row[]>([]);
  const [quizzes, setQuizzes] = useState<Row[]>([]);
  const [questions, setQuestions] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [taskId, setTaskId] = useState('');
  const [submissionText, setSubmissionText] = useState('');
  const [leave, setLeave] = useState({ from_date: '', to_date: '', reason: '' });
  const [teacherId, setTeacherId] = useState('');
  const [messageText, setMessageText] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setError('');
    const requests = await Promise.all([
      supabase.from('student_assignments').select('*').eq('class_id', classId ?? '').order('due_date', { ascending: true }),
      supabase.from('assignment_submissions').select('*').eq('student_id', student.id).order('created_at', { ascending: false }),
      supabase.from('absence_requests').select('*').eq('student_id', student.id).order('created_at', { ascending: false }),
      supabase.from('teacher_messages').select('*').eq('student_id', student.id).order('created_at', { ascending: true }),
      supabase.from('teachers').select('id,full_name').order('full_name'),
      supabase.from('exam_schedule').select('*,courses(name),teachers(full_name)').eq('class_id', classId ?? '').order('exam_date'),
      supabase.from('school_events').select('*').order('event_date'),
      supabase.from('student_transport').select('id,pickup_point,transport_routes(name,vehicle,driver_name,driver_phone,monthly_fare)').eq('student_id', student.id),
      supabase.from('quizzes').select('*').eq('class_id', classId ?? '').eq('active', true).order('created_at', { ascending: false }),
    ]);
    const [a,b,c,d,e,f,g,h,i] = requests;
    const firstError = requests.find(x => x.error)?.error;
    if (firstError) setError('Some portal information could not be loaded. Please check the database migration and access policies.');
    setTasks((a.data ?? []) as Row[]); setSubmissions((b.data ?? []) as Row[]);
    setLeaves((c.data ?? []) as Row[]); setMessages((d.data ?? []) as Row[]);
    setTeachers((e.data ?? []) as Row[]); setExams((f.data ?? []) as Row[]);
    setEvents((g.data ?? []) as Row[]); setTransport((h.data ?? []) as Row[]);
    setQuizzes((i.data ?? []) as Row[]);
    if (i.data?.length) {
      const q = await supabase.from('quiz_questions').select('*').in('quiz_id', i.data.map(x => x.id)).order('position');
      setQuestions((q.data ?? []) as Row[]);
    } else setQuestions([]);
  }, [student.id, classId]);

  useEffect(() => { load(); }, [load]);

  async function submitAssignment(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setNotice(''); setError('');
    const { error: err } = await supabase.from('assignment_submissions').insert({
      assignment_id: taskId, student_id: student.id, submitted_by: userId, response_text: submissionText.trim()
    });
    setBusy(false);
    if (err) setError('Could not submit the assignment. Check that the task is still open and try again.');
    else { setNotice('Assignment submitted.'); setTaskId(''); setSubmissionText(''); load(); }
  }
  async function submitLeave(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setNotice(''); setError('');
    const { error: err } = await supabase.from('absence_requests').insert({
      student_id: student.id, requested_by: userId, from_date: leave.from_date, to_date: leave.to_date, reason: leave.reason.trim()
    });
    setBusy(false);
    if (err) setError('Could not send the absence request. Please try again.');
    else { setNotice('Absence request sent for review.'); setLeave({ from_date: '', to_date: '', reason: '' }); load(); }
  }
  async function sendMessage(e: React.FormEvent) {
    e.preventDefault(); if (!teacherId || !messageText.trim()) return;
    setBusy(true); setError(''); setNotice('');
    const { error: err } = await supabase.from('teacher_messages').insert({
      student_id: student.id, sender_profile_id: userId, teacher_id: teacherId, body: messageText.trim()
    });
    setBusy(false);
    if (err) setError('Could not send your message. Please try again.');
    else { setMessageText(''); setNotice('Message sent.'); load(); }
  }
  async function submitQuiz(quiz: Row) {
    const qs = questions.filter(q => q.quiz_id === quiz.id);
    if (!qs.length) { setError('This quiz has no questions yet.'); return; }
    setBusy(true); setError(''); setNotice('');
    const payload = qs.map(q => ({ question_id: q.id, answer: answers[q.id] ?? '' }));
    const { error: err } = await supabase.from('quiz_attempts').insert({
      quiz_id: quiz.id, student_id: student.id, submitted_by: userId, answers: payload
    });
    setBusy(false);
    if (err) setError('Could not submit the quiz. Please make sure every question is answered.');
    else { setNotice('Quiz submitted successfully.'); setAnswers({}); }
  }

  const tabs = [
    ['assignments','Assignments'], ['leave','Absence permission'], ['messages','Teacher messages'],
    ['exams','Exam schedule'], ['calendar','School calendar'], ['transport','Transport route'], ['quizzes','Online quizzes']
  ];
  return <div className="space-y-4">
    <div className="flex flex-wrap gap-2">{tabs.map(([id,label]) =>
      <button key={id} onClick={() => setTab(id)} className={`rounded-lg px-3 py-2 text-sm font-semibold ${tab === id ? 'bg-teal-600 text-white' : 'border border-slate-200 bg-white text-slate-600'}`}>{label}</button>
    )}</div>
    {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
    {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}
    {tab === 'assignments' && <div className={panel}>
      <h3 className="font-semibold mb-3">Class assignments and projects</h3>
      {tasks.map(t => <div key={t.id} className="border-b border-slate-100 py-3 text-sm">
        <div className="flex flex-wrap justify-between gap-2"><b>{t.title}</b><span className="text-slate-500">Due: {dateLabel(t.due_date)}</span></div>
        <p className="mt-1 text-slate-600 whitespace-pre-wrap">{t.description}</p>
        {submissions.some(s => s.assignment_id === t.id) && <p className="mt-1 text-xs font-semibold text-emerald-700">Submitted</p>}
      </div>)}
      {!tasks.length && <p className="text-sm text-slate-400">No assignments have been published for this class.</p>}
      <form onSubmit={submitAssignment} className="mt-4 space-y-3 border-t pt-4">
        <h4 className="font-semibold text-sm">Submit homework / project</h4>
        <select className={field} required value={taskId} onChange={e => setTaskId(e.target.value)}>
          <option value="">Select assignment</option>{tasks.filter(t => !submissions.some(s => s.assignment_id === t.id)).map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
        </select>
        <textarea className={field} required rows={4} value={submissionText} onChange={e => setSubmissionText(e.target.value)} placeholder="Write your answer or project submission details…" />
        <button disabled={busy || !taskId} className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Sending…' : 'Submit assignment'}</button>
      </form>
    </div>}
    {tab === 'leave' && <div className={panel}>
      <h3 className="font-semibold mb-3">Request absence permission</h3>
      <form onSubmit={submitLeave} className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">From date<input className={field} type="date" required value={leave.from_date} onChange={e => setLeave({...leave,from_date:e.target.value})}/></label>
        <label className="text-sm">To date<input className={field} type="date" min={leave.from_date} required value={leave.to_date} onChange={e => setLeave({...leave,to_date:e.target.value})}/></label>
        <label className="text-sm sm:col-span-2">Reason<textarea className={field} rows={3} required value={leave.reason} onChange={e => setLeave({...leave,reason:e.target.value})}/></label>
        <button disabled={busy} className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white">Send request</button>
      </form>
      <h4 className="font-semibold mt-5 mb-2 text-sm">Request history</h4>
      {leaves.map(x => <div key={x.id} className="border-t py-2 text-sm"><b>{dateLabel(x.from_date)} – {dateLabel(x.to_date)}</b> · <span className="capitalize">{x.status ?? 'pending'}</span><p className="text-slate-500">{x.reason}</p></div>)}
    </div>}
    {tab === 'messages' && <div className={panel}>
      <h3 className="font-semibold mb-3">Direct messages to teachers</h3>
      <form onSubmit={sendMessage} className="space-y-3">
        <select className={field} required value={teacherId} onChange={e => setTeacherId(e.target.value)}><option value="">Choose teacher</option>{teachers.map(t => <option key={t.id} value={t.id}>{t.full_name}</option>)}</select>
        <textarea className={field} required rows={3} value={messageText} onChange={e => setMessageText(e.target.value)} placeholder="Write your message…"/>
        <button disabled={busy} className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white">Send message</button>
      </form>
      <div className="mt-4">{messages.map(m => <div key={m.id} className="border-t py-3 text-sm"><p className="text-slate-500">{m.sender_profile_id === userId ? 'You' : 'Teacher'} · {new Date(m.created_at).toLocaleString()}</p><p>{m.body}</p></div>)}
      {!messages.length && <p className="text-sm text-slate-400 mt-3">No messages yet.</p>}</div>
    </div>}
    {tab === 'exams' && <div className={panel}><h3 className="font-semibold mb-3">Examination timetable</h3>
      {exams.map(x => <div key={x.id} className="border-t py-3 text-sm"><b>{dateLabel(x.exam_date)}</b> · {x.start_time}–{x.end_time}<p>{x.courses?.name ?? 'Exam'} {x.room ? `· Room ${x.room}` : ''} {x.teachers?.full_name ? `· ${x.teachers.full_name}` : ''}</p></div>)}
      {!exams.length && <p className="text-sm text-slate-400">No examination schedule published for your class.</p>}
    </div>}
    {tab === 'calendar' && <div className={panel}><h3 className="font-semibold mb-3">School calendar</h3>
      {events.map(x => <div key={x.id} className="border-t py-3 text-sm"><b>{x.title}</b><p className="text-slate-500">{dateLabel(x.event_date)}{x.end_date ? ` – ${dateLabel(x.end_date)}` : ''} · {x.kind}</p><p>{x.description}</p></div>)}
      {!events.length && <p className="text-sm text-slate-400">No school events have been published.</p>}
    </div>}
    {tab === 'transport' && <div className={panel}><h3 className="font-semibold mb-3">My assigned transport route</h3>
      {transport.map(x => <div key={x.id} className="space-y-2 text-sm"><p><b>Route:</b> {x.transport_routes?.name ?? '—'}</p><p><b>Vehicle:</b> {x.transport_routes?.vehicle ?? '—'}</p><p><b>Pickup point:</b> {x.pickup_point ?? '—'}</p><p><b>Driver:</b> {x.transport_routes?.driver_name ?? '—'}</p><p><b>Driver phone:</b> {x.transport_routes?.driver_phone ?? '—'}</p><p><b>Monthly fare:</b> {Number(x.transport_routes?.monthly_fare ?? 0).toLocaleString()}</p></div>)}
      {!transport.length && <p className="text-sm text-slate-400">No transport route has been assigned to this student.</p>}
    </div>}
    {tab === 'quizzes' && <div className="space-y-4">
      {quizzes.map(q => <div className={panel} key={q.id}><h3 className="font-semibold">{q.title}</h3><p className="text-sm text-slate-500 mb-3">{q.description}</p>
        {questions.filter(x => x.quiz_id === q.id).map((x,i) => <fieldset key={x.id} className="border-t py-3"><legend className="text-sm font-medium">{i+1}. {x.question}</legend>
          {(Array.isArray(x.options) ? x.options : []).map((option: string) => <label key={option} className="flex gap-2 py-1 text-sm"><input type="radio" name={x.id} value={option} checked={answers[x.id] === option} onChange={e => setAnswers({...answers,[x.id]:e.target.value})}/>{option}</label>)}
        </fieldset>)}
        <button disabled={busy || !questions.filter(x => x.quiz_id === q.id).every(x => !!answers[x.id])} onClick={() => submitQuiz(q)} className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Submit quiz</button>
      </div>)}
      {!quizzes.length && <div className={panel}><h3 className="font-semibold mb-2">Online practice quizzes</h3><p className="text-sm text-slate-400">No quizzes are currently available for your class.</p></div>}
    </div>}
  </div>;
}
