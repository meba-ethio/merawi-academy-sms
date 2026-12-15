import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Row } from '@/lib/admin';

const field = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';
const box = 'bg-white rounded-2xl border border-slate-200 shadow-sm p-5';
export default function TeacherStudentServices({ teacherId, classId }: { teacherId: string; classId: string }) {
  const [userId,setUserId]=useState('');
  const [title,setTitle]=useState(''); const [description,setDescription]=useState(''); const [due,setDue]=useState('');
  const [quizTitle,setQuizTitle]=useState(''); const [quizQuestion,setQuizQuestion]=useState(''); const [options,setOptions]=useState(''); const [correct,setCorrect]=useState('');
  const [tasks,setTasks]=useState<Row[]>([]); const [submissions,setSubmissions]=useState<Row[]>([]); const [messages,setMessages]=useState<Row[]>([]); const [leaves,setLeaves]=useState<Row[]>([]); const [appointments,setAppointments]=useState<Row[]>([]);
  const [error,setError]=useState(''); const [notice,setNotice]=useState('');
  async function load(){
    const [{data:auth},{data:profile}] = await Promise.all([
      supabase.auth.getUser(),
      supabase.from('app_users').select('id').maybeSingle()
    ]);
    // Resolve the signed-in application profile by the authenticated email.
    const email=auth.user?.email;
    if(email){ const p=await supabase.from('app_users').select('id').ilike('email',email).maybeSingle(); setUserId(String(p.data?.id ?? profile?.id ?? '')); }
    const [a,s,m,l,ap]=await Promise.all([
      supabase.from('student_assignments').select('*').eq('class_id',classId).order('created_at',{ascending:false}),
      supabase.from('assignment_submissions').select('*,students(full_name)').order('created_at',{ascending:false}),
      supabase.from('teacher_messages').select('*').eq('teacher_id',teacherId).order('created_at',{ascending:false}),
      supabase.from('absence_requests').select('*').order('created_at',{ascending:false}),
      supabase.from('teacher_appointment_requests').select('*,students(full_name)').eq('teacher_id',teacherId).order('created_at',{ascending:false})
    ]);
    setTasks((a.data??[]) as Row[]); setSubmissions((s.data??[]) as Row[]); setMessages((m.data??[]) as Row[]); setLeaves((l.data??[]) as Row[]); setAppointments((ap.data??[]) as Row[]);
  }
  useEffect(()=>{ if(teacherId && classId) load(); },[teacherId,classId]);
  async function publishTask(e:React.FormEvent){e.preventDefault();setError('');setNotice('');
    const r=await supabase.from('student_assignments').insert({class_id:classId,teacher_id:teacherId,title,description,due_date:due||null});
    if(r.error)setError('Could not publish assignment.');else{setTitle('');setDescription('');setDue('');setNotice('Assignment published.');load();}
  }
  async function publishQuiz(e:React.FormEvent){e.preventDefault();setError('');setNotice('');
    const q=await supabase.from('quizzes').insert({class_id:classId,teacher_id:teacherId,title:quizTitle,active:true}).select('id').single();
    if(q.error || !q.data){setError('Could not create quiz.');return;}
    const opts=options.split('\n').map(x=>x.trim()).filter(Boolean);
    const question=await supabase.from('quiz_questions').insert({quiz_id:q.data.id,question:quizQuestion,options:opts,position:1}).select('id').single();
    if(question.error || !question.data){setError('Quiz created, but the question could not be added.');return;}
    const key=await supabase.from('quiz_answer_keys').insert({question_id:question.data.id,correct_answer:correct});
    if(key.error){setError('Question added, but the answer key could not be saved.');return;}
    setQuizTitle('');setQuizQuestion('');setOptions('');setCorrect('');setNotice('Quiz published with one question.');load();
  }
  async function reply(m:Row){const body=window.prompt('Write your reply to the student or parent:');if(!body?.trim()||!userId)return;
    const r=await supabase.from('teacher_messages').insert({student_id:m.student_id,sender_profile_id:userId,teacher_id:teacherId,body:body.trim()});
    if(r.error)setError('Could not send reply.');else{setNotice('Reply sent.');load();}
  }
  async function reviewLeave(x:Row,status:'approved'|'rejected'){const r=await supabase.from('absence_requests').update({status,reviewed_by:userId}).eq('id',x.id);if(r.error)setError('Could not update request.');else load();}
  async function reviewAppointment(x:Row,status:'confirmed'|'rejected'){
    const response=window.prompt('Optional response to the family:') ?? '';
    const update:Record<string,unknown>={status,teacher_response:response};
    if(status==='confirmed'){
      const date=window.prompt('Confirmed date (YYYY-MM-DD):',String(x.preferred_date??'')); if(!date)return;
      const time=window.prompt('Confirmed time (e.g. 10:30 AM):',String(x.preferred_time??'')); if(!time)return;
      update.confirmed_date=date; update.confirmed_time=time;
    }
    const r=await supabase.from('teacher_appointment_requests').update(update).eq('id',x.id);
    if(r.error)setError('Could not update appointment request.');else{setNotice('Appointment request updated.');load();}
  }
  if(!teacherId||!classId)return <div className={box}>Select your teacher account and class first.</div>;
  return <div className="space-y-4">
    {error&&<p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}{notice&&<p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}
    <div className={box}><h3 className="font-semibold mb-3">Publish homework / project</h3><form onSubmit={publishTask} className="space-y-2">
      <input className={field} required placeholder="Assignment title" value={title} onChange={e=>setTitle(e.target.value)}/>
      <textarea className={field} required rows={3} placeholder="Instructions" value={description} onChange={e=>setDescription(e.target.value)}/>
      <label className="block text-sm">Due date<input className={field} type="date" value={due} onChange={e=>setDue(e.target.value)}/></label>
      <button className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white">Publish assignment</button></form>
      <div className="mt-3">{tasks.map(t=><p key={t.id} className="border-t py-2 text-sm"><b>{t.title}</b> · {t.due_date??'No due date'}<span className="block text-slate-500">{t.description}</span></p>)}</div>
      <h4 className="font-semibold mt-4 mb-2 text-sm">Student submissions</h4>
      {submissions.filter(s=>tasks.some(t=>t.id===s.assignment_id)).map(s=><div key={s.id} className="border-t py-2 text-sm"><b>{s.students?.full_name ?? 'Student'}</b> · {new Date(s.created_at).toLocaleString()}<p className="whitespace-pre-wrap mt-1">{s.response_text}</p></div>)}
      {!submissions.some(s=>tasks.some(t=>t.id===s.assignment_id))&&<p className="text-sm text-slate-400">No submissions yet.</p>}
    </div>
    <div className={box}><h3 className="font-semibold mb-3">Create online practice quiz</h3><form onSubmit={publishQuiz} className="space-y-2">
      <input className={field} required placeholder="Quiz title" value={quizTitle} onChange={e=>setQuizTitle(e.target.value)}/>
      <textarea className={field} required placeholder="Question" value={quizQuestion} onChange={e=>setQuizQuestion(e.target.value)}/>
      <textarea className={field} required placeholder="Answer options (one per line)" value={options} onChange={e=>setOptions(e.target.value)}/>
      <input className={field} required placeholder="Correct answer (private answer key)" value={correct} onChange={e=>setCorrect(e.target.value)}/>
      <button className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white">Publish quiz</button>
    </form></div>
    <div className={box}><h3 className="font-semibold mb-3">Teacher meeting appointment requests</h3>
      {appointments.map(x=><div key={x.id} className="border-t py-3 text-sm"><b>{x.students?.full_name??'Student'}</b><p>{x.topic}</p><p>Preferred: {x.preferred_date} · {x.preferred_time}</p>{x.message&&<p className="text-slate-500">{x.message}</p>}<p className="capitalize text-slate-500">Status: {x.status}</p>{x.status==='pending'&&<div className="flex gap-2 mt-2"><button onClick={()=>reviewAppointment(x,'confirmed')} className="rounded bg-emerald-600 px-3 py-1 text-white">Confirm</button><button onClick={()=>reviewAppointment(x,'rejected')} className="rounded bg-rose-600 px-3 py-1 text-white">Decline</button></div>}</div>)}{!appointments.length&&<p className="text-sm text-slate-400">No appointment requests.</p>}
    </div>
    <div className={box}><h3 className="font-semibold mb-3">Messages from students / parents</h3>
      {messages.map(m=><div key={m.id} className="border-t py-2 text-sm"><p>{m.body}</p><button onClick={()=>reply(m)} className="mt-1 text-teal-700 font-semibold">Reply</button></div>)}{!messages.length&&<p className="text-sm text-slate-400">No messages yet.</p>}
    </div>
    <div className={box}><h3 className="font-semibold mb-3">Absence permission requests</h3>
      {leaves.map(x=><div key={x.id} className="border-t py-2 text-sm"><b>{x.from_date} – {x.to_date}</b><p>{x.reason}</p><p className="capitalize text-slate-500">{x.status}</p>{x.status==='pending'&&<div className="flex gap-2 mt-2"><button onClick={()=>reviewLeave(x,'approved')} className="rounded bg-emerald-600 px-3 py-1 text-white">Approve</button><button onClick={()=>reviewLeave(x,'rejected')} className="rounded bg-rose-600 px-3 py-1 text-white">Reject</button></div>}</div>)}{!leaves.length&&<p className="text-sm text-slate-400">No requests.</p>}
    </div>
  </div>;
}
