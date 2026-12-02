import type { QuizAttempt } from '../types/game.js';

export interface QuestionPerformance {
  key: string;
  questionId: string;
  lessonId: string;
  lessonTitle: string;
  prompt: string;
  firstResponses: number;
  firstWrong: number;
  skipped: number;
  freeHints: number;
  paidHints: number;
  supported: number;
  correctAfterSupport: number;
  timedResponses: number;
  totalSeconds: number;
}

export interface ReportFilter {
  from: number;
  until: number;
  className?: string;
  studentId?: string;
  lessonId?: string;
  examId?: string;
  curriculumVersion?: string;
}
export interface ReportCursor { id: string; at: number }

export function isOfficialAttempt(attempt: QuizAttempt) {
  return !attempt.isTeacherPreview && attempt.questionSource !== 'builtin' && !attempt.id?.startsWith('demo-att-');
}

export function summarizeQuestions(attempts: QuizAttempt[], filter: ReportFilter): QuestionPerformance[] {
  const report = new Map<string, QuestionPerformance>();
  for (const attempt of attempts) {
    const lessonId = attempt.lessonId ?? attempt.zoneId;
    if (!isOfficialAttempt(attempt) || !Array.isArray(attempt.answers) ||
      attempt.completedAt < filter.from || attempt.completedAt >= filter.until ||
      (filter.className && filter.className !== attempt.className) ||
      (filter.studentId && filter.studentId !== attempt.studentId) ||
      (filter.lessonId && filter.lessonId !== lessonId) ||
      (filter.curriculumVersion && filter.curriculumVersion !== attempt.curriculumVersion) ||
      (filter.examId && filter.examId !== attempt.examId)) continue;
    for (const answer of attempt.answers) {
      const key = JSON.stringify([lessonId, answer.questionId]);
      let row = report.get(key);
      if (!row) {
        row = { key, questionId: answer.questionId, lessonId, lessonTitle: attempt.zoneTitle,
          prompt: typeof answer.prompt === 'string' ? answer.prompt.slice(0, 500) : '',
          firstResponses: 0, firstWrong: 0, skipped: 0, freeHints: 0, paidHints: 0, supported: 0,
          correctAfterSupport: 0, timedResponses: 0, totalSeconds: 0 };
        report.set(key, row);
      }
      const first = answer.firstAnswerCorrect === undefined
        ? (answer.selectedIndex != null ? answer.isCorrect : null) : answer.firstAnswerCorrect;
      if (typeof first === 'boolean') {
        row.firstResponses += 1;
        if (!first) row.firstWrong += 1;
        if (typeof answer.timeSpentSeconds === 'number' && answer.timeSpentSeconds >= 0) {
          row.timedResponses += 1;
          row.totalSeconds += answer.timeSpentSeconds;
        }
      }
      if (answer.status === 'skipped') row.skipped += 1;
      if (answer.freeHintUsed) row.freeHints += 1;
      if (answer.paidHintUsed) row.paidHints += 1;
      if (answer.freeHintUsed || answer.paidHintUsed) {
        row.supported += 1;
        if (answer.finalAnswerCorrect ?? answer.isCorrect) row.correctAfterSupport += 1;
      }
    }
  }
  return [...report.values()];
}

const countFields = ['firstResponses', 'firstWrong', 'skipped', 'freeHints', 'paidHints', 'supported',
  'correctAfterSupport', 'timedResponses', 'totalSeconds'] as const;

export function mergeQuestionPages(target: Map<string, QuestionPerformance>, page: QuestionPerformance[]) {
  for (const row of page) {
    const prior = target.get(row.key);
    if (!prior) target.set(row.key, { ...row });
    else for (const field of countFields) prior[field] += row[field];
  }
}
