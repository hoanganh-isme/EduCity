import React, { useRef, useState } from 'react';
import { Dices, X } from 'lucide-react';
import { boardKinds, type BoardChallenge, type BoardKind, type BoardRoll, type BoardTile } from '../types/board';
import { playCelebrationSound, playClickSound, playDiceSound } from '../utils/soundEffects';

interface DiceBoardModalProps {
  coins: number;
  diamonds: number;
  diceTurns: number;
  onClose: () => void;
  initialPosition: number;
  tiles: BoardTile[];
  challenge?: BoardChallenge | null;
  onRoll: (requestId: string) => Promise<BoardRoll>;
  onAnswer: (challengeId: string, choice: number | null, requestId: string) => Promise<{ correct: boolean; answer: string }>;
}

function getTileStyle(kind: BoardKind, isActive: boolean): string {
  const styles: Record<BoardKind, string> = {
    coins: 'border-amber-300 bg-amber-50 text-amber-800',
    event: 'border-sky-300 bg-sky-50 text-sky-700',
    diamond: 'border-cyan-300 bg-cyan-50 text-cyan-800',
    challenge: 'border-rose-200 bg-rose-50 text-rose-700',
    pollution: 'border-stone-300 bg-stone-100 text-stone-800',
    tree: 'border-emerald-300 bg-emerald-50 text-emerald-800',
    item: 'border-purple-300 bg-purple-50 text-purple-800',
  };
  return styles[kind] + (isActive ? ' ring-2 ring-rose-400 shadow-md' : '');
}

const PIP_POSITIONS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [
    [30, 30],
    [70, 70],
  ],
  3: [
    [30, 30],
    [50, 50],
    [70, 70],
  ],
  4: [
    [30, 30],
    [70, 30],
    [30, 70],
    [70, 70],
  ],
  5: [
    [30, 30],
    [70, 30],
    [50, 50],
    [30, 70],
    [70, 70],
  ],
  6: [
    [30, 26],
    [70, 26],
    [30, 50],
    [70, 50],
    [30, 74],
    [70, 74],
  ],
};

  const DiceFaceSvg: React.FC<{ value: number; rolling: boolean; pristine: boolean }> = ({ value, rolling, pristine }) => {
    if (pristine) {
      return (
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-amber-200 bg-amber-50/60 shadow-inner">
          <svg viewBox="0 0 100 100" className="h-12 w-12 drop-shadow-xs">
            <rect x="10" y="10" width="80" height="80" rx="18" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="4" />
            <text x="50" y="62" textAnchor="middle" fontSize="38" fontWeight="bold" fill="#CBD5E1">?</text>
          </svg>
        </div>
      );
    }
    const pips = PIP_POSITIONS[value] ?? PIP_POSITIONS[5];
    return (
      <div
        className={`flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-amber-200 bg-amber-50/60 shadow-inner transition-transform ${rolling ? 'animate-spin' : ''
          }`}
      >
        <svg viewBox="0 0 100 100" className="h-12 w-12 drop-shadow-xs">
          <rect x="10" y="10" width="80" height="80" rx="18" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="4" />
          {pips.map(([cx, cy], idx) => (
            <circle
              key={idx}
              cx={cx}
              cy={cy}
              r="7.5"
              fill={value === 1 ? '#EF4444' : '#334155'}
            />
          ))}
        </svg>
      </div>
    );
  };

  /**
   * Board Game Săn Tài Nguyên dạng vòng quanh 5x5 (16 ô) giống ảnh mẫu
   */
  export const DiceBoardModal: React.FC<DiceBoardModalProps> = React.memo(
    ({ coins, diamonds, diceTurns, onClose, initialPosition, tiles, challenge, onRoll, onAnswer }) => {
      const [position, setPosition] = useState(initialPosition);
      const [lastRoll, setLastRoll] = useState<number>(5);
      const [hasRolled, setHasRolled] = useState(false);
      const [rolling, setRolling] = useState(false);
      const [answering, setAnswering] = useState(false);
      const answerReceipt = useRef<{ id: string; choice: number | null; request: string } | null>(null);
      const outstanding = useRef<string | null>(null);
      const busy = useRef(false);
      const [message, setMessage] = useState(
        'Bấm Tung Xúc Xắc để săn Xu vàng, Kim cương & thẻ Cơ Hội bất ngờ!'
      );

      const handleRoll = async () => {
        if (challenge || busy.current || (diceTurns <= 0 && !outstanding.current)) return;
        busy.current = true;
        setRolling(true);
        playDiceSound();
        outstanding.current ??= crypto.randomUUID();

        try {
          const result = await onRoll(outstanding.current);
          outstanding.current = null;
          setHasRolled(true);
          setLastRoll(result.roll);
          setPosition(result.start);
          for (let step = 1; step <= result.roll; step += 1) {
            await new Promise((resolve) => setTimeout(resolve, 110));
            setPosition((result.start + step) % tiles.length);
            playClickSound();
          }
          setMessage(result.message);
          if (result.celebrate) playCelebrationSound();
        } catch (err) {
          setMessage(err instanceof Error ? err.message : 'Không thể tung xúc xắc.');
        } finally {
          busy.current = false;
          setRolling(false);
        }
      };

      const handleAnswer = async (question: BoardChallenge, choice: number | null) => {
        if (busy.current) return;
        busy.current = true;
        setAnswering(true);
        if (answerReceipt.current?.id !== question.id || answerReceipt.current.choice !== choice) {
          answerReceipt.current = { id: question.id, choice, request: crypto.randomUUID() };
        }
        try {
          const result = await onAnswer(question.id, choice, answerReceipt.current.request);
          answerReceipt.current = null;
          setMessage(result.correct ? 'Đúng rồi! Đã nhận thưởng thử thách.' : 'Đáp án: ' + result.answer);
          if (result.correct) playCelebrationSound();
        } catch (err) {
          setMessage(err instanceof Error ? err.message : 'Không thể lưu thử thách.');
        } finally {
          setAnswering(false);
          busy.current = false;
        }
      };

      return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-xs sm:p-4">
          <div className="max-h-[94vh] w-full max-w-4xl overflow-y-auto rounded-3xl bg-[#fffdf6] shadow-2xl animate-pop-in">
            {/* Header cam -> hồng giống ảnh mẫu */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-orange-500 via-rose-500 to-pink-500 px-5 py-3.5 text-white">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/95 text-xl shadow-xs">
                  🎲
                </div>
                <div>
                  <h3 className="text-base font-extrabold leading-tight sm:text-lg">
                    Board Game Săn Tài Nguyên
                  </h3>
                  <p className="text-xs text-white/90">
                    Tung xúc xắc để kiếm Xu, Kim cương &amp; Kho báu!
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="inline-flex items-center gap-2 rounded-full bg-white/20 px-3.5 py-1.5 text-xs font-extrabold backdrop-blur-xs">
                  <span>🪙 {coins}</span>
                  <span className="opacity-60">•</span>
                  <span>💎 {diamonds}</span>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Đóng Board Game"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 text-white hover:bg-white/30 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {!rolling && challenge && (
              <section aria-label="Thử thách môi trường" className="m-4 space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm">
                <h4 className="font-extrabold text-emerald-900">Thử thách môi trường</h4>
                <p>{challenge.situation}</p>
                <p className="font-bold">{challenge.prompt}</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {challenge.options.map((option, i) => <button type="button" key={i} disabled={answering}
                    onClick={() => handleAnswer(challenge, i)}
                    className="rounded-lg border border-emerald-300 bg-white p-2 text-left font-semibold hover:bg-emerald-100 disabled:opacity-50">{option}</button>)}
                </div>
                <button type="button" disabled={answering} onClick={() => handleAnswer(challenge, null)}
                  className="rounded-lg bg-white px-3 py-2 text-sm font-bold text-slate-700">Bỏ qua thử thách</button>
                {message && <p role="status" className="font-semibold">{message}</p>}
              </section>
            )}

            {/* Bàn cờ 5x5 (16 ô xung quanh + trung tâm điều khiển) */}
            <div className="p-3.5 sm:p-5">
              <div className="grid grid-cols-5 grid-rows-5 gap-2 sm:gap-2.5">
                {tiles.map((tile) => {
                  const isActive = tile.index === position;
                  return (
                    <div
                      key={tile.index}
                      style={{ gridRow: tile.gridRow, gridColumn: tile.gridCol }}
                      className={`relative flex min-h-[72px] flex-col items-center justify-center rounded-2xl border-2 px-1.5 py-2 text-center transition-all sm:min-h-[84px] ${getTileStyle(
                        tile.kind,
                        isActive
                      )}`}
                    >
                      {isActive && (
                        <span
                          title="Vị trí hiện tại của bạn"
                          className="absolute -top-2 -right-2 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-rose-500 text-[11px] shadow-md animate-bounce"
                        >
                          🧑‍🎓
                        </span>
                      )}

                      <div className="text-lg leading-none sm:text-xl">{boardKinds[tile.kind].split(' ')[0]}</div>
                      <div className="mt-1 text-[10px] font-extrabold leading-tight sm:text-xs">
                        {tile.title}
                      </div>
                      <div className="mt-0.5 text-[9px] font-bold opacity-85 sm:text-[11px]">
                        {tile.kind === 'coins' ? '+' + tile.coins + ' xu' : tile.kind === 'diamond'
                          ? '+' + tile.diamonds + ' 💎' : tile.kind === 'pollution' ? tile.greenDelta + ' Xanh' : boardKinds[tile.kind].slice(3)}
                      </div>
                    </div>
                  );
                })}

                {/* Khu vực trung tâm 3x3 */}
                <div className="col-start-2 col-end-5 row-start-2 row-end-5 flex flex-col items-center justify-center rounded-3xl border-2 border-amber-200/80 bg-white px-4 py-4 text-center shadow-xs sm:px-6">
                  <div className="mb-2.5 flex flex-wrap items-center justify-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3.5 py-1 text-xs font-extrabold text-rose-700">
                      Lượt còn lại: <span className="text-sm">{diceTurns}</span> 🎲
                    </span>
                  </div>

                  <DiceFaceSvg value={lastRoll} rolling={rolling} pristine={!hasRolled} />

                  <p className="mt-3 min-h-[38px] max-w-md text-xs font-bold text-slate-700 sm:text-sm">
                    {message}
                  </p>

                  <button
                    type="button"
                    disabled={rolling || answering || Boolean(challenge) || (diceTurns <= 0 && !outstanding.current)}
                    onClick={handleRoll}
                    className="mt-3 inline-flex w-full max-w-xs items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-orange-500 via-rose-500 to-pink-500 px-6 py-3 text-sm font-extrabold text-white shadow-md transition hover:brightness-105 disabled:opacity-45 cursor-pointer"
                  >
                    <Dices className={`h-4 w-4 ${rolling ? 'animate-spin' : ''}`} />
                    {rolling
                      ? 'ĐANG TUNG...'
                      : diceTurns > 0
                        ? 'TUNG XÚC XẮC'
                        : 'HẾT LƯỢT XÚC XẮC'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }
  );

  DiceBoardModal.displayName = 'DiceBoardModal';
