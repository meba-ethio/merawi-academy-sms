import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { listRows, type Row } from '@/lib/admin';
import { downloadCsv, escapeHtml, printHtml } from '@/lib/csv';
import { friendlyError } from '@/lib/errors';
import { Panel, Notice, inputCls, btnGhost, money } from '@/components/ui';

const ym = (d: unknown) => String(d ?? '').slice(0, 7);

/** Income (fee payments + other income) against expenses (paid salaries + other expenses) for a date range. */
export default function FinanceReport() {
  const [rows, setRows] = useState<Record<string, Row[]>>({});
  const [from, setFrom] = useState(`${new Date().getFullYear()}-01-01`);
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const [branch, setBranch] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const names = ['payments', 'ledger_entries', 'payroll', 'staff_members', 'branches'];
      const res = await Promise.allSettled(names.map(listRows));
      setRows(Object.fromEntries(names.map((n, i) => [n, res[i].status === 'fulfilled' ? (res[i] as PromiseFulfilledResult<Row[]>).value : []])));
      setErr(res.some((r) => r.status === 'rejected') ? 'Some data could not be loaded — apply the latest database migration.' : null);
    } catch (e) { setErr(friendlyError(e)); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const rep = useMemo(() => {
    const inRange = (d: unknown) => { const s = String(d ?? '').slice(0, 10); return s >= from && s <= to; };
    const okBranch = (r: Row) => !branch || r.branch_id === branch;
    const staffBranch = new Map((rows.staff_members ?? []).map((s) => [String(s.id), s.branch_id]));
    const lines: { date: string; kind: 'income' | 'expense'; category: string; amount: number; note: string }[] = [];
    (rows.payments ?? []).filter((p) => inRange(p.paid_at) && okBranch(p)).forEach((p) => lines.push({ date: String(p.paid_at).slice(0, 10), kind: 'income', category: 'School fees', amount: Number(p.amount), note: String(p.receipt_no ?? '') }));
    (rows.ledger_entries ?? []).filter((l) => inRange(l.entry_date) && okBranch(l)).forEach((l) => lines.push({ date: String(l.entry_date), kind: l.kind as 'income' | 'expense', category: String(l.category), amount: Number(l.amount), note: String(l.description ?? '') }));
    (rows.payroll ?? []).filter((p) => p.paid && inRange(p.created_at) && (!branch || staffBranch.get(String(p.staff_id)) === branch)).forEach((p) => lines.push({ date: String(p.created_at).slice(0, 10), kind: 'expense', category: 'Salaries', amount: Number(p.base_salary ?? 0) + Number(p.allowances ?? 0) - Number(p.deductions ?? 0), note: String(p.month ?? '') }));
    lines.sort((a, b) => a.date.localeCompare(b.date));
    const sum = (k: string) => lines.filter((l) => l.kind === k).reduce((a, l) => a + l.amount, 0);
    const byCat = (k: string) => Object.entries(lines.filter((l) => l.kind === k).reduce<Record<string, number>>((a, l) => ({ ...a, [l.category]: (a[l.category] ?? 0) + l.amount }), {})).sort((a, b) => b[1] - a[1]);
    const months = Array.from(new Set(lines.map((l) => ym(l.date)))).sort().map((m) => ({ m, inc: lines.filter((l) => ym(l.date) === m && l.kind === 'income').reduce((a, l) => a + l.amount, 0), exp: lines.filter((l) => ym(l.date) === m && l.kind === 'expense').reduce((a, l) => a + l.amount, 0) }));
    return { lines, income: sum('income'), expense: sum('expense'), inc: byCat('income'), exp: byCat('expense'), months };
  }, [rows, from, to, branch]);

  const csv = () => downloadCsv(`finance-${from}_${to}.csv`, rep.lines.map((l) => ({ Date: l.date, Type: l.kind, Category: l.category, Amount: l.amount, Note: l.note })));
  const print = () => printHtml('Income & expense report', `<h2>Income &amp; expense report</h2><p>${from} → ${to}</p>
    <table><tr><th>Month</th><th>Income</th><th>Expense</th><th>Net</th></tr>${rep.months.map((m) => `<tr><td>${m.m}</td><td>${money(m.inc)}</td><td>${money(m.exp)}</td><td>${money(m.inc - m.exp)}</td></tr>`).join('')}
    <tr><th>Total</th><th>${money(rep.income)}</th><th>${money(rep.expense)}</th><th>${money(rep.income - rep.expense)}</th></tr></table>
    <h3 style="margin-top:16px">Expenses by category</h3><table>${rep.exp.map(([c, v]) => `<tr><td>${escapeHtml(c)}</td><td>${money(v)}</td></tr>`).join('')}</table>`);
  const net = rep.income - rep.expense;
  const max = Math.max(1, ...rep.months.flatMap((m) => [m.inc, m.exp]));

  return (
    <Panel title="Income & Expense Report · የወጪና ገቢ ሪፖርት" hint="Income = verified fee payments + other income you record. Expenses = salaries marked paid + other expenses you record (Finance Ledger)." actions={<><button onClick={csv} className={btnGhost}><Download className="w-4 h-4 inline mr-1" />CSV</button><button onClick={print} className={btnGhost}><Printer className="w-4 h-4 inline mr-1" />Print</button></>}>
      {err && <Notice kind="error">{err}</Notice>}
      <div className="flex flex-wrap gap-3 items-end">
        <label className="text-sm font-medium text-slate-700">From<input type="date" className={inputCls} value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="text-sm font-medium text-slate-700">To<input type="date" className={inputCls} value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <label className="text-sm font-medium text-slate-700">Branch<select className={inputCls} value={branch} onChange={(e) => setBranch(e.target.value)}><option value="">All branches</option>{(rows.branches ?? []).map((b) => <option key={String(b.id)} value={String(b.id)}>{String(b.name)}</option>)}</select></label>
      </div>
      <div className="grid sm:grid-cols-3 gap-3">
        <div className="rounded-xl bg-emerald-50 p-4"><p className="text-xs text-emerald-700">Income</p><p className="text-xl font-bold text-emerald-800">{money(rep.income)}</p></div>
        <div className="rounded-xl bg-rose-50 p-4"><p className="text-xs text-rose-700">Expenses</p><p className="text-xl font-bold text-rose-800">{money(rep.expense)}</p></div>
        <div className={`rounded-xl p-4 ${net >= 0 ? 'bg-teal-50' : 'bg-amber-50'}`}><p className="text-xs text-slate-600">Net</p><p className="text-xl font-bold text-slate-900">{money(net)}</p></div>
      </div>
      <div className="space-y-2">
        {rep.months.map((m) => (
          <div key={m.m} className="text-xs"><div className="flex justify-between text-slate-500"><span>{m.m}</span><span>{money(m.inc)} / {money(m.exp)}</span></div>
            <div className="h-2 rounded bg-slate-100 overflow-hidden"><div className="h-full bg-emerald-500" style={{ width: `${(m.inc / max) * 100}%` }} /></div>
            <div className="h-2 rounded bg-slate-100 overflow-hidden mt-0.5"><div className="h-full bg-rose-500" style={{ width: `${(m.exp / max) * 100}%` }} /></div></div>
        ))}
        {rep.months.length === 0 && <p className="text-sm text-slate-400 text-center py-4">No transactions in this period.</p>}
      </div>
      <div className="grid sm:grid-cols-2 gap-4 text-sm">
        {[['Income by category', rep.inc], ['Expenses by category', rep.exp]].map(([t, list]) => (
          <div key={String(t)}><h3 className="font-semibold text-slate-700 mb-1">{String(t)}</h3>
            {(list as [string, number][]).map(([c, v]) => <div key={c} className="flex justify-between border-b border-slate-50 py-1"><span>{c}</span><span>{money(v)}</span></div>)}</div>
        ))}
      </div>
    </Panel>
  );
}
