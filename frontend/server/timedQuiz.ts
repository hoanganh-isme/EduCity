import { createHash, randomInt } from 'node:crypto';
import { FieldValue, type Firestore, type Transaction } from 'firebase-admin/firestore';
import { GAME_RULES, ISLAND_ZONES, type IslandZoneMeta } from '../src/constants/gameConfig.js';
import { MATH_CURRICULUM, MATH_REVIEW_LESSON, MATH_SOURCE_LESSONS } from '../src/types/mathBank.js';
import { computeQuizOutcome, quizStudentPatch } from '../src/services/quizOutcome.js';
import { energyPatch, settleEnergy } from '../src/services/energy.js';
import type { Question, QuizAttempt, StudentProfile } from '../src/types/game.js';
import {
  defaultQuizTiming, defaultHintPolicy, getQuizSeconds, MAX_QUIZ_SECONDS, MIN_QUIZ_SECONDS,
  type ActiveQuiz, type FinishedQuiz, type QuizDecision, type QuizSettingsView,
  type QuizTimingSettings, type TimedQuiz, type HintPolicy,
} from '../src/types/timedQuiz.js';
import { currentWrongIndex, deferQuizQuestion, documentId, getHintOffer, gradeQuiz, grantHint, nextUnanswered, quizResumeIndex,
  readQuestion, RequestError, setQuizDecision, type SessionQuestion } from './quizRules.js';
import { HINT_PATH, readHintPolicy } from './hintSettings.js';
import { isDefaultLesson, loadLessonCatalog, readCatalogLesson } from './lessonCatalog.js';
import { ENERGY_PATH, readEnergySettings } from './citySettings.js';

interface QuizSession {
  status: 'started' | 'completed';
  uid: string;
  lessonId: string;
  lesson?: Pick<IslandZoneMeta, 'title' | 'zone' | 'topic'>;
  examId?: string;
  questionSource?: 'firebase' | 'builtin';
  curriculumVersion?: string;
  hintPolicy?: HintPolicy;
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
  curriculumVersion?: string;
}

export interface Actor {
  uid: string;
  role: 'student' | 'teacher' | 'admin';
  managedLessonIds: string[];
}

const settingsPath = 'game_settings/quiz_timing';
const pointerPath = (uid: string) => `quiz_active/${uid}`;
const sessionPath = (id: string) => `quiz_sessions/${id}`;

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

function sessionLesson(session: QuizSession) {
  return session.lesson ?? ISLAND_ZONES.find(({ id }) => id === session.lessonId)
    ?? { title: 'Bài học', zone: 'lesson' as const };
}

function quizView(attemptId: string, session: QuizSession, now: number): ActiveQuiz {
  return {
    status: 'started', attemptId, lessonId: session.lessonId, title: sessionLesson(session).title,
    startedAt: session.startedAt, deadlineAt: session.deadlineAt, serverNow: now,
    questions: session.questions.map(({ id, prompt, options, blocks }) => ({ id, prompt, options, ...(blocks ? { blocks } : {}) })),
    decisions: session.decisions,
    resumeIndex: quizResumeIndex(session.decisions),
    hintOffers: session.decisions.map((decision) => getHintOffer(decision, session.decisions, session.hintPolicy ?? defaultHintPolicy)),
    questionSource: session.questionSource ?? 'firebase',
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
  const zone = sessionLesson(session);
  const answers = gradeQuiz(session.questions, session.decisions);
  const outcome = computeQuizOutcome(answers.filter((answer) => answer.isCorrect).length, answers.length, student.greenIndex,
    answers.filter((answer) => answer.firstAnswerCorrect).length, quizResumeIndex(session.decisions) === session.questions.length);
  const completedAt = Math.min(now, session.deadlineAt);
  const durationSeconds = Math.max(0, Math.floor((completedAt - session.startedAt) / 1000));
  const completionReason = now >= session.deadlineAt ? 'timeout' : 'submitted';
  const result: FinishedQuiz = {
    status: 'completed', attemptId: id, lessonId: session.lessonId, title: zone.title,
    completedAt, durationSeconds, completionReason, outcome, answers,
  };
  const attempt: QuizAttempt = {
    id, studentId: session.uid, studentName: student.name, className: student.className,
    zoneId: session.lessonId, zoneTitle: zone.title, zone: zone.zone, ...('topic' in zone && zone.topic ? { topic: zone.topic } : {}),
    lessonId: session.lessonId, ...(session.examId ? { examId: session.examId } : {}),
    answers, completedAt, startedAt: session.startedAt, deadlineAt: session.deadlineAt,
    durationSeconds, completionReason, status: 'completed', schemaVersion: 3,
    questionSource: session.questionSource ?? 'firebase',
    completedQuestionIds: session.questions.map(({ id: questionId }) => questionId),
    ...(session.curriculumVersion ? { curriculumVersion: session.curriculumVersion } : {}),
    totalQuestions: outcome.totalQuestions, correctCount: outcome.correctCount,
    coinsEarned: outcome.coinsEarned, scoreEarned: outcome.scoreEarned, diceTurnsEarned: outcome.diceTurnsEarned,
  };
  tx.create(db.doc(`quiz_attempts/${id}`), attempt);
  tx.update(studentRef, { ...quizStudentPatch(student, outcome, session.lessonId, now, session.curriculumVersion),
    updatedAt: Math.max(now, (student.updatedAt ?? 0) + 1) });
  tx.update(db.doc(sessionPath(id)), { status: 'completed', completedAt, durationSeconds, result });
  if (pointer.get('sessionId') === id) tx.update(pointer.ref, { deadlineAt: FieldValue.delete() });
  return result;
}

function sampleQuestions(questions: SessionQuestion[], recent: ReadonlySet<string>) {
  for (let i = questions.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [questions[i], questions[j]] = [questions[j], questions[i]];
  }
  return questions.sort((a, b) => Number(recent.has(a.id)) - Number(recent.has(b.id)))
    .slice(0, GAME_RULES.QUESTIONS_PER_SESSION);
}

async function selectQuestions(db: Firestore, tx: Transaction, zone: IslandZoneMeta, examId?: string, recent = new Set<string>()) {
  const lessonId = zone.id;
  const math = isDefaultLesson(lessonId);
  const linkedToLesson = (data: Partial<Question>) => {
    const linked = data.lessonId ?? data.zoneId;
    if (!math) return linked === lessonId;
    return data.curriculumVersion === MATH_CURRICULUM && (lessonId === MATH_REVIEW_LESSON
      ? MATH_SOURCE_LESSONS.some((id) => id === linked) : linked === lessonId);
  };
  if (examId) {
    const exam = (await tx.get(db.doc(`exams/${examId}`))).data() as ExamDoc | undefined;
    if (!exam?.isActive || exam.lessonId !== lessonId || (math && exam.curriculumVersion !== MATH_CURRICULUM) ||
      !Array.isArray(exam.questionIds) ||
      exam.questionIds.length < 1 || exam.questionIds.length > 30 ||
      new Set(exam.questionIds).size !== exam.questionIds.length) {
      throw new RequestError(422, 'Đề thi chưa được cấu hình hợp lệ.');
    }
    const docs = await tx.getAll(...exam.questionIds.map((id) => db.doc(`questions/${documentId(id)}`)));
    const questions = docs.map((doc) => {
      const data = doc.data() as Partial<Question> | undefined;
      return data && linkedToLesson(data) ? readQuestion(doc.id, data) : null;
    });
    if (questions.some((item) => !item)) throw new RequestError(422, 'Đề thi chứa câu hỏi không hợp lệ.');
    return { questions: questions as SessionQuestion[], source: 'firebase' as const };
  }

  const bank = db.collection('questions');
  const currentPool = lessonId === MATH_REVIEW_LESSON ? bank.where('curriculumVersion', '==', MATH_CURRICULUM)
    : bank.where('lessonId', '==', lessonId).where('curriculumVersion', '==', MATH_CURRICULUM);
  const snapshots = math ? [await tx.get(currentPool)] : await Promise.all([
    tx.get(bank.where('lessonId', '==', lessonId).limit(100)), tx.get(bank.where('zoneId', '==', lessonId).limit(100)),
  ]);
  const pool = new Map<string, SessionQuestion>();
  for (const snapshot of snapshots) {
    for (const doc of snapshot.docs) {
      const data = doc.data() as Partial<Question>;
      if (!linkedToLesson(data)) continue;
      const question = readQuestion(doc.id, data);
      if (question) pool.set(doc.id, question);
    }
  }
  return { questions: sampleQuestions([...pool.values()], recent), source: 'firebase' as const };
}

export async function previewQuizQuestions(db: Firestore, rawLessonId: unknown) {
  const lessonId = documentId(rawLessonId);
  return db.runTransaction(async (tx) => {
    const lesson = ISLAND_ZONES.find(({ id }) => id === lessonId)
      ?? readCatalogLesson(lessonId, (await tx.get(db.doc(`lessons/${lessonId}`))).data(), true);
    const { questions, source } = await selectQuestions(db, tx, lesson);
    return { questions, source, hintPolicy: readHintPolicy((await tx.get(db.doc(HINT_PATH))).data()) };
  });
}

export async function startQuiz(db: Firestore, uid: string, input: Record<string, unknown>): Promise<TimedQuiz> {
  const lessonId = documentId(input.lessonId);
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
    const studentRef = db.doc(`students/${uid}`);
    const [studentDoc, energyDoc] = await tx.getAll(studentRef, db.doc(ENERGY_PATH));
    const student = studentDoc.data() as StudentProfile | undefined;
    if (!student) {
      throw new RequestError(404, 'Không tìm thấy hồ sơ học sinh.');
    }
    const timing = readTiming((await tx.get(db.doc(settingsPath))).data());
    const hintPolicy = readHintPolicy((await tx.get(db.doc(HINT_PATH))).data());
    const stableLesson = ISLAND_ZONES.find(({ id: zoneId }) => zoneId === lessonId);
    const lesson = stableLesson ?? readCatalogLesson(lessonId, (await tx.get(db.doc(`lessons/${lessonId}`))).data());
    const previousId = pointer.get('sessionId') as string | undefined;
    const previous = !examId && previousId && previousId !== id
      ? (await tx.get(db.doc(sessionPath(previousId)))).data() as QuizSession | undefined : undefined;
    const recent = new Set(previous?.lessonId === lessonId ? previous.questions.map(({ id: questionId }) => questionId) : []);
    const { questions, source } = await selectQuestions(db, tx, lesson, examId, recent);
    if (questions.length === 0) throw new RequestError(404, 'Chưa có câu hỏi phù hợp trong bài này.');
    if (Buffer.byteLength(JSON.stringify(questions), 'utf8') > 300_000) {
      throw new RequestError(422, 'Nội dung bộ câu hỏi vượt quá giới hạn lưu trữ.');
    }
    const startedAt = Date.now();
    const energySettings = readEnergySettings(energyDoc.data());
    const chargedStudent = settleEnergy(student, startedAt, energySettings);
    const available = chargedStudent.energy ?? energySettings.capacity;
    const cost = Math.min(energySettings.capacity, questions.length * energySettings.costPerQuestion);
    if (available < cost) {
      throw new RequestError(409, `Bài này cần ${cost} năng lượng. Em đang có ${available}/${energySettings.capacity}. Hãy nghỉ một chút để hồi đủ năng lượng.`);
    }
    const deadlineAt = startedAt + getQuizSeconds(timing, lessonId, examId) * 1000;
    const session: QuizSession = {
      status: 'started', uid, lessonId, ...(examId ? { examId } : {}), startedAt, deadlineAt, questions,
      lesson: { title: lesson.title, zone: lesson.zone, ...(lesson.topic ? { topic: lesson.topic } : {}) },
      questionSource: source, hintPolicy,
      ...(stableLesson ? { curriculumVersion: MATH_CURRICULUM } : {}),
      decisions: questions.map(() => null),
    };
    tx.create(db.doc(sessionPath(id)), session);
    tx.set(pointer.ref, { sessionId: id, deadlineAt });
    tx.update(studentRef, { ...energyPatch(chargedStudent, -cost, startedAt, energySettings),
      updatedAt: Math.max(startedAt, (student.updatedAt ?? 0) + 1) });
    return quizView(id, session, startedAt);
  });
}

export async function accessQuiz(
  db: Firestore, uid: string, action: 'resume' | 'answer' | 'advance' | 'defer' | 'hint' | 'submit' | 'timeout',
  input: Record<string, unknown> = {},
): Promise<TimedQuiz | null> {
  const requestedId = action === 'resume' ? undefined : documentId(input.attemptId);
  return db.runTransaction(async (tx) => {
    const pointerRef = db.doc(pointerPath(uid));
    const studentRef = db.doc(`students/${uid}`);
    const [pointer, requested, hintStudent] = await tx.getAll(pointerRef,
      ...(requestedId ? [db.doc(sessionPath(requestedId))] : []), ...(action === 'hint' ? [studentRef] : []));
    const id: string | undefined = requestedId ?? pointer.get('sessionId');
    if (!id) return null;
    const ref = db.doc(sessionPath(id));
    const session = (requested ?? await tx.get(ref)).data() as QuizSession | undefined;
    if (!session || session.uid !== uid) throw new RequestError(404, 'Không tìm thấy lượt làm.');
    if (session.result) return action === 'resume' ? null : session.result;
    const now = Date.now();
    if (now >= session.deadlineAt) return finalize(db, tx, id, session, now, pointer);
    if (action === 'submit') {
      if (quizResumeIndex(session.decisions) < session.questions.length) {
        throw new RequestError(409, 'Em cần hoàn thành các câu còn lại trước khi nộp bài.');
      }
      return finalize(db, tx, id, session, now, pointer);
    }
    if (action === 'answer' || action === 'defer') {
      const questionId = documentId(input.questionId);
      const decisions = action === 'defer' ? deferQuizQuestion(session.questions, session.decisions, questionId, now)
        : setQuizDecision(session.questions, session.decisions, questionId, input.choice,
          { now, startedAt: session.startedAt, round: input.round });
      if (decisions !== session.decisions) tx.update(ref, { decisions });
      session.decisions = decisions;
    }
    if (action === 'advance') {
      const index = nextUnanswered(session.decisions) - 1;
      const last = session.decisions[index];
      if (last && !last.advancedAt && session.questions[index].id === input.questionId) {
        if (currentWrongIndex(session.decisions) === index) {
          throw new RequestError(409, 'Hãy thử lại hoặc chọn Làm lại sau khi có thể.');
        }
        session.decisions[index] = { ...last, advancedAt: now, retryAvailable: false };
        tx.update(ref, { decisions: session.decisions });
      }
    }
    if (action === 'hint') {
      const index = currentWrongIndex(session.decisions);
      const decision = session.decisions[index];
      if (!decision || session.questions[index].id !== input.questionId || (input.level !== 1 && input.level !== 2)) {
        throw new RequestError(409, 'Gợi ý chỉ khả dụng cho câu đang trả lời sai.');
      }
      const granted = grantHint(session.questions[index], decision, session.decisions,
        session.hintPolicy ?? defaultHintPolicy, input.level, now);
      if (granted.cost > 0) {
        const student = hintStudent?.data();
        if (!student || student.coins < granted.cost) throw new RequestError(409, `Bạn cần ${granted.cost} xu để mua gợi ý.`);
        tx.update(studentRef, { coins: student.coins - granted.cost, updatedAt: Math.max(now, (student.updatedAt ?? 0) + 1) });
        const receiptId = `hint-${id}-${index}`;
        tx.create(studentRef.collection('city_history').doc(receiptId), {
          id: receiptId, kind: 'hint', label: 'Mua gợi ý câu hỏi', createdAt: now,
          coinDelta: -granted.cost, diamondDelta: 0, greenDelta: 0,
        });
      }
      if (granted.decision !== decision) {
        session.decisions[index] = granted.decision;
        tx.update(ref, { decisions: session.decisions });
      }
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
  const [config, exams, legacyLessons] = await Promise.all([
    db.doc(settingsPath).get(), db.collection('exams').where('curriculumVersion', '==', MATH_CURRICULUM).get(), loadLessonCatalog(db, actor),
  ]);
  const editableLessonIds = [...new Set([
    ...ISLAND_ZONES.filter(({ id }) => actor.role === 'admin' || actor.managedLessonIds.includes(id)).map(({ id }) => id),
    ...legacyLessons.filter(({ editable }) => editable).map(({ id }) => id),
  ])];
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
  const lessonId = documentId(rawLessonId);
  const math = isDefaultLesson(lessonId);
  if (!math) readCatalogLesson(lessonId, (await db.doc(`lessons/${lessonId}`).get()).data());
  const currentExams = db.collection('exams').where('lessonId', '==', lessonId);
  const currentQuestions = db.collection('questions').where('curriculumVersion', '==', MATH_CURRICULUM);
  const [snapshot, bank] = await Promise.all([
    (math ? currentExams.where('curriculumVersion', '==', MATH_CURRICULUM) : currentExams).get(),
    math ? (lessonId === MATH_REVIEW_LESSON ? currentQuestions : currentQuestions.where('lessonId', '==', lessonId)).get() : null,
  ]);
  const available = new Set(bank?.docs.filter((doc) => {
    const question = doc.data() as Partial<Question>;
    const linked = question.lessonId ?? question.zoneId;
    return (linked === lessonId || (lessonId === MATH_REVIEW_LESSON && MATH_SOURCE_LESSONS.some((id) => id === linked)))
      && readQuestion(doc.id, question);
  }).map(({ id }) => id));
  return snapshot.docs.flatMap((doc) => {
    const exam = doc.data() as ExamDoc;
    const eligible = !math || Array.isArray(exam.questionIds) && exam.questionIds.length > 0 &&
      exam.questionIds.every((id) => available.has(id));
    return exam.isActive && exam.lessonId === lessonId && eligible && typeof exam.title === 'string'
      ? [{ id: doc.id, title: exam.title }] : [];
  }).sort((a, b) => a.title.localeCompare(b.title, 'vi', { numeric: true }));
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
      if (typeof lessonId !== 'string') throw new RequestError(404, 'Không tìm thấy bài học hoặc đề.');
      readCatalogLesson(lessonId, (await tx.get(db.doc(`lessons/${documentId(lessonId)}`))).data(), true);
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
