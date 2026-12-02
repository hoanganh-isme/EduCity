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
  return last?.status === 'answered' && last.advancedAt === undefined && last.deferredAt === undefined &&
    !(last.finalAnswerCorrect ?? last.firstAnswerCorrect) ? index : -1;
}

export function quizResumeIndex(decisions: (QuizDecision | null)[]) {
  const wrong = currentWrongIndex(decisions);
  if (wrong >= 0) return wrong;
  const unanswered = nextUnanswered(decisions);
  if (unanswered < decisions.length) return unanswered;
  const review = decisions.findIndex(isQuizReviewPending);
  return review < 0 ? decisions.length : review;
}

export function isQuizReviewPending(decision?: QuizDecision | null) {
  return decision?.deferredAt !== undefined && decision.reviewedAt === undefined;
}

export function quizAnswerCount(decision?: QuizDecision | null) {
  return decision?.answerAttempts?.length ?? (decision?.firstSelectedIndex != null ? 1 : 0);
}

export function canDeferQuizQuestion(decision?: QuizDecision | null) {
  return Boolean(decision?.status === 'answered' && !(decision.finalAnswerCorrect ?? decision.firstAnswerCorrect)
    && quizAnswerCount(decision) >= 2 && !decision.retryAvailable && decision.deferredAt === undefined && decision.advancedAt === undefined);
}

const freeHintText = (question: SessionQuestion) => question.hintLevel1 ||
  'Đọc lại đề, tìm dữ kiện quan trọng rồi thử loại một phương án không phù hợp.';

function paidHintText(question: SessionQuestion, decision: QuizDecision) {
  if (question.hintLevel2) return question.hintLevel2;
  const tried = new Set([decision.firstSelectedIndex, decision.finalSelectedIndex, ...(decision.answerAttempts ?? []).map(({ selectedIndex }) => selectedIndex)]);
  const eliminated = question.options.findIndex((_, index) => index !== question.correctIndex && !tried.has(index));
  return eliminated >= 0 ? `Em có thể loại phương án ${String.fromCharCode(65 + eliminated)}. Hãy kiểm tra các phương án còn lại với đề bài.`
    : 'Các phương án em vừa thử đều chưa phù hợp. Đối chiếu các phương án chưa thử với dữ kiện trong đề.';
}

export function getHintOffer(decision: QuizDecision | null, decisions: (QuizDecision | null)[], policy: HintPolicy): HintOffer {
  const paidRemaining = Math.max(0, policy.maxPaidQuestions - decisions.filter((entry) => entry?.paidHintUsed).length);
  const eligible = decision?.status === 'answered' && !(decision.finalAnswerCorrect ?? decision.firstAnswerCorrect)
    && decision.advancedAt === undefined && decision.deferredAt === undefined && !decision.retryAvailable;
  const free = Boolean(eligible && quizAnswerCount(decision) === 1 && !decision.freeHintUsed && !decision.paidHintUsed);
  return {
    free, paid: Boolean(eligible && quizAnswerCount(decision) >= 2 && !decision.paidHintUsed && paidRemaining),
    paidCost: policy.paidCost, paidRemaining,
  };
}

export function grantHint(question: SessionQuestion, decision: QuizDecision, decisions: (QuizDecision | null)[], policy: HintPolicy, level: 1 | 2, now: number) {
  if (level === 1 ? decision.freeHintUsed : decision.paidHintUsed) return { decision, cost: 0 };
  const offer = getHintOffer(decision, decisions, policy);
  if (level === 1 ? !offer.free : !offer.paid) throw new RequestError(409, 'Gợi ý này hiện chưa khả dụng.');
  const cost = level === 2 ? policy.paidCost : 0;
  return {
    decision: { ...decision, ...(level === 1 ? { freeHintUsed: true } : { paidHintUsed: true }),
      hint: level === 1 ? freeHintText(question) : paidHintText(question, decision), retryAvailable: true,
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
  if (typeof choice !== 'number' || !Number.isInteger(choice) || choice < 0 || choice >= questions[index].options.length) {
    throw new RequestError(400, 'Lựa chọn không hợp lệ.');
  }
  const earlier = decisions[index];
  const expected = quizResumeIndex(decisions);
  const round = quizAnswerCount(earlier) + 1;
  if (earlier && (index !== expected || typeof timing?.round === 'number' && timing.round < round)) return decisions;
  if (index !== expected) throw new RequestError(409, 'Hãy tiếp tục từ câu hiện tại.');
  if ((earlier || timing?.round !== undefined) && timing?.round !== round) throw new RequestError(409, 'Lượt trả lời đã thay đổi.');
  const reviewing = isQuizReviewPending(earlier);
  if (earlier && !earlier.retryAvailable && !reviewing) throw new RequestError(409, 'Hãy chọn gợi ý hoặc làm lại câu này cuối bài.');
  const previous = decisions[index - 1];
  const openedAt = earlier?.firstOpenedAt ?? previous?.advancedAt ?? previous?.lastInteractionAt ?? timing?.startedAt;
  const timestamps = timing && openedAt !== undefined ? {
    firstOpenedAt: openedAt, lastInteractionAt: timing.now,
    ...(!reviewing ? { timeSpentSeconds: Math.max(0, Math.floor((timing.now - openedAt) / 1000)) } : {}),
  } : {};
  const correct = choice === questions[index].correctIndex;
  const now = timing?.now ?? 0;
  const priorAttempts = earlier?.answerAttempts ?? (earlier?.firstSelectedIndex != null
    ? [{ selectedIndex: earlier.firstSelectedIndex, correct: earlier.firstAnswerCorrect === true, at: earlier.lastInteractionAt ?? now }] : []);
  const decision: QuizDecision = {
    ...(earlier ?? { firstSelectedIndex: choice, firstAnswerCorrect: correct, status: 'answered' }),
    ...timestamps, finalSelectedIndex: choice, finalAnswerCorrect: correct, retryAvailable: !earlier && !correct,
    answerAttempts: [...priorAttempts, { selectedIndex: choice, correct, at: now }],
    ...(reviewing ? { reviewedAt: now } : {}),
    ...(!earlier && !correct ? { hint: freeHintText(questions[index]), freeHintUsed: true } : {}),
  };
  return decisions.map((item, i) => i === index ? decision : item);
}

export function deferQuizQuestion(questions: SessionQuestion[], decisions: (QuizDecision | null)[], questionId: string, now: number) {
  const index = questions.findIndex(({ id }) => id === questionId);
  const decision = decisions[index];
  if (decision?.deferredAt !== undefined) return decisions;
  if (!decision || index !== currentWrongIndex(decisions) || !canDeferQuizQuestion(decision)) {
    throw new RequestError(409, 'Chỉ có thể làm lại cuối bài sau khi trả lời sai hai lần.');
  }
  return decisions.map((entry, i) => i === index ? { ...decision, deferredAt: now, advancedAt: now } : entry);
}

export function gradeQuiz(questions: SessionQuestion[], decisions: (QuizDecision | null)[]): QuizAnswerDetail[] {
  return questions.map((question, index) => {
    const decision = decisions[index];
    const status = isQuizReviewPending(decision) ? 'unanswered' : decision?.status ?? 'unanswered';
    const finalSelectedIndex = decision?.finalSelectedIndex ?? decision?.firstSelectedIndex ?? null;
    const finalAnswerCorrect = status === 'answered' && (decision?.finalAnswerCorrect ?? decision?.firstAnswerCorrect) === true;
    return {
      questionId: question.id, prompt: question.prompt, options: question.options,
      ...(question.blocks ? { blocks: question.blocks } : {}),
      correctIndex: question.correctIndex,
      ...(question.explanation ? { explanation: question.explanation } : {}),
      selectedIndex: status === 'answered' ? finalSelectedIndex : null,
      firstSelectedIndex: decision?.firstSelectedIndex ?? null,
      firstAnswerCorrect: decision?.firstAnswerCorrect ?? null,
      finalSelectedIndex: status === 'answered' ? finalSelectedIndex : null,
      finalAnswerCorrect,
      answerAttempts: decision?.answerAttempts ?? [],
      freeHintUsed: decision?.freeHintUsed === true, paidHintUsed: decision?.paidHintUsed === true,
      hintCost: decision?.hintCost ?? 0,
      ...(decision?.timeSpentSeconds !== undefined ? { timeSpentSeconds: decision.timeSpentSeconds } : {}),
      status,
      isCorrect: finalAnswerCorrect,
    };
  });
}
