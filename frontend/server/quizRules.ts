import type { Question, QuizAnswerDetail } from '../src/types/game.js';
import type { HintOffer, HintPolicy, QuizDecision } from '../src/types/timedQuiz.js';

export type SessionQuestion = Pick<Question, 'id' | 'prompt' | 'options' | 'correctIndex' | 'explanation' | 'hintLevel1' | 'hintLevel2' | 'blocks'>;

export class RequestError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function documentId(value: unknown): string {
  if (typeof value !== 'string' || !/^[\w-]{1,128}$/.test(value) || /^__.*__$/.test(value)) {
    throw new RequestError(400, 'ID không hợp lệ.');
  }
  return value;
}

export function readQuestion(id: string, value: Partial<Question>): SessionQuestion | null {
  if (value.active === false || value.status === 'needsReview' || value.status === 'inactive' ||
    typeof value.prompt !== 'string' || !value.prompt.trim() || value.prompt.length > 6000 ||
    !Array.isArray(value.options) || ![3, 4].includes(value.options.length) ||
    value.options.some((option) => typeof option !== 'string' || !option.trim() || option.length > 3000) ||
    !Number.isInteger(value.correctIndex) || value.correctIndex! < 0 || value.correctIndex! >= value.options.length) {
    return null;
  }
  const hintLevel1 = value.sourceSha256 ? sourceHint(value.hintLevel1) : validHint(value.hintLevel1, value.options);
  const hintLevel2 = value.sourceSha256 ? sourceHint(value.hintLevel2) : validHint(value.hintLevel2, value.options);
  return {
    id, prompt: value.prompt, options: value.options, correctIndex: value.correctIndex!,
    ...(Array.isArray(value.blocks) ? { blocks: value.blocks } : {}),
    ...(typeof value.explanation === 'string' && value.explanation.length <= 6000
      ? { explanation: value.explanation } : {}),
    ...(hintLevel1 ? { hintLevel1 } : {}),
    ...(hintLevel2 ? { hintLevel2 } : {}),
  };
}

function sourceHint(raw: unknown) {
  return typeof raw === 'string' && raw.length <= 600 ? raw.trim() : undefined;
}

export function validHint(raw: unknown, options: string[]) {
  if (typeof raw !== 'string' || !raw.trim() || raw.length > 600 ||
    /đáp án\s+(?:đúng\s+)?là|chọn\s+(?:đáp án\s+)?[abcd][.!]?$/iu.test(raw.trim()) ||
    options.some((option) => option.trim().toLowerCase() === raw.trim().toLowerCase())) return undefined;
  return raw.trim();
}

export function nextUnanswered(decisions: (QuizDecision | null)[]) {
  const index = decisions.indexOf(null);
  return index < 0 ? decisions.length : index;
}

export function currentWrongIndex(decisions: (QuizDecision | null)[]) {
  const index = nextUnanswered(decisions) - 1;
  const last = decisions[index];
  return last?.status === 'answered' && !last.advancedAt &&
    !(last.finalAnswerCorrect ?? last.firstAnswerCorrect) ? index : -1;
}

export function quizResumeIndex(decisions: (QuizDecision | null)[]) {
  const wrong = currentWrongIndex(decisions);
  return wrong >= 0 ? wrong : nextUnanswered(decisions);
}

export function getHintOffer(question: SessionQuestion, decision: QuizDecision | null, decisions: (QuizDecision | null)[], policy: HintPolicy): HintOffer {
  const paidRemaining = Math.max(0, policy.maxPaidQuestions - decisions.filter((entry) => entry?.paidHintUsed).length);
  const eligible = decision?.status === 'answered' && !(decision.finalAnswerCorrect ?? decision.firstAnswerCorrect)
    && !decision.advancedAt && !decision.retryAvailable;
  const free = Boolean(eligible && policy.freePerQuestion && question.hintLevel1 && !decision.freeHintUsed && !decision.paidHintUsed);
  return {
    free, paid: Boolean(eligible && !free && question.hintLevel2 && !decision.paidHintUsed && paidRemaining),
    paidCost: policy.paidCost, paidRemaining,
  };
}

export function grantHint(question: SessionQuestion, decision: QuizDecision, decisions: (QuizDecision | null)[], policy: HintPolicy, level: 1 | 2, now: number) {
  if (level === 1 ? decision.freeHintUsed : decision.paidHintUsed) return { decision, cost: 0 };
  const offer = getHintOffer(question, decision, decisions, policy);
  if (level === 1 ? !offer.free : !offer.paid) throw new RequestError(409, 'Gợi ý này hiện chưa khả dụng.');
  const cost = level === 2 ? policy.paidCost : 0;
  return {
    decision: { ...decision, ...(level === 1 ? { freeHintUsed: true } : { paidHintUsed: true }),
      hint: (level === 1 ? question.hintLevel1 : question.hintLevel2)!, retryAvailable: true,
      hintCost: (decision.hintCost ?? 0) + cost, lastInteractionAt: now },
    cost,
  };
}

export function setQuizDecision(
  questions: SessionQuestion[],
  decisions: (QuizDecision | null)[],
  questionId: string,
  choice: unknown,
  timing?: { now: number; startedAt: number; round?: unknown },
): (QuizDecision | null)[] {
  const index = questions.findIndex((question) => question.id === questionId);
  if (index < 0) throw new RequestError(400, 'Câu hỏi không thuộc lượt làm này.');
  if (choice !== null && (typeof choice !== 'number' || !Number.isInteger(choice) ||
    choice < 0 || choice >= questions[index].options.length)) {
    throw new RequestError(400, 'Lựa chọn không hợp lệ.');
  }
  const earlier = decisions[index];
  const expected = nextUnanswered(decisions);
  const previous = decisions[index - 1];
  const openedAt = earlier?.firstOpenedAt ?? previous?.advancedAt ?? previous?.lastInteractionAt ?? timing?.startedAt;
  const timestamps = timing && openedAt !== undefined ? {
    firstOpenedAt: openedAt, lastInteractionAt: timing.now,
    timeSpentSeconds: Math.max(0, Math.floor((timing.now - openedAt) / 1000)),
  } : {};
  if (earlier && index === currentWrongIndex(decisions)) {
    if (choice === null) return decisions.map((decision, i) => i === index
      ? { ...earlier, ...timestamps, status: 'skipped', finalAnswerCorrect: false, retryAvailable: false } : decision);
    if (earlier.retryAvailable && timing?.round === (earlier.answerAttempts?.length ?? 1) + 1) {
      const selectedIndex = choice as number;
      const correct = selectedIndex === questions[index].correctIndex;
      return decisions.map((decision, i) => i === index ? {
        ...earlier, ...timestamps, finalSelectedIndex: selectedIndex, finalAnswerCorrect: correct, retryAvailable: false,
        answerAttempts: [...(earlier.answerAttempts ?? []), { selectedIndex, correct, at: timing.now }],
      } : decision);
    }
  }
  if (earlier) return decisions;
  if (index !== expected) throw new RequestError(409, 'Hãy tiếp tục từ câu hiện tại.');
  const decision: QuizDecision = choice === null
    ? { firstSelectedIndex: null, firstAnswerCorrect: null, status: 'skipped', ...timestamps }
    : { firstSelectedIndex: choice as number, firstAnswerCorrect: choice === questions[index].correctIndex,
      finalSelectedIndex: choice as number, finalAnswerCorrect: choice === questions[index].correctIndex, status: 'answered',
      ...(timing ? { answerAttempts: [{ selectedIndex: choice as number, correct: choice === questions[index].correctIndex, at: timing.now }] } : {}),
      ...timestamps };
  return decisions.map((item, i) => i === index ? decision : item);
}

export function gradeQuiz(questions: SessionQuestion[], decisions: (QuizDecision | null)[]): QuizAnswerDetail[] {
  return questions.map((question, index) => {
    const decision = decisions[index];
    const finalSelectedIndex = decision?.finalSelectedIndex ?? decision?.firstSelectedIndex ?? null;
    const finalAnswerCorrect = decision?.status === 'answered' && (decision.finalAnswerCorrect ?? decision.firstAnswerCorrect) === true;
    return {
      questionId: question.id, prompt: question.prompt, options: question.options,
      ...(question.blocks ? { blocks: question.blocks } : {}),
      correctIndex: question.correctIndex,
      ...(question.explanation ? { explanation: question.explanation } : {}),
      selectedIndex: decision?.status === 'answered' ? finalSelectedIndex : null,
      firstSelectedIndex: decision?.firstSelectedIndex ?? null,
      firstAnswerCorrect: decision?.firstAnswerCorrect ?? null,
      finalSelectedIndex: decision?.status === 'answered' ? finalSelectedIndex : null,
      finalAnswerCorrect,
      answerAttempts: decision?.answerAttempts ?? [],
      freeHintUsed: decision?.freeHintUsed === true, paidHintUsed: decision?.paidHintUsed === true,
      hintCost: decision?.hintCost ?? 0,
      ...(decision?.timeSpentSeconds !== undefined ? { timeSpentSeconds: decision.timeSpentSeconds } : {}),
      status: decision?.status ?? 'unanswered',
      isCorrect: finalAnswerCorrect,
    };
  });
}
