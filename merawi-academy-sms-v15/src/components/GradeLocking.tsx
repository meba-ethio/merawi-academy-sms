import { useCallback, useEffect, useState } from 'react';
import { Lock, Unlock } from 'lucide-react';
import { listRows, saveRow, removeRow, type Row } from '@/lib/admin';
import { fetchCurrentYear } from '@/lib/api';
import { friendlyError } from '@/lib/errors';
import { GRADES, TERMS } from '@/lib/constants';
import { Panel, Notice, inputCls, btn } from '@/components/ui';
import { supabase } from '@/lib/supabase';

/** Locks the marks of a term so nobody (teachers included) can add or change them until the administrator unlocks. */
export default function GradeLocking() {
  const [rows, setRows] = useState<Row[]>([]);
  const [year, setYear] = useState('');
  const [term, setTerm] = useState(TERMS[0]);
  const [grade, setGrade] = useState('');
  const [msg, setMsg] = useState<{ k: 'ok' | 'error'; t: string } | null>(null);

  const load = useCallback(async () => {
    try { setRows((await listRows('grade_locks')).reverse()); setMsg(null); }
    catch (e) { setMsg({ k: 'error', t: friendlyError(e, 'Could not load grade locks.') }); }
  }, []);
  useEffect(() => { load(); fetchCurrentYear().then(setYear).catch(() => undefined); }, [load]);

  async function lock(e: React.FormEvent) {
    e.preventDefault();
    try {
      const existing = rows.find((r) => r.academic_year === year && r.term === term && String(r.grade ?? '') === grade);
      if (existing) await saveRow('grade_locks', { locked: true, locked_at: new Date().toISOString() }, String(existing.id));
      else await saveRow('grade_locks', { academic_year: year, term, grade: grade ? Number(grade) : null, locked: true });
      await supabase.rpc('log_event', { evt: 'GRADE_LOCK', info: `${term} ${year} ${grade ? 'Grade ' + grade : 'all grades'}` });
      await load();
      setMsg({ k: 'ok', t: 'Grades locked.' });
    } catch (err) { setMsg({ k: 'error', t: friendlyError(err, 'Could not lock the grades.') }); }
  }
  async function toggle(r: Row) {
    try { await saveRow('grade_locks', { locked: !r.locked, locked_at: new Date().toISOString() }, String(r.id)); await load(); }
    catch (err) { setMsg({ k: 'error', t: friendlyError(err) }); }
  }
  async function drop(r: Row) {
    if (!window.confirm('Remove this lock entry?')) return;
    try { await removeRow('grade_locks', String(r.id)); await load(); } catch (err) { setMsg({ k: 'error', t: friendlyError(err) }); }
  }

  return (
    <Panel title="Grade Locking · ውጤት መቆለፍ" hint="While a term is locked the database refuses to add, change or delete marks for it — for teachers and for the administrator. Unlock to correct something.">
      {msg && <Notice kind={msg.k}>{msg.t}</Notice>}
      <form onSubmit={lock} className="grid sm:grid-cols-4 gap-3 items-end">
        <label className="text-sm font-medium text-slate-700">Academic year<input required className={inputCls} value={year} onChange={(e) => setYear(e.target.value)} /></label>
        <label className="text-sm font-medium text-slate-700">Term<select className={inputCls} value={term} onChange={(e) => setTerm(e.target.value)}>{TERMS.map((t) => <option key={t}>{t}</option>)}</select></label>
        <label className="text-sm font-medium text-slate-700">Grade<select className={inputCls} value={grade} onChange={(e) => setGrade(e.target.value)}><option value="">All grades</option>{GRADES.map((g) => <option key={g} value={g}>Grade {g}</option>)}</select></label>
        <button className={btn}><Lock className="w-4 h-4 inline mr-1" />Lock grades</button>
      </form>
      <table className="w-full text-sm">
        <thead><tr className="text-left text-slate-500 border-b"><th className="py-2">Year</th><th>Term</th><th>Grade</th><th>Status</th><th /></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={String(r.id)} className="border-b border-slate-50">
              <td className="py-2">{String(r.academic_year)}</td><td>{String(r.term)}</td><td>{r.grade ? `Grade ${r.grade}` : 'All grades'}</td>
              <td><span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${r.locked ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>{r.locked ? 'Locked' : 'Open'}</span></td>
              <td className="text-right whitespace-nowrap">
                <button onClick={() => toggle(r)} className="px-2 py-1 text-teal-700 font-semibold">{r.locked ? <><Unlock className="w-4 h-4 inline" /> Unlock</> : <><Lock className="w-4 h-4 inline" /> Lock</>}</button>
                <button onClick={() => drop(r)} className="px-2 py-1 text-slate-400 hover:text-rose-600">Remove</button>
              </td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-slate-400">No locks yet — every term is open for editing.</td></tr>}
        </tbody>
      </table>
    </Panel>
  );
}
