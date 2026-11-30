import React, { useState } from 'react';
import { Dices, X } from 'lucide-react';
import { CHANCE_CARDS, DICE_BOARD_TILES, DiceTileKind } from '../constants/gameConfig';
import { playCelebrationSound, playClickSound, playDiceSound } from '../utils/soundEffects';

export interface BoardRewardPayload {
  coinsDelta?: number;
  diamondsDelta?: number;
  extraTurns?: number;
  greenDelta?: number;
}

interface DiceBoardModalProps {
  coins: number;
  diamonds: number;
  diceTurns: number;
  onClose: () => void;
  onApplyBoardReward: (reward: BoardRewardPayload) => Promise<void>;
}

function getTileStyle(kind: DiceTileKind, isActive: boolean): string {
  const base = isActive
    ? 'border-rose-500 ring-2 ring-rose-300 shadow-md scale-[1.03]'
    : 'shadow-2xs';

  switch (kind) {
    case 'start':
      return `${base} border-emerald-300 bg-emerald-50/75 text-emerald-800`;
    case 'coins':
      return `${base} border-amber-300 bg-amber-50/70 text-amber-800`;
    case 'chance':
      return `${base} border-sky-300 bg-sky-50/75 text-sky-700`;
    case 'diamond':
      return `${base} border-cyan-300 bg-cyan-50/75 text-cyan-800`;
    case 'challenge':
      return `${base} border-rose-200 bg-rose-50/75 text-rose-700`;
    case 'treasure':
      return `${base} border-purple-300 bg-purple-50/80 text-purple-800`;
  }
}

function getTileIcon(kind: DiceTileKind): string {
  switch (kind) {
    case 'start':
      return '🏁';
    case 'coins':
      return '🪙';
    case 'chance':
      return '❓';
    case 'diamond':
      return '💎';
    case 'challenge':
      return '⚡';
    case 'treasure':
      return '🎁';
  }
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
    ({ coins, diamonds, diceTurns, onClose, onApplyBoardReward }) => {
      const [position, setPosition] = useState(0);
      const [lastRoll, setLastRoll] = useState<number>(5);
      const [hasRolled, setHasRolled] = useState(false);
      const [rolling, setRolling] = useState(false);
      const [nextMultiplier, setNextMultiplier] = useState<1 | 2>(1);
      const [message, setMessage] = useState<string>(
        'Bấm Tung Xúc Xắc để săn Xu vàng, Kim cương & thẻ Cơ Hội bất ngờ!'
      );

      const handleRoll = async () => {
        if (rolling || diceTurns <= 0) return;
        setRolling(true);
        playDiceSound();

        const roll = Math.floor(Math.random() * 6) + 1;
        setHasRolled(true);
        setLastRoll(roll);

        // Di chuyển từng ô theo chiều kim đồng hồ
        let currentPos = position;
        for (let step = 0; step < roll; step += 1) {
          await new Promise((r) => setTimeout(r, 110));
          currentPos = (currentPos + 1) % DICE_BOARD_TILES.length;
          setPosition(currentPos);
          playClickSound();
        }

        const landedTile = DICE_BOARD_TILES[currentPos];
        const mult = nextMultiplier;

        try {
          if (landedTile.kind === 'challenge') {
            await onApplyBoardReward({});
            setNextMultiplier(2);
            setMessage(
              `⚡ Tung được ${roll} nút vào Thử Thách! Lượt tung tiếp theo sẽ được x2 phần thưởng!`
            );
            playCelebrationSound();
          } else if (landedTile.kind === 'chance') {
            const card = CHANCE_CARDS[Math.floor(Math.random() * CHANCE_CARDS.length)];
            await onApplyBoardReward({
              coinsDelta: (card.coinsDelta ?? 0) * mult,
              diamondsDelta: (card.diamondsDelta ?? 0) * mult,
              extraTurns: card.extraTurns ?? 0,
              greenDelta: card.greenDelta ?? 0,
            });
            setNextMultiplier(1);
            setMessage(
              `${mult === 2 ? '⚡[x2] ' : ''}❓ ${card.message}`
            );
            playCelebrationSound();
          } else {
            const coinsGain = (landedTile.coinsDelta ?? 0) * mult;
            const diamondsGain = (landedTile.diamondsDelta ?? 0) * mult;
            await onApplyBoardReward({
              coinsDelta: coinsGain,
              diamondsDelta: diamondsGain,
            });
            setNextMultiplier(1);
            const rewardParts: string[] = [];
            if (coinsGain > 0) rewardParts.push(`+${coinsGain} Xu`);
            if (diamondsGain > 0) rewardParts.push(`+${diamondsGain} Kim cương`);
            setMessage(
              `${mult === 2 ? '⚡[x2] ' : ''}Tung được ${roll} nút tại "${landedTile.title}" (${rewardParts.join(' & ')})!`
            );
            if (landedTile.kind === 'treasure') playCelebrationSound();
          }
        } catch (err) {
          setMessage(err instanceof Error ? err.message : 'Không thể tung xúc xắc.');
        } finally {
          setRolling(false);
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
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 text-white hover:bg-white/30 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Bàn cờ 5x5 (16 ô xung quanh + trung tâm điều khiển) */}
            <div className="p-3.5 sm:p-5">
              <div className="grid grid-cols-5 grid-rows-5 gap-2 sm:gap-2.5">
                {DICE_BOARD_TILES.map((tile) => {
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

                      <div className="text-lg leading-none sm:text-xl">{getTileIcon(tile.kind)}</div>
                      <div className="mt-1 text-[10px] font-extrabold leading-tight sm:text-xs">
                        {tile.title}
                      </div>
                      <div className="mt-0.5 text-[9px] font-bold opacity-85 sm:text-[11px]">
                        {tile.kind === 'coins' || tile.kind === 'start'
                          ? `${tile.rewardLabel} 🪙`
                          : tile.kind === 'diamond'
                            ? `${tile.rewardLabel} 💎`
                            : tile.kind === 'treasure'
                              ? `+${tile.coinsDelta} 🪙 +${tile.diamondsDelta} 💎`
                              : tile.rewardLabel}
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
                    {nextMultiplier === 2 && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-extrabold text-amber-800 animate-pulse">
                        ⚡ x2 Thưởng lượt tới!
                      </span>
                    )}
                  </div>

                  <DiceFaceSvg value={lastRoll} rolling={rolling} pristine={!hasRolled} />

                  <p className="mt-3 min-h-[38px] max-w-md text-xs font-bold text-slate-700 sm:text-sm">
                    {message}
                  </p>

                  <button
                    type="button"
                    disabled={rolling || diceTurns <= 0}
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
