import { GAME_RULES, ISLAND_ZONES, TREE_PLOTS } from '../constants/gameConfig.js';
import { spend } from './construction.js';
import type { Currency } from '../types/cityWorld.js';
import { clampGreen, cleanupLimit, greenStatusPatch, visibleLitter, type EnvironmentSettings, type ShopItem } from '../types/environment.js';
import type { StudentProfile } from '../types/game.js';

export function settleEnvironment(city: StudentProfile, settings: EnvironmentSettings, now: number): StudentProfile {
  const green = greenStatusPatch(city, 0, now);
  if (green.litter) return { ...city, ...green };
  if (city.lastEnvironmentUpdateAt === undefined) {
    return { ...city, lastEnvironmentUpdateAt: now };
  }
  const cycle = settings.cycleMinutes * 60_000;
  const elapsed = Math.floor((now - city.lastEnvironmentUpdateAt) / cycle);
  if (elapsed <= 0) return city;
  const applied = Math.min(elapsed, settings.maxOfflineCycles);
  const cursor = city.pollutionCursor ?? 0;
  const litter = { ...city.litter };
  const greenIndex = clampGreen(city.greenIndex - applied * settings.greenLoss);
  for (let i = 0; greenIndex < 100 && i < applied; i += 1) {
    const { id } = ISLAND_ZONES[(cursor + i) % ISLAND_ZONES.length];
    litter[id] = Math.min(settings.maxLitterPerZone, (litter[id] ?? 0) + 1);
  }
  return {
    ...city, litter, pollutionCursor: (cursor + elapsed) % ISLAND_ZONES.length,
    lastEnvironmentUpdateAt: city.lastEnvironmentUpdateAt + elapsed * cycle,
    greenIndex,
  };
}

export function buyShopItem(city: StudentProfile, item: ShopItem, currency: Currency): StudentProfile {
  if (!item.active) throw new Error('Vật phẩm này không còn bán.');
  return addInventory(spend(city, currency, item[currency]), item.id);
}

export function addInventory(city: StudentProfile, itemId: string, count = 1): StudentProfile {
  const previous = Object.hasOwn(city.inventory ?? {}, itemId) ? city.inventory?.[itemId] ?? 0 : 0;
  return { ...city, inventory: { ...city.inventory, [itemId]: previous + count } };
}

export function useShopItem(city: StudentProfile, item: ShopItem, targetId: string, shop: readonly ShopItem[], now: number,
  catalogZone = false): StudentProfile {
  const count = city.inventory?.[item.id] ?? 0;
  if (count < 1) throw new Error('Bạn không có vật phẩm này trong túi.');
  if (item.kind === 'cleanup') {
    if (!catalogZone && !ISLAND_ZONES.some(({ id }) => id === targetId)) throw new Error('Hãy chọn đúng khu vực.');
    const level = visibleLitter(city)[targetId] ?? 0;
    if (level === 0) throw new Error('Khu vực này hiện không có rác.');
    if (level > cleanupLimit(item, shop)) throw new Error(`Rác cấp ${level} cần dụng cụ dọn rác mạnh hơn.`);
  } else {
    if (!TREE_PLOTS.some(({ id }) => id === targetId)) throw new Error('Hãy chọn đúng ô trồng cây.');
    if ((city.plantedTrees?.[targetId] ?? 0) > 0) throw new Error('Ô này đã có cây. Em hãy chọn ô trống khác.');
  }
  return {
    ...city,
    inventory: { ...city.inventory, [item.id]: count - 1 },
    ...(item.kind === 'cleanup'
      ? { litter: { ...city.litter, [targetId]: 0 } }
      : { plantedTrees: { ...city.plantedTrees, [targetId]: 1 } }),
    ...greenStatusPatch(city, item.greenGain, now),
  };
}

export function walletChanges(before: StudentProfile, after: StudentProfile) {
  return {
    coinDelta: after.coins - before.coins,
    diamondDelta: (after.diamonds ?? GAME_RULES.INITIAL_DIAMONDS) - (before.diamonds ?? GAME_RULES.INITIAL_DIAMONDS),
    greenDelta: after.greenIndex - before.greenIndex,
  };
}
