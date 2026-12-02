import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import handler from '../api/gameplay';
import { firebaseAdmin } from '../server/firebaseAdmin';
import { BOARD_LAYOUT_VERSION, defaultBoardTiles, noBoardEffect } from '../src/types/board';
import { MATH_CURRICULUM } from '../src/types/mathBank';
import { GAME_RULES } from '../src/constants/gameConfig';
import { defaultEnergySettings } from '../src/types/energy';

const projectId = 'demo-educity';
assert.match(process.env.FIRESTORE_EMULATOR_HOST ?? '', /^(127\.0\.0\.1|localhost):\d+$/);
assert.match(process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '', /^(127\.0\.0\.1|localhost):\d+$/);
const artifactUrl = process.env.EDUCITY_GAMEPLAY_TEST_URL;
if (artifactUrl) assert.match(artifactUrl, /^http:\/\/127\.0\.0\.1:\d+\/api\/gameplay$/);
process.env.FIREBASE_PROJECT_ID = projectId;
process.env.CRON_SECRET = 'test-only-cron-secret';
const { db } = firebaseAdmin();
const server = createServer(handler);
const zone = 'zone-lesson-1';
const { capacity, costPerQuestion, recoveryAmount, recoveryMinutes } = defaultEnergySettings;
const fullRecoveryMs = Math.ceil(capacity / recoveryAmount) * recoveryMinutes * 60_000;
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

async function post(token: string, body: Record<string, unknown>, expected = 200, endpoint = url) {
  const response = await fetch(endpoint, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const value = await response.json();
  assert.equal(response.status, expected, JSON.stringify(value));
  return value;
}

async function answerCorrectly(token: string, quiz: { attemptId: string; questions: { id: string }[] }) {
  for (const { id } of quiz.questions) await post(token, { action: 'answer', attemptId: quiz.attemptId, questionId: id, choice: 0 });
  return post(token, { action: 'submit', attemptId: quiz.attemptId });
}

async function listen(api: typeof server) {
  api.listen(0, '127.0.0.1');
  await once(api, 'listening');
  const address = api.address();
  assert(address && typeof address !== 'string');
  return `http://127.0.0.1:${address.port}/api/gameplay`;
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
      curriculumVersion: MATH_CURRICULUM,
      prompt: `Nội dung ${id}`, options: ['Đúng', 'Sai', 'Sai nữa', 'Cũng sai'], correctIndex: 0, explanation: 'Giải thích',
      hintLevel1: 'Xem lại dữ kiện của bài.', hintLevel2: 'Thử kiểm tra lần lượt các điều kiện.',
    });
  }
  bank.set(db.doc('exams/exam-1'), { lessonId: zone, isActive: true, title: 'Đề thử nghiệm', questionIds: ['qa', 'qb', 'qc'], curriculumVersion: MATH_CURRICULUM });
  await bank.commit();
  url = artifactUrl ?? await listen(server);
});

test('registration reserves the username bound to the signed-in account', async () => {
  const client = rules.authenticatedContext('bound-user', { email: 'bound-test@login.educity.app' }).firestore();
  const reservation = { uid: 'bound-user', createdAt: serverTimestamp() };
  await assertSucceeds(setDoc(doc(client, 'usernames', 'bound-test'), reservation));
  await assertFails(setDoc(doc(client, 'usernames', 'wrong-test'), reservation));
});

test('leaderboard returns a real rank outside the top ten and visits expose display data only', async () => {
  const client = rules.authenticatedContext(other.localId).firestore();
  await assertFails(getDoc(doc(client, 'students', student.localId)));
  await assertSucceeds(getDoc(doc(client, 'students', other.localId)));

  const batch = db.batch();
  for (let index = 0; index < 12; index += 1) {
    const id = `rank-fixture-${index}`;
    batch.set(db.doc(`students/${id}`), { ...fixture(id), competitionScore: 6 });
  }
  const tiedAhead = `${other.localId}z`;
  batch.set(db.doc(`students/${tiedAhead}`), { ...fixture(tiedAhead), competitionScore: 4 });
  batch.update(db.doc(`students/${student.localId}`), { competitionScore: 5, inventory: { broom: 1 } });
  batch.update(db.doc(`students/${other.localId}`), { competitionScore: 4 });
  await batch.commit();
  try {
    const board = await post(other.idToken, { action: 'leaderboard' });
    assert.equal(board.entries.length, 10);
    assert.equal(board.rank, 15);
    assert(board.entries.every((entry: Record<string, unknown>) => !('coins' in entry)));
    const city = await post(other.idToken, { action: 'visit-city', targetId: student.localId });
    assert.equal(city.id, student.localId);
    assert.equal(city.competitionScore, 5);
    for (const field of ['coins', 'diamonds', 'inventory', 'likedStudentIds']) assert(!(field in city));
  } finally {
    const reset = db.batch();
    for (let index = 0; index < 12; index += 1) reset.delete(db.doc(`students/rank-fixture-${index}`));
    reset.delete(db.doc(`students/${tiedAhead}`));
    reset.set(db.doc(`students/${student.localId}`), fixture(student.localId));
    reset.set(db.doc(`students/${other.localId}`), fixture(other.localId));
    await reset.commit();
  }
});

test('API reports a Firebase project mismatch as server configuration', async () => {
  const previous = process.env.VITE_FIREBASE_PROJECT_ID;
  // The native artifact runs in its own process, so this check needs an in-process handler.
  const local = artifactUrl ? createServer(handler) : undefined;
  process.env.VITE_FIREBASE_PROJECT_ID = 'demo-different-project';
  try {
    const response = await post(student.idToken, { action: 'leaderboard' }, 503, local ? await listen(local) : url);
    assert.match(response.error, /Project ID/);
  } finally {
    if (previous === undefined) delete process.env.VITE_FIREBASE_PROJECT_ID;
    else process.env.VITE_FIREBASE_PROJECT_ID = previous;
    if (local?.listening) await new Promise<void>((resolve, reject) => local.close((error) => error ? reject(error) : resolve()));
  }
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

test('deferred questions survive reload and concurrent submits share one reward', async () => {
  const open = { action: 'start', lessonId: zone, examId: 'exam-1' };
  const [started, second] = await Promise.all([
    post(student.idToken, { ...open, requestId: 'start-1' }),
    post(student.idToken, { ...open, requestId: 'start-2' }),
  ]);
  assert.equal(started.attemptId, second.attemptId);
  assert.equal((await db.doc(`students/${student.localId}`).get()).get('energy'), capacity - 3 * costPerQuestion);
  assert.equal(started.deadlineAt - started.startedAt, 90_000);
  assert.equal('correctIndex' in started.questions[0], false);
  const { attemptId } = started;
  await post(admin.idToken, { action: 'save-setting', scope: 'exam', id: 'exam-1', seconds: 75 });
  await post(other.idToken, { action: 'submit', attemptId }, 404);
  await post(student.idToken, { action: 'answer', attemptId, questionId: 'qa', choice: 0 });
  for (const questionId of ['qb', 'qc']) {
    const firstWrong = await post(student.idToken, { action: 'answer', attemptId, questionId, choice: 1, round: 1 });
    assert.equal(firstWrong.decisions[firstWrong.resumeIndex].freeHintUsed, true);
    await post(student.idToken, { action: 'defer', attemptId, questionId }, 409);
    await post(student.idToken, { action: 'answer', attemptId, questionId, choice: null }, 400);
    await post(student.idToken, { action: 'advance', attemptId, questionId }, 409);
    await post(student.idToken, { action: 'answer', attemptId, questionId, choice: 2, round: 2 });
    await post(student.idToken, { action: 'defer', attemptId, questionId });
  }
  const resumed = await post(student.idToken, { action: 'resume' });
  assert.equal(resumed.deadlineAt, started.deadlineAt);
  assert.equal(resumed.resumeIndex, 1);
  assert(resumed.decisions[1].deferredAt && resumed.decisions[2].deferredAt);
  await post(student.idToken, { action: 'submit', attemptId }, 409);
  for (const questionId of ['qb', 'qc']) {
    await post(student.idToken, { action: 'answer', attemptId, questionId, choice: 1, round: 3 });
  }
  const [first, retry] = await Promise.all([
    post(student.idToken, { action: 'submit', attemptId }),
    post(student.idToken, { action: 'submit', attemptId }),
  ]);
  assert.deepEqual(first, retry);
  assert.equal(first.outcome.correctCount, 1);
  assert.equal(first.outcome.greenDelta, GAME_RULES.QUIZ_COMPLETION_GREEN_BONUS);
  assert.equal(first.answers[1].firstAnswerCorrect, false);
  const saved = await db.doc(`students/${student.localId}`).get();
  assert.equal(saved.get('coins'), 60);
  assert.equal(saved.get('greenIndex'), 67);
  assert.equal(saved.get('energy'), capacity - 3 * costPerQuestion);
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
  assert.equal(finished.outcome.greenDelta, -5);
  assert.equal(finished.answers[1].status, 'unanswered');
});

test('new quizzes require recovered energy and retrying a start spends it only once', async () => {
  const account = await createAccount('energy-check', 'student');
  const ref = db.doc(`students/${account.localId}`);
  const start = { action: 'start', lessonId: zone, examId: 'exam-1', requestId: 'energy-start' };
  const interval = recoveryMinutes * 60_000;
  await ref.update({ energy: 0, energyUpdatedAt: Date.now() });
  const blocked = await post(account.idToken, start, 409);
  assert.match(blocked.error, /cần 15 năng lượng/);
  assert.equal((await ref.get()).get('energy'), 0);
  assert.equal((await db.doc(`quiz_active/${account.localId}`).get()).exists, false);

  await ref.update({ energyUpdatedAt: Date.now() - 8 * interval });
  const quiz = await post(account.idToken, start);
  assert.equal(quiz.questions.length, 3);
  assert.equal((await post(account.idToken, start)).attemptId, quiz.attemptId);
  assert.equal((await post(account.idToken, { action: 'resume' })).attemptId, quiz.attemptId);
  assert.equal((await ref.get()).get('energy'), 1);

  await ref.update({ energyUpdatedAt: Date.now() - interval });
  const action = { action: 'city', kind: 'progress' };
  assert.equal((await post(account.idToken, action)).student.energy, 3);
  assert.equal((await post(account.idToken, action)).student.energy, 3);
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
  await assertFails(updateDoc(doc(owner, 'students', student.localId), { energy: 10, energyUpdatedAt: 0 }));
  await assertFails(getDoc(doc(owner, 'questions', 'qa')));
  await assertSucceeds(getDoc(doc(staff, 'questions', 'qa')));
  await assertSucceeds(getDoc(doc(owner, 'quiz_attempts', attempt.id)));
  await assertFails(getDoc(doc(peer, 'quiz_attempts', attempt.id)));
  await assertFails(updateDoc(doc(owner, 'quiz_attempts', attempt.id), { coinsEarned: 999 }));
  await assertFails(getDoc(doc(owner, 'quiz_sessions', attempt.id)));
});

test('build, upgrade and board actions commit a retry only once', async () => {
  const command = { action: 'city', kind: 'build', plotId: 'plot-1', buildingType: 'eco-park', requestId: 'build-1' };
  const [first, second] = await Promise.all([post(student.idToken, command), post(student.idToken, command)]);
  assert.equal(first.student.coins, 30);
  assert.equal(second.student.buildings.length, 0);
  assert.equal(second.student.buildingJobs.length, 1);
  assert.equal(first.queued, true);
  const balanceAfterOrder = (await db.doc(`students/${student.localId}`).get()).get('coins');
  assert.equal(balanceAfterOrder, 30);
  const built = await post(student.idToken, {
    action: 'city', kind: 'accelerate', jobId: second.student.buildingJobs[0].id, requestId: 'finish-build-1',
  });
  assert.equal(built.student.buildings[0].level, 1);
  const upgrade = {
    action: 'city', kind: 'upgrade', plotId: 'plot-1', currency: 'diamonds',
    expectedLevel: 1, requestId: 'upgrade-1',
  };
  const [upgraded, retry] = await Promise.all([post(student.idToken, upgrade), post(student.idToken, upgrade)]);
  const tier = built.construction.tiers['eco-park'][1];
  assert.equal(upgraded.student.buildings[0].level, 2);
  assert.equal(retry.student.buildings[0].level, 2);
  assert.equal(retry.student.diamonds, built.student.diamonds - tier.diamonds);
  assert.equal(retry.student.competitionScore, built.student.competitionScore + tier.score);
  const roll = { action: 'city', kind: 'roll', requestId: 'roll-1', expectedBoardVersion: 0 };
  const played = await post(student.idToken, roll);
  const retried = await post(student.idToken, roll);
  assert.deepEqual(played.roll, retried.roll);
  assert.equal(played.student.diceTurns, retried.student.diceTurns);
});

test('construction and upgrades require 30% green and blocked orders do not spend resources', async () => {
  const account = await createAccount('build-threshold', 'student');
  const ref = db.doc(`students/${account.localId}`);
  const build = { action: 'city', kind: 'build', buildingType: 'eco-park' };
  await ref.update({ coins: 100, greenIndex: 29, lastEnvironmentUpdateAt: Date.now(),
    buildings: [{ plotId: 'plot-3', buildingType: 'eco-park', name: 'Công viên', level: 1, builtAt: Date.now() }] });
  const before = (await ref.get()).data();
  assert(before);

  for (const currency of ['coins', 'diamonds']) {
    const blocked = await post(account.idToken, { ...build, currency, plotId: 'plot-1', requestId: `blocked-${currency}` }, 409);
    assert.match(blocked.error, /30% Xanh/);
    const upgrade = await post(account.idToken, { action: 'city', kind: 'upgrade', plotId: 'plot-3',
      expectedLevel: 1, currency, requestId: `blocked-upgrade-${currency}` }, 409);
    assert.match(upgrade.error, /30% Xanh/);
  }
  assert.deepEqual((await ref.get()).data(), before);
  assert((await ref.collection('city_history').get()).empty);

  await ref.update({ greenIndex: 30, lastEnvironmentUpdateAt: Date.now() });
  const order = { ...build, currency: 'coins', plotId: 'plot-1', requestId: 'build-at-30' };
  const [accepted, retry] = await Promise.all([post(account.idToken, order), post(account.idToken, order)]);
  const tier = accepted.construction.tiers['eco-park'][0];
  assert.equal(accepted.queued, true);
  assert.equal(retry.student.buildingJobs.length, 1);
  assert.equal(retry.student.coins, before.coins - tier.coins);
  const instant = await post(account.idToken, { ...build, currency: 'diamonds', plotId: 'plot-2', requestId: 'instant-at-30' });
  assert.equal(instant.student.buildings.find(({ plotId }: { plotId: string }) => plotId === 'plot-2').level, 1);
  assert.equal(instant.student.diamonds, before.diamonds - tier.diamonds);
  await post(account.idToken, { action: 'city', kind: 'accelerate', jobId: retry.student.buildingJobs[0].id,
    requestId: 'accelerate-below-30' }, 409);
  await ref.update({ greenIndex: 30 });
  const upgraded = await post(account.idToken, { action: 'city', kind: 'upgrade', plotId: 'plot-3',
    expectedLevel: 1, currency: 'diamonds', requestId: 'upgrade-at-30' });
  assert.equal(upgraded.student.buildings.find(({ plotId }: { plotId: string }) => plotId === 'plot-3').level, 2);
});

test('static math lessons exclude archived and pending-review questions', async () => {
  const oldLesson = db.doc('lessons/zone-lesson-6');
  const oldQuestion = db.doc('questions/old-lesson6');
  await oldLesson.set({ title: 'Tên bài cũ', isActive: false });
  await oldQuestion.set({ zoneId: 'zone-lesson-6', zone: 'lesson', prompt: 'Câu cũ', options: ['A', 'B', 'C'], correctIndex: 0 });
  await post(other.idToken, { action: 'start', lessonId: 'zone-lesson-6', requestId: 'archived-lesson-test' }, 404);
  await oldLesson.delete();
  await oldQuestion.delete();
  await db.doc(`students/${other.localId}`).update({ energyUpdatedAt: Date.now() - fullRecoveryMs });
  const review = await post(other.idToken, { action: 'start', lessonId: 'zone-lesson-7', requestId: 'shared-math-pool' });
  assert.equal(review.title, 'Ôn tập tổng hợp');
  assert.deepEqual(review.questions.map(({ id }: { id: string }) => id).sort(), ['qa', 'qb', 'qc']);
  assert.equal('correctIndex' in review.questions[0], false);
  await answerCorrectly(other.idToken, review);
});

test('pollution, item purchase and cleanup are atomic and have student history', async () => {
  const env = { cycleMinutes: 1, greenLoss: 2, warningThreshold: 30, severeThreshold: 10, maxOfflineCycles: 2, maxLitterPerZone: 4 };
  await post(teacher.idToken, { action: 'save-environment', ...env }, 403);
  await post(admin.idToken, { action: 'save-environment', ...env });
  const ref = db.doc(`students/${other.localId}`);
  await ref.update({ greenIndex: 60, lastEnvironmentUpdateAt: Date.now() - 600_000, pollutionCursor: 0, diamonds: 5, litter: {} });
  await Promise.all([post(other.idToken, { action: 'city', kind: 'progress' }), post(other.idToken, { action: 'city', kind: 'progress' })]);
  assert.equal((await ref.get()).get('greenIndex'), 56);
  const buy = { action: 'city', kind: 'buy', itemId: 'broom', currency: 'diamonds', requestId: 'buy-broom' };
  await Promise.all([post(other.idToken, buy), post(other.idToken, buy)]);
  assert.equal((await ref.get()).get('inventory.broom'), 1);
  assert.equal((await ref.get()).get('diamonds'), 3);
  const used = await post(other.idToken, { action: 'city', kind: 'use-item', itemId: 'broom', zoneId: zone, requestId: 'use-broom' });
  assert.equal(used.student.litter[zone], 0);
  assert.equal(used.student.inventory.broom, 0);
  assert.equal(used.student.greenIndex, 61);
  const history = await post(other.idToken, { action: 'city-history' });
  assert.deepEqual(history.slice(0, 2).map((entry: { kind: string }) => entry.kind), ['use-item', 'buy']);

  await ref.update({ greenIndex: 87, lastEnvironmentUpdateAt: Date.now(), inventory: { broom: 1, truck: 1 },
    litter: { [zone]: 4, 'zone-lesson-2': 2 } });
  const weak = { action: 'city', kind: 'use-item', itemId: 'broom', zoneId: zone, requestId: 'broom-too-weak' };
  await post(other.idToken, weak, 409);
  let snapshot = await ref.get();
  assert.equal(snapshot.get('inventory.broom'), 1);
  assert.equal(snapshot.get(`litter.${zone}`), 4);
  const truck = { ...weak, itemId: 'truck', requestId: 'clear-high-tier-and-reach-100' };
  await Promise.all([post(other.idToken, truck), post(other.idToken, truck)]);
  snapshot = await ref.get();
  assert.equal(snapshot.get('greenIndex'), 100);
  assert.deepEqual(snapshot.get('litter'), {});
  assert.equal(snapshot.get('inventory.truck'), 0);
  const clean = await post(other.idToken, { action: 'city', kind: 'progress' });
  assert.equal(clean.student.greenIndex, 100);
  assert.deepEqual(clean.student.litter, {});
  await ref.update({ lastEnvironmentUpdateAt: Date.now() - 61_000 });
  const later = await post(other.idToken, { action: 'city', kind: 'progress' });
  assert.equal(later.student.greenIndex, 98);
  assert.deepEqual(Object.values(later.student.litter), [1]);
});

test('planting consumes one tree, preserves older plants and only accepts open planting plots', async () => {
  const account = await createAccount('tree-plot-owner', 'student');
  const city = db.doc(`students/${account.localId}`);
  await city.update({ greenIndex: 27, lastEnvironmentUpdateAt: Date.now(), inventory: { tree: 2 }, plantedTrees: { [zone]: 2 } });
  const plant = { action: 'city', kind: 'use-item', itemId: 'tree', zoneId: 'tree-plot-1', requestId: 'plant-first' };
  await post(account.idToken, { ...plant, zoneId: 'plot-1', requestId: 'plant-build-plot' }, 409);
  await Promise.all([post(account.idToken, plant), post(account.idToken, plant)]);
  await post(account.idToken, { ...plant, requestId: 'plant-occupied' }, 409);
  const snapshot = await city.get();
  assert.equal(snapshot.get('greenIndex'), 32);
  assert.equal(snapshot.get('inventory.tree'), 1);
  assert.equal(snapshot.get('plantedTrees.tree-plot-1'), 1);
  assert.equal(snapshot.get(`plantedTrees.${zone}`), 2);
  assert.equal((await city.collection('city_history').get()).size, 1);
});

test('board challenge survives reload and pays only a correct answer once', async () => {
  await post(teacher.idToken, { action: 'save-board', scope: 'event', value: {} }, 403);
  await post(other.idToken, { action: 'board-preview' }, 403);
  const config = await post(admin.idToken, { action: 'board-preview' });
  await db.doc('game_settings/board').set({
    layoutVersion: BOARD_LAYOUT_VERSION,
    ...config,
    tiles: defaultBoardTiles.map((tile) => ({ ...tile, kind: 'challenge' })),
    challenges: [{ id: 'fixture', prompt: 'Chọn cách tái chế.', situation: 'Phân loại rác.',
      options: ['Đúng', 'Sai', 'Sai', 'Sai'], correctIndex: 0, active: true, reward: { ...noBoardEffect, coins: 30 } }],
  });
  const ref = db.doc(`students/${other.localId}`);
  await ref.update({ boardPosition: 0, boardVersion: 0, boardChallenge: null, diceTurns: 2 });
  const coins = (await ref.get()).get('coins');
  const first = await post(other.idToken, { action: 'city', kind: 'roll', expectedBoardVersion: 0, requestId: 'challenge-roll-1' });
  assert(!('correctIndex' in first.student.boardChallenge));
  const resumed = await post(other.idToken, { action: 'city', kind: 'progress' });
  assert.deepEqual(resumed.student.boardChallenge, first.student.boardChallenge);
  const deniedRoll = { action: 'city', kind: 'roll', expectedBoardVersion: 1, requestId: 'roll-while-pending' };
  await post(other.idToken, deniedRoll, 409);
  const wrong = await post(other.idToken, { action: 'city', kind: 'board-answer', challengeId: first.student.boardChallenge.id, choice: 1, requestId: 'challenge-wrong' });
  assert.equal(wrong.boardAnswer.correct, false);
  assert.equal(wrong.student.coins, coins);
  const second = await post(other.idToken, { action: 'city', kind: 'roll', expectedBoardVersion: 1, requestId: 'challenge-roll-2' });
  const answer = { action: 'city', kind: 'board-answer', challengeId: second.student.boardChallenge.id, choice: 0, requestId: 'challenge-right' };
  const [paid, retry] = await Promise.all([post(other.idToken, answer), post(other.idToken, answer)]);
  assert.deepEqual(paid.boardAnswer, retry.boardAnswer);
  assert.equal((await ref.get()).get('coins'), coins + 30);
});

test('board layout replaces old tiles and a chance card pays or charges once across retries', async () => {
  const account = await createAccount('board-chance', 'student');
  const ref = db.doc(`students/${account.localId}`);
  await ref.update({ coins: 120, boardPosition: 15 });
  const board = db.doc('game_settings/board');
  const previous = await board.get();
  const oldQuestion = { id: 'legacy-card', prompt: 'Câu hỏi đã lưu', situation: 'Tình huống', options: ['A', 'B', 'C', 'D'],
    active: true, correctIndex: 0, reward: noBoardEffect };
  try {
    await board.set({ tiles: defaultBoardTiles.slice(0, 16).map((tile) => ({ ...tile, title: 'Ô cũ' })), challenges: [oldQuestion] });
    const progress = await post(account.idToken, { action: 'city', kind: 'progress' });
    assert.equal(progress.boardTiles.length, 18);
    assert.equal(progress.boardTiles[0].title, 'Xuất phát');
    assert.equal(progress.student.boardPosition, 15);
    const settings = await post(admin.idToken, { action: 'board-preview' });
    assert(settings.challenges.some(({ id }: { id: string }) => id === oldQuestion.id));
    assert(settings.challenges.some(({ kind }: { kind: string }) => kind === 'chance'));

    await board.set({ ...settings, tiles: defaultBoardTiles.map((tile) => ({ ...tile, kind: 'chance' })),
      challenges: [{ ...oldQuestion, kind: 'chance' }] });
    const roll = (version: number) => post(account.idToken, { action: 'city', kind: 'roll', expectedBoardVersion: version, requestId: `chance-roll-${version}` });
    const first = await roll(0);
    assert.equal(first.student.boardChallenge.kind, 'chance');
    assert(!('correctIndex' in first.student.boardChallenge));
    const resumed = await post(account.idToken, { action: 'city', kind: 'progress' });
    assert.deepEqual(resumed.student.boardChallenge, first.student.boardChallenge);
    const wrong = { action: 'city', kind: 'board-answer', challengeId: first.student.boardChallenge.id, choice: 1, requestId: 'chance-wrong' };
    const [paid, retry] = await Promise.all([post(account.idToken, wrong), post(account.idToken, wrong)]);
    assert.deepEqual(paid.boardAnswer, retry.boardAnswer);
    assert.equal(retry.student.coins, 70);
    const second = await roll(1);
    const correct = { ...wrong, challengeId: second.student.boardChallenge.id, choice: 0, requestId: 'chance-correct' };
    await post(account.idToken, correct);
    await post(account.idToken, correct);
    assert.equal((await ref.get()).get('coins'), 170);
  } finally {
    if (previous.exists) await board.set(previous.data()!);
    else await board.delete();
  }
});

test('hint purchases survive reload, charge exactly once and keep first-answer analytics separate', async () => {
  await post(admin.idToken, { action: 'save-hints', freePerQuestion: 1, paidCost: 5, maxPaidQuestions: 2 });
  await post(teacher.idToken, { action: 'save-hints', freePerQuestion: 1, paidCost: 1, maxPaidQuestions: 2 }, 403);
  const ref = db.doc(`students/${student.localId}`);
  await ref.update({ energyUpdatedAt: Date.now() - fullRecoveryMs });
  const quiz = await post(student.idToken, { action: 'start', lessonId: zone, examId: 'exam-1', requestId: 'hint-session' });
  const { attemptId } = quiz;
  const balance = (await ref.get()).get('coins');
  const decide = (questionId: string, choice: number | null, round = 1) =>
    post(student.idToken, { action: 'answer', attemptId, questionId, choice, round });
  const hint = (questionId: string, level: number, expected = 200) =>
    post(student.idToken, { action: 'hint', attemptId, questionId, level }, expected);
  for (const [index, questionId] of ['qa', 'qb', 'qc'].entries()) {
    await decide(questionId, 1);
    await hint(questionId, 2, 409);
    const resumed = await post(student.idToken, { action: 'resume' });
    assert.equal(resumed.resumeIndex, index);
    assert.equal(resumed.decisions[index].freeHintUsed, true);
    await decide(questionId, 1, 2);
    if (index === 2) {
      await hint(questionId, 2, 409);
      await post(student.idToken, { action: 'defer', attemptId, questionId });
      await decide(questionId, 1, 3);
    } else {
      const [purchased, retried] = await Promise.all([hint(questionId, 2), hint(questionId, 2)]);
      assert.equal(purchased.decisions[index].hintCost, 5);
      assert.equal(retried.decisions[index].hintCost, 5);
      await decide(questionId, 0, 3);
      await post(student.idToken, { action: 'advance', attemptId, questionId });
    }
  }
  assert.equal((await ref.get()).get('coins'), balance - 10);
  const result = await post(student.idToken, { action: 'submit', attemptId });
  assert.equal(result.outcome.correctCount, 2);
  assert.equal(result.outcome.coinsEarned, 0);
  assert.deepEqual(result.answers.map((answer: { firstAnswerCorrect: boolean }) => answer.firstAnswerCorrect), [false, false, false]);
  assert.equal(result.answers[0].answerAttempts.length, 3);
  const filter = { action: 'question-report', from: 0, until: Date.now() + 1000, examId: 'exam-1' };
  await post(student.idToken, filter, 403);
  const report = await post(teacher.idToken, filter);
  const qa = report.rows.find((row: { questionId: string }) => row.questionId === 'qa');
  assert.equal(qa.firstResponses, 2);
  assert.equal(qa.firstWrong, 1);
  assert.equal(qa.correctAfterSupport, 1);
  const fallbackReport = await post(teacher.idToken, { ...filter, examId: '', lessonId: 'zone-lesson-7' });
  assert.equal(fallbackReport.rows.length, 3);
  assert(fallbackReport.rows.every((row: { firstResponses: number }) => row.firstResponses === 1));
});

test('teacher-created lessons appear on student maps and retain active assignments when hidden', async () => {
  const draft = { action: 'save-lesson', title: 'Bảo vệ hồ', shortLabel: 'Hồ nước', description: 'Quan sát hồ.',
    active: true, order: 75, zone: 'lesson', topic: 'Khoa học', artType: 'bio', requestId: 'catalog-lake-1' };
  await post(student.idToken, draft, 403);
  await post(teacher.idToken, { ...draft, id: 'zone-lesson-2' }, 403);
  const [created, retry] = await Promise.all([post(teacher.idToken, draft), post(teacher.idToken, draft)]);
  assert.equal(created.id, retry.id);
  const lessonId = created.id;
  const lessons = await post(student.idToken, { action: 'lesson-catalog' });
  assert(lessons.some((item: { id: string }) => item.id === lessonId));
  const scopes = await post(teacher.idToken, { action: 'settings' });
  assert(scopes.editableLessonIds.includes(lessonId));
  await post(student.idToken, { action: 'start', lessonId, requestId: 'custom-empty' }, 404);

  const questions = db.batch();
  for (let index = 0; index < 12; index += 1) {
    questions.set(db.doc(`questions/custom-lake-${index}`), {
      lessonId, zone: 'lesson', lessonTopic: 'Khoa học', prompt: `Câu hỏi hồ số ${index}`,
      options: ['Đúng', 'Sai', 'C', 'D'], correctIndex: 0,
    });
  }
  await questions.commit();
  const learner = db.doc(`students/${student.localId}`);
  await learner.update({ energyUpdatedAt: Date.now() - fullRecoveryMs });
  const first = await post(student.idToken, { action: 'start', lessonId, requestId: 'custom-1' });
  assert.equal(first.questions.length, 10);
  assert.equal(first.title, draft.title);
  await answerCorrectly(student.idToken, first);
  await learner.update({ energyUpdatedAt: Date.now() - fullRecoveryMs });
  const next = await post(student.idToken, { action: 'start', lessonId, requestId: 'custom-2' });
  const seen = new Set(first.questions.map(({ id }: { id: string }) => id));
  assert.equal(next.questions.filter(({ id }: { id: string }) => !seen.has(id)).length, 2);
  await post(teacher.idToken, { ...draft, id: lessonId, active: false, title: 'Bài đã ẩn' });
  const visible = await post(student.idToken, { action: 'lesson-catalog' });
  assert(!visible.some((item: { id: string }) => item.id === lessonId));
  const resumed = await post(student.idToken, { action: 'resume' });
  assert.equal(resumed.title, draft.title);
  await answerCorrectly(student.idToken, next);
  await post(student.idToken, { action: 'start', lessonId, requestId: 'custom-hidden' }, 404);
  const history = await post(student.idToken, { action: 'quiz-history', studentId: other.localId });
  assert(history.some((row: { id: string }) => row.id === next.attemptId));
  assert(history.every((row: Record<string, unknown>) => !('studentId' in row) && !('answers' in row)));
});

test('teachers can configure the energy used by student accounts and full exams', async () => {
  const account = await createAccount('energy-settings-check', 'student');
  const ref = db.doc(`students/${account.localId}`);
  const settingsRef = db.doc('game_settings/energy');
  const previous = await settingsRef.get();
  const config = { capacity: 9, costPerQuestion: 4, recoveryAmount: 3, recoveryMinutes: 7 };
  const read = { action: 'energy-settings' };
  const save = { action: 'save-energy-settings', ...config };
  const progress = { action: 'city', kind: 'progress' };
  try {
    assert.deepEqual(await post(teacher.idToken, read), defaultEnergySettings);
    await post(account.idToken, read, 403);
    await post(account.idToken, save, 403);
    await post(teacher.idToken, { ...save, costPerQuestion: 10 }, 400);
    await post(teacher.idToken, { ...save, recoveryMinutes: 0 }, 400);
    assert.deepEqual(await post(teacher.idToken, save), config);
    assert.deepEqual(await post(admin.idToken, read), config);
    const city = await post(account.idToken, progress);
    assert.equal(city.student.energy, 9);
    assert.deepEqual(city.energySettings, config);

    await ref.update({ energy: 4, energyUpdatedAt: Date.now() - 7 * 60_000 });
    assert.equal((await post(account.idToken, progress)).student.energy, 7);
    const start = { action: 'start', lessonId: zone, examId: 'exam-1', requestId: 'configured-energy' };
    assert.match((await post(account.idToken, start, 409)).error, /cần 9 năng lượng/);
    await ref.update({ energyUpdatedAt: Date.now() - 7 * 60_000 });
    const started = await post(account.idToken, start);
    assert.equal(started.questions.length, 3);
    assert.equal((await ref.get()).get('energy'), 0);
    assert.equal((await post(account.idToken, start)).attemptId, started.attemptId);
  } finally {
    if (previous.exists) await settingsRef.set(previous.data()!);
    else await settingsRef.delete();
  }
});

test('quiz history falls back to the latest 30 own attempts when the composite index is missing', { skip: Boolean(artifactUrl) }, async (t) => {
  const account = await createAccount('quiz-history-index', 'student');
  const attempts = db.collection('quiz_attempts');
  const seed = db.batch();
  for (let i = 0; i < 32; i += 1) {
    seed.set(attempts.doc(`history-index-${i}`), { studentId: account.localId, completedAt: i + 1, zoneTitle: 'Bài đã nộp', answers: [] });
  }
  seed.set(attempts.doc('history-index-missing-date'), { studentId: account.localId });
  seed.set(attempts.doc('history-index-other'), { studentId: other.localId, completedAt: 100 });
  await seed.commit();

  const request = { action: 'quiz-history', studentId: other.localId };
  const indexed = await post(account.idToken, request);
  const ordered = attempts.where('studentId', '==', account.localId)
    .select('zoneTitle', 'completedAt', 'correctCount', 'totalQuestions', 'coinsEarned', 'questionSource')
    .orderBy('completedAt', 'desc').limit(30);
  const originalGet = ordered.get;
  let rejected = false;
  t.mock.method(Object.getPrototypeOf(ordered) as Pick<typeof ordered, 'get'>, 'get', function (this: typeof ordered) {
    if (!this.isEqual(ordered)) return originalGet.call(this);
    rejected = true;
    return Promise.reject(Object.assign(new Error('The query requires an index.'), { code: 9 }));
  });

  const fallback = await post(account.idToken, request);
  assert(rejected);
  assert.deepEqual(fallback, indexed);
  assert.deepEqual(fallback.map((row: { completedAt: number }) => row.completedAt), Array.from({ length: 30 }, (_, i) => 32 - i));
  assert(fallback.every((row: Record<string, unknown>) => !('studentId' in row) && !('answers' in row)));
  await post(account.idToken, { action: 'quiz-history-detail', attemptId: 'history-index-other' }, 404);
});
