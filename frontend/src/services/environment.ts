import { GAME_RULES, ISLAND_ZONES } from '../constants/gameConfig.js';
import { clampGreen, spend } from './construction.js';
import type { Currency } from '../types/cityWorld.js';
import type { EnvironmentSettings, ShopItem } from '../types/environment.js';
import type { StudentProfile } from '../types/game.js';

export function settleEnvironment(city: StudentProfile, settings: EnvironmentSettings, now: number): StudentProfile {
  if (city.lastEnvironmentUpdateAt === undefined) {
    return { ...city, lastEnvironmentUpdateAt: now };
  }
  const cycle = settings.cycleMinutes * 60_000;
  const elapsed = Math.floor((now - city.lastEnvironmentUpdateAt) / cycle);
  if (elapsed <= 0) return city;
  const applied = Math.min(elapsed, settings.maxOfflineCycles);
  const cursor = city.pollutionCursor ?? 0;
  const litter = { ...city.litter };
  for (let i = 0; i < applied; i += 1) {
    const { id } = ISLAND_ZONES[(cursor + i) % ISLAND_ZONES.length];
    litter[id] = Math.min(settings.maxLitterPerZone, (litter[id] ?? 0) + 1);
  }
  return {
    ...city, litter, pollutionCursor: (cursor + elapsed) % ISLAND_ZONES.length,
    lastEnvironmentUpdateAt: city.lastEnvironmentUpdateAt + elapsed * cycle,
    greenIndex: clampGreen(city.greenIndex - applied * settings.greenLoss),
  };
}

export function buyShopItem(city: StudentProfile, item: ShopItem, currency: Currency): StudentProfile {
  if (!item.active) throw new Error('Vật phẩm này không còn bán.');
  return addInventory(spend(city, currency, item[currency]), item.id);
}

export function addInventory(city: StudentProfile, itemId: string): StudentProfile {
  const previous = Object.hasOwn(city.inventory ?? {}, itemId) ? city.inventory?.[itemId] ?? 0 : 0;
  return { ...city, inventory: { ...city.inventory, [itemId]: previous + 1 } };
}

export function useShopItem(city: StudentProfile, item: ShopItem, zoneId: string, catalogZone = false): StudentProfile {
  if (!catalogZone && !ISLAND_ZONES.some(({ id }) => id === zoneId)) throw new Error('Hãy chọn đúng khu vực.');
  const count = city.inventory?.[item.id] ?? 0;
  if (count < 1) throw new Error('Bạn không có vật phẩm này trong túi.');
  const present = city.litter?.[zoneId] ?? 0;
  if (item.kind === 'cleanup' && present === 0) throw new Error('Khu vực này hiện không có rác.');
  return {
    ...city,
    inventory: { ...city.inventory, [item.id]: count - 1 },
    greenIndex: clampGreen(city.greenIndex + item.greenGain),
    ...(item.kind === 'cleanup'
      ? { litter: { ...city.litter, [zoneId]: Math.max(0, present - item.cleanupUnits) } }
      : { plantedTrees: { ...city.plantedTrees, [zoneId]: (city.plantedTrees?.[zoneId] ?? 0) + 1 } }),
  };
}

export function walletChanges(before: StudentProfile, after: StudentProfile) {
  return {
    coinDelta: after.coins - before.coins,
    diamondDelta: (after.diamonds ?? GAME_RULES.INITIAL_DIAMONDS) - (before.diamonds ?? GAME_RULES.INITIAL_DIAMONDS),
    greenDelta: after.greenIndex - before.greenIndex,
  };
}
