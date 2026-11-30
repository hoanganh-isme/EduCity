import type { Question, QuizAnswerDetail } from '../src/types/game';
import type { QuizDecision } from '../src/types/timedQuiz';

export type SessionQuestion = Pick<Question, 'id' | 'prompt' | 'options' | 'correctIndex' | 'explanation'>;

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
  if (typeof value.prompt !== 'string' || !value.prompt.trim() || value.prompt.length > 6000 ||
    !Array.isArray(value.options) || value.options.length !== 4 ||
    value.options.some((option) => typeof option !== 'string' || !option.trim() || option.length > 3000) ||
    !Number.isInteger(value.correctIndex) || value.correctIndex! < 0 || value.correctIndex! >= value.options.length) {
    return null;
  }
  return {
    id, prompt: value.prompt, options: value.options, correctIndex: value.correctIndex!,
    ...(typeof value.explanation === 'string' && value.explanation.length <= 6000
      ? { explanation: value.explanation } : {}),
  };
}

export function setQuizDecision(
  questions: SessionQuestion[],
  decisions: (QuizDecision | null)[],
  questionId: string,
  choice: unknown,
): (QuizDecision | null)[] {
  const index = questions.findIndex((question) => question.id === questionId);
  if (index < 0) throw new RequestError(400, 'Câu hỏi không thuộc lượt làm này.');
  if (choice !== null && (typeof choice !== 'number' || !Number.isInteger(choice) ||
    choice < 0 || choice >= questions[index].options.length)) {
    throw new RequestError(400, 'Lựa chọn không hợp lệ.');
  }
  const earlier = decisions[index];
  const nextIndex = decisions.indexOf(null);
  const expected = nextIndex === -1 ? decisions.length : nextIndex;
  if (earlier && choice === null && earlier.firstAnswerCorrect === false &&
    earlier.status === 'answered' && index === expected - 1) {
    return decisions.map((decision, i) => i === index ? { ...earlier, status: 'skipped' } : decision);
  }
  if (earlier) return decisions;
  if (index !== expected) throw new RequestError(409, 'Hãy tiếp tục từ câu hiện tại.');
  const decision: QuizDecision = choice === null
    ? { firstSelectedIndex: null, firstAnswerCorrect: null, status: 'skipped' }
    : { firstSelectedIndex: choice as number, firstAnswerCorrect: choice === questions[index].correctIndex, status: 'answered' };
  return decisions.map((item, i) => i === index ? decision : item);
}

export function gradeQuiz(questions: SessionQuestion[], decisions: (QuizDecision | null)[]): QuizAnswerDetail[] {
  return questions.map((question, index) => {
    const decision = decisions[index];
    return {
      questionId: question.id, prompt: question.prompt, options: question.options,
      correctIndex: question.correctIndex,
      ...(question.explanation ? { explanation: question.explanation } : {}),
      selectedIndex: decision?.status === 'answered' ? decision.firstSelectedIndex : null,
      firstSelectedIndex: decision?.firstSelectedIndex ?? null,
      firstAnswerCorrect: decision?.firstAnswerCorrect ?? null,
      status: decision?.status ?? 'unanswered',
      isCorrect: decision?.status === 'answered' && decision.firstAnswerCorrect === true,
    };
  });
}
