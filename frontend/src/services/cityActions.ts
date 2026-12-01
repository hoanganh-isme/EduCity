import { GAME_RULES } from '../constants/gameConfig.js';
import type { StudentProfile } from '../types/game.js';

export function heartPatch(student: StudentProfile, targetId: string) {
  const liked = student.likedStudentIds ?? [];
  if (liked.includes(targetId)) throw new Error('Bạn đã thả tim thành phố này rồi!');
  if (liked.length >= GAME_RULES.MAX_HEARTS_PER_DAY) throw new Error('Bạn đã hết lượt thả tim.');
  return { coins: student.coins + GAME_RULES.HEART_REWARD_COINS, likedStudentIds: [...liked, targetId] };
}
