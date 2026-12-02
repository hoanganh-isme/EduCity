import type { QuizAnswerDetail, QuizOutcome } from './game.js';
import type { QuestionBlock } from './mathBank.js';

export const DEFAULT_QUIZ_SECONDS = 600;
export const MIN_QUIZ_SECONDS = 10;
export const MAX_QUIZ_SECONDS = 7200;

export interface QuizTimingSettings {
  defaultSeconds: number;
  lessonSeconds: Record<string, number>;
  examSeconds: Record<string, number>;
}

export const defaultQuizTiming: QuizTimingSettings = {
  defaultSeconds: DEFAULT_QUIZ_SECONDS,
  lessonSeconds: {},
  examSeconds: {},
};

export function getQuizSeconds(settings: QuizTimingSettings, lessonId: string, examId?: string) {
  const byExam = examId && Object.hasOwn(settings.examSeconds, examId) ? settings.examSeconds[examId] : undefined;
  const byLesson = Object.hasOwn(settings.lessonSeconds, lessonId) ? settings.lessonSeconds[lessonId] : undefined;
  return byExam ?? byLesson ?? settings.defaultSeconds;
}

export function secondsUntilDeadline(deadlineAt: number, now: number) {
  return Math.max(0, Math.ceil((deadlineAt - now) / 1000));
}

export interface QuizDecision {
  firstSelectedIndex: number | null;
  firstAnswerCorrect: boolean | null;
  status: 'answered' | 'skipped';
  finalSelectedIndex?: number | null;
  finalAnswerCorrect?: boolean;
  answerAttempts?: { selectedIndex: number; correct: boolean; at: number }[];
  firstOpenedAt?: number;
  lastInteractionAt?: number;
  advancedAt?: number;
  deferredAt?: number;
  reviewedAt?: number;
  timeSpentSeconds?: number;
  freeHintUsed?: boolean;
  paidHintUsed?: boolean;
  hintCost?: number;
  hint?: string;
  retryAvailable?: boolean;
}

export interface HintPolicy {
  freePerQuestion: 0 | 1;
  paidCost: number;
  maxPaidQuestions: number;
}

export const defaultHintPolicy: HintPolicy = { freePerQuestion: 1, paidCost: 5, maxPaidQuestions: 2 };

export interface HintOffer {
  free: boolean;
  paid: boolean;
  paidCost: number;
  paidRemaining: number;
}

export interface ActiveQuiz {
  status: 'started';
  attemptId: string;
  lessonId: string;
  title: string;
  startedAt: number;
  deadlineAt: number;
  serverNow: number;
  questions: { id: string; prompt: string; options: string[]; blocks?: QuestionBlock[] }[];
  decisions: (QuizDecision | null)[];
  resumeIndex?: number;
  hintOffers?: (HintOffer | null)[];
  questionSource?: 'firebase' | 'builtin';
}

export interface FinishedQuiz {
  status: 'completed';
  attemptId: string;
  lessonId: string;
  title: string;
  completedAt: number;
  durationSeconds: number;
  completionReason: 'submitted' | 'timeout';
  outcome: QuizOutcome;
  answers: QuizAnswerDetail[];
}

export type TimedQuiz = ActiveQuiz | FinishedQuiz;

export interface QuizSettingsView {
  timing: QuizTimingSettings;
  canEditDefault: boolean;
  editableLessonIds: string[];
  exams: { id: string; title: string; lessonId: string }[];
}
