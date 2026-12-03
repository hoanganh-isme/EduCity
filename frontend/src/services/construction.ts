import { BUILD_GREEN_REQUIREMENT, BUILDING_CATALOG, GAME_RULES, ISLAND_PLOTS } from '../constants/gameConfig.js';
import { accelerationCost, constructionGreenDelta, type BuildingJob, type ConstructionSettings, type Currency } from '../types/cityWorld.js';
import { greenStatusPatch } from '../types/environment.js';
import type { StudentProfile } from '../types/game.js';

function applyCompletedJob(student: StudentProfile, job: BuildingJob, completedAt: number, now: number): StudentProfile {
  const building = BUILDING_CATALOG.find(({ type }) => type === job.buildingType);
  const prior = student.buildings.find(({ plotId }) => plotId === job.plotId);
  if (!building || (prior?.level ?? 0) !== job.targetLevel - 1) return student;
  const upgraded = {
    plotId: job.plotId, buildingType: building.type, name: prior?.name ?? building.name,
    level: job.targetLevel, builtAt: prior?.builtAt ?? completedAt,
  };
  return {
    ...student,
    buildings: prior ? student.buildings.map((item) => item.plotId === job.plotId ? upgraded : item)
      : [...student.buildings, upgraded],
    cityScore: (student.cityScore ?? 0) + job.score,
    competitionScore: student.competitionScore + job.score,
    ...greenStatusPatch(student, constructionGreenDelta(job.greenDelta, job.targetLevel), now),
  };
}

export function settleConstruction(student: StudentProfile, now: number): StudentProfile {
  const jobs = student.buildingJobs ?? [];
  const completed = jobs.filter((job) => job.finishesAt <= now).sort((a, b) => a.finishesAt - b.finishesAt);
  if (!completed.length) return student;
  const updated = completed.reduce((city, job) => applyCompletedJob(city, job, job.finishesAt, now), student);
  return { ...updated, buildingJobs: jobs.filter((job) => job.finishesAt > now) };
}

export function spend(student: StudentProfile, currency: Currency, price: number): StudentProfile {
  const balance = currency === 'coins' ? student.coins : student.diamonds ?? GAME_RULES.INITIAL_DIAMONDS;
  if (balance < price) throw new Error(`Bạn cần ${price} ${currency === 'coins' ? 'xu' : 'kim cương'}.`);
  return { ...student, [currency]: balance - price };
}

export function orderConstruction(
  student: StudentProfile, settings: ConstructionSettings,
  order: { id: string; plotId: string; buildingType: string; expectedLevel: number; currency: Currency },
  now: number,
) {
  const { id, plotId, buildingType, expectedLevel, currency } = order;
  const prior = student.buildings.find((item) => item.plotId === plotId);
  if (!ISLAND_PLOTS.some((plot) => plot.id === plotId) || !BUILDING_CATALOG.some((item) => item.type === buildingType)) {
    throw new Error('Ô đất hoặc công trình không tồn tại.');
  }
  if (student.buildingJobs?.some((job) => job.plotId === plotId)) throw new Error('Công trình đang thi công.');
  if ((prior?.level ?? 0) !== expectedLevel || (prior && prior.buildingType !== buildingType)) {
    throw new Error('Cấp công trình đã thay đổi. Hãy tải lại thành phố.');
  }
  if (student.greenIndex < GAME_RULES.MIN_GREEN_TO_BUILD) {
    throw new Error(BUILD_GREEN_REQUIREMENT);
  }
  const tier = settings.tiers[buildingType]?.[expectedLevel];
  if (!tier) throw new Error('Công trình đã đạt cấp tối đa.');
  const job = {
    id, plotId, buildingType, targetLevel: expectedLevel + 1, startedAt: now,
    finishesAt: now + tier.seconds * 1000, score: tier.score, greenDelta: constructionGreenDelta(tier.greenDelta, expectedLevel + 1),
    diamondBase: tier.diamonds,
  };
  const paid = spend(student, currency, tier[currency]);
  if (currency === 'diamonds') return { student: applyCompletedJob(paid, job, now, now), queued: false };
  return { student: { ...paid, buildingJobs: [...(student.buildingJobs ?? []), job] }, queued: true };
}

export function accelerateConstruction(student: StudentProfile, settings: ConstructionSettings, jobId: string, now: number) {
  if (!settings.earlyCompletion) throw new Error('Quản trị viên đã tắt hoàn thành sớm.');
  if (student.greenIndex < GAME_RULES.MIN_GREEN_TO_BUILD) throw new Error(BUILD_GREEN_REQUIREMENT);
  const job = student.buildingJobs?.find(({ id }) => id === jobId);
  if (!job) throw new Error('Công trình đã hoàn thành hoặc không còn thi công.');
  const updated = applyCompletedJob(spend(student, 'diamonds', accelerationCost(job, now)), job, now, now);
  return { ...updated, buildingJobs: student.buildingJobs?.filter(({ id }) => id !== jobId) ?? [] };
}
