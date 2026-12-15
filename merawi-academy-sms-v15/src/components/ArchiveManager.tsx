import { useCallback, useEffect, useState } from 'react';
import { Printer } from 'lucide-react';
import { listRows, type Row } from '@/lib/admin';
import { fetchStudents } from '@/lib/api';
import { escapeHtml, printHtml } from '@/lib/csv';
import { friendlyError } from '@/lib/errors';
import { ethDate } from '@/lib/ethDate';
import { supabase } from '@/lib/supabase';
import { SCHOOL_NAME } from '@/lib/brand';
import type { Student } from '@/lib/types';
import { Panel, Notice, inputCls, btn } from '@/components/ui';

/** Graduates & transferred students archive, with a printable transfer / graduation letter. */
export default function ArchiveManager({ onDone }: { onDone: () => void }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [sid, setSid] = useState('');
  const [kind, setKind] = useState<'transferred' | 'graduated'>('transferred');
  const [dest, setDest] = useState('');
  const [why, setWhy] = useState('');
  const [msg, setMsg] = useState<{ k: 'ok' | 'error'; t: string } | null>(null);

  const load = useCallback(async () => {
    try { const [a, s] = await Promise.all([listRows('alumni_records'), fetchStudents()]); setRows(a.reverse()); setStudents(s.filter((x) => x.status === 'active')); }
    catch (e) { setMsg({ k: 'error', t: friendlyError(e, 'Could not load the archive.') }); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function archive(e: React.FormEvent) {
    e.preventDefault();
    if (!window.confirm('Move this student out of the active list? Their marks and history are kept.')) return;
    const { error } = await supabase.rpc('archive_student', { sid, exit_kind: kind, dest: dest || null, why: why || null, notes: null });
    if (error) return setMsg({ k: 'error', t: friendlyError(error) });
    setMsg({ k: 'ok', t: 'Student archived.' }); setSid(''); setDest(''); setWhy(''); await load(); onDone();
  }

  function letter(r: Row) {
    const tr = r.kind === 'transferred';
    printHtml(tr ? 'Transfer letter' : 'Graduation certificate', `
      <div style="max-width:680px;margin:0 auto;line-height:1.7">
        <h2 style="text-align:center">${escapeHtml(SCHOOL_NAME)}</h2>
        <h3 style="text-align:center;text-decoration:underline">${tr ? 'TRANSFER LETTER / የመሸኛ ደብዳቤ' : 'GRADUATION CERTIFICATE / የምረቃ ምስክር ወረቀት'}</h3>
        <p>Date: ${escapeHtml(ethDate(r.exit_date))}</p>
        ${tr && r.destination_school ? `<p>To: <b>${escapeHtml(r.destination_school)}</b></p>` : ''}
        <p>This is to certify that <b>${escapeHtml(r.full_name)}</b>${r.date_of_birth ? ` (born ${escapeHtml(ethDate(r.date_of_birth))})` : ''} was a student of this school and
        ${tr ? `is transferred after completing Grade <b>${escapeHtml(r.last_grade)}</b> studies` : `successfully completed Grade <b>${escapeHtml(r.last_grade)}</b>`}
        in the ${escapeHtml(r.academic_year)} academic year${r.average != null ? ` with an average of <b>${escapeHtml(r.average)}%</b>` : ''}.</p>
        ${tr && r.reason ? `<p>Reason for transfer: ${escapeHtml(r.reason)}</p>` : ''}
        <p>${tr ? 'We kindly request you to admit the student.' : 'We wish the graduate every success.'}</p>
        <p style="margin-top:56px">Director: ______________________ &nbsp;&nbsp; Stamp: __________</p>
      </div>`);
  }

  return (
    <div className="space-y-4">
      <Panel title="Archive a student · ተመራቂ / ተዛዋሪ" hint="Moves a student out of the active list and keeps a permanent record. Graduating a whole grade is easier through Promotion.">
        {msg && <Notice kind={msg.k}>{msg.t}</Notice>}
        <form onSubmit={archive} className="grid sm:grid-cols-5 gap-3 items-end">
          <label className="sm:col-span-2 text-sm font-medium text-slate-700">Student<select required className={inputCls} value={sid} onChange={(e) => setSid(e.target.value)}><option value="">Select…</option>{students.map((s) => <option key={s.id} value={s.id}>{s.full_name} (Grade {s.grade}{s.section})</option>)}</select></label>
          <label className="text-sm font-medium text-slate-700">Type<select className={inputCls} value={kind} onChange={(e) => setKind(e.target.value as 'transferred' | 'graduated')}><option value="transferred">Transferred</option><option value="graduated">Graduated</option></select></label>
          {kind === 'transferred' && <label className="text-sm font-medium text-slate-700">New school<input className={inputCls} value={dest} onChange={(e) => setDest(e.target.value)} /></label>}
          <label className="text-sm font-medium text-slate-700">Reason<input className={inputCls} value={why} onChange={(e) => setWhy(e.target.value)} /></label>
          <button className={btn}>Archive</button>
        </form>
      </Panel>
      <Panel title={`Archive (${rows.length})`}>
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="text-left text-slate-500 border-b"><th className="py-2">Name</th><th>Type</th><th>Last grade</th><th>Year</th><th>Date</th><th>Destination</th><th /></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={String(r.id)} className="border-b border-slate-50">
                <td className="py-2">{String(r.full_name)}</td><td>{String(r.kind)}</td><td>{String(r.last_grade ?? '—')}</td><td>{String(r.academic_year ?? '—')}</td><td>{ethDate(r.exit_date)}</td><td>{String(r.destination_school ?? '—')}</td>
                <td className="text-right"><button onClick={() => letter(r)} className="px-2 py-1 text-teal-700 font-semibold"><Printer className="w-4 h-4 inline mr-1" />{r.kind === 'transferred' ? 'Transfer letter' : 'Certificate'}</button></td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={7} className="py-6 text-center text-slate-400">Nobody archived yet.</td></tr>}
          </tbody>
        </table></div>
      </Panel>
    </div>
  );
}
