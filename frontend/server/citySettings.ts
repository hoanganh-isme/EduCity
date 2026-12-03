import type { Firestore } from 'firebase-admin/firestore';
import { BUILDING_CATALOG } from '../src/constants/gameConfig.js';
import { constructionGreenDelta, defaultConstruction, type BuildTier, type ConstructionSettings } from '../src/types/cityWorld.js';
import { DEFAULT_PLANT_GREEN_GAIN, defaultEnvironment, defaultShop, type EnvironmentSettings, type ShopItem } from '../src/types/environment.js';
import { defaultEnergySettings, MAX_ENERGY_CAPACITY, MAX_ENERGY_RECOVERY_MINUTES, type EnergySettings } from '../src/types/energy.js';
import { documentId, RequestError } from './quizRules.js';

export const CONSTRUCTION_PATH = 'game_settings/construction';
export const ENVIRONMENT_PATH = 'game_settings/environment';
export const SHOP_PATH = 'game_settings/shop';
export const ENERGY_PATH = 'game_settings/energy';

export function integer(value: unknown, min: number, max: number) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new RequestError(400, `Giá trị phải là số nguyên từ ${min} đến ${max}.`);
  }
  return value;
}

export function readEnergySettings(data?: Record<string, unknown>): EnergySettings {
  const value = (key: keyof EnergySettings, max: number) => {
    const raw = data?.[key] ?? (key === 'costPerQuiz' ? data?.costPerQuestion : undefined);
    return typeof raw === 'number' && Number.isInteger(raw) && raw >= 1 && raw <= max
      ? raw : Math.min(defaultEnergySettings[key], max);
  };
  const capacity = value('capacity', MAX_ENERGY_CAPACITY);
  return { capacity, costPerQuiz: value('costPerQuiz', capacity), recoveryAmount: value('recoveryAmount', capacity),
    recoveryMinutes: value('recoveryMinutes', MAX_ENERGY_RECOVERY_MINUTES) };
}

export async function saveEnergySettings(db: Firestore, input: Record<string, unknown>) {
  const capacity = integer(input.capacity, 1, MAX_ENERGY_CAPACITY);
  const settings: EnergySettings = {
    capacity,
    costPerQuiz: integer(input.costPerQuiz, 1, capacity),
    recoveryAmount: integer(input.recoveryAmount, 1, capacity),
    recoveryMinutes: integer(input.recoveryMinutes, 1, MAX_ENERGY_RECOVERY_MINUTES),
  };
  await db.doc(ENERGY_PATH).set(settings);
  return settings;
}

export function readConstruction(raw?: Partial<ConstructionSettings>): ConstructionSettings {
  return {
    earlyCompletion: raw?.earlyCompletion ?? defaultConstruction.earlyCompletion,
    tiers: Object.fromEntries(Object.entries({ ...defaultConstruction.tiers, ...raw?.tiers }).map(([type, tiers]) => [
      type, tiers.map((tier, index) => ({ ...tier, greenDelta: constructionGreenDelta(tier.greenDelta, index + 1) })),
    ])),
  };
}

export async function saveConstruction(db: Firestore, input: Record<string, unknown>) {
  const { buildingType, level, earlyCompletion } = input;
  const ref = db.doc(CONSTRUCTION_PATH);
  return db.runTransaction(async (tx) => {
    const settings = readConstruction((await tx.get(ref)).data());
    if (typeof earlyCompletion !== 'boolean') throw new RequestError(400, 'Tùy chọn hoàn thành sớm không hợp lệ.');
    settings.earlyCompletion = earlyCompletion;
    if (typeof buildingType !== 'string' || !BUILDING_CATALOG.some(({ type }) => type === buildingType)) {
      throw new RequestError(400, 'Loại công trình không hợp lệ.');
    }
    const index = integer(level, 1, 3) - 1;
    const tier: BuildTier = {
      coins: integer(input.coins, 1, 100_000), diamonds: integer(input.diamonds, 1, 1000),
      seconds: integer(input.seconds, 1, 604_800), score: integer(input.score, 0, 10_000),
      greenDelta: integer(input.greenDelta, -100, index === 0 ? 0 : -1),
    };
    settings.tiers[buildingType] = settings.tiers[buildingType].map((item, i) => i === index ? tier : item);
    tx.set(ref, settings);
    return settings;
  });
}

export function readEnvironment(data?: Partial<EnvironmentSettings>): EnvironmentSettings {
  return { ...defaultEnvironment, ...data };
}

export function readShop(data?: { items?: ShopItem[] }) {
  const items = new Map(defaultShop.map((item) => [item.id, item]));
  for (const item of data?.items ?? []) {
    items.set(item.id, item.kind === 'plant' && !(item.greenGain > 0) ? { ...item, greenGain: DEFAULT_PLANT_GREEN_GAIN } : item);
  }
  return [...items.values()];
}

export async function saveEnvironment(db: Firestore, input: Record<string, unknown>) {
  const warningThreshold = integer(input.warningThreshold, 1, 100);
  const settings: EnvironmentSettings = {
    cycleMinutes: integer(input.cycleMinutes, 1, 1440), greenLoss: integer(input.greenLoss, 0, 100),
    warningThreshold, severeThreshold: integer(input.severeThreshold, 0, warningThreshold - 1),
    maxOfflineCycles: integer(input.maxOfflineCycles, 1, 96),
    maxLitterPerZone: integer(input.maxLitterPerZone, 1, 99),
  };
  await db.doc(ENVIRONMENT_PATH).set(settings);
  return settings;
}

export async function saveShopItem(db: Firestore, input: Record<string, unknown>) {
  const id = documentId(input.id);
  if (typeof input.name !== 'string' || !input.name.trim() || input.name.length > 80 ||
    (input.kind !== 'cleanup' && input.kind !== 'plant') || typeof input.active !== 'boolean') {
    throw new RequestError(400, 'Tên, loại hoặc trạng thái vật phẩm không hợp lệ.');
  }
  const item: ShopItem = {
    id, name: input.name.trim(), kind: input.kind, active: input.active,
    coins: integer(input.coins, 1, 100_000), diamonds: integer(input.diamonds, 1, 1000),
    greenGain: integer(input.greenGain, 1, 100),
    cleanupUnits: input.kind === 'cleanup' ? integer(input.cleanupUnits, 1, 99) : 0,
  };
  const ref = db.doc(SHOP_PATH);
  return db.runTransaction(async (tx) => {
    const items = readShop((await tx.get(ref)).data());
    const index = items.findIndex((existing) => existing.id === id);
    if (input.create === true && index >= 0) throw new RequestError(409, 'Mã vật phẩm đã tồn tại.');
    if (index === -1) {
      if (items.length >= 40) throw new RequestError(400, 'Cửa hàng đã đạt giới hạn vật phẩm.');
      items.push(item);
    } else items[index] = item;
    tx.set(ref, { items });
    return items;
  });
}
