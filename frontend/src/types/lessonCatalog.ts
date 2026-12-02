import type { IslandZoneMeta } from '../constants/gameConfig.js';
import type { QuizAttempt } from './game.js';

export interface CatalogLesson extends IslandZoneMeta {
  active: boolean;
  order: number;
  editable: boolean;
}

export const lessonTopics = ['Toán học', 'Khoa học', 'Môi trường', 'Tổng hợp'] as const;

export type StudentQuizHistory = Pick<QuizAttempt, 'id' | 'zoneTitle' | 'completedAt' | 'correctCount' | 'totalQuestions' | 'coinsEarned' | 'questionSource'>;
export type StudentQuizHistoryDetail = Pick<QuizAttempt, 'zoneTitle' | 'answers'>;
