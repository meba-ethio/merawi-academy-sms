import { useState } from 'react';
import { GRADES } from '@/lib/constants';
import { supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/errors';
import { inputCls, btn, Notice } from '@/components/ui';
import { SCHOOL_NAME } from '@/lib/brand';

/** Public application form (no sign-in). Anonymous visitors can only create a "pending" request. */
export default function AdmissionApply({ onBack }: { onBack: () => void }) {
  const [v, setV] = useState({ full_name: '', gender: 'M', grade: '1', date_of_birth: '', guardian_name: '', guardian_phone: '', address: '', previous_school: '', note: '' });
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle');
  const [err, setErr] = useState<string | null>(null);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState('sending'); setErr(null);
    const { error } = await supabase.from('admission_requests').insert({ ...v, grade: Number(v.grade), date_of_birth: v.date_of_birth || null });
    if (error) { setErr(friendlyError(error, 'Could not send the application. Please try again.')); setState('idle'); } else setState('done');
  }

  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4">
      <div className="max-w-xl mx-auto bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
        <button onClick={onBack} className="text-sm font-semibold text-teal-700">← Back to home</button>
        <h1 className="text-xl font-bold text-slate-900">Apply for admission · {SCHOOL_NAME}</h1>
        {state === 'done' ? (
          <Notice kind="ok">Thank you! Your application was received. The school will contact the guardian by phone.</Notice>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <label className="block text-sm font-medium text-slate-700">Student full name<input required className={inputCls} value={v.full_name} onChange={set('full_name')} /></label>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-sm font-medium text-slate-700">Gender<select className={inputCls} value={v.gender} onChange={set('gender')}><option value="M">Male</option><option value="F">Female</option></select></label>
              <label className="text-sm font-medium text-slate-700">Grade applying for<select className={inputCls} value={v.grade} onChange={set('grade')}>{GRADES.map((g) => <option key={g} value={g}>{g}</option>)}</select></label>
              <label className="text-sm font-medium text-slate-700">Date of birth<input type="date" className={inputCls} value={v.date_of_birth} onChange={set('date_of_birth')} /></label>
            </div>
            <label className="block text-sm font-medium text-slate-700">Guardian name<input required className={inputCls} value={v.guardian_name} onChange={set('guardian_name')} /></label>
            <label className="block text-sm font-medium text-slate-700">Guardian phone<input required className={inputCls} value={v.guardian_phone} onChange={set('guardian_phone')} /></label>
            <label className="block text-sm font-medium text-slate-700">Address<input className={inputCls} value={v.address} onChange={set('address')} /></label>
            <label className="block text-sm font-medium text-slate-700">Previous school (if any)<input className={inputCls} value={v.previous_school} onChange={set('previous_school')} /></label>
            <label className="block text-sm font-medium text-slate-700">Anything else we should know<textarea rows={2} className={inputCls} value={v.note} onChange={set('note')} /></label>
            {err && <p className="text-sm text-rose-600">{err}</p>}
            <button disabled={state === 'sending'} className={btn}>{state === 'sending' ? 'Sending…' : 'Send application'}</button>
          </form>
        )}
      </div>
    </div>
  );
}
