import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gradeQuiz, setQuizDecision, type SessionQuestion } from '../server/quizRules';
import { computeQuizOutcome } from '../src/services/quizOutcome';
import { defaultQuizTiming, getQuizSeconds, secondsUntilDeadline } from '../src/types/timedQuiz';
import { accelerateConstruction, orderConstruction, settleConstruction } from '../src/services/construction';
import { accelerationCost, defaultConstruction } from '../src/types/cityWorld';
import type { StudentProfile } from '../src/types/game';
import { buyShopItem, settleEnvironment, useShopItem } from '../src/services/environment';
import { defaultEnvironment, defaultShop } from '../src/types/environment';
import { heartPatch, nextHeartResetAt, settleDailyHearts } from '../src/services/cityActions';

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

test('skip before and after a wrong answer, preserving first-answer statistics', () => {
  let choices = setQuizDecision(questions, [null, null, null], 'a', null);
  choices = setQuizDecision(questions, choices, 'b', 0);
  choices = setQuizDecision(questions, choices, 'b', null);
  const answers = gradeQuiz(questions, choices);
  assert.deepEqual(answers.map((answer) => answer.status), ['skipped', 'skipped', 'unanswered']);
  assert.deepEqual(answers.map((answer) => answer.firstAnswerCorrect), [null, false, null]);
  assert.deepEqual(answers.map((answer) => answer.selectedIndex), [null, null, null]);
  assert.equal(answers[0].explanation, 'Giải thích A');
  assert.equal(computeQuizOutcome(answers.filter((answer) => answer.isCorrect).length, answers.length, 65).coinsEarned, 0);
});

test('validated decisions preserve the first answer and reject out-of-order questions', () => {
  assert.throws(() => setQuizDecision(questions, [null, null, null], 'b', 1), /câu hiện tại/);
  assert.throws(() => setQuizDecision(questions, [null, null, null], 'a', -1), /Lựa chọn/);
  const choices = setQuizDecision(questions, [null, null, null], 'a', 2);
  assert.equal(setQuizDecision(questions, choices, 'a', null), choices);
  assert.equal(setQuizDecision(questions, choices, 'a', 3), choices);
  assert.equal(gradeQuiz(questions, choices)[0].isCorrect, true);
});

const city: StudentProfile = {
  id: 's', name: 'Test', className: '5A', coins: 100, diamonds: 5, greenIndex: 60, diceTurns: 0,
  buildings: [], competitionScore: 0, createdAt: 0, updatedAt: 0,
};
const order = { id: 'job', plotId: 'plot-1', buildingType: 'eco-park', expectedLevel: 0, currency: 'coins' as const };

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
  const done = accelerateConstruction(started.student, defaultConstruction, 'job', 31_000);
  assert.equal(done.diamonds, 4);
  assert.equal(done.greenIndex, 57);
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
  const clean = useShopItem(purchased, defaultShop[0], 'zone-lesson-1');
  assert.equal(clean.litter?.['zone-lesson-1'], 0);
  assert.equal(clean.inventory?.broom, 0);
  assert.equal(clean.greenIndex, 61);
});
