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

export const defaultShop: ShopItem[] = [
  { id: 'broom', name: 'Chổi quét rác', kind: 'cleanup', coins: 100, diamonds: 2, greenGain: 5, cleanupUnits: 1, active: true },
  { id: 'cleanup-kit', name: 'Bộ dụng cụ nhặt rác', kind: 'cleanup', coins: 250, diamonds: 5, greenGain: 10, cleanupUnits: 3, active: true },
  { id: 'truck', name: 'Xe thu gom rác', kind: 'cleanup', coins: 500, diamonds: 10, greenGain: 15, cleanupUnits: 6, active: true },
  { id: 'tree', name: 'Cây xanh', kind: 'plant', coins: 150, diamonds: 3, greenGain: 5, cleanupUnits: 0, active: true },
];
