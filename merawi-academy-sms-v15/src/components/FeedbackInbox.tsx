import { useCallback, useEffect, useState } from 'react';
import { listRows, saveRow, type Row } from '@/lib/admin';
import { friendlyError } from '@/lib/errors';
import { ethDate } from '@/lib/ethDate';
import { Panel, Notice, btn } from '@/components/ui';

export default function FeedbackInbox() {
  const [rows, setRows] = useState<Row[]>([]);
  const [users, setUsers] = useState<Row[]>([]);
  const [students, setStudents] = useState<Row[]>([]);
  const [reply, setReply] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { const [f, u, s] = await Promise.all([listRows('parent_feedback'), listRows('app_users'), listRows('students')]); setRows(f.reverse()); setUsers(u); setStudents(s); }
    catch (e) { setMsg(friendlyError(e, 'Could not load feedback.')); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function answer(r: Row, status: 'in_review' | 'resolved') {
    try {
      await saveRow('parent_feedback', { status, admin_response: reply[String(r.id)] ?? r.admin_response ?? null, responded_at: new Date().toISOString() }, String(r.id));
      await load();
    } catch (e) { setMsg(friendlyError(e)); }
  }
  const open = rows.filter((r) => r.status !== 'resolved').length;
  return (
    <Panel title={`Parent Feedback & Complaints · ቅሬታ (${open} open)`} hint="Parents send these from their portal. Your response is shown to them there.">
      {msg && <Notice kind="error">{msg}</Notice>}
      <div className="space-y-3">
        {rows.map((r) => (
          <div key={String(r.id)} className="rounded-xl border border-slate-200 p-4 space-y-2">
            <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-500">
              <span><b className="text-slate-800">{String(users.find((u) => u.id === r.parent_id)?.full_name ?? 'Parent')}</b> · {r.student_id ? `about ${String(students.find((s) => s.id === r.student_id)?.full_name ?? '')}` : 'general'} · {ethDate(r.created_at)}</span>
              <span className="uppercase font-semibold">{String(r.kind)} · {String(r.status)}</span>
            </div>
            <p className="font-medium text-slate-900">{String(r.subject)}</p>
            <p className="text-sm text-slate-700 whitespace-pre-wrap">{String(r.message)}</p>
            <textarea rows={2} placeholder="Your response…" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" value={reply[String(r.id)] ?? String(r.admin_response ?? '')} onChange={(e) => setReply({ ...reply, [String(r.id)]: e.target.value })} />
            <div className="flex gap-2">
              <button onClick={() => answer(r, 'in_review')} className="px-3 py-1.5 rounded-lg text-sm font-semibold border border-slate-200">Mark in review</button>
              <button onClick={() => answer(r, 'resolved')} className={btn}>Respond & resolve</button>
            </div>
          </div>
        ))}
        {rows.length === 0 && <p className="text-sm text-slate-400 text-center py-8">No feedback yet.</p>}
      </div>
    </Panel>
  );
}
