import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Clock3, Lightbulb, Loader2, X, Zap } from 'lucide-react';
import type { IslandZoneMeta } from '../constants/gameConfig';
import { canDeferQuizQuestion, deferQuizQuestion, getHintOffer, gradeQuiz, grantHint, isQuizReviewPending,
  quizAnswerCount, quizResumeIndex, setQuizDecision, type SessionQuestion } from '../../server/quizRules';
import { timedQuizApi } from '../services/gameplayApi';
import { computeQuizOutcome } from '../services/quizOutcome';
import type { QuizOutcome } from '../types/game';
import type { EnergySettings } from '../types/energy';
import { defaultHintPolicy, getQuizSeconds, secondsUntilDeadline, type ActiveQuiz, type TimedQuiz } from '../types/timedQuiz';
import { playCelebrationSound, playCorrectSound, playWrongSound } from '../utils/soundEffects';
import { lessonSprite, Sprite } from '../game/sprites';
import { useDialogFocus } from '../game/useDialogFocus';
import { QuestionContent } from './QuestionContent';
import { RewardBurst } from '../game/RewardBurst';

interface QuizModalProps {
  zoneMeta: IslandZoneMeta;
  initialQuiz?: TimedQuiz | null;
  previewGreenIndex?: number;
  previewCoins?: number;
  energy: number;
  energySettings: EnergySettings;
  nextEnergyAt: number | null;
  cityClockOffset: number;
  onStarted: () => void;
  onHintPurchased: (cost: number) => void;
  visible: boolean;
  onClose: (keepRunning: boolean) => void;
  onFinished: (outcome: QuizOutcome, lessonId: string) => void;
}

const primary = 'edu25d-primary rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50';
const secondary = 'edu25d-secondary rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50';

function remainingFor(quiz: TimedQuiz | null) {
  return quiz?.status === 'started' ? secondsUntilDeadline(quiz.deadlineAt, quiz.serverNow) : 0;
}

function nextIndex(quiz: ActiveQuiz) {
  return quiz.resumeIndex ?? quizResumeIndex(quiz.decisions);
}

function renderTime(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60].map((value) => String(value).padStart(2, '0')).join(':');
}

export function QuizModal({ zoneMeta, initialQuiz = null, previewGreenIndex, previewCoins = 0, energy, energySettings, nextEnergyAt,
  cityClockOffset, onStarted, onHintPurchased, visible, onClose, onFinished }: QuizModalProps) {
  const [quiz, setQuiz] = useState<TimedQuiz | null>(initialQuiz);
  const [index, setIndex] = useState(initialQuiz?.status === 'started' ? nextIndex(initialQuiz) : 0);
  const [selected, setSelected] = useState<number | null>(null);
  const [remaining, setRemaining] = useState(remainingFor(initialQuiz));
  const [energySeconds, setEnergySeconds] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [exams, setExams] = useState<{ id: string; title: string }[]>([]);
  const [examId, setExamId] = useState('');
  const busy = useRef(false);
  const requestId = useRef<string | null>(null);
  const previewQuestions = useRef<SessionQuestion[]>([]);
  const previewAnchor = useRef(0);
  const previewHintPolicy = useRef(defaultHintPolicy);
  const timeoutRequested = useRef<string | null>(null);
  const mounted = useRef(true);
  const isPreview = previewGreenIndex !== undefined;
  const { capacity, costPerQuestion, recoveryAmount, recoveryMinutes } = energySettings;
  const nextRecoveryAmount = Math.min(recoveryAmount, capacity - energy);
  const beforeStart = quiz === null;
  const focus = useDialogFocus(visible, () => {
    if (!pending || quiz) onClose(!isPreview && quiz?.status === 'started');
  });

  useEffect(() => {
    if (!beforeStart || isPreview) return;
    let active = true;
    timedQuizApi.exams(zoneMeta.id).then((items) => {
      if (active) setExams(items);
    }).catch((err) => {
      if (active) setError(err instanceof Error ? err.message : 'Không tải được danh sách đề.');
    });
    return () => { active = false; };
  }, [beforeStart, isPreview, zoneMeta.id]);

  useEffect(() => {
    if (!visible || !beforeStart || nextEnergyAt === null) return;
    const update = () => setEnergySeconds(secondsUntilDeadline(nextEnergyAt, Date.now() + cityClockOffset));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [beforeStart, cityClockOffset, nextEnergyAt, visible]);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    if (quiz?.status !== 'started') return;
    const anchor = performance.now();
    const update = () => setRemaining(secondsUntilDeadline(quiz.deadlineAt, quiz.serverNow + performance.now() - anchor));
    update();
    const interval = window.setInterval(update, 250);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', update);
    };
  }, [quiz]);

  const run = useCallback(async (operation: () => Promise<TimedQuiz>, keepQuestion?: number) => {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError('');
    try {
      const result = await operation();
      if (result.status === 'completed' && (!isPreview || mounted.current)) {
        onFinished(result.outcome, result.lessonId);
        if (mounted.current && result.outcome.diceTurnsEarned > 0) playCelebrationSound();
      }
      if (!mounted.current) return;
      if (result.status === 'started') {
        if (result.serverNow < result.deadlineAt) timeoutRequested.current = null;
        setRemaining(remainingFor(result));
        setIndex(keepQuestion ?? nextIndex(result));
        if (keepQuestion === undefined) setSelected(null);
      }
      setQuiz(result);
    } catch (err) {
      if (mounted.current) setError(err instanceof Error ? err.message : 'Không thể lưu lượt làm.');
    } finally {
      busy.current = false;
      if (mounted.current) setPending(false);
    }
  }, [onFinished, isPreview]);

  function start() {
    requestId.current ??= crypto.randomUUID();
    const id = requestId.current;
    void run(async () => {
      if (!isPreview) {
        const started = await timedQuizApi.start(zoneMeta.id, id, examId || undefined);
        if (started.status === 'started') onStarted();
        return started;
      }
      const [{ questions, source, hintPolicy }, { timing }] = await Promise.all([
        timedQuizApi.previewQuestions(zoneMeta.id), timedQuizApi.settings(),
      ]);
      if (!questions.length) throw new Error('Chưa có câu hỏi phù hợp trong bài này.');
      previewQuestions.current = questions;
      previewHintPolicy.current = hintPolicy;
      previewAnchor.current = performance.now();
      const startedAt = Date.now();
      return {
        status: 'started', attemptId: id, title: zoneMeta.title, lessonId: zoneMeta.id,
        startedAt, serverNow: startedAt, deadlineAt: startedAt + getQuizSeconds(timing, zoneMeta.id) * 1000,
        questions: questions.map(({ id: questionId, prompt, options, blocks }) => ({ id: questionId, prompt, options, blocks })),
        decisions: questions.map(() => null), questionSource: source,
      };
    });
  }

  const submit = useCallback((timedOut: boolean) => {
    if (quiz?.status !== 'started') return;
    void run(async () => {
      if (previewGreenIndex === undefined) return timedQuizApi.submit(quiz.attemptId, timedOut);
      const now = quiz.startedAt + performance.now() - previewAnchor.current;
      const completedAt = Math.min(now, quiz.deadlineAt);
      const answers = gradeQuiz(previewQuestions.current, quiz.decisions);
      return {
        status: 'completed', attemptId: quiz.attemptId, lessonId: quiz.lessonId, title: quiz.title,
        completedAt, durationSeconds: Math.floor((completedAt - quiz.startedAt) / 1000),
        completionReason: now >= quiz.deadlineAt ? 'timeout' : 'submitted',
        answers, outcome: computeQuizOutcome(answers.filter((item) => item.isCorrect).length, answers.length, previewGreenIndex,
          answers.filter((item) => item.firstAnswerCorrect).length, quizResumeIndex(quiz.decisions) === quiz.questions.length),
      };
    });
  }, [quiz, run, previewGreenIndex]);

  useEffect(() => {
    if (quiz?.status !== 'started' || remaining > 0 || pending || timeoutRequested.current === quiz.attemptId) return;
    timeoutRequested.current = quiz.attemptId;
    submit(true);
  }, [quiz, remaining, pending, submit]);

  const question = quiz?.status === 'started' ? quiz.questions[index] : undefined;
  const decision = quiz?.status === 'started' ? quiz.decisions[index] : undefined;
  const hintOffer = quiz?.status === 'started' ? quiz.hintOffers?.[index] : undefined;
  const reviewing = decision?.deferredAt !== undefined;
  const canAnswer = !decision || decision.retryAvailable || isQuizReviewPending(decision);
  const canDefer = canDeferQuizQuestion(decision);
  const correctNow = decision?.finalAnswerCorrect ?? decision?.firstAnswerCorrect;
  const canAdvance = Boolean(decision && !canAnswer && (correctNow || decision.reviewedAt !== undefined));
  const deferredCount = quiz?.status === 'started' ? quiz.decisions.filter(isQuizReviewPending).length : 0;
  const answeredCount = quiz?.status === 'started' ? quiz.decisions.filter(Boolean).length - deferredCount : 0;
  const upcomingIndex = quiz?.status === 'started' ? nextIndex(quiz) : 0;

  const previewNow = (started: ActiveQuiz) => started.startedAt + performance.now() - previewAnchor.current;

  function asPreview(started: ActiveQuiz, decisions: ActiveQuiz['decisions'], now: number): ActiveQuiz {
    return {
      ...started, decisions, serverNow: now, resumeIndex: quizResumeIndex(decisions),
      hintOffers: decisions.map((entry) => getHintOffer(entry, decisions, previewHintPolicy.current)),
    };
  }

  function decide(choice: number) {
    if (!question || quiz?.status !== 'started' || remaining <= 0) return;
    const round = quizAnswerCount(decision) + 1;
    void run(async () => {
      const now = previewNow(quiz);
      const result = isPreview
        ? asPreview(quiz, setQuizDecision(previewQuestions.current, quiz.decisions, question.id, choice,
          { now, startedAt: quiz.startedAt, round }), now)
        : await timedQuizApi.decide(quiz.attemptId, question.id, choice, round);
      if (result.status === 'started') {
        const current = result.decisions[index];
        setSelected(null);
        if (current?.finalAnswerCorrect ?? current?.firstAnswerCorrect) playCorrectSound();
        else playWrongSound();
      }
      return result;
    }, index);
  }

  function defer() {
    if (!question || quiz?.status !== 'started' || !canDefer || remaining <= 0) return;
    void run(() => {
      if (!isPreview) return timedQuizApi.defer(quiz.attemptId, question.id);
      const now = previewNow(quiz);
      return Promise.resolve(asPreview(quiz, deferQuizQuestion(previewQuestions.current, quiz.decisions, question.id, now), now));
    });
  }

  function advance() {
    if (!question || quiz?.status !== 'started' || !decision) return;
    void run(() => {
      if (!isPreview) return timedQuizApi.advance(quiz.attemptId, question.id);
      const now = previewNow(quiz);
      return Promise.resolve(asPreview(quiz, quiz.decisions.map((entry, i) =>
        i === index ? { ...decision, advancedAt: now, retryAvailable: false } : entry), now));
    });
  }

  function useHint(level: 1 | 2) {
    if (!question || quiz?.status !== 'started' || !decision || !hintOffer || remaining <= 0) return;
    setSelected(null);
    void run(async () => {
      if (!isPreview) {
        const result = await timedQuizApi.hint(quiz.attemptId, question.id, level);
        if (result.status === 'started' && result.decisions[index]?.paidHintUsed && !decision.paidHintUsed) {
          onHintPurchased(hintOffer.paidCost);
        }
        return result;
      }
      const current = previewQuestions.current[index];
      const now = previewNow(quiz);
      const granted = grantHint(current, decision, quiz.decisions, previewHintPolicy.current, level, now);
      if (granted.cost > previewCoins) throw new Error('Không đủ xu mua gợi ý.');
      if (granted.cost > 0) onHintPurchased(granted.cost);
      return asPreview(quiz, quiz.decisions.map((entry, i) => i === index ? granted.decision : entry), now);
    }, index);
  }

  if (!visible) return null;

  return (
    <div className="edu25d-modal-backdrop">
      <section {...focus} role="dialog" aria-modal="true" aria-labelledby="quiz-title" className="edu25d-dialog edu25d-quiz">
        <header className="edu25d-quiz-header mb-4 flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <div className="text-xs font-bold text-violet-700">{isPreview ? 'Làm thử Giáo viên' : zoneMeta.badge}</div>
            <h2 id="quiz-title" className="text-lg font-extrabold text-slate-900">{quiz?.title ?? zoneMeta.title}</h2>
          </div>
          <div className="flex items-center gap-2">
            {quiz?.status === 'started' && (
              <span role="timer" aria-label="Thời gian còn lại" className={`edu25d-quiz-timer inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-mono text-sm font-bold ${remaining <= 60 ? 'bg-rose-100 text-rose-800' : 'bg-sky-100 text-sky-800'}`}>
                <Clock3 className="h-4 w-4" /> {renderTime(remaining)}
              </span>
            )}
            <button type="button" aria-label="Đóng bài làm" disabled={pending && !quiz}
              onClick={() => onClose(!isPreview && quiz?.status === 'started')} className="rounded-lg p-1.5 hover:bg-slate-100 disabled:opacity-50">
              <X className="h-5 w-5" />
            </button>
          </div>
        </header>
        {quiz?.status === 'started' && <div className="edu25d-quiz-progress">
          <span><BookOpen size={16} /> Tiến độ</span>
          <progress aria-label="Tiến độ bài làm" max={quiz.questions.length} value={answeredCount} />
          <b>{answeredCount}/{quiz.questions.length}</b>
        </div>}
        {quiz?.status === 'started' && quiz.questionSource === 'builtin' && <p className="mb-3 text-xs font-semibold text-violet-700">Bộ câu hỏi luyện tập của MATHZONE</p>}
        {error && <p role="alert" className="mb-3 rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-800">{error}</p>}
        {quiz?.status === 'started' && remaining <= 60 && (
          <p role="status" className="mb-3 text-sm font-semibold text-rose-700">
            {remaining > 0 ? 'Còn tối đa 1 phút. Bài sẽ tự nộp khi hết giờ.' : 'Đã hết giờ. Bài làm đang được chốt.'}
          </p>
        )}
        {!quiz ? (
          <div className="space-y-3">
            <div className="edu25d-quiz-intro">
              <Sprite asset={lessonSprite[zoneMeta.artType]} /><p>{zoneMeta.subtitle || zoneMeta.title}</p>
            </div>
            <p className="text-sm text-slate-600">Đồng hồ bắt đầu khi bạn vào bài và tiếp tục chạy nếu bạn đóng cửa sổ.</p>
            {!isPreview && <div className="rounded-xl bg-violet-50 p-3 text-sm text-violet-950">
              <p className="flex items-center gap-1.5 font-bold"><Zap size={16} aria-hidden="true" /> Năng lượng {energy}/{capacity}</p>
              <p className="mt-1">Mỗi câu dùng {costPerQuestion} năng lượng, tối đa {capacity} mỗi bài. Hồi {recoveryAmount} năng lượng mỗi {recoveryMinutes} phút.</p>
              {energy === 0 && <p className="mt-1 font-semibold">Hết năng lượng. Em hãy nghỉ mắt một chút nhé!</p>}
              {nextEnergyAt !== null && energySeconds !== null &&
                <p className="mt-1 font-semibold">{energySeconds > 0 ? `Hồi ${nextRecoveryAmount} năng lượng sau ${renderTime(energySeconds)}` : 'Đang cập nhật năng lượng…'}</p>}
            </div>}
            {exams.length > 0 && (
              <label className="block text-sm font-semibold">Bộ câu hỏi
                <select className="ml-2 rounded-lg border p-2" value={examId} onChange={(event) => setExamId(event.target.value)} disabled={pending}>
                  <option value="">Câu hỏi theo khu vực</option>
                  {exams.map((exam) => <option key={exam.id} value={exam.id}>{exam.title}</option>)}
                </select>
              </label>
            )}
            <button type="button" onClick={start} disabled={pending || (!isPreview && energy === 0)} className={primary}>{pending ? 'Đang mở bài…' : 'Bắt đầu hoặc tiếp tục'}</button>
          </div>
        ) : quiz.status === 'completed' ? (
          <div className="space-y-3">
            <h3 className="text-xl font-extrabold text-slate-900">{quiz.completionReason === 'timeout' ? 'Nộp tự động khi hết giờ' : 'Đã nộp bài'} · {quiz.outcome.correctCount}/{quiz.outcome.totalQuestions} câu đúng</h3>
            {quiz.outcome.coinsEarned > 0 && <RewardBurst key={quiz.attemptId} asset="coin" label={`+${quiz.outcome.coinsEarned} xu`} />}
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                ['Xu nhận được', `+${quiz.outcome.coinsEarned}`, 'bg-amber-50 text-amber-900'],
                ['Lượt xúc xắc', `+${quiz.outcome.diceTurnsEarned}`, 'bg-indigo-50 text-indigo-900'],
                ['Điểm Xanh', `${quiz.outcome.greenDelta > 0 ? '+' : ''}${quiz.outcome.greenDelta}`, 'bg-emerald-50 text-emerald-900'],
                ['Điểm học tập', `+${quiz.outcome.scoreEarned}`, 'bg-violet-50 text-violet-900'],
              ].map(([label, value, color]) => (
                <div key={label} className={`rounded-xl px-3 py-2 ${color}`}>
                  <dt className="text-xs font-medium">{label}</dt>
                  <dd className="text-lg font-extrabold">{value}</dd>
                </div>
              ))}
            </dl>
            {quiz.outcome.environmentPenaltyCoins > 0 && <p className="text-sm text-rose-700">Phí môi trường: −{quiz.outcome.environmentPenaltyCoins} xu.</p>}
            {quiz.answers.map((item, i) => (
              <details key={item.questionId} className="rounded-xl border border-slate-200 p-3 text-sm">
                <summary className="cursor-pointer font-bold">Câu {i + 1} · {item.status === 'skipped' ? 'Đã bỏ qua' : item.status === 'unanswered' ? 'Chưa trả lời' : item.isCorrect ? 'Đúng' : 'Sai'}</summary>
                <div className="mt-2"><QuestionContent prompt={item.prompt} blocks={item.blocks} /></div>
                {item.firstSelectedIndex != null && <p>Lần đầu: {item.options[item.firstSelectedIndex]}</p>}
                {item.finalSelectedIndex != null && item.finalSelectedIndex !== item.firstSelectedIndex &&
                  <p>Lựa chọn cuối: {item.options[item.finalSelectedIndex]}</p>}
                {(item.freeHintUsed || item.paidHintUsed) && <p>Đã dùng gợi ý{item.paidHintUsed ? ' · ' + item.hintCost + ' xu' : ''}</p>}
                <p>Đáp án: {item.options[item.correctIndex]}</p>
                {item.explanation && <p className="mt-1 text-slate-600">{item.explanation}</p>}
              </details>
            ))}
            <button type="button" className={primary} onClick={() => onClose(false)}>Về bản đồ thành phố</button>
          </div>
        ) : remaining === 0 || !question ? (
          <div className="space-y-3">
            {remaining > 0 && <p className="text-sm text-slate-700">Bạn đã đến cuối bài. Kiểm tra và nộp kết quả.</p>}
            <button type="button" onClick={() => submit(remaining === 0)} disabled={pending} className={primary}>
              {pending ? 'Đang lưu kết quả…' : remaining === 0 ? 'Thử nộp lại' : 'Nộp bài'}
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-500">
              <p>{reviewing ? 'Làm lại cuối bài · ' : ''}Câu {index + 1} / {quiz.questions.length}</p>
              {!reviewing && deferredCount > 0 && <p>{deferredCount} câu chờ làm lại</p>}
            </div>
            <div className="edu25d-question-prompt font-extrabold text-slate-900"><QuestionContent prompt={question.prompt} blocks={question.blocks} /></div>
            {question.options.map((option, i) => (
              <button key={i} type="button" aria-pressed={(canAnswer ? selected : decision?.finalSelectedIndex ?? decision?.firstSelectedIndex) === i}
                onClick={() => setSelected(i)} disabled={!canAnswer || pending}
                className={`edu25d-answer block w-full rounded-xl border p-3 text-left text-sm font-semibold ${(canAnswer ? selected : decision?.finalSelectedIndex ?? decision?.firstSelectedIndex) === i ? 'border-sky-600 bg-sky-50' : 'border-slate-200 hover:bg-slate-50'}`}>
                {String.fromCharCode(65 + i)}. {option}
              </button>
            ))}
            {decision && !(reviewing && canAnswer) && <p role="status" className={`edu25d-feedback ${correctNow ? 'is-correct' : 'is-wrong'} text-sm font-semibold`}>
              {correctNow ? 'Đúng rồi!' : canAnswer ? 'Chưa đúng. Em hãy đọc gợi ý rồi thử lại.'
                : canDefer ? 'Chưa đúng. Em có thể lưu câu này để làm lại cuối bài.' : 'Câu này vẫn chưa đúng.'}
            </p>}
            {decision?.hint && <p role="status" className="edu25d-hint rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-950">
              <Lightbulb size={18} aria-hidden="true" /> <span className="whitespace-pre-wrap">Gợi ý: {decision.hint}</span></p>}
            {hintOffer && (hintOffer.free || hintOffer.paid) && (
              <div className="flex flex-wrap gap-2">
                {hintOffer.free && <button type="button" className={secondary} disabled={pending} onClick={() => useHint(1)}>Gợi ý miễn phí</button>}
                {hintOffer.paid && <button type="button" className={secondary} disabled={pending} onClick={() => useHint(2)}>
                  Mua gợi ý · {hintOffer.paidCost} xu ({hintOffer.paidRemaining} câu còn lại)
                </button>}
              </div>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              {canDefer && <button type="button" className={secondary} onClick={defer} disabled={pending}>Làm lại sau</button>}
              {canAdvance && <button type="button" className={primary} disabled={pending} onClick={advance}>
                {upcomingIndex >= quiz.questions.length ? 'Tiếp tục đến nộp bài'
                  : isQuizReviewPending(quiz.decisions[upcomingIndex]) ? 'Làm lại câu đã lưu' : 'Câu tiếp theo'}
              </button>}
              {canAnswer && <button type="button" className={primary} disabled={selected === null || pending}
                onClick={() => { if (selected !== null) decide(selected); }}>
                {pending ? <Loader2 aria-label="Đang lưu" className="h-5 w-5 animate-spin" /> : decision ? 'Trả lời lại' : 'Xác nhận đáp án'}
              </button>}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
