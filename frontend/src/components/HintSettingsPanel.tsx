import { useEffect, useState, type FormEvent } from 'react';
import { hintApi } from '../services/gameplayApi';
import type { HintPolicy } from '../types/timedQuiz';
import { citySettingButton as button, citySettingInput as field } from './CitySettingsPanel';

export function HintSettingsPanel() {
  const [policy, setPolicy] = useState<HintPolicy | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    hintApi.settings().then((result) => { if (live) setPolicy(result); }).catch((err) => {
      if (!live) return;
      setError(true);
      setMessage(err instanceof Error ? err.message : 'Không tải được cấu hình.');
    });
    return () => { live = false; };
  }, []);
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!policy) return;
    setBusy(true);
    try {
      setPolicy(await hintApi.save(policy));
      setError(false);
      setMessage('Đã lưu cho các lượt bắt đầu sau.');
    } catch (err) {
      setError(true);
      setMessage(err instanceof Error ? err.message : 'Không lưu được cấu hình.');
    } finally { setBusy(false); }
  }
  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="font-extrabold">Gợi ý học tập</h2>
      {policy && <form className="space-y-3 text-sm" onSubmit={save}>
        <label className="flex gap-2"><input type="checkbox" checked={policy.freePerQuestion === 1}
          onChange={(e) => setPolicy({ ...policy, freePerQuestion: e.target.checked ? 1 : 0 })} /> Một gợi ý miễn phí mỗi câu</label>
        <label>Giá gợi ý trả xu<input className={field} required min={1} max={1000} type="number" value={policy.paidCost}
          onChange={(e) => setPolicy({ ...policy, paidCost: e.target.valueAsNumber })} /></label>
        <label>Số câu tối đa được mua gợi ý trong một lượt<input className={field} required min={0} max={2} type="number"
          value={policy.maxPaidQuestions} onChange={(e) => setPolicy({ ...policy, maxPaidQuestions: e.target.valueAsNumber })} /></label>
        <button type="submit" className={button} disabled={busy}>Lưu gợi ý</button>
      </form>}
      {message && <p role={error ? 'alert' : 'status'} className={error ? 'text-sm text-rose-700' : 'text-sm text-emerald-700'}>{message}</p>}
    </section>
  );
}
