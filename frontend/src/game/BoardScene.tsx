import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Bell, BookOpen, Dices, Leaf, Recycle, Wind, X, Zap } from 'lucide-react';
import { CHANCE_LOSS_COINS, CHANCE_WIN_COINS, type BoardChallenge, type BoardKind, type BoardRoll, type BoardTile } from '../types/board';
import { playCelebrationSound, playClickSound, playDiceSound } from '../utils/soundEffects';
import { Sprite, type SpriteKey } from './sprites';
import { GameplayHttpError } from '../services/gameplayApi';
import './scene.css';

export interface AnimationReward { coinsGained: number; diamondsGained: number; energyGained: number; greenGained: number }
type Roll = BoardRoll & AnimationReward;
type Answer = AnimationReward & { correct: boolean; answer: string };
type Stage = 'idle' | 'requesting' | 'rolling' | 'settled' | 'moving' | 'resolving' | 'completed';
type PendingRoll = { id: string; version: number };

interface Props {
  coins: number;
  diamonds: number;
  energy: number;
  diceTurns: number;
  initialPosition: number;
  playerId?: string;
  boardVersion: number;
  tiles: BoardTile[];
  challenge?: BoardChallenge | null;
  onRoll: (requestId: string, expectedVersion?: number) => Promise<Roll>;
  onAnswer: (challengeId: string, choice: number | null, requestId: string) => Promise<Answer>;
  onClose: () => void;
}

const tileArt: Record<BoardKind, { asset: SpriteKey; top: string; edge: string; rim: string }> = {
  start: { asset: 'seedling', top: '#ffedab', edge: '#d9a95b', rim: '#fff7db' },
  coins: { asset: 'coin', top: '#ffe391', edge: '#d7954c', rim: '#fff4cc' },
  diamond: { asset: 'gem', top: '#b4e8ff', edge: '#5f9cce', rim: '#edfaff' },
  challenge: { asset: 'warning', top: '#ff9b97', edge: '#c46560', rim: '#ffe3d3' },
  pollution: { asset: 'litter', top: '#e5c5a6', edge: '#a98870', rim: '#f8e9d9' },
  tree: { asset: 'tree', top: '#c9e991', edge: '#83ab52', rim: '#f4fcca' },
  item: { asset: 'broom', top: '#bbebac', edge: '#6caa73', rim: '#edffdb' },
  chance: { asset: 'library', top: '#d7beff', edge: '#9b7acb', rim: '#f2e8ff' },
  energy: { asset: 'park', top: '#a9f0da', edge: '#50a68d', rim: '#e9fff6' },
  event: { asset: 'trophy', top: '#d7beff', edge: '#9b7acb', rim: '#f2e8ff' },
};

const chanceTerms = `Đúng +${CHANCE_WIN_COINS} xu · Sai −${CHANCE_LOSS_COINS} xu`;

const pips: number[][] = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
const dieFaces = [
  { face: 'rotateX(90deg)', up: 'rotateX(0deg)' },
  { face: 'rotateY(0deg)', up: 'rotateX(90deg)' },
  { face: 'rotateY(90deg)', up: 'rotateZ(-90deg)' },
  { face: 'rotateY(-90deg)', up: 'rotateZ(90deg)' },
  { face: 'rotateY(180deg)', up: 'rotateX(-90deg)' },
  { face: 'rotateX(-90deg)', up: 'rotateX(180deg)' },
];
const diceDropMs = 780;
const diceRevealMs = 470;
const tilePath = 'M7 25L45 4Q50 1 55 4L93 25Q100 29 93 33L55 55Q50 58 45 55L7 33Q0 29 7 25Z';

function tilePoint(tile: BoardTile) {
  return { x: 45.75 + (tile.gridCol - tile.gridRow) * 8.5, y: 16 + (tile.gridRow + tile.gridCol - 2) * 7.55 };
}

function waitForMotion(ms: number, signal: AbortSignal): Promise<boolean> {
  if (signal.aborted || document.hidden || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return Promise.resolve(!signal.aborted);
  }
  return new Promise((resolve) => {
    const cancel = () => { window.clearTimeout(timer); resolve(false); };
    const timer = window.setTimeout(() => {
      signal.removeEventListener('abort', cancel);
      resolve(true);
    }, ms);
    signal.addEventListener('abort', cancel, { once: true });
  });
}

function Tile({ tile, active, selected, animated, onInspect }: {
  tile: BoardTile; active: boolean; selected: boolean; animated: boolean; onInspect: () => void;
}) {
  const point = tilePoint(tile);
  const art = tileArt[tile.kind];
  const Icon = tile.kind === 'chance' ? (tile.index === 11 ? Bell : BookOpen) : tile.kind === 'energy' && (tile.energy ?? 0) >= 5 ? Wind : null;
  const asset = tile.itemId === 'tree' ? 'tree' : art.asset;
  const marker = tile.kind === 'item' ? `×${tile.itemCount ?? 1}` : tile.kind === 'energy' ? `+${tile.energy ?? 0}`
    : tile.kind === 'coins' && tile.coins ? `+${tile.coins}` : tile.kind === 'diamond' && tile.diamonds ? `+${tile.diamonds}` : '';
  return <div data-board-tile={tile.index} className={`edu25d-tile ${active ? 'is-active' : ''} ${selected ? 'is-inspected' : ''} ${active && animated ? 'is-landed' : ''}`}
    style={{ left: `${point.x}%`, top: `${point.y}%`, zIndex: Math.round(point.y), '--tile-light': art.rim } as CSSProperties}>
    <svg viewBox="0 0 100 67" aria-hidden="true">
      <path d={tilePath} transform="translate(0 9)" fill={art.edge} stroke="#75603a" strokeOpacity=".18" strokeWidth="2" />
      <path d={tilePath} fill={art.top} stroke={art.rim} strokeWidth="2.75" />
      <path d={tilePath} transform="translate(5 3) scale(.9)" fill="none" stroke="#fff" opacity=".44" />
    </svg>
    {Icon ? <Icon aria-hidden="true" className="edu25d-tile-icon" /> : <Sprite asset={asset} className="edu25d-tile-icon" />}
    {marker && <span className="edu25d-tile-marker" aria-hidden="true">{marker}</span>}
    <button type="button" aria-label={tile.title} aria-pressed={selected} aria-current={active ? 'step' : undefined}
      className="edu25d-tile-hit" onClick={onInspect} />
  </div>;
}

function DicePips({ value }: { value: number }) {
  return <>{Array.from({ length: 9 }, (_, index) =>
    <i key={index} className={pips[value]?.includes(index) ? 'is-pip' : ''} />)}</>;
}

function DiceDrop({ value, settled }: { value: number; settled: boolean }) {
  const style = { '--drop-duration': `${diceDropMs}ms`, '--die-up': dieFaces[value - 1].up } as CSSProperties;
  return <div className="edu25d-dice-drop" aria-hidden="true" style={style}>
    <div className="edu25d-dice-shadow" />
    <div className="edu25d-dice-impact" />
    <div className="edu25d-dice-bounce">
      <div className="edu25d-dice-cube">
        {dieFaces.map(({ face }, index) => <div key={face} className="edu25d-dice-side"
          style={{ transform: `${face} translateZ(calc(var(--die-size) / 2))` }}>
          <DicePips value={index + 1} />
        </div>)}
      </div>
    </div>
    {settled && <span className="edu25d-dice-result">{value} điểm</span>}
  </div>;
}

export function BoardScene({ coins, diamonds, energy, diceTurns, initialPosition, playerId, boardVersion, tiles, challenge, onRoll, onAnswer, onClose }: Props) {
  const [cursor, setCursor] = useState(initialPosition);
  const [stage, setStage] = useState<Stage>(challenge ? 'resolving' : 'idle');
  const [value, setValue] = useState<number | null>(null);
  const [message, setMessage] = useState('Chạm vào một ô để xem nội dung hoặc tung xúc xắc để di chuyển.');
  const [reward, setReward] = useState<AnimationReward | null>(null);
  const [answering, setAnswering] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [inspected, setInspected] = useState<number | null>(null);
  const busy = useRef(false);
  const active = useRef<AbortController | null>(null);
  const receiptKey = playerId ? `educity-board-request:${playerId}` : null;
  const [rollRequest, setRollRequest] = useState<PendingRoll | null>(() => {
    if (!receiptKey) return null;
    try {
      const record = JSON.parse(sessionStorage.getItem(receiptKey) ?? 'null') as PendingRoll | null;
      if (record && record.version === boardVersion && typeof record.id === 'string') return record;
      sessionStorage.removeItem(receiptKey);
    } catch { /* Storage is optional. */ }
    return null;
  });
  const answerRequest = useRef<{ challenge: string; choice: number | null; id: string } | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const challengeTitle = useRef<HTMLHeadingElement>(null);
  const showingDrop = stage === 'rolling' || stage === 'settled';
  const shownValue = stage === 'rolling' ? null : value;
  const animating = stage === 'requesting' || showingDrop || stage === 'moving';
  const challengeOpen = Boolean(challenge && !animating);
  const currentTile = tiles.find(({ index }) => index === (animating ? cursor : initialPosition)) ?? tiles[0];
  const inspectedTile = tiles.find(({ index }) => index === inspected);
  const readoutTile = inspectedTile ?? currentTile;
  const inspectedTerms = inspectedTile && (inspectedTile.kind === 'chance' ? chanceTerms : [
    inspectedTile.coins ? `+${inspectedTile.coins} xu` : '',
    inspectedTile.diamonds ? `+${inspectedTile.diamonds} kim cương` : '',
    inspectedTile.energy ? `+${inspectedTile.energy} năng lượng` : '',
  ].filter(Boolean).join(' · '));
  const point = currentTile ? tilePoint(currentTile) : { x: 50, y: 50 };

  useEffect(() => {
    const previous = document.activeElement;
    closeButton.current?.focus();
    return () => {
      active.current?.abort();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);

  useEffect(() => {
    if (challengeOpen) challengeTitle.current?.focus();
  }, [challengeOpen]);

  useEffect(() => {
    if (!reward) return;
    const timer = window.setTimeout(() => setReward(null), 1450);
    return () => window.clearTimeout(timer);
  }, [reward]);

  function showReward(result: AnimationReward) {
    const gained = result.coinsGained > 0 || result.diamondsGained > 0 || result.energyGained > 0 || result.greenGained > 0;
    if (gained || result.coinsGained < 0) setReward(result);
    if (gained) playCelebrationSound();
  }

  function rememberRoll(record: PendingRoll | null) {
    setRollRequest(record);
    if (!receiptKey) return;
    try {
      if (record) sessionStorage.setItem(receiptKey, JSON.stringify(record));
      else sessionStorage.removeItem(receiptKey);
    } catch { /* The in-memory receipt still covers retries in this session. */ }
  }

  async function roll() {
    if (busy.current || challenge || (diceTurns <= 0 && !rollRequest)) return;
    busy.current = true;
    setStage('requesting');
    setCursor(initialPosition);
    setValue(null);
    setReward(null);
    setInspected(null);
    setHasError(false);
    setMessage('Đang xác nhận lượt tung…');
    const controller = new AbortController();
    active.current = controller;
    const pending = rollRequest ?? { id: crypto.randomUUID(), version: boardVersion };
    rememberRoll(pending);
    try {
      const result = await onRoll(pending.id, pending.version);
      rememberRoll(null);
      if (controller.signal.aborted) return;
      setValue(result.roll);
      setMessage('Xúc xắc đang rơi…');
      setStage('rolling');
      playDiceSound();
      if (!await waitForMotion(diceDropMs, controller.signal)) return;
      setStage('settled');
      setMessage(`Xúc xắc ra ${result.roll} điểm.`);
      if (!await waitForMotion(diceRevealMs, controller.signal)) return;
      setCursor(result.start);
      setMessage('Quân cờ đang di chuyển…');
      setStage('moving');
      const ordered = tiles.map(({ index }) => index).sort((a, b) => a - b);
      const startIndex = ordered.indexOf(result.start);
      if (startIndex >= 0) {
        for (let step = 1; step <= result.roll; step += 1) {
          if (!await waitForMotion(190, controller.signal)) return;
          setCursor(ordered[(startIndex + step) % ordered.length]);
          if (!document.hidden) playClickSound();
        }
      }
      if (!await waitForMotion(180, controller.signal)) return;
      setCursor(result.end);
      setMessage(result.message);
      setStage('completed');
      showReward(result);
    } catch (error) {
      if (error instanceof GameplayHttpError && error.status >= 400 && error.status < 500 && error.status !== 429) rememberRoll(null);
      if (!controller.signal.aborted) {
        setMessage(error instanceof Error ? error.message : 'Không thể tung xúc xắc.');
        setHasError(true);
        setStage('idle');
      }
    } finally {
      busy.current = false;
      if (active.current === controller) active.current = null;
    }
  }

  async function answer(question: BoardChallenge, choice: number | null) {
    if (busy.current) return;
    busy.current = true;
    setAnswering(true);
    setInspected(null);
    setHasError(false);
    const controller = new AbortController();
    active.current = controller;
    const previous = answerRequest.current;
    const requestId = previous?.challenge === question.id && previous.choice === choice ? previous.id : crypto.randomUUID();
    answerRequest.current = { challenge: question.id, choice, id: requestId };
    try {
      const result = await onAnswer(question.id, choice, requestId);
      answerRequest.current = null;
      if (controller.signal.aborted) return;
      const loss = result.coinsGained < 0 ? `−${Math.abs(result.coinsGained)} xu. ` : '';
      setMessage(result.correct ? (question.kind === 'chance' ? `Đúng rồi! +${CHANCE_WIN_COINS} xu.` : 'Đúng rồi! Đã nhận thưởng thử thách.')
        : `${loss}Đáp án: ${result.answer}`);
      setStage('completed');
      showReward(result);
    } catch (error) {
      if (!controller.signal.aborted) {
        setMessage(error instanceof Error ? error.message : 'Không thể lưu thử thách.');
        setHasError(true);
      }
    } finally {
      busy.current = false;
      if (!controller.signal.aborted) setAnswering(false);
      if (active.current === controller) active.current = null;
    }
  }

  return <div className="edu25d-board-backdrop">
    <section role="dialog" aria-modal="true" aria-labelledby="edu25d-board-heading" className="edu25d-board"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !answering) onClose();
        if (event.key !== 'Tab') return;
        const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
        const first = buttons[0];
        const last = buttons.at(-1);
        if (event.shiftKey && document.activeElement === first && last) { event.preventDefault(); last.focus(); }
        if (!event.shiftKey && document.activeElement === last && first) { event.preventDefault(); first.focus(); }
      }}>
      <header className="edu25d-board-header">
        <div><span className="edu25d-overline">Hành trình xanh</span><h2 id="edu25d-board-heading">Board Game</h2></div>
        <div className="edu25d-board-wallet">
          <span title="Xu"><Sprite asset="coin" /> {coins}</span>
          <span title="Kim cương"><Sprite asset="gem" /> {diamonds}</span>
          <span title="Năng lượng" aria-label={`${energy} năng lượng`}><Zap size={15} aria-hidden="true" /> {energy}</span>
        </div>
        <button type="button" className="edu25d-icon-button" aria-label="Đóng Board Game" disabled={answering} onClick={onClose} ref={closeButton}><X /></button>
      </header>
      <div className="edu25d-board-stage" data-board-stage={challengeOpen ? 'resolving' : stage}>
        <div className="edu25d-board-pond" aria-hidden="true" />
        <Sprite asset="bridge" className="edu25d-board-bridge" />
        <Sprite asset="tree" className="edu25d-board-tree edu25d-board-tree--left" />
        <Sprite asset="tree" className="edu25d-board-tree edu25d-board-tree--right" />
        <Sprite asset="flowers" className="edu25d-board-flower edu25d-board-flower--left" />
        <Sprite asset="flowers" className="edu25d-board-flower edu25d-board-flower--right" />
        <Sprite asset="plaza" className="edu25d-board-landmark" />
        <div className="edu25d-board-center" aria-hidden="true"><Recycle /></div>
        {tiles.map((tile) => <Tile key={tile.index} tile={tile} active={currentTile?.index === tile.index}
          selected={inspected === tile.index} animated={stage === 'completed' || challengeOpen}
          onInspect={() => { if (!animating) setInspected((current) => current === tile.index ? null : tile.index); }} />)}
        <div className="edu25d-pawn" data-board-position={currentTile?.index} style={{ left: `${point.x}%`, top: `${point.y}%` }}>
          <Sprite asset="explorer" />
        </div>
        {showingDrop && value !== null && <DiceDrop value={value} settled={stage === 'settled'} />}
        {reward && <div className="edu25d-board-reward" aria-live="polite">
          {reward.coinsGained > 0 && <span><Sprite asset="coin" /> +{reward.coinsGained} xu</span>}
          {reward.coinsGained < 0 && <span className="is-loss"><Sprite asset="coin" /> −{Math.abs(reward.coinsGained)} xu</span>}
          {reward.diamondsGained > 0 && <span><Sprite asset="gem" /> +{reward.diamondsGained} kim cương</span>}
          {reward.energyGained > 0 && <span><Zap size={18} /> +{reward.energyGained} năng lượng</span>}
          {reward.greenGained > 0 && <span><Leaf size={18} /> +{reward.greenGained}% Xanh</span>}
        </div>}
      </div>
      <div className="edu25d-board-controls">
        <div className="edu25d-die" role={shownValue !== null ? 'img' : undefined}
          aria-label={shownValue !== null ? `Xúc xắc ${shownValue} điểm` : undefined}>
          {shownValue !== null ? <DicePips value={shownValue} /> : <Sprite asset="die" />}
        </div>
        <div className="edu25d-board-readout">
          <b>{readoutTile?.title} · {diceTurns} lượt còn lại</b>
          {!animating && readoutTile?.description && <p>{readoutTile.description}</p>}
          {inspectedTile ? inspectedTerms && <p role="status">{inspectedTerms}</p>
            : <p role={hasError ? 'alert' : 'status'}>{message}</p>}
        </div>
        <button type="button" className="edu25d-action edu25d-action--gold" onClick={roll}
          disabled={animating || answering || challengeOpen || (diceTurns <= 0 && !rollRequest)}>
          <Dices size={20} /> {stage === 'requesting' ? 'Đang xác nhận…' : showingDrop ? 'Đang tung…' : stage === 'moving' ? 'Đang di chuyển…' : rollRequest ? 'Thử lại lượt tung' : diceTurns > 0 ? 'Tung xúc xắc' : 'Hết lượt'}
        </button>
      </div>
      {challenge && challengeOpen && <section className="edu25d-challenge" aria-labelledby="edu25d-challenge-title">
        <h3 ref={challengeTitle} tabIndex={-1} id="edu25d-challenge-title">
          {challenge.kind === 'chance' ? <><BookOpen size={22} aria-hidden="true" /> Thẻ Cơ hội</>
            : <><Sprite asset="warning" /> Thử thách môi trường</>}
        </h3>
        {challenge.kind === 'chance' && <p className="edu25d-chance-terms">{chanceTerms}</p>}
        <p>{challenge.situation}</p><strong>{challenge.prompt}</strong>
        <div className="edu25d-challenge-options">{challenge.options.map((option, index) =>
          <button type="button" key={index} disabled={answering} onClick={() => answer(challenge, index)}>{option}</button>)}</div>
        <button type="button" className="edu25d-challenge-skip" disabled={answering} onClick={() => answer(challenge, null)}>
          {challenge.kind === 'chance' ? 'Bỏ qua thẻ' : 'Bỏ qua thử thách'}
        </button>
      </section>}
    </section>
  </div>;
}
