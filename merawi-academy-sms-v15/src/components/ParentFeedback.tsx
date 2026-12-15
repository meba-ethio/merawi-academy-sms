import { useCallback, useEffect, useState } from 'react';
import { listRows, saveRow, type Row } from '@/lib/admin';
import { friendlyError } from '@/lib/errors';
import { ethDate } from '@/lib/ethDate';
import type { Student } from '@/lib/types';
import { Panel, Notice, inputCls, btn } from '@/components/ui';

/** Parent side: send feedback / a complaint to the administration and read the answer. */
export default function ParentFeedback({ userId, students }: { userId: string; students: Student[] }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [v, setV] = useState({ kind: 'feedback', student_id: '', subject: '', message: '' });
  const [msg, setMsg] = useState<{ k: 'ok' | 'error'; t: string } | null>(null);
  const load = useCallback(async () => {
    try { setRows((await listRows('parent_feedback')).reverse()); } catch (e) { setMsg({ k: 'error', t: friendlyError(e) }); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value });
  async function send(e: React.FormEvent) {
    e.preventDefault();
    try { await saveRow('parent_feedback', { parent_id: userId, kind: v.kind, student_id: v.student_id || null, subject: v.subject, message: v.message, status: 'new' }); setV({ kind: 'feedback', student_id: '', subject: '', message: '' }); setMsg({ k: 'ok', t: 'Sent to the school administration.' }); load(); }
    catch (err) { setMsg({ k: 'error', t: friendlyError(err, 'Could not send.') }); }
  }
  return (
    <div className="space-y-4">
      <Panel title="Feedback & complaints · አስተያየት / ቅሬታ">
        {msg && <Notice kind={msg.k}>{msg.t}</Notice>}
        <form onSubmit={send} className="space-y-3 max-w-xl">
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm font-medium text-slate-700">Type<select className={inputCls} value={v.kind} onChange={set('kind')}><option value="feedback">Feedback</option><option value="complaint">Complaint</option><option value="suggestion">Suggestion</option></select></label>
            <label className="text-sm font-medium text-slate-700">About child<select className={inputCls} value={v.student_id} onChange={set('student_id')}><option value="">General</option>{students.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}</select></label>
          </div>
          <label className="block text-sm font-medium text-slate-700">Subject<input required className={inputCls} value={v.subject} onChange={set('subject')} /></label>
          <label className="block text-sm font-medium text-slate-700">Message<textarea required rows={4} className={inputCls} value={v.message} onChange={set('message')} /></label>
          <button className={btn}>Send</button>
        </form>
      </Panel>
      <Panel title="My messages">
        {rows.map((r) => <div key={String(r.id)} className="border-b border-slate-50 py-2 text-sm"><b>{String(r.subject)}</b> <span className="text-xs uppercase font-semibold text-slate-500">· {String(r.status)} · {ethDate(r.created_at)}</span><p className="text-slate-600">{String(r.message)}</p>{r.admin_response && <p className="text-teal-700 mt-1">School: {String(r.admin_response)}</p>}</div>)}
        {rows.length === 0 && <p className="text-sm text-slate-400">No messages yet.</p>}
      </Panel>
    </div>
  );
}
