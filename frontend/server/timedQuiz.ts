import { createHash, randomInt } from 'node:crypto';
import { FieldValue, type Firestore, type Transaction } from 'firebase-admin/firestore';
import { GAME_RULES, ISLAND_ZONES } from '../src/constants/gameConfig';
import { computeQuizOutcome, quizStudentPatch } from '../src/services/quizOutcome';
import type { Question, QuizAttempt, StudentProfile } from '../src/types/game';
import {
  defaultQuizTiming, getQuizSeconds, MAX_QUIZ_SECONDS, MIN_QUIZ_SECONDS,
  type ActiveQuiz, type FinishedQuiz, type QuizDecision, type QuizSettingsView,
  type QuizTimingSettings, type TimedQuiz,
} from '../src/types/timedQuiz';
import { documentId, gradeQuiz, readQuestion, RequestError, setQuizDecision, type SessionQuestion } from './quizRules';

interface QuizSession {
  status: 'started' | 'completed';
  uid: string;
  lessonId: string;
  examId?: string;
  startedAt: number;
  deadlineAt: number;
  questions: SessionQuestion[];
  decisions: (QuizDecision | null)[];
  result?: FinishedQuiz;
}

interface ExamDoc {
  lessonId: string;
  title: string;
  isActive?: boolean;
  questionIds?: unknown;
}

export interface Actor {
  uid: string;
  role: 'student' | 'teacher' | 'admin';
  managedLessonIds: string[];
}

const settingsPath = 'game_settings/quiz_timing';
const pointerPath = (uid: string) => `quiz_active/${uid}`;
const sessionPath = (id: string) => `quiz_sessions/${id}`;
const lessonIds = ISLAND_ZONES.map((lesson) => lesson.id);

function validSeconds(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= MIN_QUIZ_SECONDS && value <= MAX_QUIZ_SECONDS;
}

function readTiming(data: FirebaseFirestore.DocumentData | undefined): QuizTimingSettings {
  const overrides = (values: unknown) => Object.fromEntries(
    values && typeof values === 'object'
      ? Object.entries(values).filter(([, value]) => validSeconds(value)) : [],
  );
  return {
    defaultSeconds: validSeconds(data?.defaultSeconds) ? data.defaultSeconds : defaultQuizTiming.defaultSeconds,
    lessonSeconds: overrides(data?.lessonSeconds),
    examSeconds: overrides(data?.examSeconds),
  };
}

function zoneFor(lessonId: string) {
  const zone = ISLAND_ZONES.find(({ id }) => id === lessonId);
  if (!zone) throw new RequestError(404, 'Không tìm thấy khu vực bài học.');
  return zone;
}

function quizView(attemptId: string, session: QuizSession, now: number): ActiveQuiz {
  return {
    status: 'started', attemptId, lessonId: session.lessonId, title: zoneFor(session.lessonId).title,
    startedAt: session.startedAt, deadlineAt: session.deadlineAt, serverNow: now,
    questions: session.questions.map(({ id, prompt, options }) => ({ id, prompt, options })),
    decisions: session.decisions,
  };
}

async function finalize(
  db: Firestore, tx: Transaction, id: string, session: QuizSession, now: number,
  pointer: FirebaseFirestore.DocumentSnapshot,
): Promise<FinishedQuiz> {
  if (session.result) return session.result;
  const studentRef = db.doc(`students/${session.uid}`);
  const student = (await tx.get(studentRef)).data() as StudentProfile | undefined;
  if (!student) throw new RequestError(404, 'Không tìm thấy hồ sơ học sinh.');
  const zone = zoneFor(session.lessonId);
  const answers = gradeQuiz(session.questions, session.decisions);
  const outcome = computeQuizOutcome(answers.filter((answer) => answer.isCorrect).length, answers.length, student.greenIndex);
  const completedAt = Math.min(now, session.deadlineAt);
  const durationSeconds = Math.max(0, Math.floor((completedAt - session.startedAt) / 1000));
  const completionReason = now >= session.deadlineAt ? 'timeout' : 'submitted';
  const result: FinishedQuiz = {
    status: 'completed', attemptId: id, lessonId: session.lessonId, title: zone.title,
    completedAt, durationSeconds, completionReason, outcome, answers,
  };
  const attempt: QuizAttempt = {
    id, studentId: session.uid, studentName: student.name, className: student.className,
    zoneId: zone.id, zoneTitle: zone.title, zone: zone.zone, ...(zone.topic ? { topic: zone.topic } : {}),
    lessonId: session.lessonId, ...(session.examId ? { examId: session.examId } : {}),
    answers, completedAt, startedAt: session.startedAt, deadlineAt: session.deadlineAt,
    durationSeconds, completionReason, status: 'completed', schemaVersion: 2,
    completedQuestionIds: session.questions.map(({ id: questionId }) => questionId),
    totalQuestions: outcome.totalQuestions, correctCount: outcome.correctCount,
    coinsEarned: outcome.coinsEarned, scoreEarned: outcome.scoreEarned, diceTurnsEarned: outcome.diceTurnsEarned,
  };
  tx.create(db.doc(`quiz_attempts/${id}`), attempt);
  tx.update(studentRef, { ...quizStudentPatch(student, outcome, session.lessonId), updatedAt: now });
  tx.update(db.doc(sessionPath(id)), { status: 'completed', completedAt, durationSeconds, result });
  if (pointer.get('sessionId') === id) tx.update(pointer.ref, { deadlineAt: FieldValue.delete() });
  return result;
}

async function selectQuestions(db: Firestore, tx: Transaction, lessonId: string, examId?: string) {
  const zone = zoneFor(lessonId);
  if (examId) {
    const exam = (await tx.get(db.doc(`exams/${examId}`))).data() as ExamDoc | undefined;
    if (!exam?.isActive || exam.lessonId !== lessonId || !Array.isArray(exam.questionIds) ||
      exam.questionIds.length < 1 || exam.questionIds.length > 30 ||
      new Set(exam.questionIds).size !== exam.questionIds.length) {
      throw new RequestError(422, 'Đề thi chưa được cấu hình hợp lệ.');
    }
    const docs = await tx.getAll(...exam.questionIds.map((id) => db.doc(`questions/${documentId(id)}`)));
    const questions = docs.map((doc) => {
      const data = doc.data();
      return data?.lessonId === lessonId ? readQuestion(doc.id, data) : null;
    });
    if (questions.some((item) => !item)) throw new RequestError(422, 'Đề thi chứa câu hỏi không hợp lệ.');
    return questions as SessionQuestion[];
  }

  const bank = db.collection('questions');
  let query: FirebaseFirestore.Query = bank.where('zone', '==', zone.zone);
  if (zone.zone === 'lesson' && zone.topic) query = query.where('lessonTopic', '==', zone.topic);
  const snapshot = await tx.get(query.limit(100));
  const questions = snapshot.docs.flatMap((doc) => {
    const data = doc.data() as Partial<Question> & { lessonId?: string };
    if (data.lessonId ? data.lessonId !== lessonId : data.zoneId && data.zoneId !== lessonId) return [];
    const question = readQuestion(doc.id, data);
    return question ? [question] : [];
  });
  for (let i = questions.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [questions[i], questions[j]] = [questions[j], questions[i]];
  }
  return questions.slice(0, GAME_RULES.QUESTIONS_PER_SESSION);
}

export async function startQuiz(db: Firestore, uid: string, input: Record<string, unknown>): Promise<TimedQuiz> {
  const lessonId = zoneFor(documentId(input.lessonId)).id;
  const examId = input.examId === undefined ? undefined : documentId(input.examId);
  const requestId = documentId(input.requestId);
  const id = createHash('sha256').update(JSON.stringify([uid, requestId])).digest('hex');
  return db.runTransaction(async (tx) => {
    const pointer = await tx.get(db.doc(pointerPath(uid)));
    const requested = await tx.get(db.doc(sessionPath(id)));
    let existing = requested.data() as QuizSession | undefined;
    let existingId = id;
    if (!existing && pointer.get('deadlineAt') !== undefined) {
      existingId = pointer.get('sessionId');
      existing = (await tx.get(db.doc(sessionPath(existingId)))).data() as QuizSession | undefined;
    }
    if (existing) {
      if (existing.result) return existing.result;
      const now = Date.now();
      return now >= existing.deadlineAt
        ? finalize(db, tx, existingId, existing, now, pointer)
        : quizView(existingId, existing, now);
    }
    if (!(await tx.get(db.doc(`students/${uid}`))).exists) {
      throw new RequestError(404, 'Không tìm thấy hồ sơ học sinh.');
    }
    const timing = readTiming((await tx.get(db.doc(settingsPath))).data());
    const questions = await selectQuestions(db, tx, lessonId, examId);
    if (questions.length === 0) throw new RequestError(404, 'Chưa có câu hỏi phù hợp trong bài này.');
    if (Buffer.byteLength(JSON.stringify(questions), 'utf8') > 300_000) {
      throw new RequestError(422, 'Nội dung bộ câu hỏi vượt quá giới hạn lưu trữ.');
    }
    const startedAt = Date.now();
    const deadlineAt = startedAt + getQuizSeconds(timing, lessonId, examId) * 1000;
    const session: QuizSession = {
      status: 'started', uid, lessonId, ...(examId ? { examId } : {}), startedAt, deadlineAt, questions,
      decisions: questions.map(() => null),
    };
    tx.create(db.doc(sessionPath(id)), session);
    tx.set(pointer.ref, { sessionId: id, deadlineAt });
    return quizView(id, session, startedAt);
  });
}

export async function accessQuiz(
  db: Firestore, uid: string, action: 'resume' | 'answer' | 'submit' | 'timeout',
  input: Record<string, unknown> = {},
): Promise<TimedQuiz | null> {
  return db.runTransaction(async (tx) => {
    const pointer = await tx.get(db.doc(pointerPath(uid)));
    const id: string | undefined = action === 'resume' ? pointer.get('sessionId') : documentId(input.attemptId);
    if (!id) return null;
    const ref = db.doc(sessionPath(id));
    const session = (await tx.get(ref)).data() as QuizSession | undefined;
    if (!session || session.uid !== uid) throw new RequestError(404, 'Không tìm thấy lượt làm.');
    if (session.result) return action === 'resume' ? null : session.result;
    const now = Date.now();
    if (now >= session.deadlineAt || action === 'submit') return finalize(db, tx, id, session, now, pointer);
    if (action === 'answer') {
      const decisions = setQuizDecision(session.questions, session.decisions, documentId(input.questionId), input.choice);
      if (decisions !== session.decisions) tx.update(ref, { decisions });
      session.decisions = decisions;
    }
    return quizView(id, session, now);
  });
}

export async function finalizeExpiredQuizzes(db: Firestore) {
  const snapshot = await db.collection('quiz_active').where('deadlineAt', '<=', Date.now()).limit(50).get();
  const results = await Promise.allSettled(snapshot.docs.map((doc) =>
    accessQuiz(db, doc.id, 'timeout', { attemptId: doc.get('sessionId') })));
  return { completed: results.filter((result) => result.status === 'fulfilled').length,
    failed: results.filter((result) => result.status === 'rejected').length };
}

export async function quizSettings(db: Firestore, actor: Actor): Promise<QuizSettingsView> {
  if (actor.role === 'student') throw new RequestError(403, 'Bạn không có quyền cấu hình thời gian.');
  const [config, exams] = await Promise.all([db.doc(settingsPath).get(), db.collection('exams').limit(200).get()]);
  const editableLessonIds = actor.role === 'admin' ? lessonIds : lessonIds.filter((id) => actor.managedLessonIds.includes(id));
  return {
    timing: readTiming(config.data()),
    canEditDefault: actor.role === 'admin',
    editableLessonIds,
    exams: exams.docs.flatMap((doc) => {
      const exam = doc.data() as ExamDoc;
      return editableLessonIds.includes(exam.lessonId) && typeof exam.title === 'string'
        ? [{ id: doc.id, title: exam.title, lessonId: exam.lessonId }] : [];
    }),
  };
}

export async function listQuizExams(db: Firestore, rawLessonId: unknown) {
  const lessonId = zoneFor(documentId(rawLessonId)).id;
  const snapshot = await db.collection('exams').where('lessonId', '==', lessonId).limit(200).get();
  return snapshot.docs.flatMap((doc) => {
    const exam = doc.data() as ExamDoc;
    return exam.isActive && typeof exam.title === 'string' ? [{ id: doc.id, title: exam.title }] : [];
  });
}

export async function saveQuizSetting(db: Firestore, actor: Actor, input: Record<string, unknown>) {
  if (actor.role === 'student') throw new RequestError(403, 'Bạn không có quyền cấu hình thời gian.');
  const { scope, seconds } = input;
  if (scope !== 'default' && scope !== 'lesson' && scope !== 'exam') throw new RequestError(400, 'Phạm vi không hợp lệ.');
  if (!validSeconds(seconds) && (seconds !== null || scope === 'default')) {
    throw new RequestError(400, `Thời lượng phải từ ${MIN_QUIZ_SECONDS} đến ${MAX_QUIZ_SECONDS} giây.`);
  }
  const id = scope === 'default' ? '' : documentId(input.id);
  await db.runTransaction(async (tx) => {
    const ref = db.doc(settingsPath);
    const timing = readTiming((await tx.get(ref)).data());
    if (scope === 'default') {
      if (actor.role !== 'admin') throw new RequestError(403, 'Chỉ quản trị viên được đặt thời gian mặc định.');
      if (validSeconds(seconds)) timing.defaultSeconds = seconds;
    } else {
      const lessonId = scope === 'lesson' ? id : (await tx.get(db.doc(`exams/${id}`))).get('lessonId');
      if (!lessonIds.includes(lessonId)) throw new RequestError(404, 'Không tìm thấy bài học hoặc đề.');
      if (actor.role === 'teacher' && !actor.managedLessonIds.includes(lessonId)) {
        throw new RequestError(403, 'Bạn chưa được phân công bài học này.');
      }
      const overrides = scope === 'lesson' ? timing.lessonSeconds : timing.examSeconds;
      if (validSeconds(seconds)) Object.defineProperty(overrides, id, { value: seconds, enumerable: true, configurable: true });
      else delete overrides[id];
    }
    tx.set(ref, { ...timing, updatedAt: Date.now(), updatedBy: actor.uid });
  });
  return quizSettings(db, actor);
}
