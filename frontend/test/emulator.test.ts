import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import handler from '../api/gameplay';
import { firebaseAdmin } from '../server/firebaseAdmin';

const projectId = 'demo-educity';
assert.match(process.env.FIRESTORE_EMULATOR_HOST ?? '', /^(127\.0\.0\.1|localhost):\d+$/);
assert.match(process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '', /^(127\.0\.0\.1|localhost):\d+$/);
process.env.FIREBASE_PROJECT_ID = projectId;
process.env.CRON_SECRET = 'test-only-cron-secret';
const { db } = firebaseAdmin();
const server = createServer(handler);
const zone = 'zone-lesson-1';
const fixture = (id: string) => ({
  id, name: 'Học sinh thử nghiệm', className: '5A1', coins: 50, diamonds: 5, greenIndex: 65,
  diceTurns: 2, competitionScore: 0, buildings: [], likedStudentIds: [], completedZoneIds: [],
  createdAt: Date.now(), updatedAt: Date.now(),
});

let url: string;
let student: { localId: string; idToken: string };
let other: typeof student;
let teacher: typeof student;
let admin: typeof student;
let rules: Awaited<ReturnType<typeof initializeTestEnvironment>>;

async function createAccount(name: string, role: 'student' | 'teacher' | 'admin') {
  const response = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=emulator`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: `${name}@example.test`, password: 'fixture-password', returnSecureToken: true }),
  });
  const account = await response.json() as typeof student;
  assert.equal(response.status, 200);
  await db.doc(`users/${account.localId}`).set({
    role, ...(role === 'teacher' ? { managedLessonIds: [zone] } : {}),
  });
  if (role === 'student') await db.doc(`students/${account.localId}`).set(fixture(account.localId));
  return account;
}

async function post(token: string, body: Record<string, unknown>, expected = 200) {
  const response = await fetch(url, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const value = await response.json();
  assert.equal(response.status, expected, JSON.stringify(value));
  return value;
}

before(async () => {
  if (process.env.GCLOUD_PROJECT) assert.equal(process.env.GCLOUD_PROJECT, projectId);
  rules = await initializeTestEnvironment({ projectId });
  await rules.clearFirestore();
  [student, other, teacher, admin] = await Promise.all([
    createAccount('student', 'student'), createAccount('other', 'student'),
    createAccount('teacher', 'teacher'), createAccount('admin', 'admin'),
  ]);
  const bank = db.batch();
  for (const id of ['qa', 'qb', 'qc']) {
    bank.set(db.doc(`questions/${id}`), {
      lessonId: zone, zoneId: zone, zone: 'lesson', lessonTopic: 'Toán học',
      prompt: `Nội dung ${id}`, options: ['Đúng', 'Sai', 'Sai nữa', 'Cũng sai'], correctIndex: 0, explanation: 'Giải thích',
    });
  }
  bank.set(db.doc('exams/exam-1'), { lessonId: zone, isActive: true, title: 'Đề thử nghiệm', questionIds: ['qa', 'qb', 'qc'] });
  await bank.commit();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address !== 'string');
  url = `http://127.0.0.1:${address.port}/api/gameplay`;
});

after(async () => {
  if (server.listening) await new Promise<void>((resolve, reject) =>
    server.close((error) => error ? reject(error) : resolve()));
  if (rules) await rules.cleanup();
  await db.terminate();
});

test('server enforces staff settings scopes and exam precedence', async () => {
  await post(student.idToken, { action: 'settings' }, 403);
  await post('', { action: 'resume' }, 401);
  await post(teacher.idToken, { action: 'save-setting', scope: 'default', seconds: 100 }, 403);
  await post(teacher.idToken, { action: 'save-setting', scope: 'lesson', id: 'zone-lesson-2', seconds: 100 }, 403);
  await post(admin.idToken, { action: 'save-setting', scope: 'default', seconds: 150 });
  await post(teacher.idToken, { action: 'save-setting', scope: 'lesson', id: zone, seconds: 120 });
  await post(teacher.idToken, { action: 'save-setting', scope: 'exam', id: 'exam-1', seconds: 90 });
  const listed = await post(student.idToken, { action: 'exams', lessonId: zone });
  assert.equal(listed[0].id, 'exam-1');
});

test('reload, skip and concurrent submits share one deadline and one reward', async () => {
  const open = { action: 'start', lessonId: zone, examId: 'exam-1' };
  const [started, second] = await Promise.all([
    post(student.idToken, { ...open, requestId: 'start-1' }),
    post(student.idToken, { ...open, requestId: 'start-2' }),
  ]);
  assert.equal(started.attemptId, second.attemptId);
  assert.equal(started.deadlineAt - started.startedAt, 90_000);
  assert.equal('correctIndex' in started.questions[0], false);
  const { attemptId } = started;
  await post(admin.idToken, { action: 'save-setting', scope: 'exam', id: 'exam-1', seconds: 75 });
  await post(other.idToken, { action: 'submit', attemptId }, 404);
  await post(student.idToken, { action: 'answer', attemptId, questionId: 'qa', choice: 0 });
  await post(student.idToken, { action: 'answer', attemptId, questionId: 'qb', choice: 1 });
  await post(student.idToken, { action: 'answer', attemptId, questionId: 'qb', choice: null });
  await post(student.idToken, { action: 'answer', attemptId, questionId: 'qc', choice: null });
  const resumed = await post(student.idToken, { action: 'resume' });
  assert.equal(resumed.deadlineAt, started.deadlineAt);
  assert.deepEqual(resumed.decisions.map((answer: { status: string }) => answer.status), ['answered', 'skipped', 'skipped']);
  const [first, retry] = await Promise.all([
    post(student.idToken, { action: 'submit', attemptId }),
    post(student.idToken, { action: 'submit', attemptId }),
  ]);
  assert.deepEqual(first, retry);
  assert.equal(first.outcome.correctCount, 1);
  assert.equal(first.answers[1].firstAnswerCorrect, false);
  assert.equal((await db.doc(`students/${student.localId}`).get()).get('coins'), 60);
  assert.equal((await db.collection('quiz_attempts').where('studentId', '==', student.localId).get()).size, 1);
});

test('server expiry sweep grades saved answers and ignores subsequent input', async () => {
  const started = await post(other.idToken, { action: 'start', lessonId: zone, requestId: 'start-timeout' });
  const { attemptId } = started;
  await post(other.idToken, { action: 'answer', attemptId, questionId: started.questions[0].id, choice: 0 });
  const now = Date.now();
  await db.doc(`quiz_sessions/${attemptId}`).update({ startedAt: now - 120_500, deadlineAt: now - 500 });
  await db.doc(`quiz_active/${other.localId}`).update({ deadlineAt: now - 500 });
  assert.equal((await fetch(url)).status, 401);
  const sweep = await fetch(url, { headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` } });
  assert.deepEqual(await sweep.json(), { completed: 1, failed: 0 });
  const finished = await post(other.idToken, { action: 'answer', attemptId, questionId: started.questions[1].id, choice: 0 });
  assert.equal(finished.completionReason, 'timeout');
  assert.equal(finished.durationSeconds, 120);
  assert.equal(finished.outcome.correctCount, 1);
  assert.equal(finished.answers[1].status, 'unanswered');
});

test('Firestore client permissions preserve registration and protect results, answer keys and balances', async () => {
  const owner = rules.authenticatedContext(student.localId).firestore();
  const peer = rules.authenticatedContext(other.localId).firestore();
  const staff = rules.authenticatedContext(teacher.localId).firestore();
  const newOwner = rules.authenticatedContext('new-student').firestore();
  const attempt = (await db.collection('quiz_attempts').where('studentId', '==', student.localId).limit(1).get()).docs[0];
  await assertSucceeds(setDoc(doc(newOwner, 'students', 'new-student'), fixture('new-student')));
  await assertFails(setDoc(doc(newOwner, 'users', 'new-student'), { role: 'admin' }));
  await assertSucceeds(updateDoc(doc(owner, 'students', student.localId), { name: 'Tên mới', updatedAt: Date.now() }));
  await assertFails(updateDoc(doc(owner, 'students', student.localId), { coins: 999 }));
  await assertFails(getDoc(doc(owner, 'questions', 'qa')));
  await assertSucceeds(getDoc(doc(staff, 'questions', 'qa')));
  await assertSucceeds(getDoc(doc(owner, 'quiz_attempts', attempt.id)));
  await assertFails(getDoc(doc(peer, 'quiz_attempts', attempt.id)));
  await assertFails(updateDoc(doc(owner, 'quiz_attempts', attempt.id), { coinsEarned: 999 }));
  await assertFails(getDoc(doc(owner, 'quiz_sessions', attempt.id)));
});

test('existing build and board actions commit a retry only once', async () => {
  const command = { action: 'city', kind: 'build', plotId: 'plot-1', buildingType: 'eco-park', requestId: 'build-1' };
  const [first, second] = await Promise.all([post(student.idToken, command), post(student.idToken, command)]);
  assert.equal(first.student.coins, 30);
  assert.equal(second.student.buildings.length, 1);
  const roll = { action: 'city', kind: 'roll', requestId: 'roll-1' };
  const played = await post(student.idToken, roll);
  const retried = await post(student.idToken, roll);
  assert.deepEqual(played, retried);
});
