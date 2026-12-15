import { useCallback, useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { listRows, saveRow, type Row } from '@/lib/admin';
import { friendlyError } from '@/lib/errors';
import { ethDate } from '@/lib/ethDate';
import { Panel, Notice } from '@/components/ui';

/** Admin review of lesson plans that teachers submit from their portal. */
export default function LessonPlans() {
  const [rows, setRows] = useState<Row[]>([]);
  const [teachers, setTeachers] = useState<Row[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { const [p, t] = await Promise.all([listRows('lesson_plans'), listRows('teachers')]); setRows(p.reverse()); setTeachers(t); }
    catch (e) { setMsg(friendlyError(e, 'Could not load lesson plans. Apply the latest migration.')); }
  }, []);
  useEffect(() => { load(); }, [load]);
  async function review(r: Row, status: 'approved' | 'rejected') {
    const comment = window.prompt(status === 'approved' ? 'Comment (optional):' : 'Why is it rejected? (the teacher will see this)', '');
    if (comment === null) return;
    try { await saveRow('lesson_plans', { status, admin_comment: comment || null, reviewed_at: new Date().toISOString() }, String(r.id)); await load(); }
    catch (e) { setMsg(friendlyError(e)); }
  }
  return (
    <Panel title="Lesson Plans · የትምህርት ዕቅድ ማጽደቅ" hint="Teachers submit plans from their portal (Lesson plans tab). Approve or reject with a comment.">
      {msg && <Notice kind="error">{msg}</Notice>}
      <div className="space-y-3">
        {rows.map((r) => (
          <div key={String(r.id)} className="rounded-xl border border-slate-200 p-4">
            <div className="flex flex-wrap justify-between gap-2">
              <div><p className="font-semibold text-slate-900">{String(r.title)}</p><p className="text-xs text-slate-500">{String(teachers.find((t) => t.id === r.teacher_id)?.full_name ?? '—')} · {r.week ? `${r.week} · ` : ''}{ethDate(r.created_at)}</p></div>
              <div className="flex items-center gap-1">
                <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${r.status === 'approved' ? 'bg-emerald-50 text-emerald-700' : r.status === 'rejected' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'}`}>{String(r.status)}</span>
                {r.status === 'pending' && <><button onClick={() => review(r, 'approved')} aria-label="Approve" className="p-2 text-emerald-600"><Check className="w-4 h-4" /></button><button onClick={() => review(r, 'rejected')} aria-label="Reject" className="p-2 text-rose-600"><X className="w-4 h-4" /></button></>}
              </div>
            </div>
            {r.content && <p className="text-sm text-slate-700 whitespace-pre-wrap mt-2">{String(r.content)}</p>}
            {r.admin_comment && <p className="text-xs text-slate-500 mt-2">Admin: {String(r.admin_comment)}</p>}
          </div>
        ))}
        {rows.length === 0 && <p className="text-sm text-slate-400 text-center py-8">No lesson plans submitted yet.</p>}
      </div>
    </Panel>
  );
}
