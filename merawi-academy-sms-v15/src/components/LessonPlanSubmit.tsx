import { useCallback, useEffect, useState } from 'react';
import { listRows, saveRow, type Row } from '@/lib/admin';
import { friendlyError } from '@/lib/errors';
import { Panel, Notice, inputCls, btn } from '@/components/ui';

/** Teacher side: submit a lesson plan and see whether the administrator approved it. */
export default function LessonPlanSubmit({ teacherId }: { teacherId: string }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [classes, setClasses] = useState<Row[]>([]);
  const [courses, setCourses] = useState<Row[]>([]);
  const [v, setV] = useState({ title: '', week: '', class_id: '', course_id: '', content: '' });
  const [msg, setMsg] = useState<{ k: 'ok' | 'error'; t: string } | null>(null);
  const load = useCallback(async () => {
    try { const [p, c, s] = await Promise.all([listRows('lesson_plans'), listRows('classes'), listRows('courses')]); setRows(p.filter((x) => x.teacher_id === teacherId).reverse()); setClasses(c); setCourses(s); }
    catch (e) { setMsg({ k: 'error', t: friendlyError(e) }); }
  }, [teacherId]);
  useEffect(() => { load(); }, [load]);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await saveRow('lesson_plans', { teacher_id: teacherId, title: v.title, week: v.week || null, class_id: v.class_id || null, course_id: v.course_id || null, content: v.content || null, status: 'pending' });
      setV({ title: '', week: '', class_id: '', course_id: '', content: '' }); setMsg({ k: 'ok', t: 'Submitted for approval.' }); load();
    } catch (err) { setMsg({ k: 'error', t: friendlyError(err, 'Could not submit.') }); }
  }
  return (
    <div className="space-y-4">
      <Panel title="Submit a lesson plan">
        {msg && <Notice kind={msg.k}>{msg.t}</Notice>}
        <form onSubmit={submit} className="space-y-3 max-w-xl">
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm font-medium text-slate-700">Title<input required className={inputCls} value={v.title} onChange={set('title')} /></label>
            <label className="text-sm font-medium text-slate-700">Week / period<input className={inputCls} value={v.week} onChange={set('week')} /></label>
            <label className="text-sm font-medium text-slate-700">Class<select className={inputCls} value={v.class_id} onChange={set('class_id')}><option value="">—</option>{classes.map((c) => <option key={String(c.id)} value={String(c.id)}>Grade {String(c.grade)}{String(c.section)}</option>)}</select></label>
            <label className="text-sm font-medium text-slate-700">Course<select className={inputCls} value={v.course_id} onChange={set('course_id')}><option value="">—</option>{courses.map((c) => <option key={String(c.id)} value={String(c.id)}>{String(c.name)}</option>)}</select></label>
          </div>
          <label className="block text-sm font-medium text-slate-700">Plan (objectives, activities, assessment)<textarea rows={5} className={inputCls} value={v.content} onChange={set('content')} /></label>
          <button className={btn}>Submit</button>
        </form>
      </Panel>
      <Panel title="My submitted plans">
        {rows.map((r) => <div key={String(r.id)} className="border-b border-slate-50 py-2 text-sm"><b>{String(r.title)}</b> <span className="text-xs uppercase font-semibold text-slate-500">· {String(r.status)}</span>{r.admin_comment && <p className="text-xs text-slate-500">Admin: {String(r.admin_comment)}</p>}</div>)}
        {rows.length === 0 && <p className="text-sm text-slate-400">Nothing submitted yet.</p>}
      </Panel>
    </div>
  );
}
