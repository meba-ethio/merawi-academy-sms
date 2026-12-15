import { useCallback, useEffect, useState } from 'react';
import { listRows, saveRow, type Row } from '@/lib/admin';
import { friendlyError } from '@/lib/errors';
import { GRADES } from '@/lib/constants';
import { supabase } from '@/lib/supabase';
import { Panel, Notice, inputCls, btn, money } from '@/components/ui';

/** Side-by-side view of every branch, plus bulk assignment of students to a branch. Add branches under Branches. */
export default function BranchOverview() {
  const [d, setD] = useState<Record<string, Row[]>>({});
  const [target, setTarget] = useState('');
  const [grade, setGrade] = useState('');
  const [msg, setMsg] = useState<{ k: 'ok' | 'error'; t: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const names = ['branches', 'students', 'teachers', 'staff_members', 'payments'];
      const res = await Promise.all(names.map(listRows));
      setD(Object.fromEntries(names.map((n, i) => [n, res[i]])));
    } catch (e) { setMsg({ k: 'error', t: friendlyError(e, 'Could not load branches. Apply the latest migration.') }); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const rowsFor = (id: string | null) => {
    const f = (t: string) => (d[t] ?? []).filter((r) => (r.branch_id ?? null) === id);
    return { students: f('students').filter((s) => s.status === 'active').length, teachers: f('teachers').length, staff: f('staff_members').length, income: f('payments').reduce((a, p) => a + Number(p.amount), 0) };
  };

  async function assign() {
    if (!target) return;
    const list = (d.students ?? []).filter((s) => !grade || String(s.grade) === grade);
    if (!window.confirm(`Move ${list.length} student(s) to this branch?`)) return;
    try {
      const ids = list.map((s) => String(s.id));
      for (let i = 0; i < ids.length; i += 100) {
        const { error } = await supabase.from('students').update({ branch_id: target }).in('id', ids.slice(i, i + 100));
        if (error) throw error;
      }
      setMsg({ k: 'ok', t: `${ids.length} student(s) assigned.` }); load();
    } catch (e) { setMsg({ k: 'error', t: friendlyError(e) }); }
  }
  void saveRow;

  const branches = d.branches ?? [];
  const cards = [...branches.map((b) => ({ id: String(b.id), name: String(b.name), active: b.active })), { id: '', name: 'Not assigned to a branch', active: true }];
  return (
    <Panel title="Multi-Branch Control · ባለብዙ ቅርንጫፍ" hint="Create branches under “Branches”, then set the branch on teachers, staff, payments and ledger entries. Use the box below to assign students in bulk.">
      {msg && <Notice kind={msg.k}>{msg.t}</Notice>}
      <div className="grid sm:grid-cols-2 gap-3">
        {cards.map((c) => { const r = rowsFor(c.id || null); return (
          <div key={c.id || 'none'} className="rounded-xl border border-slate-200 p-4">
            <p className="font-semibold text-slate-900">{c.name}{c.active === false && <span className="ml-2 text-xs text-slate-400">(inactive)</span>}</p>
            <div className="grid grid-cols-4 gap-2 mt-3 text-center text-sm">
              <div><p className="font-bold">{r.students}</p><p className="text-xs text-slate-500">Students</p></div>
              <div><p className="font-bold">{r.teachers}</p><p className="text-xs text-slate-500">Teachers</p></div>
              <div><p className="font-bold">{r.staff}</p><p className="text-xs text-slate-500">Staff</p></div>
              <div><p className="font-bold">{money(r.income)}</p><p className="text-xs text-slate-500">Fees paid</p></div>
            </div>
          </div>); })}
      </div>
      <div className="flex flex-wrap gap-3 items-end border-t border-slate-100 pt-4">
        <label className="text-sm font-medium text-slate-700">Assign students of<select className={inputCls} value={grade} onChange={(e) => setGrade(e.target.value)}><option value="">All grades</option>{GRADES.map((g) => <option key={g} value={g}>Grade {g}</option>)}</select></label>
        <label className="text-sm font-medium text-slate-700">to branch<select className={inputCls} value={target} onChange={(e) => setTarget(e.target.value)}><option value="">Select…</option>{branches.map((b) => <option key={String(b.id)} value={String(b.id)}>{String(b.name)}</option>)}</select></label>
        <button disabled={!target} onClick={assign} className={btn}>Assign</button>
      </div>
    </Panel>
  );
}
