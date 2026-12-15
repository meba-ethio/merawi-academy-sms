import { useEffect, useMemo, useState } from 'react';
import { fetchCurrentYear, fetchMarks, fetchStudents, updateStudent } from '@/lib/api';
import { friendlyError } from '@/lib/errors';
import { GRADES, SECTIONS } from '@/lib/constants';
import { supabase } from '@/lib/supabase';
import type { Mark, Student } from '@/lib/types';
import { Panel, Notice, inputCls, btn } from '@/components/ui';

type Action = 'promote' | 'repeat' | 'graduate' | 'skip';
const PASS = 50;
const LAST = Math.max(...GRADES);

/** Moves a whole class up one grade (or keeps / graduates individual students) at the end of the year. */
export default function Promotion({ onDone }: { onDone: () => void }) {
  const [students, setStudents] = useState<Student[]>([]);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [year, setYear] = useState('');
  const [grade, setGrade] = useState(String(GRADES[0]));
  const [section, setSection] = useState('');
  const [actions, setActions] = useState<Record<string, Action>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ k: 'ok' | 'error'; t: string } | null>(null);

  const load = async () => {
    try { const [s, m, y] = await Promise.all([fetchStudents(), fetchMarks(), fetchCurrentYear()]); setStudents(s); setMarks(m); setYear(y); }
    catch (e) { setMsg({ k: 'error', t: friendlyError(e, 'Could not load students.') }); }
  };
  useEffect(() => { load(); }, []);

  const list = useMemo(() => students.filter((s) => s.status === 'active' && s.grade === Number(grade) && (!section || s.section === section)), [students, grade, section]);
  const avg = (id: string) => {
    const m = marks.filter((x) => x.student_id === id && x.academic_year === year);
    return m.length ? m.reduce((a, x) => a + Number(x.score), 0) / m.length : null;
  };
  const suggested = (s: Student): Action => {
    const a = avg(s.id);
    if (a == null) return 'skip';
    if (a < PASS) return 'repeat';
    return s.grade >= LAST ? 'graduate' : 'promote';
  };
  const action = (s: Student) => actions[s.id] ?? suggested(s);

  async function apply() {
    const todo = list.filter((s) => action(s) !== 'skip' && action(s) !== 'repeat');
    if (todo.length === 0) { setMsg({ k: 'error', t: 'Nobody to move. Students without marks are skipped.' }); return; }
    if (!window.confirm(`Promote / graduate ${todo.length} student(s)? Students marked “repeat” or “skip” stay where they are.`)) return;
    setBusy(true); setMsg(null);
    let done = 0;
    try {
      for (const s of todo) {
        if (action(s) === 'graduate') {
          const { error } = await supabase.rpc('archive_student', { sid: s.id, exit_kind: 'graduated', dest: null, why: 'Completed the last grade', notes: null });
          if (error) throw error;
        } else {
          const { full_name, gender, section, date_of_birth, guardian_name, guardian_phone, address, status, photo_path } = s;
          await updateStudent(s.id, { full_name, gender, grade: s.grade + 1, section, date_of_birth, guardian_name, guardian_phone, address, status, photo_path });
        }
        done++;
      }
      await supabase.rpc('log_event', { evt: 'PROMOTION', info: `Grade ${grade}${section}: ${done} student(s) moved (${year})` });
      setMsg({ k: 'ok', t: `${done} student(s) moved.` });
      setActions({});
      await load(); onDone();
    } catch (e) {
      setMsg({ k: 'error', t: `${done} moved before an error: ${friendlyError(e, 'Could not finish.')}` });
      await load(); onDone();
    } finally { setBusy(false); }
  }

  return (
    <Panel title="Promotion · ተማሪዎችን ወደ ቀጣይ ክፍል ማሳደግ" hint={`Suggestion: an average of ${PASS}+ for ${year || 'this year'} is promoted, lower repeats, grade ${LAST} graduates (and is archived). You can change each student before applying. Promote the highest grade first so sections do not mix.`}>
      {msg && <Notice kind={msg.k}>{msg.t}</Notice>}
      <div className="flex flex-wrap gap-3 items-end">
        <label className="text-sm font-medium text-slate-700">From grade<select className={inputCls} value={grade} onChange={(e) => setGrade(e.target.value)}>{GRADES.map((g) => <option key={g} value={g}>Grade {g}</option>)}</select></label>
        <label className="text-sm font-medium text-slate-700">Section<select className={inputCls} value={section} onChange={(e) => setSection(e.target.value)}><option value="">All</option>{SECTIONS.map((x) => <option key={x}>{x}</option>)}</select></label>
        <button disabled={busy} onClick={apply} className={btn}>{busy ? 'Working…' : 'Apply'}</button>
      </div>
      <table className="w-full text-sm">
        <thead><tr className="text-left text-slate-500 border-b"><th className="py-2">Student</th><th>Class</th><th>Average</th><th>Decision</th></tr></thead>
        <tbody>
          {list.map((s) => {
            const a = avg(s.id);
            return (
              <tr key={s.id} className="border-b border-slate-50">
                <td className="py-2">{s.full_name}</td><td>{s.grade}{s.section}</td>
                <td className={a != null && a < PASS ? 'text-rose-600 font-semibold' : ''}>{a == null ? '—' : a.toFixed(1)}</td>
                <td>
                  <select className="rounded-lg border border-slate-300 px-2 py-1 text-sm" value={action(s)} onChange={(e) => setActions({ ...actions, [s.id]: e.target.value as Action })}>
                    {s.grade < LAST && <option value="promote">Promote to Grade {s.grade + 1}</option>}
                    {s.grade >= LAST && <option value="graduate">Graduate</option>}
                    <option value="repeat">Repeat the grade</option>
                    <option value="skip">Skip (no marks)</option>
                  </select>
                </td>
              </tr>
            );
          })}
          {list.length === 0 && <tr><td colSpan={4} className="py-6 text-center text-slate-400">No active students in this class.</td></tr>}
        </tbody>
      </table>
    </Panel>
  );
}
