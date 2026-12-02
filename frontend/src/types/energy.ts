export interface EnergySettings {
  capacity: number;
  costPerQuestion: number;
  recoveryAmount: number;
  recoveryMinutes: number;
}

export const defaultEnergySettings: EnergySettings = {
  capacity: 20,
  costPerQuestion: 5,
  recoveryAmount: 2,
  recoveryMinutes: 10,
};

export const MAX_ENERGY_CAPACITY = 1000;
export const MAX_ENERGY_RECOVERY_MINUTES = 1440;
