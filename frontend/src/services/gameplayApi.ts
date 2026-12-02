import { auth } from '../lib/firebase';
import type { LeaderboardEntry, StudentProfile, VisitCity } from '../types/game';
import type { HintPolicy, QuizSettingsView, TimedQuiz } from '../types/timedQuiz';
import type { SessionQuestion } from '../../server/quizRules';
import type { BoardRoll, BoardSettings, BoardTile } from '../types/board';
import type { BuildTier, ConstructionSettings, Currency } from '../types/cityWorld';
import type { CityHistoryEntry, EnvironmentSettings, ShopItem } from '../types/environment';
import type { EnergySettings } from '../types/energy';
import type { QuestionPerformance, ReportCursor, ReportFilter } from './questionReport';
import type { CatalogLesson, StudentQuizHistory, StudentQuizHistoryDetail } from '../types/lessonCatalog';

export class GameplayHttpError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

async function request<T>(input: Record<string, unknown>): Promise<T> {
  const current = auth?.currentUser;
  if (!current) throw new Error('Hãy đăng nhập để tiếp tục.');
  const body = JSON.stringify(input);
  const send = (token: string) => fetch('/api/gameplay', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body,
    signal: AbortSignal.timeout(20_000),
  });
  let response = await send(await current.getIdToken());
  if (response.status === 401 && auth?.currentUser?.uid === current.uid) {
    const token = await current.getIdToken(true).catch(() => null);
    if (token && auth?.currentUser?.uid === current.uid) response = await send(token);
  }
  const data = await response.json().catch(() => undefined);
  if (!response.ok) throw new GameplayHttpError(response.status, data?.error ?? 'Không thể kết nối tới máy chủ.');
  if (data === undefined) throw new Error('Không thể kết nối tới máy chủ.');
  return data as T;
}

export const communityApi = {
  leaderboard: () => request<{ entries: LeaderboardEntry[]; rank: number | null }>({ action: 'leaderboard' }),
  visitCity: (targetId: string) => request<VisitCity>({ action: 'visit-city', targetId }),
};

export const lessonCatalogApi = {
  load: () => request<CatalogLesson[]>({ action: 'lesson-catalog' }),
  save: (lesson: Pick<CatalogLesson, 'active' | 'order' | 'zone' | 'topic' | 'artType' | 'title' | 'shortLabel' | 'subtitle'> & { id?: string; requestId: string }) =>
    request<{ id: string }>({ ...lesson, description: lesson.subtitle, action: 'save-lesson' }),
};

export const timedQuizApi = {
  history: () => request<StudentQuizHistory[]>({ action: 'quiz-history' }),
  historyDetail: (attemptId: string) => request<StudentQuizHistoryDetail>({ action: 'quiz-history-detail', attemptId }),
  exams: (lessonId: string) => request<{ id: string; title: string }[]>({ action: 'exams', lessonId }),
  start: (lessonId: string, requestId: string, examId?: string) =>
    request<TimedQuiz>({ action: 'start', lessonId, requestId, examId }),
  resume: () => request<TimedQuiz | null>({ action: 'resume' }),
  decide: (attemptId: string, questionId: string, choice: number | null, round?: number) =>
    request<TimedQuiz>({ action: 'answer', attemptId, questionId, choice, round }),
  advance: (attemptId: string, questionId: string) => request<TimedQuiz>({ action: 'advance', attemptId, questionId }),
  defer: (attemptId: string, questionId: string) => request<TimedQuiz>({ action: 'defer', attemptId, questionId }),
  hint: (attemptId: string, questionId: string, level: 1 | 2) => request<TimedQuiz>({ action: 'hint', attemptId, questionId, level }),
  previewQuestions: (lessonId: string) => request<{ questions: SessionQuestion[]; source: 'builtin' | 'firebase'; hintPolicy: HintPolicy }>({ action: 'quiz-preview-questions', lessonId }),
  submit: (attemptId: string, timedOut: boolean) =>
    request<TimedQuiz>({ action: timedOut ? 'timeout' : 'submit', attemptId }),
  settings: () => request<QuizSettingsView>({ action: 'settings' }),
  saveSetting: (scope: 'default' | 'lesson' | 'exam', id: string, seconds: number | null) =>
    request<QuizSettingsView>({ action: 'save-setting', scope, id, seconds }),
};

export const hintApi = {
  settings: () => request<HintPolicy>({ action: 'hint-settings' }),
  save: (policy: HintPolicy) => request<HintPolicy>({ action: 'save-hints', ...policy }),
};

export const loadQuestionReport = (filter: ReportFilter, cursor: ReportCursor | null) =>
  request<{ rows: QuestionPerformance[]; cursor: ReportCursor | null; scanned: number }>({ action: 'question-report', ...filter, cursor });

type CityInput =
  | { kind: 'build'; plotId: string; buildingType: string; currency: Currency }
  | { kind: 'upgrade'; plotId: string; expectedLevel: number; currency: Currency }
  | { kind: 'accelerate'; jobId: string }
  | { kind: 'progress' }
  | { kind: 'buy'; itemId: string; currency: Currency }
  | { kind: 'use-item'; itemId: string; zoneId: string }
  | { kind: 'heart'; targetId: string }
  | { kind: 'roll'; expectedBoardVersion: number }
  | { kind: 'board-answer'; challengeId: string; choice: number | null };

export function runCityAction(input: CityInput, requestId: string = crypto.randomUUID()) {
  return request<{ student: StudentProfile; roll: BoardRoll | null; construction: ConstructionSettings; environment: EnvironmentSettings;
    shop: ShopItem[]; energySettings: EnergySettings; boardTiles: BoardTile[]; serverNow: number; queued: boolean;
    boardAnswer: { correct: boolean; answer: string } | null }>({ action: 'city', requestId, ...input });
}

export const energyApi = {
  settings: () => request<EnergySettings>({ action: 'energy-settings' }),
  save: (settings: EnergySettings) => request<EnergySettings>({ action: 'save-energy-settings', ...settings }),
};

export const constructionApi = {
  settings: () => request<ConstructionSettings>({ action: 'construction-settings' }),
  save: (buildingType: string, level: number, earlyCompletion: boolean, tier: BuildTier) =>
    request<ConstructionSettings>({ action: 'save-construction', buildingType, level, earlyCompletion, ...tier }),
};

export const environmentApi = {
  history: () => request<CityHistoryEntry[]>({ action: 'city-history' }),
  settings: () => request<{ environment: EnvironmentSettings; shop: ShopItem[] }>({ action: 'environment-settings' }),
  saveEnvironment: (settings: EnvironmentSettings) => request<EnvironmentSettings>({ action: 'save-environment', ...settings }),
  saveItem: (item: ShopItem, create: boolean) => request<ShopItem[]>({ action: 'save-shop-item', ...item, create }),
};

export const boardApi = {
  settings: () => request<BoardSettings>({ action: 'board-preview' }),
  save: (scope: 'tile' | 'challenge' | 'event', value: unknown, create = false) =>
    request<BoardSettings>({ action: 'save-board', scope, value, create }),
};
