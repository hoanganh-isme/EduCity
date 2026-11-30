import { auth } from '../lib/firebase';
import type { StudentProfile } from '../types/game';
import type { QuizSettingsView, TimedQuiz } from '../types/timedQuiz';
import type { BoardRoll } from './cityActions';

async function request<T>(input: Record<string, unknown>): Promise<T> {
  const token = await auth?.currentUser?.getIdToken();
  if (!token) throw new Error('Hãy đăng nhập để tiếp tục.');
  const response = await fetch('/api/gameplay', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(20_000),
  });
  const data = await response.json().catch(() => undefined);
  if (!response.ok || data === undefined) throw new Error(data?.error ?? 'Không thể kết nối tới máy chủ.');
  return data as T;
}

export const timedQuizApi = {
  exams: (lessonId: string) => request<{ id: string; title: string }[]>({ action: 'exams', lessonId }),
  start: (lessonId: string, requestId: string, examId?: string) =>
    request<TimedQuiz>({ action: 'start', lessonId, requestId, examId }),
  resume: () => request<TimedQuiz | null>({ action: 'resume' }),
  decide: (attemptId: string, questionId: string, choice: number | null) =>
    request<TimedQuiz>({ action: 'answer', attemptId, questionId, choice }),
  submit: (attemptId: string, timedOut: boolean) =>
    request<TimedQuiz>({ action: timedOut ? 'timeout' : 'submit', attemptId }),
  settings: () => request<QuizSettingsView>({ action: 'settings' }),
  saveSetting: (scope: 'default' | 'lesson' | 'exam', id: string, seconds: number | null) =>
    request<QuizSettingsView>({ action: 'save-setting', scope, id, seconds }),
};

type CityInput =
  | { kind: 'build'; plotId: string; buildingType: string }
  | { kind: 'upgrade'; plotId: string; expectedLevel: number; useDiamonds: boolean }
  | { kind: 'heart'; targetId: string }
  | { kind: 'roll' };

export function runCityAction(input: CityInput, requestId: string = crypto.randomUUID()) {
  return request<{ student: StudentProfile; roll: BoardRoll | null }>({ action: 'city', requestId, ...input });
}
