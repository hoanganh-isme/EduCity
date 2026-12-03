import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deferQuizQuestion, gradeQuiz, grantHint, quizResumeIndex, setQuizDecision, type SessionQuestion } from '../server/quizRules';
import { computeQuizOutcome, quizStudentPatch } from '../src/services/quizOutcome';
import { defaultHintPolicy, defaultQuizTiming, getQuizSeconds, secondsUntilDeadline } from '../src/types/timedQuiz';
import { accelerateConstruction, orderConstruction, settleConstruction } from '../src/services/construction';
import { accelerationCost, defaultConstruction } from '../src/types/cityWorld';
import type { StudentProfile } from '../src/types/game';
import { buyShopItem, settleEnvironment, useShopItem } from '../src/services/environment';
import { defaultEnvironment, defaultShop } from '../src/types/environment';
import { heartPatch, nextHeartResetAt, settleDailyHearts } from '../src/services/cityActions';
import { answerBoard, rollBoard } from '../src/services/boardPlay';
import { energyPatch, nextEnergyRecoveryAt, settleEnergy } from '../src/services/energy';
import { defaultEnergySettings } from '../src/types/energy';
import { readBoard } from '../server/boardSettings';

const questions: SessionQuestion[] = [
  { id: 'a', prompt: 'Câu A', options: ['A', 'B', 'C', 'D'], correctIndex: 2, explanation: 'Giải thích A' },
  { id: 'b', prompt: 'Câu B', options: ['A', 'B', 'C', 'D'], correctIndex: 1 },
  { id: 'c', prompt: 'Câu C', options: ['A', 'B', 'C', 'D'], correctIndex: 3 },
];

test('exam overrides lesson and default, and countdown survives elapsed time', () => {
  const settings = { ...defaultQuizTiming, lessonSeconds: { l: 180 }, examSeconds: { e: 120 } };
  assert.equal(getQuizSeconds(settings, 'l', 'e'), 120);
  assert.equal(getQuizSeconds(settings, 'l', 'missing'), 180);
  assert.equal(getQuizSeconds(settings, 'constructor'), 600);
  assert.equal(secondsUntilDeadline(10_000, 8_599), 2);
  assert.equal(secondsUntilDeadline(10_000, 10_001), 0);
});

test('wrong answers open a free hint and deferred questions return at the end', () => {
  const timing = { now: 10, startedAt: 1 };
  let choices = setQuizDecision(questions, [null, null, null], 'a', 0, { ...timing, round: 1 });
  assert.equal(choices[0]?.freeHintUsed, true);
  assert(choices[0]?.hint);
  assert.throws(() => deferQuizQuestion(questions, choices, 'a', 11));
  choices = setQuizDecision(questions, choices, 'a', 1, { ...timing, now: 12, round: 2 });
  assert(choices[0]);
  const paid = grantHint(questions[0], choices[0], choices, defaultHintPolicy, 2, 13);
  assert.match(paid.decision.hint ?? '', /loại phương án D/);
  assert.equal(paid.cost, defaultHintPolicy.paidCost);
  choices = deferQuizQuestion(questions, choices, 'a', 13);
  assert.equal(quizResumeIndex(choices), 1);
  assert.equal(gradeQuiz(questions, choices)[0].status, 'unanswered');
  choices = setQuizDecision(questions, choices, 'b', 1, timing);
  choices = setQuizDecision(questions, choices, 'c', 3, timing);
  assert.equal(quizResumeIndex(choices), 0);
  choices = setQuizDecision(questions, choices, 'a', 2, { ...timing, now: 20, round: 3 });
  assert.equal(quizResumeIndex(choices), 3);
  const [reviewed] = gradeQuiz(questions, choices);
  assert.equal(reviewed.firstAnswerCorrect, false);
  assert.equal(reviewed.isCorrect, true);
  assert.equal(reviewed.answerAttempts?.length, 3);
  assert.equal(reviewed.explanation, 'Giải thích A');
});

test('validated decisions preserve the first answer and reject out-of-order questions', () => {
  assert.throws(() => setQuizDecision(questions, [null, null, null], 'b', 1), /câu hiện tại/);
  assert.throws(() => setQuizDecision(questions, [null, null, null], 'a', -1), /Lựa chọn/);
  const choices = setQuizDecision(questions, [null, null, null], 'a', 2);
  assert.throws(() => setQuizDecision(questions, choices, 'a', null), /Lựa chọn/);
  assert.equal(setQuizDecision(questions, choices, 'a', 3), choices);
  assert.equal(gradeQuiz(questions, choices)[0].isCorrect, true);
});

const city: StudentProfile = {
  id: 's', name: 'Test', className: '5A', coins: 100, diamonds: 5, greenIndex: 60, diceTurns: 0,
  buildings: [], competitionScore: 0, createdAt: 0, updatedAt: 0,
};
const order = { id: 'job', plotId: 'plot-1', buildingType: 'eco-park', expectedLevel: 0, currency: 'coins' as const };

test('energy recovers offline, keeps partial progress and stops at capacity', () => {
  const settings = defaultEnergySettings;
  const interval = settings.recoveryMinutes * 60_000;
  const migrated = settleEnergy(city, 1000, settings);
  assert.equal(migrated.energy, settings.capacity);
  const drained = { ...migrated, ...energyPatch(migrated, -settings.capacity, 1000, settings) };
  assert.equal(nextEnergyRecoveryAt(drained, settings), 1000 + interval);
  assert.equal(settleEnergy(drained, 999 + interval, settings), drained);
  const now = 1000 + 3 * interval + 30_000;
  const recovered = settleEnergy(drained, now, settings);
  assert.equal(recovered.energy, 6);
  assert.equal(nextEnergyRecoveryAt(recovered, settings), 1000 + 4 * interval);
  assert.equal(settleEnergy(recovered, now, settings), recovered);
  assert.equal(energyPatch(recovered, -2, now, settings).energyUpdatedAt, recovered.energyUpdatedAt);
  const full = settleEnergy(recovered, now + 24 * 60 * 60_000, settings);
  assert.equal(full.energy, settings.capacity);
  assert.equal(nextEnergyRecoveryAt(full, settings), null);
  assert.equal(energyPatch(full, -1, now + 25 * 60 * 60_000, settings).energyUpdatedAt, now + 25 * 60 * 60_000);
});

test('quiz results can grant coins and learning score without changing city green', () => {
  const student = { ...city, greenIndex: 49, litter: { 'zone-lesson-1': 2 } };
  const outcome = computeQuizOutcome(10, 10, student.greenIndex);
  const updated = { ...student, ...quizStudentPatch(student, outcome, 'zone-lesson-1') };
  assert.equal(updated.greenIndex, 49);
  assert.deepEqual(updated.litter, student.litter);
  assert.equal(updated.coins, 185);
  assert.equal(updated.learningScore, 175);
});

test('the 18 default board tiles apply their published rewards and restoration levels', () => {
  const board = readBoard();
  const energySettings = { ...defaultEnergySettings, capacity: 24 };
  const { tiles } = board;
  assert.equal(tiles.length, 18);
  assert.equal(new Set(tiles.map(({ gridRow, gridCol }) => `${gridRow},${gridCol}`)).size, 18);
  for (const [kind, count] of Object.entries({ start: 1, coins: 4, diamond: 2, challenge: 3, item: 4, chance: 2, energy: 2 })) {
    assert.equal(tiles.filter((tile) => tile.kind === kind).length, count, kind);
  }
  const land = (index: number, settings: Partial<StudentProfile> = {}) => rollBoard({ ...city, ...settings,
    boardPosition: (index + tiles.length - 1) % tiles.length, diceTurns: 1 }, board, defaultEnvironment, 'turn', () => 0, 5000, energySettings);
  assert.equal(land(0).student.coins, city.coins);
  assert.deepEqual([1, 6, 10, 15].map((index) => land(index).student.coins - city.coins), [20, 50, 80, 100]);
  assert.deepEqual([3, 12].map((index) => land(index).student.diamonds), [10, 15]);
  assert.deepEqual([7, 16].map((index) => land(index, { energy: 1, energyUpdatedAt: 0 }).student.energy), [3, 6]);
  const capped = land(16, { energy: energySettings.capacity - 1, energyUpdatedAt: 0 });
  assert.equal(capped.student.energy, energySettings.capacity);
  assert.match(capped.result.message, /\+1 năng lượng/);
  assert.equal(land(5, { inventory: { broom: 1 } }).student.inventory?.broom, 3);
  assert.equal(land(5).student.greenIndex, 80);
  assert.equal(land(5, { greenIndex: 90 }).student.greenIndex, 90);
  const restored = land(9, { litter: { 'zone-lesson-1': 4 } }).student;
  assert.equal(restored.inventory?.tree, 2);
  assert.equal(restored.greenIndex, 100);
  assert.deepEqual(restored.litter, {});
  assert.equal(land(13).student.inventory?.broom, 1);
  assert.equal(land(17).student.inventory?.tree, 1);

  for (const index of [4, 8, 14]) {
    const landed = land(index);
    const card = landed.challenge;
    assert(card);
    assert.equal(card.prompt, board.challenges.find(({ id }) => id === tiles[index].challengeId)?.prompt);
    assert.equal(answerBoard(landed.student, card, card.correctIndex, defaultEnvironment, 5000, energySettings).student.greenIndex, 70);
  }
  const chance = land(2, { coins: 35 });
  const card = chance.challenge;
  assert(card);
  assert.equal(chance.student.boardChallenge?.kind, 'chance');
  assert.equal(answerBoard(chance.student, card, card.correctIndex, defaultEnvironment, 5000, energySettings).student.coins, 135);
  assert.equal(answerBoard(chance.student, card, (card.correctIndex + 1) % 4, defaultEnvironment, 5000, energySettings).student.coins, 0);
  assert.equal(answerBoard(chance.student, card, null, defaultEnvironment, 5000, energySettings).student.coins, 35);
});

test('daily hearts reset at midnight in Vietnam and retain existing hearts on the first day', () => {
  const before = Date.parse('2026-12-01T16:59:59Z');
  const after = before + 1000;
  const legacy = { ...city, likedStudentIds: ['friend'] };
  const current = settleDailyHearts(legacy, before);
  assert.equal(current.heartDay, '2026-12-01');
  assert.equal(nextHeartResetAt(current.heartDay), after);
  assert.throws(() => heartPatch(current, 'friend', before));
  assert.deepEqual(settleDailyHearts(current, after).likedStudentIds, []);
  const next = heartPatch(current, 'friend', after);
  assert.equal(next.heartDay, '2026-12-02');
  assert.deepEqual(next.likedStudentIds, ['friend']);
  assert(next.coins > city.coins);
});

test('coin construction charges once, persists a deadline and awards results at completion', () => {
  const created = orderConstruction(city, defaultConstruction, order, 1000);
  assert.equal(created.student.coins, 70);
  assert.equal(created.student.buildings.length, 0);
  assert.throws(() => orderConstruction(created.student, defaultConstruction, order, 1200), /đang thi công/);
  assert.equal(settleConstruction(created.student, 60_999), created.student);
  const complete = settleConstruction(created.student, 61_000);
  assert.equal(complete.buildings[0].level, 1);
  assert.equal(complete.greenIndex, 57);
  assert.equal(complete.cityScore, 20);
  assert.equal(settleConstruction(complete, 90_000), complete);
});

test('diamond construction completes immediately and acceleration charges for remaining time', () => {
  const instant = orderConstruction(city, defaultConstruction, { ...order, currency: 'diamonds' }, 1000);
  assert.equal(instant.student.diamonds, 3);
  assert.equal(instant.student.buildings[0].level, 1);
  const started = orderConstruction(city, defaultConstruction, order, 1000);
  assert.equal(accelerationCost(started.student.buildingJobs![0], 31_000), 1);
  const lowGreen = { ...started.student, greenIndex: 29 };
  assert.throws(() => accelerateConstruction(lowGreen, defaultConstruction, 'job', 31_000), /30% Xanh/);
  assert.equal(settleConstruction(lowGreen, 61_000).buildings[0].level, 1);
  const done = accelerateConstruction(started.student, defaultConstruction, 'job', 31_000);
  assert.equal(done.diamonds, 4);
  assert.equal(done.greenIndex, 57);
  const upgrade = orderConstruction(done, defaultConstruction, { ...order, expectedLevel: 1, currency: 'diamonds' }, 32_000);
  assert.equal(upgrade.student.greenIndex, 55);
  const queued = orderConstruction(done, defaultConstruction, { ...order, expectedLevel: 1 }, 32_000).student;
  const [job] = queued.buildingJobs!;
  const legacyJob = { ...queued, buildingJobs: [{ ...job, greenDelta: 2 }] };
  assert.equal(settleConstruction(legacyJob, job.finishesAt).greenIndex, 55);
});

test('offline pollution is capped, consumed once, and cleanup consumes one purchased item', () => {
  const config = { ...defaultEnvironment, cycleMinutes: 1, maxOfflineCycles: 2 };
  const polluted = settleEnvironment({ ...city, lastEnvironmentUpdateAt: 0 }, config, 600_000);
  assert.equal(polluted.greenIndex, 56);
  assert.equal(Object.values(polluted.litter ?? {}).reduce((sum, count) => sum + count, 0), 2);
  assert.equal(settleEnvironment(polluted, config, 600_000), polluted);
  const purchased = buyShopItem(polluted, defaultShop[0], 'coins');
  assert.equal(purchased.coins, 0);
  assert.throws(() => buyShopItem(purchased, defaultShop[0], 'coins'));
  const clean = useShopItem(purchased, defaultShop[0], 'zone-lesson-1', defaultShop, 600_000);
  assert.equal(clean.litter?.['zone-lesson-1'], 0);
  assert.equal(clean.inventory?.broom, 0);
  assert.equal(clean.greenIndex, 61);
});

test('cleanup requires enough power, clears the pile, and restarts pollution after 100% Green', () => {
  const [broom, kit, truck] = defaultShop;
  const zone = 'zone-lesson-1';
  const polluted = { ...city, greenIndex: 70, litter: { [zone]: 3, 'zone-lesson-2': 1 },
    inventory: { broom: 2, 'cleanup-kit': 1, truck: 1 } };
  assert.throws(() => useShopItem(polluted, broom, zone, defaultShop, 5000), /Rác cấp 3/);
  const cleaned = useShopItem(polluted, kit, zone, defaultShop, 5000);
  assert.equal(cleaned.litter?.[zone], 0);
  assert.equal(cleaned.litter?.['zone-lesson-2'], 1);
  assert.equal(cleaned.inventory?.['cleanup-kit'], 0);
  assert.equal(cleaned.inventory?.broom, 2);
  const heavy = { ...cleaned, greenIndex: 89, litter: { [zone]: 12, 'zone-lesson-2': 5 }, lastEnvironmentUpdateAt: 0 };
  const wholeIsland = useShopItem(heavy, truck, zone, defaultShop, 59_999);
  assert.equal(wholeIsland.greenIndex, 100);
  assert.deepEqual(wholeIsland.litter, {});
  assert.equal(wholeIsland.lastEnvironmentUpdateAt, 59_999);
  const config = { ...defaultEnvironment, cycleMinutes: 1 };
  assert.equal(settleEnvironment(wholeIsland, config, 119_998), wholeIsland);
  const nextCycle = settleEnvironment(wholeIsland, config, 119_999);
  assert.equal(nextCycle.greenIndex, 98);
  assert.equal(nextCycle.litter?.[zone], 1);
  assert.deepEqual(settleEnvironment({ ...heavy, greenIndex: 100 }, config, 120_000).litter, {});
  assert.deepEqual(settleEnvironment(wholeIsland, { ...config, greenLoss: 0 }, 119_999).litter, {});
});
