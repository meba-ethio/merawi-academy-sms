import { useCallback, useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { listRows, saveRow, type Row } from '@/lib/admin';
import { friendlyError } from '@/lib/errors';
import { SECTIONS } from '@/lib/constants';
import { ethDate } from '@/lib/ethDate';
import { supabase } from '@/lib/supabase';
import { Panel, Notice } from '@/components/ui';

export default function AdmissionRequests({ onDone }: { onDone: () => void }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [sections, setSections] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ k: 'ok' | 'error'; t: string } | null>(null);
  const load = useCallback(async () => {
    try { setRows((await listRows('admission_requests')).reverse()); } catch (e) { setMsg({ k: 'error', t: friendlyError(e, 'Could not load requests.') }); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function approve(r: Row) {
    const { error } = await supabase.rpc('approve_admission', { req_id: r.id, sec: sections[String(r.id)] ?? 'A' });
    if (error) return setMsg({ k: 'error', t: friendlyError(error) });
    setMsg({ k: 'ok', t: `${r.full_name} was registered as a student.` });
    await load(); onDone();
  }
  async function reject(r: Row) {
    const note = window.prompt('Reason for rejecting (shown only to administrators):', '');
    if (note === null) return;
    try { await saveRow('admission_requests', { status: 'rejected', admin_note: note, reviewed_at: new Date().toISOString() }, String(r.id)); await load(); }
    catch (e) { setMsg({ k: 'error', t: friendlyError(e) }); }
  }

  const pending = rows.filter((r) => r.status === 'pending');
  return (
    <Panel title={`Online Admission Requests · የኦንላይን ምዝገባ (${pending.length} pending)`} hint="Parents apply from the public home page (Apply for admission). Approving creates the student record.">
      {msg && <Notice kind={msg.k}>{msg.t}</Notice>}
      <div className="overflow-x-auto"><table className="w-full text-sm">
        <thead><tr className="text-left text-slate-500 border-b"><th className="py-2">Applicant</th><th>Grade</th><th>Guardian</th><th>Applied</th><th>Status</th><th /></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={String(r.id)} className="border-b border-slate-50 align-top">
              <td className="py-2"><p className="font-medium">{String(r.full_name)}</p><p className="text-xs text-slate-500">{r.previous_school ? `From: ${r.previous_school}` : ''} {r.note ? `· ${r.note}` : ''}</p></td>
              <td>{String(r.grade)}</td>
              <td>{String(r.guardian_name ?? '—')}<p className="text-xs text-slate-500">{String(r.guardian_phone ?? '')}</p></td>
              <td>{ethDate(r.created_at)}</td>
              <td><span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${r.status === 'approved' ? 'bg-emerald-50 text-emerald-700' : r.status === 'rejected' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'}`}>{String(r.status)}</span></td>
              <td className="text-right whitespace-nowrap">
                {r.status === 'pending' && (<>
                  <select className="rounded-lg border border-slate-300 px-2 py-1 text-sm mr-2" value={sections[String(r.id)] ?? 'A'} onChange={(e) => setSections({ ...sections, [String(r.id)]: e.target.value })}>{SECTIONS.map((s) => <option key={s}>{s}</option>)}</select>
                  <button onClick={() => approve(r)} className="p-2 text-emerald-600" aria-label="Approve"><Check className="w-4 h-4" /></button>
                  <button onClick={() => reject(r)} className="p-2 text-rose-600" aria-label="Reject"><X className="w-4 h-4" /></button>
                </>)}
              </td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={6} className="py-8 text-center text-slate-400">No requests yet.</td></tr>}
        </tbody>
      </table></div>
    </Panel>
  );
}
