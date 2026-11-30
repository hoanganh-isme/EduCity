import { BUILDING_CATALOG, CHANCE_CARDS, DICE_BOARD_TILES, GAME_RULES, ISLAND_PLOTS } from '../constants/gameConfig';
import type { StudentProfile } from '../types/game';

export function buildPatch(student: StudentProfile, plotId: string, buildingType: string, now: number) {
  const building = BUILDING_CATALOG.find(({ type }) => type === buildingType);
  if (!building || !ISLAND_PLOTS.some(({ id }) => id === plotId)) throw new Error('Ô đất hoặc công trình không tồn tại.');
  if (student.buildings.some((item) => item.plotId === plotId)) throw new Error('Ô đất này đã có công trình.');
  if (student.coins < building.cost) throw new Error(`Bạn cần ${building.cost} xu để xây ${building.name}.`);
  return {
    coins: student.coins - building.cost,
    greenIndex: Math.min(100, student.greenIndex + building.greenBonus),
    competitionScore: student.competitionScore + building.scoreBonus,
    buildings: [...student.buildings, { plotId, buildingType, name: building.name, level: 1, builtAt: now }],
  };
}

export function upgradePatch(student: StudentProfile, plotId: string, useDiamonds: boolean) {
  const target = student.buildings.find((item) => item.plotId === plotId);
  if (!target) throw new Error('Không tìm thấy công trình.');
  if (target.level >= GAME_RULES.MAX_BUILDING_LEVEL) throw new Error('Công trình đã đạt cấp tối đa.');
  const wallet = useDiamonds ? 'diamonds' : 'coins';
  const balance = useDiamonds ? student.diamonds ?? GAME_RULES.INITIAL_DIAMONDS : student.coins;
  const cost = useDiamonds ? target.level + 1 : GAME_RULES.UPGRADE_BASE_COST * target.level;
  if (balance < cost) throw new Error(`Bạn cần ${cost} ${useDiamonds ? 'kim cương' : 'xu'} để nâng cấp.`);
  return {
    [wallet]: balance - cost,
    greenIndex: Math.min(100, student.greenIndex + 10),
    competitionScore: student.competitionScore + 35,
    buildings: student.buildings.map((item) => item.plotId === plotId ? { ...item, level: item.level + 1 } : item),
  };
}

export interface BoardRoll {
  roll: number;
  start: number;
  end: number;
  multiplier: 1 | 2;
  nextMultiplier: 1 | 2;
  message: string;
  celebrate: boolean;
}

export function rollPatch(student: StudentProfile, roll: number, chanceIndex: number) {
  if (student.diceTurns <= 0) throw new Error('Bạn đã hết lượt tung xúc xắc.');
  const start = student.boardPosition ?? 0;
  const end = (start + roll) % DICE_BOARD_TILES.length;
  const tile = DICE_BOARD_TILES[end];
  const multiplier = student.boardMultiplier === 2 ? 2 : 1;
  const nextMultiplier = tile.kind === 'challenge' ? 2 : 1;
  const card = tile.kind === 'chance' ? CHANCE_CARDS[chanceIndex] : null;
  const applied = card ?? tile;
  const coins = (applied.coinsDelta ?? 0) * multiplier;
  const diamonds = (applied.diamondsDelta ?? 0) * multiplier;
  const rewards = [coins > 0 ? `+${coins} Xu` : '', diamonds > 0 ? `+${diamonds} Kim cương` : ''].filter(Boolean);
  let message = `Tung được ${roll} nút tại “${tile.title}”!`;
  if (tile.kind === 'challenge') message += ' Lượt sau nhận x2 phần thưởng.';
  if (card) message = card.message;
  if (!card && rewards.length) message += ` ${rewards.join(' · ')}`;
  if (multiplier === 2 && tile.kind !== 'challenge') message = `⚡ [x2] ${message}`;
  const result: BoardRoll = {
    roll, start, end, multiplier, nextMultiplier, message,
    celebrate: ['chance', 'challenge', 'treasure'].includes(tile.kind),
  };
  return {
    result,
    patch: {
      boardPosition: end, boardMultiplier: nextMultiplier,
      coins: student.coins + coins,
      diamonds: (student.diamonds ?? GAME_RULES.INITIAL_DIAMONDS) + diamonds,
      greenIndex: Math.max(0, Math.min(100, student.greenIndex + (card?.greenDelta ?? 0))),
      diceTurns: student.diceTurns - 1 + (card?.extraTurns ?? 0),
    },
  } as const;
}

export function heartPatch(student: StudentProfile, targetId: string) {
  const liked = student.likedStudentIds ?? [];
  if (liked.includes(targetId)) throw new Error('Bạn đã thả tim thành phố này rồi!');
  if (liked.length >= GAME_RULES.MAX_HEARTS_PER_DAY) throw new Error('Bạn đã hết lượt thả tim.');
  return { coins: student.coins + GAME_RULES.HEART_REWARD_COINS, likedStudentIds: [...liked, targetId] };
}
