import { useEffect, useState, type FormEvent } from 'react';
import { boardApi, environmentApi } from '../services/gameplayApi';
import { CHANCE_LOSS_COINS, CHANCE_WIN_COINS, boardKinds, noBoardEffect, type BoardEffect, type BoardEvent, type BoardKind, type BoardSettings, type BoardTile, type ChallengeSetting } from '../types/board';
import type { ShopItem } from '../types/environment';
import { citySettingButton as button, citySettingInput as field } from './CitySettingsPanel';

const newChallenge: ChallengeSetting = {
  id: '', situation: '', prompt: '', options: ['', '', '', ''], correctIndex: 0, active: true, reward: noBoardEffect,
};
const newEvent: BoardEvent = { id: '', title: '', active: true, ...noBoardEffect };

function EffectFields({ value, onChange, shop }: { value: BoardEffect; onChange: (effect: BoardEffect) => void; shop: ShopItem[] }) {
  return <div className="grid gap-2 sm:grid-cols-2">
    {([['coins', 'Xu', 0, 10_000], ['diamonds', 'Kim cương', 0, 500], ['energy', 'Năng lượng', 0, 100],
      ['greenDelta', 'Thay đổi điểm Xanh', -100, 100], ['greenMin', 'Phục hồi tối thiểu (% Xanh)', 0, 100]] as const)
      .map(([key, label, min, max]) => <label key={key}>{label}<input type="number" className={field} min={min} max={max}
        required value={value[key] ?? 0} onChange={(event) => onChange({ ...value, [key]: event.target.valueAsNumber })} /></label>)}
    <label>Vật phẩm<select className={field} value={value.itemId}
      onChange={(event) => onChange({ ...value, itemId: event.target.value, itemCount: value.itemCount || 1 })}>
      <option value="">Không có</option>{shop.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select></label>
    {value.itemId && <label>Số vật phẩm<input className={field} type="number" min={1} max={20} required value={value.itemCount ?? 1}
      onChange={(event) => onChange({ ...value, itemCount: event.target.valueAsNumber })} /></label>}
  </div>;
}

export function BoardSettingsPanel() {
  const [settings, setSettings] = useState<BoardSettings | null>(null);
  const [shop, setShop] = useState<ShopItem[]>([]);
  const [tab, setTab] = useState<'tile' | 'challenge' | 'event'>('tile');
  const [tile, setTile] = useState<BoardTile | null>(null);
  const [challenge, setChallenge] = useState(newChallenge);
  const [challengeId, setChallengeId] = useState('');
  const [eventValue, setEventValue] = useState(newEvent);
  const [eventId, setEventId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([boardApi.settings(), environmentApi.settings()]).then(([board, world]) => {
      if (!active) return;
      setSettings(board);
      setTile(board.tiles[0]);
      setShop(world.shop);
    }).catch((err) => {
      if (!active) return;
      setError(true);
      setMessage(err instanceof Error ? err.message : 'Không tải được Board Game.');
    });
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const result = await boardApi.save(tab, tab === 'tile' ? tile : tab === 'challenge' ? challenge : eventValue,
        tab === 'challenge' ? !challengeId : tab === 'event' && !eventId);
      setSettings(result);
      if (tab === 'challenge') setChallengeId(challenge.id);
      if (tab === 'event') setEventId(eventValue.id);
      setError(false);
      setMessage('Đã lưu Board Game.');
    } catch (err) {
      setError(true);
      setMessage(err instanceof Error ? err.message : 'Không lưu được Board Game.');
    } finally { setBusy(false); }
  }

  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 text-sm">
      <h2 className="text-lg font-extrabold">Board Game</h2>
      {message && <p role={error ? 'alert' : 'status'} className={error ? 'text-rose-700' : 'text-emerald-700'}>{message}</p>}
      {settings && <form className="space-y-3" onSubmit={submit}>
        <label>Nhóm cấu hình<select className={field} value={tab} onChange={(e) => setTab(e.target.value as typeof tab)}>
          <option value="tile">Ô bàn cờ</option><option value="challenge">Câu hỏi thử thách</option><option value="event">Sự kiện môi trường</option>
        </select></label>
        {tab === 'tile' && tile && <>
          <label>Ô đang sửa<select className={field} value={tile.index} onChange={(e) => setTile(settings.tiles[Number(e.target.value)])}>
            {settings.tiles.map((row) => <option value={row.index} key={row.index}>#{row.index + 1} · {row.title}</option>)}
          </select></label>
          <label>Tên ô<input className={field} required maxLength={80} value={tile.title}
            onChange={(e) => setTile({ ...tile, title: e.target.value })} /></label>
          <label>Mô tả ô<textarea className={field} maxLength={600} value={tile.description ?? ''}
            onChange={(e) => setTile({ ...tile, description: e.target.value })} /></label>
          <label>Loại ô<select className={field} value={tile.kind} onChange={(e) => setTile({ ...tile, kind: e.target.value as BoardKind })}>
            {Object.entries(boardKinds).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
          </select></label>
          {!['start', 'challenge', 'chance'].includes(tile.kind) && <EffectFields value={tile} shop={shop} onChange={(value) => setTile({ ...tile, ...value })} />}
        </>}
        {tab === 'challenge' && <>
          <label>Thử thách<select className={field} value={challengeId} onChange={(e) => {
            setChallengeId(e.target.value); setChallenge(settings.challenges.find(({ id }) => id === e.target.value) ?? newChallenge);
          }}>
            <option value="">Thêm thử thách</option>
            {settings.challenges.map((row) => <option value={row.id} key={row.id}>{row.prompt}</option>)}
          </select></label>
          <label>Mã thử thách<input required pattern="[A-Za-z0-9_-]+" maxLength={40} readOnly={!!challengeId}
            className={field} value={challenge.id} onChange={(e) => setChallenge({ ...challenge, id: e.target.value })} /></label>
          <label>Nhóm câu hỏi<select className={field} value={challenge.kind ?? 'challenge'}
            onChange={(e) => setChallenge({ ...challenge, kind: e.target.value === 'chance' ? 'chance' : 'challenge' })}>
            <option value="challenge">Thử thách môi trường</option><option value="chance">Thẻ Cơ hội</option>
          </select></label>
          <label>Tình huống<textarea required maxLength={600} className={field} value={challenge.situation}
            onChange={(e) => setChallenge({ ...challenge, situation: e.target.value })} /></label>
          <label>Câu hỏi<input required maxLength={500} className={field} value={challenge.prompt}
            onChange={(e) => setChallenge({ ...challenge, prompt: e.target.value })} /></label>
          {challenge.options.map((option, i) => <label className="flex items-center gap-2" key={i}>
            <input type="radio" name="challenge-key" checked={challenge.correctIndex === i}
              aria-label={`Đáp án đúng là lựa chọn ${i + 1}`} onChange={() => setChallenge({ ...challenge, correctIndex: i })} />
            <input className={field} required maxLength={240} value={option} aria-label={`Lựa chọn ${i + 1}`}
              onChange={(e) => setChallenge({ ...challenge, options: challenge.options.map((value, index) => index === i ? e.target.value : value) })} />
          </label>)}
          <label className="flex gap-2"><input type="checkbox" checked={challenge.active} onChange={(e) => setChallenge({ ...challenge, active: e.target.checked })} /> Đang hoạt động</label>
          {challenge.kind === 'chance' ? <p>Đúng +{CHANCE_WIN_COINS} xu · Sai −{CHANCE_LOSS_COINS} xu</p>
            : <EffectFields shop={shop} value={challenge.reward} onChange={(reward) => setChallenge({ ...challenge, reward })} />}
        </>}
        {tab === 'event' && <>
          <label>Sự kiện<select className={field} value={eventId} onChange={(e) => {
            setEventId(e.target.value); setEventValue(settings.events.find(({ id }) => id === e.target.value) ?? newEvent);
          }}>
            <option value="">Thêm sự kiện</option>
            {settings.events.map((row) => <option value={row.id} key={row.id}>{row.title}</option>)}
          </select></label>
          <label>Mã sự kiện<input className={field} required pattern="[A-Za-z0-9_-]+" maxLength={40} readOnly={!!eventId}
            value={eventValue.id} onChange={(e) => setEventValue({ ...eventValue, id: e.target.value })} /></label>
          <label>Tên sự kiện<input className={field} required maxLength={100} value={eventValue.title}
            onChange={(e) => setEventValue({ ...eventValue, title: e.target.value })} /></label>
          <label className="flex gap-2"><input type="checkbox" checked={eventValue.active} onChange={(e) => setEventValue({ ...eventValue, active: e.target.checked })} /> Đang hoạt động</label>
          <EffectFields shop={shop} value={eventValue} onChange={(value) => setEventValue({ ...eventValue, ...value })} />
        </>}
        <button type="submit" disabled={busy} className={button}>Lưu Board Game</button>
      </form>}
    </section>
  );
}
