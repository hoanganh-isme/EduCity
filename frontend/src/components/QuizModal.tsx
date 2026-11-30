import { useCallback, useEffect, useRef, useState } from 'react';
import { Clock3, Loader2, X } from 'lucide-react';
import { GAME_RULES, type IslandZoneMeta } from '../constants/gameConfig';
import { gradeQuiz, setQuizDecision, type SessionQuestion } from '../../server/quizRules';
import { timedQuizApi } from '../services/gameplayApi';
import { fetchQuestionsByZone } from '../services/questionService';
import { computeQuizOutcome } from '../services/quizOutcome';
import type { QuizOutcome } from '../types/game';
import { getQuizSeconds, secondsUntilDeadline, type ActiveQuiz, type TimedQuiz } from '../types/timedQuiz';
import { playCelebrationSound, playCorrectSound, playWrongSound } from '../utils/soundEffects';

interface QuizModalProps {
  zoneMeta: IslandZoneMeta;
  initialQuiz?: TimedQuiz | null;
  previewGreenIndex?: number;
  visible: boolean;
  onClose: (keepRunning: boolean) => void;
  onFinished: (outcome: QuizOutcome, lessonId: string) => void;
}

const primary = 'rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50';
const secondary = 'rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50';

function remainingFor(quiz: TimedQuiz | null) {
  return quiz?.status === 'started' ? secondsUntilDeadline(quiz.deadlineAt, quiz.serverNow) : 0;
}

function nextIndex(quiz: ActiveQuiz) {
  const next = quiz.decisions.indexOf(null);
  return next < 0 ? quiz.questions.length : next;
}

function renderTime(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60].map((value) => String(value).padStart(2, '0')).join(':');
}

export function QuizModal({ zoneMeta, initialQuiz = null, previewGreenIndex, visible, onClose, onFinished }: QuizModalProps) {
  const [quiz, setQuiz] = useState<TimedQuiz | null>(initialQuiz);
  const [index, setIndex] = useState(initialQuiz?.status === 'started' ? nextIndex(initialQuiz) : 0);
  const [selected, setSelected] = useState<number | null>(null);
  const [remaining, setRemaining] = useState(remainingFor(initialQuiz));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [exams, setExams] = useState<{ id: string; title: string }[]>([]);
  const [examId, setExamId] = useState('');
  const busy = useRef(false);
  const requestId = useRef<string | null>(null);
  const previewQuestions = useRef<SessionQuestion[]>([]);
  const previewAnchor = useRef(0);
  const timeoutRequested = useRef<string | null>(null);
  const mounted = useRef(true);
  const isPreview = previewGreenIndex !== undefined;
  const beforeStart = quiz === null;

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
      if (!isPreview) return timedQuizApi.start(zoneMeta.id, id, examId || undefined);
      const [questions, { timing }] = await Promise.all([
        fetchQuestionsByZone(zoneMeta.zone, zoneMeta.topic, GAME_RULES.QUESTIONS_PER_SESSION, zoneMeta.id),
        timedQuizApi.settings(),
      ]);
      if (!questions.length) throw new Error('Chưa có câu hỏi phù hợp trong bài này.');
      previewQuestions.current = questions;
      previewAnchor.current = performance.now();
      const startedAt = Date.now();
      return {
        status: 'started', attemptId: id, title: zoneMeta.title, lessonId: zoneMeta.id,
        startedAt, serverNow: startedAt, deadlineAt: startedAt + getQuizSeconds(timing, zoneMeta.id) * 1000,
        questions: questions.map(({ id: questionId, prompt, options }) => ({ id: questionId, prompt, options })),
        decisions: questions.map(() => null),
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
        answers, outcome: computeQuizOutcome(answers.filter((item) => item.isCorrect).length, answers.length, previewGreenIndex),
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

  function decide(choice: number | null) {
    if (!question || quiz?.status !== 'started' || remaining <= 0) return;
    void run(async () => {
      const result = isPreview
        ? {
            ...quiz, serverNow: quiz.startedAt + performance.now() - previewAnchor.current,
            decisions: setQuizDecision(previewQuestions.current, quiz.decisions, question.id, choice),
          }
        : await timedQuizApi.decide(quiz.attemptId, question.id, choice);
      if (choice !== null && result.status === 'started') {
        if (result.decisions[index]?.firstAnswerCorrect) playCorrectSound();
        else playWrongSound();
      }
      return result;
    }, choice === null ? undefined : index);
  }

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs">
      <section role="dialog" aria-modal="true" aria-labelledby="quiz-title" className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl sm:p-6">
        <header className="mb-4 flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <div className="text-xs font-bold text-violet-700">{isPreview ? 'Làm thử Giáo viên' : zoneMeta.badge}</div>
            <h2 id="quiz-title" className="text-lg font-extrabold text-slate-900">{quiz?.title ?? zoneMeta.title}</h2>
          </div>
          <div className="flex items-center gap-2">
            {quiz?.status === 'started' && (
              <span role="timer" aria-label="Thời gian còn lại" className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-mono text-sm font-bold ${remaining <= 60 ? 'bg-rose-100 text-rose-800' : 'bg-sky-100 text-sky-800'}`}>
                <Clock3 className="h-4 w-4" /> {renderTime(remaining)}
              </span>
            )}
            <button type="button" aria-label="Đóng bài làm" disabled={pending && !quiz}
              onClick={() => onClose(!isPreview && quiz?.status === 'started')} className="rounded-lg p-1.5 hover:bg-slate-100 disabled:opacity-50">
              <X className="h-5 w-5" />
            </button>
          </div>
        </header>
        {error && <p role="alert" className="mb-3 rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-800">{error}</p>}
        {quiz?.status === 'started' && remaining <= 60 && (
          <p role="status" className="mb-3 text-sm font-semibold text-rose-700">
            {remaining > 0 ? 'Còn tối đa 1 phút. Bài sẽ tự nộp khi hết giờ.' : 'Đã hết giờ. Bài làm đang được chốt.'}
          </p>
        )}
        {!quiz ? (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">Đồng hồ bắt đầu khi bạn vào bài và tiếp tục chạy nếu bạn đóng cửa sổ.</p>
            {exams.length > 0 && (
              <label className="block text-sm font-semibold">Bộ câu hỏi
                <select className="ml-2 rounded-lg border p-2" value={examId} onChange={(event) => setExamId(event.target.value)} disabled={pending}>
                  <option value="">Câu hỏi theo khu vực</option>
                  {exams.map((exam) => <option key={exam.id} value={exam.id}>{exam.title}</option>)}
                </select>
              </label>
            )}
            <button type="button" onClick={start} disabled={pending} className={primary}>{pending ? 'Đang mở bài…' : 'Bắt đầu hoặc tiếp tục'}</button>
          </div>
        ) : quiz.status === 'completed' ? (
          <div className="space-y-3">
            <h3 className="text-xl font-extrabold text-slate-900">{quiz.completionReason === 'timeout' ? 'Nộp tự động khi hết giờ' : 'Đã nộp bài'} · {quiz.outcome.correctCount}/{quiz.outcome.totalQuestions} câu đúng</h3>
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                ['Xu nhận được', `+${quiz.outcome.coinsEarned}`, 'bg-amber-50 text-amber-900'],
                ['Lượt xúc xắc', `+${quiz.outcome.diceTurnsEarned}`, 'bg-indigo-50 text-indigo-900'],
                ['Môi trường xanh', `${quiz.outcome.greenDelta >= 0 ? '+' : ''}${quiz.outcome.greenDelta}%`, 'bg-emerald-50 text-emerald-900'],
                ['Điểm Đồ Sộ', `+${quiz.outcome.scoreEarned}`, 'bg-violet-50 text-violet-900'],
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
                <p className="mt-2">{item.prompt}</p>
                {item.firstSelectedIndex != null && <p>Bạn chọn: {item.options[item.firstSelectedIndex]}</p>}
                <p>Đáp án: {item.options[item.correctIndex]}</p>
                {item.explanation && <p className="mt-1 text-slate-600">{item.explanation}</p>}
              </details>
            ))}
            <button type="button" className={primary} onClick={() => onClose(false)}>Về bản đồ đảo</button>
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
            <p className="text-xs font-bold text-slate-500">Câu {index + 1} / {quiz.questions.length}</p>
            <p className="font-extrabold text-slate-900">{question.prompt}</p>
            {question.options.map((option, i) => (
              <button key={i} type="button" aria-pressed={(decision?.firstSelectedIndex ?? selected) === i}
                onClick={() => setSelected(i)} disabled={Boolean(decision) || pending}
                className={`block w-full rounded-xl border p-3 text-left text-sm font-semibold ${(decision?.firstSelectedIndex ?? selected) === i ? 'border-sky-600 bg-sky-50' : 'border-slate-200 hover:bg-slate-50'}`}>
                {String.fromCharCode(65 + i)}. {option}
              </button>
            ))}
            {decision && <p role="status" className="text-sm font-semibold">{decision.firstAnswerCorrect ? 'Đúng rồi!' : 'Chưa đúng. Bạn có thể bỏ qua câu này.'}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              {!decision?.firstAnswerCorrect && <button type="button" className={secondary} onClick={() => decide(null)} disabled={pending}>Bỏ qua</button>}
              {decision
                ? <button type="button" className={primary} disabled={pending} onClick={() => { setIndex(nextIndex(quiz)); setSelected(null); }}>
                    {index + 1 === quiz.questions.length ? 'Tiếp tục đến nộp bài' : 'Câu tiếp theo'}
                  </button>
                : <button type="button" className={primary} disabled={selected === null || pending} onClick={() => { if (selected !== null) decide(selected); }}>
                    {pending ? <Loader2 aria-label="Đang lưu" className="h-5 w-5 animate-spin" /> : 'Xác nhận đáp án'}
                  </button>}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
