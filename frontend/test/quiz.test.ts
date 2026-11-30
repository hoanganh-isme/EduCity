import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gradeQuiz, setQuizDecision, type SessionQuestion } from '../server/quizRules';
import { computeQuizOutcome } from '../src/services/quizOutcome';
import { defaultQuizTiming, getQuizSeconds, secondsUntilDeadline } from '../src/types/timedQuiz';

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
