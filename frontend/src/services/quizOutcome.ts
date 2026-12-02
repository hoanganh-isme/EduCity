import { GAME_RULES } from '../constants/gameConfig.js';
import { completionKey } from '../types/mathBank.js';
import { clampGreen, greenStatusPatch } from '../types/environment.js';
import type { QuizOutcome, StudentProfile } from '../types/game.js';

export function computeQuizOutcome(correctCount: number, totalQuestions: number, greenIndex: number, earnedCorrectCount = correctCount): QuizOutcome {
  const ratio = totalQuestions ? correctCount / totalQuestions : 0;
  const greenDelta = ratio >= 0.7 ? 3 : ratio < 0.5 ? -5 : 0;
  return {
    totalQuestions,
    correctCount,
    coinsEarned: earnedCorrectCount * GAME_RULES.COINS_PER_CORRECT,
    environmentPenaltyCoins: clampGreen(greenIndex + greenDelta) < GAME_RULES.GREEN_THRESHOLD
      ? GAME_RULES.POLLUTION_PENALTY_COINS : 0,
    greenDelta,
    diceTurnsEarned: ratio > 0.5 ? GAME_RULES.DICE_TURNS_ON_PASS : 0,
    scoreEarned: correctCount * 15 + (totalQuestions > 0 && correctCount === totalQuestions ? 25 : 0),
  };
}

export function quizStudentPatch(student: StudentProfile, outcome: QuizOutcome, lessonId: string, now: number, curriculum?: string) {
  const key = completionKey(lessonId, curriculum);
  const completedZoneIds = student.completedZoneIds ?? [];
  return {
    coins: Math.max(0, student.coins + outcome.coinsEarned - outcome.environmentPenaltyCoins),
    ...greenStatusPatch(student, outcome.greenDelta, now),
    diceTurns: student.diceTurns + outcome.diceTurnsEarned,
    learningScore: (student.learningScore ?? 0) + outcome.scoreEarned,
    completedZoneIds: outcome.diceTurnsEarned > 0 && !completedZoneIds.includes(key)
      ? [...completedZoneIds, key] : completedZoneIds,
  };
}
