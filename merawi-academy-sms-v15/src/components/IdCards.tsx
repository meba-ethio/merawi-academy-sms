import { useEffect, useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import StudentAvatar from '@/components/StudentAvatar';
import Logo from '@/components/Logo';
import { listRows, type Row } from '@/lib/admin';
import { fetchCurrentYear, fetchStudents } from '@/lib/api';
import { friendlyError } from '@/lib/errors';
import { GRADES, SECTIONS } from '@/lib/constants';
import { SCHOOL_NAME } from '@/lib/brand';
import type { Student } from '@/lib/types';
import { Panel, Notice, inputCls, btnGhost } from '@/components/ui';

/** Printable ID cards (8 per A4 page) for students of a class or for all teachers. */
export default function IdCards() {
  const [who, setWho] = useState<'students' | 'teachers'>('students');
  const [students, setStudents] = useState<Student[]>([]);
  const [teachers, setTeachers] = useState<Row[]>([]);
  const [year, setYear] = useState('');
  const [grade, setGrade] = useState('1');
  const [section, setSection] = useState('');
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    Promise.all([fetchStudents(), listRows('teachers'), fetchCurrentYear()]).then(([s, t, y]) => { setStudents(s); setTeachers(t); setYear(y); }).catch((e) => setErr(friendlyError(e)));
  }, []);
  const list = useMemo(() => students.filter((s) => s.status === 'active' && s.grade === Number(grade) && (!section || s.section === section)), [students, grade, section]);
  const t = teachers.filter((x) => x.status === 'active');

  return (
    <Panel title="ID Cards · መታወቂያ ካርድ" actions={<button onClick={() => window.print()} className={btnGhost}><Printer className="w-4 h-4 inline mr-1" />Print cards</button>}>
      {err && <Notice kind="error">{err}</Notice>}
      <div className="flex flex-wrap gap-3 items-end print:hidden">
        <label className="text-sm font-medium text-slate-700">Cards for<select className={inputCls} value={who} onChange={(e) => setWho(e.target.value as 'students' | 'teachers')}><option value="students">Students</option><option value="teachers">Teachers</option></select></label>
        {who === 'students' && <>
          <label className="text-sm font-medium text-slate-700">Grade<select className={inputCls} value={grade} onChange={(e) => setGrade(e.target.value)}>{GRADES.map((g) => <option key={g} value={g}>Grade {g}</option>)}</select></label>
          <label className="text-sm font-medium text-slate-700">Section<select className={inputCls} value={section} onChange={(e) => setSection(e.target.value)}><option value="">All</option>{SECTIONS.map((s) => <option key={s}>{s}</option>)}</select></label>
        </>}
      </div>
      <div className="grid sm:grid-cols-2 gap-3 id-cards">
        {(who === 'students' ? list.map((s) => ({ key: s.id, name: s.full_name, line: `Grade ${s.grade}${s.section}`, extra: `ID: ${s.id.slice(0, 8).toUpperCase()}`, student: s })) : t.map((x) => ({ key: String(x.id), name: String(x.full_name), line: 'Teacher', extra: String(x.phone ?? ''), student: null as Student | null }))).map((c) => (
          <div key={c.key} className="border-2 border-teal-600 rounded-xl p-3 flex gap-3 items-center bg-white break-inside-avoid">
            {c.student ? <StudentAvatar student={c.student} className="w-16 h-16 text-lg" /> : <div className="w-16 h-16 rounded-full bg-teal-600 text-white flex items-center justify-center text-xl font-bold shrink-0">{c.name[0]}</div>}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-teal-700"><Logo className="w-5 h-5" /><span className="truncate">{SCHOOL_NAME}</span></div>
              <p className="font-bold text-slate-900 truncate">{c.name}</p>
              <p className="text-xs text-slate-600">{c.line} · {year}</p>
              <p className="text-[11px] text-slate-400">{c.extra}</p>
            </div>
          </div>
        ))}
      </div>
      {(who === 'students' ? list.length : t.length) === 0 && <p className="text-sm text-slate-400 text-center py-6">Nobody to show.</p>}
    </Panel>
  );
}
