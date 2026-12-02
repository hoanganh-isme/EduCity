import { GAME_RULES, ISLAND_ZONES } from '../constants/gameConfig.js';
import { addInventory } from './environment.js';
import { energyPatch, settleEnergy } from './energy.js';
import type { EnergySettings } from '../types/energy.js';
import { CHANCE_LOSS_COINS, CHANCE_WIN_COINS, noBoardEffect, type BoardChallenge, type BoardEffect, type BoardRoll, type BoardSettings, type ChallengeSetting } from '../types/board.js';
import { greenStatusPatch, visibleLitter, type EnvironmentSettings } from '../types/environment.js';
import type { StudentProfile } from '../types/game.js';

function boardReward(city: StudentProfile, reward: BoardEffect, environment: EnvironmentSettings, now: number, energySettings: EnergySettings) {
  const zone = ISLAND_ZONES[(city.boardPosition ?? 0) % ISLAND_ZONES.length];
  const litter = visibleLitter(city);
  const greenDelta = reward.greenMin ? Math.max(reward.greenDelta, reward.greenMin - city.greenIndex) : reward.greenDelta;
  const updated = {
    ...city, coins: Math.max(0, city.coins + reward.coins),
    diamonds: (city.diamonds ?? GAME_RULES.INITIAL_DIAMONDS) + reward.diamonds,
    ...(reward.energy ? energyPatch(city, reward.energy, now, energySettings) : {}),
    ...greenStatusPatch(city, greenDelta, now),
    ...(greenDelta < 0 ? { litter: { ...litter, [zone.id]:
      Math.min(environment.maxLitterPerZone, (litter[zone.id] ?? 0) + 1) } } : {}),
  };
  return reward.itemId ? addInventory(updated, reward.itemId, reward.itemCount ?? 1) : updated;
}

export function rollBoard(profile: StudentProfile, settings: BoardSettings, environment: EnvironmentSettings, id: string,
  randomIndex: (size: number) => number, now: number, energySettings: EnergySettings) {
  const city = settleEnergy(profile, now, energySettings);
  if (city.diceTurns <= 0) throw new Error('Bạn đã hết lượt tung xúc xắc.');
  if (city.boardChallenge) throw new Error('Hãy hoàn thành thử thách đang mở trước.');
  const roll = randomIndex(6) + 1;
  const start = settings.tiles[city.boardPosition ?? 0]?.index ?? 0;
  const end = (start + roll) % settings.tiles.length;
  const tile = settings.tiles[end];
  let reward: BoardEffect = tile;
  let challenge: ChallengeSetting | null = null;
  let challengeView: BoardChallenge | null = null;
  let message = `Đã đến ô “${tile.title}”.`;
  if (tile.kind === 'start') {
    reward = noBoardEffect;
  } else if (tile.kind === 'challenge' || tile.kind === 'chance') {
    const kind = tile.kind;
    const active = settings.challenges.filter((item) => item.active && (item.kind ?? 'challenge') === kind);
    const selected = active.find((item) => item.id === tile.challengeId) ?? (active.length ? active[randomIndex(active.length)] : null);
    if (selected) {
      challenge = { ...selected, id, kind };
      challengeView = { id, kind, prompt: selected.prompt, situation: selected.situation, options: selected.options };
    }
    reward = noBoardEffect;
    message = selected ? `Đã đến ô “${tile.title}”. ${kind === 'chance' ? 'Em đã rút một thẻ Cơ hội.' : 'Thử thách môi trường đã mở.'}`
      : `Ô “${tile.title}” đang chờ câu hỏi mới.`;
  } else if (tile.kind === 'event') {
    const active = settings.events.filter((item) => item.active);
    const event = active.length ? active[randomIndex(active.length)] : null;
    if (event) { reward = event; message = event.title; }
  } else if (tile.kind === 'tree') {
    reward = { ...tile, itemId: tile.itemId || 'tree' };
  }
  const landed = { ...city, diceTurns: city.diceTurns - 1, boardPosition: end,
    boardVersion: (city.boardVersion ?? 0) + 1, boardChallenge: challengeView };
  const updated = boardReward(landed, reward, environment, now, energySettings);
  const greenChange = updated.greenIndex - city.greenIndex;
  const energyGained = (updated.energy ?? energySettings.capacity) - (city.energy ?? energySettings.capacity);
  const description = [reward.coins ? `+${reward.coins} xu` : '', reward.diamonds ? `+${reward.diamonds} kim cương` : '',
    reward.energy ? energyGained > 0 ? `+${energyGained} năng lượng` : 'Năng lượng đã đầy.' : '',
    reward.greenMin ? `${updated.greenIndex}% Xanh` : greenChange ? `${greenChange > 0 ? '+' : ''}${greenChange} điểm Xanh` : '',
    reward.itemId ? `${reward.itemCount ?? 1} vật phẩm đã vào túi đồ` : ''].filter(Boolean).join(' · ');
  const result: BoardRoll = {
    roll, start, end, message: description ? `${message} ${description}` : message,
    celebrate: Boolean(reward.itemId || reward.coins || reward.diamonds || energyGained > 0 || greenChange > 0),
  };
  return { student: updated, result, challenge };
}

export function answerBoard(profile: StudentProfile, challenge: ChallengeSetting, choice: unknown, environment: EnvironmentSettings,
  now: number, energySettings: EnergySettings) {
  if (choice !== null && (typeof choice !== 'number' || !Number.isInteger(choice) || choice < 0 || choice >= challenge.options.length)) {
    throw new Error('Lựa chọn không hợp lệ.');
  }
  const correct = choice === challenge.correctIndex;
  const closed = { ...settleEnergy(profile, now, energySettings), boardChallenge: null };
  const reward = challenge.kind === 'chance' && choice !== null
    ? { ...noBoardEffect, coins: correct ? CHANCE_WIN_COINS : -CHANCE_LOSS_COINS }
    : correct ? challenge.reward : null;
  return { student: reward ? boardReward(closed, reward, environment, now, energySettings) : closed, correct,
    answer: challenge.options[challenge.correctIndex] };
}
