import { useEffect, useState, type FormEvent } from 'react';
import { environmentApi } from '../services/gameplayApi';
import type { EnvironmentSettings, ShopItem } from '../types/environment';
import { citySettingButton as button, citySettingInput as field } from './CitySettingsPanel';

const initialItem: ShopItem = { id: '', name: '', kind: 'cleanup', coins: 100, diamonds: 2, greenGain: 5, cleanupUnits: 1, active: true };
const envFields: { key: keyof EnvironmentSettings; label: string; min: number; max: number }[] = [
  { key: 'cycleMinutes', label: 'Chu kỳ (phút)', min: 1, max: 1440 },
  { key: 'greenLoss', label: 'Điểm Xanh mất mỗi chu kỳ', min: 0, max: 100 },
  { key: 'warningThreshold', label: 'Ngưỡng cảnh báo', min: 1, max: 100 },
  { key: 'severeThreshold', label: 'Ngưỡng giao nhiệm vụ vệ sinh', min: 0, max: 99 },
  { key: 'maxOfflineCycles', label: 'Giới hạn chu kỳ tích lũy', min: 1, max: 96 },
  { key: 'maxLitterPerZone', label: 'Cấp rác tối đa mỗi khu vực', min: 1, max: 99 },
];
const itemFields = [
  { key: 'coins', label: 'Giá xu', max: 100_000 },
  { key: 'diamonds', label: 'Giá kim cương', max: 1000 },
  { key: 'greenGain', label: 'Điểm Xanh nhận được', max: 100 },
  { key: 'cleanupUnits', label: 'Ngưỡng cấp dọn rác', max: 99 },
] as const;

export function EnvironmentSettingsPanel() {
  const [environment, setEnvironment] = useState<EnvironmentSettings | null>(null);
  const [items, setItems] = useState<ShopItem[]>([]);
  const [item, setItem] = useState(initialItem);
  const [editing, setEditing] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    environmentApi.settings().then((value) => {
      if (!active) return;
      setEnvironment(value.environment);
      setItems(value.shop);
    }).catch((err) => {
      if (!active) return;
      setError(true);
      setMessage(err instanceof Error ? err.message : 'Không tải được cấu hình.');
    });
    return () => { active = false; };
  }, []);

  async function save(event: FormEvent, operation: () => Promise<void>) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      await operation();
      setError(false);
      setMessage('Đã lưu cấu hình.');
    } catch (err) {
      setError(true);
      setMessage(err instanceof Error ? err.message : 'Không lưu được cấu hình.');
    } finally { setBusy(false); }
  }

  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 text-sm">
      <h2 className="text-lg font-extrabold">Môi trường và cửa hàng</h2>
      {message && <p role={error ? 'alert' : 'status'} className={error ? 'text-rose-700' : 'text-emerald-700'}>{message}</p>}
      {environment && <>
        <form className="space-y-3" onSubmit={(event) => save(event, async () => setEnvironment(await environmentApi.saveEnvironment(environment)))}>
          <div className="grid gap-2 sm:grid-cols-2">
            {envFields.map(({ key, label, min, max }) => <label key={key}>{label}
              <input required type="number" min={min} max={max} value={environment[key]} className={field}
                onChange={(event) => setEnvironment({ ...environment, [key]: event.target.valueAsNumber })} />
            </label>)}
          </div>
          <button className={button} disabled={busy} type="submit">Lưu môi trường</button>
        </form>
        <form className="space-y-3 border-t border-slate-200 pt-3" onSubmit={(event) => save(event, async () => {
          setItems(await environmentApi.saveItem(item, !editing)); setEditing(item.id);
        })}>
          <label>Vật phẩm<select className={field} value={editing} onChange={(event) => {
            setEditing(event.target.value); setItem(items.find(({ id }) => id === event.target.value) ?? initialItem);
          }}>
            <option value="">Thêm vật phẩm mới</option>
            {items.map((entry) => <option value={entry.id} key={entry.id}>{entry.name}{entry.active ? '' : ' (đã ẩn)'}</option>)}
          </select></label>
          <div className="grid gap-2 sm:grid-cols-2">
            <label>Mã vật phẩm<input className={field} pattern="[A-Za-z0-9_-]+" required maxLength={40} value={item.id}
              readOnly={!!editing} onChange={(event) => setItem({ ...item, id: event.target.value })} /></label>
            <label>Tên vật phẩm<input className={field} required maxLength={80} value={item.name}
              onChange={(event) => setItem({ ...item, name: event.target.value })} /></label>
            <label>Loại<select className={field} value={item.kind}
              onChange={(event) => setItem({ ...item, kind: event.target.value as ShopItem['kind'] })}>
              <option value="cleanup">Dọn rác</option><option value="plant">Trồng cây</option>
            </select></label>
            {itemFields.filter(({ key }) => item.kind === 'cleanup' || key !== 'cleanupUnits').map(({ key, label, max }) => (
              <label key={key}>{label}<input className={field} type="number" min={1} max={max} required value={item[key]}
                onChange={(event) => setItem({ ...item, [key]: event.target.valueAsNumber })} /></label>
            ))}
          </div>
          <label className="flex gap-2"><input type="checkbox" checked={item.active}
            onChange={(event) => setItem({ ...item, active: event.target.checked })} /> Hiển thị trong cửa hàng</label>
          <button className={button} disabled={busy} type="submit">Lưu vật phẩm</button>
        </form>
      </>}
    </section>
  );
}
