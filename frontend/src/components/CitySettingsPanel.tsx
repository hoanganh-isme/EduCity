import { useEffect, useState, type FormEvent } from 'react';
import { BUILDING_CATALOG } from '../constants/gameConfig';
import { constructionApi } from '../services/gameplayApi';
import { defaultConstruction, type BuildTier } from '../types/cityWorld';

const tierFields: { key: keyof BuildTier; label: string; min: number; max: number }[] = [
  { key: 'coins', label: 'Giá xu', min: 1, max: 100_000 },
  { key: 'diamonds', label: 'Giá kim cương', min: 1, max: 1000 },
  { key: 'seconds', label: 'Thời gian khi dùng xu (giây)', min: 1, max: 604_800 },
  { key: 'score', label: 'Điểm Đồ Sộ khi hoàn thành', min: 0, max: 10_000 },
  { key: 'greenDelta', label: 'Điểm Xanh bị trừ khi hoàn thành (số âm)', min: -100, max: 0 },
];

export const citySettingInput = 'mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2 text-sm';
export const citySettingButton = 'rounded-lg bg-violet-600 px-3 py-2 text-sm font-bold text-white disabled:opacity-50';

export function CitySettingsPanel() {
  const [settings, setSettings] = useState(defaultConstruction);
  const [building, setBuilding] = useState(BUILDING_CATALOG[0].type);
  const [level, setLevel] = useState(1);
  const [tier, setTier] = useState(settings.tiers[building][0]);
  const [earlyCompletion, setEarlyCompletion] = useState(settings.earlyCompletion);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;
    constructionApi.settings().then((value) => {
      if (!active) return;
      setSettings(value);
      setTier(value.tiers[BUILDING_CATALOG[0].type][0]);
      setEarlyCompletion(value.earlyCompletion);
      setBusy(false);
    }).catch((err) => { if (active) setError(err instanceof Error ? err.message : 'Không tải được cấu hình.'); });
    return () => { active = false; };
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      const value = await constructionApi.save(building, level, earlyCompletion, tier);
      setSettings(value);
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu cấu hình.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="mb-3 font-extrabold">Xây dựng công trình</h2>
      <form onSubmit={save} className="space-y-3 text-sm">
        <div className="grid gap-2 sm:grid-cols-2">
          <label>Loại công trình<select className={citySettingInput} value={building} disabled={busy}
            onChange={(event) => { setBuilding(event.target.value); setTier(settings.tiers[event.target.value][level - 1]); }}>
            {BUILDING_CATALOG.map((item) => <option key={item.type} value={item.type}>{item.name}</option>)}
          </select></label>
          <label>Cấp hoàn thành<select className={citySettingInput} value={level} disabled={busy}
            onChange={(event) => { setLevel(Number(event.target.value)); setTier(settings.tiers[building][Number(event.target.value) - 1]); }}>
            {[1, 2, 3].map((item) => <option key={item} value={item}>Lv.{item}</option>)}
          </select></label>
          {tierFields.map(({ key, label, min, max }) => <label key={key}>{label}
            <input className={citySettingInput} required type="number" min={min} max={key === 'greenDelta' && level > 1 ? -1 : max} value={tier[key]}
              onChange={(event) => setTier({ ...tier, [key]: event.target.valueAsNumber })} /></label>)}
        </div>
        <label className="flex items-center gap-2"><input type="checkbox" checked={earlyCompletion}
          onChange={(event) => setEarlyCompletion(event.target.checked)} /> Cho phép dùng kim cương hoàn thành sớm</label>
        <button className={citySettingButton} disabled={busy} type="submit">Lưu xây dựng</button>
        {error && <p role="alert" className="text-rose-700">{error}</p>}
        {saved && <p role="status" className="text-emerald-700">Đã áp dụng cho đơn xây dựng mới.</p>}
      </form>
    </section>
  );
}
