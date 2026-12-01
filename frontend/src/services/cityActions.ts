import { GAME_RULES } from '../constants/gameConfig.js';
import type { StudentProfile } from '../types/game.js';

const vnDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' });

export function nextHeartResetAt(day: string | undefined): number {
  // Midnight following a Vietnam calendar day is 17:00 UTC on that date.
  return day ? Date.parse(`${day}T17:00:00Z`) || Infinity : Infinity;
}

export function settleDailyHearts(student: StudentProfile, now: number): StudentProfile {
  const day = vnDate.format(now);
  if (student.heartDay === day) return student;
  return { ...student, heartDay: day,
    ...(student.heartDay ? { likedStudentIds: [] } : {}) };
}

export function heartPatch(profile: StudentProfile, targetId: string, now = Date.now()) {
  const student = settleDailyHearts(profile, now);
  const liked = student.likedStudentIds ?? [];
  if (liked.includes(targetId)) throw new Error('Bạn đã thả tim thành phố này rồi!');
  if (liked.length >= GAME_RULES.MAX_HEARTS_PER_DAY) throw new Error('Bạn đã hết lượt thả tim.');
  return { coins: student.coins + GAME_RULES.HEART_REWARD_COINS, heartDay: student.heartDay, likedStudentIds: [...liked, targetId] };
}
