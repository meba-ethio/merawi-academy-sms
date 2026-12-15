/** Small helpers to download data from the browser (CSV / JSON). */
const esc = (v: unknown) => {
  const s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return '';
  const cols = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
  return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\r\n');
}

function save(name: string, text: string, type: string) {
  // the BOM makes Excel read Amharic text correctly
  const blob = new Blob([type.includes('csv') ? '\ufeff' + text : text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export const downloadCsv = (name: string, rows: Record<string, unknown>[]) => save(name, toCsv(rows), 'text/csv;charset=utf-8');
export const downloadJson = (name: string, data: unknown) => save(name, JSON.stringify(data, null, 2), 'application/json');

/** Opens a print-ready page in a new window. */
export function printHtml(title: string, body: string, extraCss = '') {
  const w = window.open('', '_blank');
  if (!w) { window.alert('Please allow pop-ups to print.'); return; }
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${title}</title><style>
    body{font-family:system-ui,'Nyala','Abyssinica SIL',sans-serif;margin:24px;color:#0f172a}
    h1,h2,h3{margin:0 0 8px} table{border-collapse:collapse;width:100%} td,th{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;font-size:13px}
    ${extraCss} @media print{.noprint{display:none}}</style></head><body>${body}
    <p class="noprint" style="margin-top:20px"><button onclick="window.print()">Print</button></p></body></html>`);
  w.document.close();
}
export const escapeHtml = (v: unknown) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
