import { FieldPath, type Firestore } from 'firebase-admin/firestore';
import { summarizeQuestions, type ReportCursor, type ReportFilter } from '../src/services/questionReport.js';
import type { QuizAttempt } from '../src/types/game.js';
import { documentId, RequestError } from './quizRules.js';

const pageSize = 50;

function datePart(value: unknown) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw new RequestError(400, 'Khoảng ngày không hợp lệ.');
  return value;
}

function filterText(value: unknown) {
  if (value === undefined || value === '') return undefined;
  if (typeof value !== 'string' || value.length > 128) throw new RequestError(400, 'Bộ lọc không hợp lệ.');
  return value.trim() || undefined;
}

export async function questionAnalytics(db: Firestore, input: Record<string, unknown>) {
  const filter: ReportFilter = {
    from: datePart(input.from), until: datePart(input.until),
    className: filterText(input.className), studentId: filterText(input.studentId),
    lessonId: filterText(input.lessonId), examId: filterText(input.examId),
    curriculumVersion: filterText(input.curriculumVersion),
  };
  if (filter.from >= filter.until) throw new RequestError(400, 'Ngày bắt đầu phải trước ngày kết thúc.');
  const raw = input.cursor as Partial<ReportCursor> | undefined;
  const cursor = raw ? { at: datePart(raw.at), id: documentId(raw.id) } : undefined;
  let query = db.collection('quiz_attempts').where('completedAt', '>=', filter.from).where('completedAt', '<', filter.until)
    .orderBy('completedAt', 'desc').orderBy(FieldPath.documentId(), 'desc');
  if (cursor) query = query.startAfter(cursor.at, cursor.id);
  const result = await query.limit(pageSize).get();
  const last = result.docs.at(-1);
  return {
    rows: summarizeQuestions(result.docs.map((doc) => ({ ...doc.data(), id: doc.id }) as QuizAttempt), filter),
    cursor: result.size === pageSize && last ? { at: last.get('completedAt') as number, id: last.id } : null,
    scanned: result.size,
  };
}
