import { useEffect, useRef, useState } from 'react';
import { ISLAND_ZONES, TREE_PLOTS, type IslandZoneMeta } from '../constants/gameConfig';
import { Leaf, ShoppingBag } from 'lucide-react';
import type { Currency } from '../types/cityWorld';
import { cleanupLimit, visibleLitter, type CityHistoryEntry, type ShopItem } from '../types/environment';
import type { StudentProfile } from '../types/game';
import { itemSprite, Sprite, type SpriteKey } from '../game/sprites';
import { RewardBurst } from '../game/RewardBurst';
import { useDialogFocus } from '../game/useDialogFocus';

export type ShopAction =
  | { kind: 'buy'; itemId: string; currency: Currency }
  | { kind: 'use-item'; itemId: string; zoneId: string };

interface Props {
  student: StudentProfile;
  items: ShopItem[];
  zones?: IslandZoneMeta[];
  initialTab: 'shop' | 'bag';
  initialZoneId?: string;
  initialPlantingId?: string;
  onAction: (action: ShopAction, requestId: string) => Promise<void>;
  loadHistory?: () => Promise<CityHistoryEntry[]>;
  onClose: () => void;
}

const button = 'rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50';

export function CityShopModal({ student, items, zones = ISLAND_ZONES, initialTab, initialZoneId, initialPlantingId, onAction,
  loadHistory, onClose }: Props) {
  const litter = visibleLitter(student);
  const cleanupZones = [...zones, ...ISLAND_ZONES.filter(({ id }) => !zones.some((zone) => zone.id === id) && (litter[id] ?? 0) > 0)];
  const [tab, setTab] = useState<'shop' | 'bag' | 'history'>(initialTab);
  const [selectedZone, setSelectedZone] = useState(initialZoneId);
  const [selectedPlanting, setSelectedPlanting] = useState(initialPlantingId);
  const plantingOnly = Boolean(initialPlantingId);
  const openPlots = TREE_PLOTS.filter(({ id }) => !(student.plantedTrees?.[id] ?? 0));
  const plantingId = openPlots.find(({ id }) => id === selectedPlanting)?.id ?? (selectedPlanting ? '' : openPlots[0]?.id ?? '');
  const zoneId = cleanupZones.find(({ id }) => id === selectedZone)?.id
    ?? cleanupZones.find(({ id }) => (litter[id] ?? 0) > 0)?.id ?? cleanupZones[0]?.id ?? '';
  const level = litter[zoneId] ?? 0;
  const [history, setHistory] = useState<CityHistoryEntry[] | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [purchase, setPurchase] = useState<{ item: ShopItem; currency: Currency } | null>(null);
  const [reward, setReward] = useState<{ asset: SpriteKey; label: string } | null>(null);
  const focus = useDialogFocus(true, () => { if (!busy) { if (purchase) setPurchase(null); else onClose(); } });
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
  useEffect(() => {
    if (!reward) return;
    const timer = window.setTimeout(() => setReward(null), 1450);
    return () => window.clearTimeout(timer);
  }, [reward]);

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
      if (action.kind === 'buy') {
        setPurchase(null);
        const item = items.find(({ id }) => id === action.itemId);
        if (item) setReward({ asset: itemSprite(item.id, item.kind), label: `Đã thêm ${item.name} vào túi đồ` });
      }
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

  const visible = items.filter((item) => tab === 'shop' ? item.active :
    (!plantingOnly || item.kind === 'plant') && (student.inventory?.[item.id] ?? 0) > 0);
  const showPlanting = tab === 'bag' && (plantingOnly || visible.some((item) => item.kind === 'plant'));
  const eligible = (item: ShopItem) => item.kind === 'cleanup' && level > 0 && level <= cleanupLimit(item, items);
  const hasTool = items.some((item) => eligible(item) && (student.inventory?.[item.id] ?? 0) > 0);
  const suggested = !hasTool && items.filter((item) => item.active && eligible(item))
    .sort((a, b) => a.cleanupUnits - b.cleanupUnits || a.coins - b.coins)[0];
  function buy(item: ShopItem, currency: Currency) {
    setPurchase({ item, currency });
    setMessage('');
  }
  return (
    <div className="edu25d-modal-backdrop">
      <section {...focus} role="dialog" aria-modal="true" aria-labelledby="city-shop-title" className="edu25d-dialog edu25d-shop">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="city-shop-title" className="text-lg font-extrabold">Vật phẩm môi trường</h2>
            <p className="edu25d-shop-wallet"><span><Sprite asset="coin" /> {student.coins} xu</span>
              <span><Sprite asset="gem" /> {student.diamonds ?? 5}</span><span><Leaf size={16} /> {student.greenIndex}% Xanh</span></p>
          </div>
          <button type="button" disabled={busy} className="rounded-lg bg-slate-100 px-3 py-2 text-sm" onClick={onClose}>Đóng</button>
        </div>
        <div className="my-3 flex flex-wrap gap-2">
          {([['shop', 'Cửa hàng'], ['bag', 'Túi đồ'], ...(loadHistory ? [['history', 'Lịch sử']] : [])] as const).map(([key, label]) =>
            <button type="button" key={key} aria-pressed={tab === key} disabled={busy} onClick={() => { setMessage(''); setPurchase(null); setTab(key as typeof tab); }}
              className={`rounded-lg px-3 py-2 text-sm font-bold ${tab === key ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-100'}`}>{label}</button>)}
        </div>
        {message && <p role={error ? 'alert' : 'status'} className={`mb-3 text-sm font-semibold ${error ? 'text-rose-700' : 'text-emerald-700'}`}>{message}</p>}
        {reward && <RewardBurst {...reward} className="edu25d-shop-reward" />}
        {purchase && <section aria-label="Xác nhận mua vật phẩm" className="edu25d-purchase-confirm">
          <ShoppingBag size={24} aria-hidden="true" /><h3>Mua {purchase.item.name}?</h3>
          <p>Trả {purchase.currency === 'coins' ? `${purchase.item.coins} xu` : `${purchase.item.diamonds} kim cương`} cho một vật phẩm.</p>
          <div><button type="button" disabled={busy} className="edu25d-action edu25d-action--quiet" onClick={() => setPurchase(null)}>Hủy</button>
            <button type="button" disabled={busy} className="edu25d-action edu25d-action--gold"
              onClick={() => perform({ kind: 'buy', itemId: purchase.item.id, currency: purchase.currency })}>Xác nhận mua</button></div>
        </section>}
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
            {tab === 'bag' && !plantingOnly && <label className="block text-sm">Khu vực sử dụng
              <select className="mt-1 block w-full rounded-lg border p-2" value={zoneId} onChange={(event) => setSelectedZone(event.target.value)}>
                {cleanupZones.map((zone) => <option value={zone.id} key={zone.id}>
                  {zone.title} · {litter[zone.id] ? `Rác cấp ${litter[zone.id]}` : 'Sạch'}
                </option>)}
              </select>
            </label>}
            {showPlanting && (openPlots.length > 0 ? <label className="block text-sm">Ô trồng cây
              <select className="mt-1 block w-full rounded-lg border p-2" value={plantingId} onChange={(event) => setSelectedPlanting(event.target.value)}>
                {!plantingId && <option value="" disabled>Chọn một ô trồng cây còn trống</option>}
                {openPlots.map((plot) => <option value={plot.id} key={plot.id}>{plot.name}</option>)}
              </select>
            </label> : <p className="rounded-lg bg-emerald-50 p-2 text-sm">Tất cả ô trồng cây đã có cây.</p>)}
            {tab === 'bag' && !plantingOnly && level > 0 && <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 p-2 text-sm text-amber-900">
              <p>Rác cấp <strong>{level}</strong>. {hasTool ? 'Dùng dụng cụ phù hợp để dọn hết đống rác.'
                : suggested ? `Cần ${suggested.name} hoặc dụng cụ mạnh hơn.` : 'Chưa có dụng cụ phù hợp.'}</p>
              {suggested && <button type="button" className={button} disabled={busy}
                onClick={() => { setTab('shop'); setMessage(''); }}>Xem cửa hàng</button>}
            </div>}
            {!visible.length && <p className="text-sm text-slate-600">{tab === 'shop' ? 'Chưa có vật phẩm đang bán.'
              : plantingOnly ? 'Túi đồ chưa có cây xanh.' : 'Túi đồ chưa có vật phẩm.'}</p>}
            {tab === 'bag' && plantingOnly && !visible.length && <button type="button" className={button}
              onClick={() => setTab('shop')}>Mở cửa hàng</button>}
            {visible.map((item) => (
              <article key={item.id} className="edu25d-shop-item rounded-xl border border-slate-200 p-3">
                <Sprite asset={itemSprite(item.id, item.kind)} className="edu25d-shop-art" />
                <div>
                <h3 className="font-extrabold">{item.name}{tab === 'bag' ? ` × ${student.inventory?.[item.id]}` : ''}</h3>
                <p className="mb-2 text-xs text-slate-600">+{item.greenGain} điểm Xanh{item.kind === 'plant' ? ' · Trồng 1 cây'
                  : Number.isFinite(cleanupLimit(item, items)) ? ` · Dọn rác đến cấp ${item.cleanupUnits}` : ' · Dọn mọi cấp rác'}</p>
                {tab === 'shop' && <p className="mb-2 text-xs text-slate-600">Đang có {student.inventory?.[item.id] ?? 0}</p>}
                <div className="flex flex-wrap gap-2">
                  {tab === 'shop' ? <>
                    <button className={button} type="button" disabled={busy || student.coins < item.coins}
                      onClick={() => buy(item, 'coins')}>Mua {item.coins} xu</button>
                    <button className={button} type="button" disabled={busy || (student.diamonds ?? 5) < item.diamonds}
                      onClick={() => buy(item, 'diamonds')}>Mua {item.diamonds} kim cương</button>
                  </> : <button className={button} type="button"
                    disabled={busy || (item.kind === 'plant' ? !plantingId : !eligible(item))}
                    onClick={() => perform({ kind: 'use-item', itemId: item.id, zoneId: item.kind === 'plant' ? plantingId : zoneId })}>
                    {item.kind === 'plant' ? 'Trồng cây' : 'Dọn rác'}
                  </button>}
                </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
