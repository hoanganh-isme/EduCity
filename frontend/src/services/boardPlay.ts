import { GAME_RULES, ISLAND_ZONES } from '../constants/gameConfig.js';
import { addInventory } from './environment.js';
import { noBoardEffect, type BoardChallenge, type BoardEffect, type BoardRoll, type BoardSettings, type ChallengeSetting } from '../types/board.js';
import { greenStatusPatch, visibleLitter, type EnvironmentSettings } from '../types/environment.js';
import type { StudentProfile } from '../types/game.js';

function boardReward(city: StudentProfile, reward: BoardEffect, environment: EnvironmentSettings, now: number) {
  const zone = ISLAND_ZONES[(city.boardPosition ?? 0) % ISLAND_ZONES.length];
  const litter = visibleLitter(city);
  const updated = {
    ...city, coins: city.coins + reward.coins,
    diamonds: (city.diamonds ?? GAME_RULES.INITIAL_DIAMONDS) + reward.diamonds,
    ...greenStatusPatch(city, reward.greenDelta, now),
    ...(reward.greenDelta < 0 ? { litter: { ...litter, [zone.id]:
      Math.min(environment.maxLitterPerZone, (litter[zone.id] ?? 0) + 1) } } : {}),
  };
  return reward.itemId ? addInventory(updated, reward.itemId) : updated;
}

export function rollBoard(city: StudentProfile, settings: BoardSettings, environment: EnvironmentSettings, id: string,
  randomIndex: (size: number) => number, now: number) {
  if (city.diceTurns <= 0) throw new Error('Bạn đã hết lượt tung xúc xắc.');
  if (city.boardChallenge) throw new Error('Hãy hoàn thành thử thách đang mở trước.');
  const roll = randomIndex(6) + 1;
  const start = city.boardPosition ?? 0;
  const end = (start + roll) % settings.tiles.length;
  const tile = settings.tiles[end];
  let reward: BoardEffect = tile;
  let challenge: ChallengeSetting | null = null;
  let challengeView: BoardChallenge | null = null;
  let message = `Đã đến ô “${tile.title}”.`;
  if (tile.kind === 'challenge') {
    const active = settings.challenges.filter((item) => item.active);
    const selected = active.length ? active[randomIndex(active.length)] : null;
    if (selected) {
      challenge = { ...selected, id };
      challengeView = { id, prompt: selected.prompt, situation: selected.situation, options: selected.options };
    }
    reward = noBoardEffect;
    message = selected ? 'Bạn đã mở một thử thách môi trường.' : 'Ô thử thách đang chờ nội dung mới.';
  } else if (tile.kind === 'event') {
    const active = settings.events.filter((item) => item.active);
    const event = active.length ? active[randomIndex(active.length)] : null;
    if (event) { reward = event; message = event.title; }
  } else if (tile.kind === 'tree') {
    reward = { ...tile, itemId: tile.itemId || 'tree' };
  }
  const landed = { ...city, diceTurns: city.diceTurns - 1, boardPosition: end,
    boardVersion: (city.boardVersion ?? 0) + 1, boardChallenge: challengeView };
  const updated = boardReward(landed, reward, environment, now);
  const description = [reward.coins ? `+${reward.coins} xu` : '', reward.diamonds ? `+${reward.diamonds} 💎` : '',
    reward.greenDelta ? `${reward.greenDelta > 0 ? '+' : ''}${reward.greenDelta} điểm Xanh` : '',
    reward.itemId ? 'Có vật phẩm mới trong túi' : ''].filter(Boolean).join(' · ');
  const result: BoardRoll = {
    roll, start, end, message: description ? `${message} ${description}` : message,
    celebrate: Boolean(reward.itemId || reward.coins || reward.diamonds || reward.greenDelta > 0),
  };
  return { student: updated, result, challenge };
}

export function answerBoard(city: StudentProfile, challenge: ChallengeSetting, choice: unknown, environment: EnvironmentSettings, now: number) {
  if (choice !== null && (typeof choice !== 'number' || !Number.isInteger(choice) || choice < 0 || choice >= challenge.options.length)) {
    throw new Error('Lựa chọn không hợp lệ.');
  }
  const correct = choice === challenge.correctIndex;
  const closed = { ...city, boardChallenge: null };
  return { student: correct ? boardReward(closed, challenge.reward, environment, now) : closed, correct,
    answer: challenge.options[challenge.correctIndex] };
}
