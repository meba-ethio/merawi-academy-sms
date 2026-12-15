import { useState } from 'react';
import { Download } from 'lucide-react';
import { downloadCsv, downloadJson } from '@/lib/csv';
import { friendlyError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { Panel, Notice, btn, btnGhost } from '@/components/ui';

const GROUPS: { label: string; tables: string[] }[] = [
  { label: 'People', tables: ['students', 'teachers', 'staff_members', 'app_users', 'parent_students', 'alumni_records', 'admission_requests'] },
  { label: 'Academics', tables: ['classes', 'courses', 'departments', 'class_assignments', 'class_schedule', 'exam_schedule', 'marks', 'attendance', 'report_remarks', 'grade_locks', 'lesson_plans', 'school_events'] },
  { label: 'Money', tables: ['fees', 'payments', 'payment_submissions', 'scholarships', 'payroll', 'ledger_entries', 'transport_routes', 'student_transport'] },
  { label: 'Other', tables: ['branches', 'inventory_items', 'library_books', 'library_loans', 'discipline_records', 'teacher_evaluations', 'substitutions', 'parent_feedback', 'announcements', 'materials', 'school_settings'] },
];

async function fetchAll(table: string): Promise<Record<string, unknown>[]> {
  const out: Record<string, unknown>[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from(table).select('*').range(from, from + 999);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}

/** Full backup (one JSON file) or a CSV per table. Admin only (the database refuses everyone else). */
export default function BackupExport() {
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ k: 'ok' | 'error'; t: string } | null>(null);
  const stamp = new Date().toISOString().slice(0, 10);

  async function full() {
    setBusy('all'); setMsg(null);
    const data: Record<string, unknown[]> = {}; const skipped: string[] = [];
    for (const t of GROUPS.flatMap((g) => g.tables)) {
      try { data[t] = await fetchAll(t); } catch { skipped.push(t); }
    }
    downloadJson(`school-backup-${stamp}.json`, { exported_at: new Date().toISOString(), tables: data });
    await supabase.rpc('log_event', { evt: 'EXPORT', info: `Full backup (${Object.keys(data).length} tables)` });
    setMsg({ k: skipped.length ? 'error' : 'ok', t: skipped.length ? `Backup saved, but these tables could not be read: ${skipped.join(', ')}` : 'Full backup downloaded. Keep it somewhere safe.' });
    setBusy(null);
  }
  async function one(t: string) {
    setBusy(t); setMsg(null);
    try {
      const rows = await fetchAll(t);
      if (rows.length === 0) setMsg({ k: 'error', t: `${t} is empty.` }); else { downloadCsv(`${t}-${stamp}.csv`, rows); await supabase.rpc('log_event', { evt: 'EXPORT', info: `${t} (${rows.length} rows)` }); }
    } catch (e) { setMsg({ k: 'error', t: friendlyError(e, `Could not export ${t}.`) }); }
    setBusy(null);
  }

  return (
    <Panel title="Backup & Export · ምትኬና ወደ ውጭ ማውጣት" hint="A full backup is a single JSON file with every table. CSV files open in Excel. Every export is written to the audit log. Also enable daily backups in the Supabase dashboard." actions={<button disabled={!!busy} onClick={full} className={btn}><Download className="w-4 h-4 inline mr-1" />{busy === 'all' ? 'Preparing…' : 'Download full backup'}</button>}>
      {msg && <Notice kind={msg.k}>{msg.t}</Notice>}
      {GROUPS.map((g) => (
        <div key={g.label}>
          <h3 className="text-sm font-semibold text-slate-700 mb-2">{g.label}</h3>
          <div className="flex flex-wrap gap-2">{g.tables.map((t) => <button key={t} disabled={!!busy} onClick={() => one(t)} className={btnGhost}>{busy === t ? '…' : t} CSV</button>)}</div>
        </div>
      ))}
    </Panel>
  );
}
