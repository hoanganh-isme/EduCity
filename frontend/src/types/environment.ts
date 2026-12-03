import type { StudentProfile } from './game.js';

export interface EnvironmentSettings {
  cycleMinutes: number;
  greenLoss: number;
  warningThreshold: number;
  severeThreshold: number;
  maxOfflineCycles: number;
  maxLitterPerZone: number;
}

export interface ShopItem {
  id: string;
  name: string;
  kind: 'cleanup' | 'plant';
  coins: number;
  diamonds: number;
  greenGain: number;
  cleanupUnits: number;
  active: boolean;
}

export interface CityHistoryEntry {
  id: string;
  kind: string;
  label: string;
  createdAt: number;
  coinDelta: number;
  diamondDelta: number;
  greenDelta: number;
}

export const defaultEnvironment: EnvironmentSettings = {
  cycleMinutes: 30,
  greenLoss: 2,
  warningThreshold: 30,
  severeThreshold: 10,
  maxOfflineCycles: 12,
  maxLitterPerZone: 12,
};

export const DEFAULT_PLANT_GREEN_GAIN = 5;

export const defaultShop: ShopItem[] = [
  { id: 'broom', name: 'Chổi quét rác', kind: 'cleanup', coins: 100, diamonds: 2, greenGain: 5, cleanupUnits: 1, active: true },
  { id: 'cleanup-kit', name: 'Bộ dụng cụ nhặt rác', kind: 'cleanup', coins: 250, diamonds: 5, greenGain: 10, cleanupUnits: 3, active: true },
  { id: 'truck', name: 'Xe thu gom rác', kind: 'cleanup', coins: 500, diamonds: 10, greenGain: 15, cleanupUnits: 6, active: true },
  { id: 'tree', name: 'Cây xanh', kind: 'plant', coins: 150, diamonds: 3, greenGain: DEFAULT_PLANT_GREEN_GAIN, cleanupUnits: 0, active: true },
];

export const clampGreen = (value: number) => Math.max(0, Math.min(100, value));

export function visibleLitter(city: Pick<StudentProfile, 'greenIndex' | 'litter'>): Record<string, number> {
  return city.greenIndex >= 100 ? {} : city.litter ?? {};
}

export function greenStatusPatch(city: StudentProfile, delta: number, now: number) {
  const greenIndex = clampGreen(city.greenIndex + delta);
  if (greenIndex === 100 && (city.greenIndex < 100 || Object.values(city.litter ?? {}).some((level) => level > 0))) {
    return { greenIndex, litter: {}, lastEnvironmentUpdateAt: now };
  }
  return { greenIndex };
}

export function cleanupLimit(item: ShopItem, shop: readonly ShopItem[]) {
  const cleanupTools = shop.filter(({ kind }) => kind === 'cleanup');
  const available = cleanupTools.filter(({ active }) => active);
  const tiers = available.length ? available : cleanupTools;
  return tiers.some((tool) => tool.cleanupUnits > item.cleanupUnits) ? item.cleanupUnits : Infinity;
}
