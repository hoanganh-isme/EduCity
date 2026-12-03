import { BUILDING_CATALOG, GAME_RULES } from '../constants/gameConfig.js';

export type Currency = 'coins' | 'diamonds';

export interface BuildTier {
  coins: number;
  diamonds: number;
  seconds: number;
  score: number;
  greenDelta: number;
}

export interface ConstructionSettings {
  earlyCompletion: boolean;
  tiers: Record<string, BuildTier[]>;
}

export interface BuildingJob {
  id: string;
  plotId: string;
  buildingType: string;
  targetLevel: number;
  startedAt: number;
  finishesAt: number;
  score: number;
  greenDelta: number;
  diamondBase: number;
}

const defaultUpgradeGreenDelta = -2;

export function constructionGreenDelta(delta: number, targetLevel: number) {
  return delta < 0 ? delta : targetLevel > 1 ? defaultUpgradeGreenDelta : 0;
}

export const defaultConstruction: ConstructionSettings = {
  earlyCompletion: true,
  tiers: Object.fromEntries(BUILDING_CATALOG.map((building) => [
    building.type,
    [
      { coins: building.cost, diamonds: 2, seconds: 60, score: building.scoreBonus, greenDelta: -3 },
      { coins: GAME_RULES.UPGRADE_BASE_COST, diamonds: 2, seconds: 120, score: 35, greenDelta: defaultUpgradeGreenDelta },
      { coins: GAME_RULES.UPGRADE_BASE_COST * 2, diamonds: 3, seconds: 180, score: 35, greenDelta: defaultUpgradeGreenDelta },
    ],
  ])),
};

export function accelerationCost(job: BuildingJob, now: number) {
  const remaining = Math.max(0, job.finishesAt - now);
  return Math.ceil(job.diamondBase * remaining / Math.max(1, job.finishesAt - job.startedAt));
}
