import { useEffect, useState, type FormEvent } from 'react';
import { energyApi } from '../services/gameplayApi';
import { MAX_ENERGY_CAPACITY, MAX_ENERGY_RECOVERY_MINUTES, type EnergySettings } from '../types/energy';
import { citySettingButton as button, citySettingInput as field } from './CitySettingsPanel';

export function EnergySettingsPanel() {
  const [settings, setSettings] = useState<EnergySettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;
    energyApi.settings().then((value) => {
      if (active) setSettings(value);
    }).catch((issue) => {
      if (active) setError(issue instanceof Error ? issue.message : 'Không tải được cấu hình năng lượng.');
    });
    return () => { active = false; };
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!settings || saving) return;
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      setSettings(await energyApi.save(settings));
      setSaved(true);
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'Không lưu được cấu hình năng lượng.');
    } finally {
      setSaving(false);
    }
  }

  const fields = [
    ['capacity', 'Năng lượng mặc định và tối đa', MAX_ENERGY_CAPACITY],
    ['costPerQuestion', 'Năng lượng tốn mỗi câu', settings?.capacity || MAX_ENERGY_CAPACITY],
    ['recoveryAmount', 'Năng lượng hồi mỗi lần', settings?.capacity || MAX_ENERGY_CAPACITY],
    ['recoveryMinutes', 'Thời gian hồi (phút)', MAX_ENERGY_RECOVERY_MINUTES],
  ] as const;

  return <section aria-labelledby="energy-settings-title" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
    <h2 id="energy-settings-title" className="font-extrabold">Năng lượng</h2>
    {settings ? <form className="space-y-3 text-sm" onSubmit={save}>
      <div className="grid gap-2 sm:grid-cols-2">
        {fields.map(([key, label, max]) => <label key={key}>{label}
          <input className={field} type="number" min={1} max={max} required disabled={saving}
            value={Number.isNaN(settings[key]) ? '' : settings[key]} onChange={(event) => {
              setSettings({ ...settings, [key]: event.target.valueAsNumber });
              setSaved(false);
            }} />
        </label>)}
      </div>
      <p className="text-slate-600">Mỗi bài trừ tối đa một thanh năng lượng. Quy định mới áp dụng khi học sinh bắt đầu bài mới.</p>
      <button type="submit" className={button} disabled={saving}>{saving ? 'Đang lưu…' : 'Lưu năng lượng'}</button>
    </form> : !error && <p role="status" className="text-sm text-slate-600">Đang tải cấu hình năng lượng…</p>}
    {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
    {saved && <p role="status" className="text-sm text-emerald-700">Đã lưu cấu hình năng lượng.</p>}
  </section>;
}
