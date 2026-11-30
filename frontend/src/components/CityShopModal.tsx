import { useEffect, useRef, useState } from 'react';
import { ISLAND_ZONES } from '../constants/gameConfig';
import type { Currency } from '../types/cityWorld';
import type { CityHistoryEntry, ShopItem } from '../types/environment';
import type { StudentProfile } from '../types/game';

export type ShopAction =
  | { kind: 'buy'; itemId: string; currency: Currency }
  | { kind: 'use-item'; itemId: string; zoneId: string };

interface Props {
  student: StudentProfile;
  items: ShopItem[];
  initialTab: 'shop' | 'bag';
  onAction: (action: ShopAction, requestId: string) => Promise<void>;
  loadHistory?: () => Promise<CityHistoryEntry[]>;
  onClose: () => void;
}

const button = 'rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50';

export function CityShopModal({ student, items, initialTab, onAction, loadHistory, onClose }: Props) {
  const [tab, setTab] = useState<'shop' | 'bag' | 'history'>(initialTab);
  const [zoneId, setZoneId] = useState(() => ISLAND_ZONES.find(({ id }) => (student.litter?.[id] ?? 0) > 0)?.id ?? ISLAND_ZONES[0].id);
  const [history, setHistory] = useState<CityHistoryEntry[] | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const request = useRef<{ key: string; id: string } | null>(null);
  const locked = useRef(false);
  useEffect(() => {
    if (tab !== 'history' || !loadHistory) return;
    let active = true;
    setHistory(null);
    loadHistory().then((data) => { if (active) setHistory(data); })
      .catch((err) => {
        if (!active) return;
        setHistory([]);
        setError(true);
        setMessage(err instanceof Error ? err.message : 'Không tải được lịch sử.');
      });
    return () => { active = false; };
  }, [tab, loadHistory]);

  async function perform(action: ShopAction) {
    if (locked.current) return;
    locked.current = true;
    const key = JSON.stringify(action);
    if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() };
    setBusy(true);
    setMessage('');
    try {
      await onAction(action, request.current.id);
      request.current = null;
      setError(false);
      setMessage(action.kind === 'buy' ? 'Vật phẩm đã vào túi đồ.' : 'Đã sử dụng vật phẩm.');
    } catch (err) {
      setError(true);
      setMessage(err instanceof Error ? err.message : 'Không thể hoàn tất thao tác.');
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  const visible = items.filter((item) => tab === 'shop' ? item.active : (student.inventory?.[item.id] ?? 0) > 0);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4">
      <section role="dialog" aria-modal="true" aria-labelledby="city-shop-title"
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="city-shop-title" className="text-lg font-extrabold">Vật phẩm môi trường</h2>
            <p className="text-sm text-slate-600">{student.coins} xu · {student.diamonds ?? 5} 💎 · {student.greenIndex}% Xanh</p>
          </div>
          <button type="button" disabled={busy} className="rounded-lg bg-slate-100 px-3 py-2 text-sm" onClick={onClose}>Đóng</button>
        </div>
        <div className="my-3 flex flex-wrap gap-2">
          {([['shop', 'Cửa hàng'], ['bag', 'Túi đồ'], ...(loadHistory ? [['history', 'Lịch sử']] : [])] as const).map(([key, label]) =>
            <button type="button" key={key} aria-pressed={tab === key} onClick={() => { setMessage(''); setTab(key as typeof tab); }}
              className={`rounded-lg px-3 py-2 text-sm font-bold ${tab === key ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-100'}`}>{label}</button>)}
        </div>
        {message && <p role={error ? 'alert' : 'status'} className={`mb-3 text-sm font-semibold ${error ? 'text-rose-700' : 'text-emerald-700'}`}>{message}</p>}
        {tab === 'history' ? (
          <div className="space-y-2 text-sm">
            <p className="text-slate-600">Tối đa 50 giao dịch hoặc thao tác gần nhất.</p>
            {history === null ? <p>Đang tải…</p> : history.length === 0 ? <p>Chưa có giao dịch.</p> : history.map((entry) => (
              <article className="rounded-xl bg-slate-50 p-2" key={entry.id}>
                <p className="font-bold">{entry.label}</p>
                <p className="text-xs text-slate-600">{new Date(entry.createdAt).toLocaleString('vi-VN')} · {entry.coinDelta} xu · {entry.diamondDelta} 💎 · {entry.greenDelta} điểm Xanh</p>
              </article>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {tab === 'bag' && <label className="block text-sm">Khu vực sử dụng
              <select className="mt-1 block w-full rounded-lg border p-2" value={zoneId} onChange={(event) => setZoneId(event.target.value)}>
                {ISLAND_ZONES.map((zone) => <option value={zone.id} key={zone.id}>{zone.title} · {student.litter?.[zone.id] ?? 0} rác</option>)}
              </select>
            </label>}
            {!visible.length && <p className="text-sm text-slate-600">{tab === 'shop' ? 'Chưa có vật phẩm đang bán.' : 'Túi đồ chưa có vật phẩm.'}</p>}
            {visible.map((item) => (
              <article key={item.id} className="rounded-xl border border-slate-200 p-3">
                <h3 className="font-extrabold">{item.kind === 'plant' ? '🌱' : '🧹'} {item.name}{tab === 'bag' ? ` × ${student.inventory?.[item.id]}` : ''}</h3>
                <p className="mb-2 text-xs text-slate-600">+{item.greenGain} điểm Xanh{item.kind === 'cleanup' ? ` · Dọn tối đa ${item.cleanupUnits} rác` : ' · Trồng 1 cây'}</p>
                <div className="flex flex-wrap gap-2">
                  {tab === 'shop' ? <>
                    <button className={button} type="button" disabled={busy || student.coins < item.coins}
                      onClick={() => perform({ kind: 'buy', itemId: item.id, currency: 'coins' })}>Mua {item.coins} xu</button>
                    <button className={button} type="button" disabled={busy || (student.diamonds ?? 5) < item.diamonds}
                      onClick={() => perform({ kind: 'buy', itemId: item.id, currency: 'diamonds' })}>Mua {item.diamonds} 💎</button>
                  </> : <button className={button} type="button"
                    disabled={busy || (item.kind === 'cleanup' && !(student.litter?.[zoneId] ?? 0))}
                    onClick={() => perform({ kind: 'use-item', itemId: item.id, zoneId })}>{item.kind === 'plant' ? 'Trồng cây' : 'Dọn rác'}</button>}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
