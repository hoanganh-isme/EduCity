import type { EnergySettings } from '../types/energy.js';
import type { StudentProfile } from '../types/game.js';

export function settleEnergy(city: StudentProfile, now: number, settings: EnergySettings): StudentProfile {
  const { capacity, recoveryAmount, recoveryMinutes } = settings;
  if (city.energyUpdatedAt === undefined || city.energy === undefined) {
    return { ...city, energy: capacity, energyUpdatedAt: now };
  }
  const recoveryInterval = recoveryMinutes * 60_000;
  const steps = Math.max(0, Math.floor((now - city.energyUpdatedAt) / recoveryInterval));
  const energy = Math.min(capacity, Math.max(0, city.energy) + steps * recoveryAmount);
  if (energy === city.energy) return city;
  return { ...city, energy, energyUpdatedAt: energy === capacity ? now : city.energyUpdatedAt + steps * recoveryInterval };
}

export function nextEnergyRecoveryAt(city: StudentProfile | null, settings: EnergySettings) {
  return city?.energy !== undefined && city.energy < settings.capacity && city.energyUpdatedAt !== undefined
    ? city.energyUpdatedAt + settings.recoveryMinutes * 60_000 : null;
}

export function energyPatch(city: StudentProfile, change: number, now: number, settings: EnergySettings) {
  const current = city.energy ?? settings.capacity;
  const energy = Math.max(0, Math.min(settings.capacity, current + change));
  const energyUpdatedAt = current === settings.capacity || energy === settings.capacity
    ? now : city.energyUpdatedAt ?? now;
  return { energy, energyUpdatedAt };
}
