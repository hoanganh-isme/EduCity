import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { test } from 'node:test';
import handler from '../api/gameplay';
import { firebaseAdmin } from '../server/firebaseAdmin';
import { ISLAND_ZONES } from '../src/constants/gameConfig';
import { MATH_CURRICULUM, MATH_REVIEW_LESSON, mathCompletions } from '../src/types/mathBank';
import type { Question, QuizAnswerDetail } from '../src/types/game';

test('the imported bank serves all seven static lessons and preserves private answers and history', { timeout: 120_000 }, async () => {
  assert.match(process.env.FIRESTORE_EMULATOR_HOST ?? '', /^(127\.0\.0\.1|localhost):\d+$/);
  assert.match(process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '', /^(127\.0\.0\.1|localhost):\d+$/);
  process.env.FIREBASE_PROJECT_ID = 'demo-educity';
  const { db } = firebaseAdmin();
  const server = createServer(handler);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address !== 'string');
  try {
    const bank = await db.collection('questions').where('curriculumVersion', '==', MATH_CURRICULUM).get();
    const source = new Map(bank.docs.map((doc) => [doc.id, doc.data() as Question]));
    assert.equal(source.size, 160);
    assert.equal([...source.values()].filter(({ status }) => status === 'needsReview').length, 3);
    assert.equal([...source.values()].filter(({ lessonId }) => lessonId === MATH_REVIEW_LESSON).length, 0);
    assert.equal((await db.collection('exams').where('curriculumVersion', '==', MATH_CURRICULUM).get()).size, 32);

    const signup = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: `math-bank-${Date.now()}@example.test`, password: 'fixture-only', returnSecureToken: true }),
    });
    assert.equal(signup.status, 200);
    const { idToken, localId } = await signup.json() as { idToken: string; localId: string };
    const city = db.doc(`students/${localId}`);
    const batch = db.batch();
    batch.set(db.doc(`users/${localId}`), { role: 'student' });
    batch.set(city, { id: localId, name: 'Học sinh kiểm thử', className: '3A', coins: 500, diamonds: 3,
      greenIndex: 80, competitionScore: 100, buildings: [], diceTurns: 0, completedZoneIds: ['zone-lesson-1'],
      updatedAt: Date.now(), createdAt: Date.now() });
    await batch.commit();
    assert.deepEqual(mathCompletions((await city.get()).get('completedZoneIds')), []);

    const post = async (input: Record<string, unknown>, expected = 200) => {
      const response = await fetch(`http://127.0.0.1:${address.port}/api/gameplay`, {
        method: 'POST', headers: { Authorization: `Bearer ${idToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify(input),
      });
      const value = await response.json();
      assert.equal(response.status, expected, JSON.stringify(value));
      return value;
    };
    const finishOnTimeout = async (attemptId: string) => {
      const deadlineAt = Date.now() - 1;
      await db.doc(`quiz_sessions/${attemptId}`).update({ deadlineAt });
      return post({ action: 'timeout', attemptId });
    };
    for (const [index, lesson] of ISLAND_ZONES.entries()) {
      const exams = await post({ action: 'exams', lessonId: lesson.id });
      assert(exams.length > 0);
      const examId = index === 4 ? `math-bank-v1-${lesson.id}-1` : undefined;
      const start = await post({ action: 'start', lessonId: lesson.id, examId, requestId: `math-lesson-${index}` });
      assert.equal(start.title, lesson.title);
      assert.equal(start.questions.length, 10);
      for (const question of start.questions) {
        const original = source.get(question.id);
        assert(original?.active);
        assert(original.lessonId === lesson.id || lesson.id === MATH_REVIEW_LESSON);
        assert(!('correctIndex' in question) && !('hintLevel1' in question));
        assert.deepEqual(question.options, original.options);
      }
      if (index === 4) {
        assert.equal(start.questions[0].id, 'math-fraction-q01');
        const first = start.questions[0];
        await post({ action: 'answer', attemptId: start.attemptId, questionId: first.id, choice: 2 });
      }
      if (index === 5) {
        assert.equal(start.questions[0].options.length, 3);
        await post({ action: 'answer', attemptId: start.attemptId, questionId: start.questions[0].id, choice: 3 }, 400);
      }
      const finish = await finishOnTimeout(start.attemptId);
      if (index === 4) {
        assert.equal(finish.outcome.correctCount, 1);
        const history = await post({ action: 'quiz-history-detail', attemptId: start.attemptId });
        assert.equal(history.zoneTitle, lesson.title);
        const answer = history.answers[0] as QuizAnswerDetail;
        assert(answer.blocks?.some(({ kind }) => kind === 'image'));
      }
      if (index === 0) {
        const firstIds = new Set(start.questions.map(({ id }: { id: string }) => id));
        const next = await post({ action: 'start', lessonId: lesson.id, requestId: 'math-repeat' });
        assert(next.questions.every(({ id }: { id: string }) => !firstIds.has(id)));
        await finishOnTimeout(next.attemptId);
      }
    }
    const retained = await city.get();
    assert.equal(retained.get('diamonds'), 3);
    assert.equal(retained.get('competitionScore'), 100);
    assert(retained.get('completedZoneIds').includes('zone-lesson-1'));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await db.terminate();
  }
});
