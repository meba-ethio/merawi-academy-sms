import { useCallback, useEffect, useState } from 'react';
import { Copy, MessageSquare } from 'lucide-react';
import { listRows, saveRow, type Row } from '@/lib/admin';
import { friendlyError } from '@/lib/errors';
import { GRADES, SECTIONS } from '@/lib/constants';
import { ethDateTime } from '@/lib/ethDate';
import { supabase } from '@/lib/supabase';
import { Panel, Notice, inputCls, btn } from '@/components/ui';

const AUDIENCES = [
  { id: 'all_parents', label: 'All parents / guardians' },
  { id: 'grade', label: 'Parents of one grade (or section)' },
  { id: 'unpaid', label: 'Parents with an unpaid fee balance' },
  { id: 'teachers', label: 'All active teachers' },
];

/**
 * Queues one SMS per recipient (sms_outbox) AND posts an in-app notification to every recipient that has a login.
 * Sending the queued SMS needs a gateway: open them in the phone's SMS app from here, or connect an SMS provider
 * (e.g. an Edge Function that reads `sms_outbox where status='queued'`) — see docs/ADMIN_FEATURES.md.
 */
export default function BulkSms() {
  const [aud, setAud] = useState('all_parents');
  const [grade, setGrade] = useState('1');
  const [section, setSection] = useState('');
  const [title, setTitle] = useState('Announcement');
  const [body, setBody] = useState('');
  const [outbox, setOutbox] = useState<Row[]>([]);
  const [history, setHistory] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ k: 'ok' | 'error'; t: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const [o, h] = await Promise.all([listRows('sms_outbox'), listRows('bulk_messages')]);
      setOutbox(o.filter((r) => r.status === 'queued').reverse()); setHistory(h.reverse());
    } catch (e) { setMsg({ k: 'error', t: friendlyError(e, 'Could not load messages.') }); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!window.confirm('Send this message to the selected group?')) return;
    setBusy(true);
    const { data, error } = await supabase.rpc('send_bulk_message', { aud, msg_title: title, msg_body: body, aud_grade: aud === 'grade' ? Number(grade) : null, aud_section: aud === 'grade' ? section : null });
    setBusy(false);
    if (error) return setMsg({ k: 'error', t: friendlyError(error) });
    setMsg({ k: 'ok', t: `${data ?? 0} SMS queued. People who have a login also received an in-app notification.` });
    setBody(''); load();
  }
  const copyNumbers = async () => { try { await navigator.clipboard.writeText(Array.from(new Set(outbox.map((o) => String(o.phone)))).join(', ')); setMsg({ k: 'ok', t: 'Phone numbers copied.' }); } catch { setMsg({ k: 'error', t: 'Copy is blocked by the browser.' }); } };
  const markSent = async (r: Row) => { try { await saveRow('sms_outbox', { status: 'sent' }, String(r.id)); load(); } catch (e) { setMsg({ k: 'error', t: friendlyError(e) }); } };

  return (
    <div className="space-y-4">
      <Panel title="Bulk SMS · የጅምላ መልዕክት" hint="Write once, reach a whole group. Each message also appears in the notification bell of recipients who have a login.">
        {msg && <Notice kind={msg.k}>{msg.t}</Notice>}
        <form onSubmit={send} className="space-y-3 max-w-xl">
          <label className="block text-sm font-medium text-slate-700">Send to<select className={inputCls} value={aud} onChange={(e) => setAud(e.target.value)}>{AUDIENCES.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></label>
          {aud === 'grade' && (
            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm font-medium text-slate-700">Grade<select className={inputCls} value={grade} onChange={(e) => setGrade(e.target.value)}>{GRADES.map((g) => <option key={g} value={g}>Grade {g}</option>)}</select></label>
              <label className="text-sm font-medium text-slate-700">Section<select className={inputCls} value={section} onChange={(e) => setSection(e.target.value)}><option value="">All</option>{SECTIONS.map((s) => <option key={s}>{s}</option>)}</select></label>
            </div>
          )}
          <label className="block text-sm font-medium text-slate-700">Title (for the notification)<input required className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
          <label className="block text-sm font-medium text-slate-700">Message<textarea required rows={4} maxLength={600} className={inputCls} value={body} onChange={(e) => setBody(e.target.value)} /><span className="text-xs text-slate-400">{body.length}/600</span></label>
          <button disabled={busy} className={btn}><MessageSquare className="w-4 h-4 inline mr-1" />{busy ? 'Sending…' : 'Send'}</button>
        </form>
      </Panel>
      <Panel title={`SMS waiting to be delivered (${outbox.length})`} actions={outbox.length > 0 && <button onClick={copyNumbers} className="px-3 py-2 rounded-lg text-sm font-semibold border border-slate-200 text-slate-600"><Copy className="w-4 h-4 inline mr-1" />Copy all numbers</button>}>
        <table className="w-full text-sm"><tbody>
          {outbox.slice(0, 100).map((o) => (
            <tr key={String(o.id)} className="border-b border-slate-50">
              <td className="py-2">{String(o.recipient_name ?? '')}</td><td>{String(o.phone)}</td>
              <td className="text-right whitespace-nowrap">
                <a href={`sms:${encodeURIComponent(String(o.phone))}?body=${encodeURIComponent(String(o.body))}`} className="px-2 py-1 text-teal-700 font-semibold">Open in SMS app</a>
                <button onClick={() => markSent(o)} className="px-2 py-1 text-slate-500 hover:text-emerald-600">Mark sent</button>
              </td>
            </tr>
          ))}
          {outbox.length === 0 && <tr><td className="py-6 text-center text-slate-400">Nothing queued.</td></tr>}
        </tbody></table>
        {outbox.length > 100 && <p className="text-xs text-slate-400">Showing the first 100 of {outbox.length}.</p>}
      </Panel>
      <Panel title="Sent history">
        <table className="w-full text-sm"><tbody>
          {history.slice(0, 30).map((h) => <tr key={String(h.id)} className="border-b border-slate-50"><td className="py-2">{ethDateTime(h.created_at)}</td><td>{String(h.audience)}</td><td>{String(h.title)}</td><td className="text-slate-500">{String(h.recipients)} recipients</td></tr>)}
          {history.length === 0 && <tr><td className="py-6 text-center text-slate-400">No messages sent yet.</td></tr>}
        </tbody></table>
      </Panel>
    </div>
  );
}
