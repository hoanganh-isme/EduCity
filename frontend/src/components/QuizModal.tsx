import React, { useEffect, useState } from 'react';
import { CheckCircle2, HelpCircle, Loader2, Sparkles, X, XCircle } from 'lucide-react';
import { GAME_RULES, IslandZoneMeta } from '../constants/gameConfig';
import { fetchQuestionsByZone } from '../services/questionService';
import { Question, QuizAnswerDetail, QuizOutcome } from '../types/game';
import {
  playCelebrationSound,
  playCorrectSound,
  playWrongSound,
} from '../utils/soundEffects';

interface QuizModalProps {
  zoneMeta: IslandZoneMeta;
  availableEnergy: number;
  isTeacherPreview?: boolean;
  onClose: () => void;
  onCompleteQuiz: (
    correctCount: number,
    totalQuestions: number,
    answers: QuizAnswerDetail[]
  ) => Promise<QuizOutcome>;
}

const CONFETTI_COLORS = ['#F59E0B', '#10B981', '#3B82F6', '#EC4899', '#8B5CF6'];

/**
 * Modal làm tối đa 10 câu hỏi theo khu vực với hiệu ứng âm thanh, pháo hoa & lưu chi tiết bài làm.
 */
export const QuizModal: React.FC<QuizModalProps> = React.memo(
  ({ zoneMeta, availableEnergy, isTeacherPreview, onClose, onCompleteQuiz }) => {
    const [questions, setQuestions] = useState<Question[]>([]);
    const [loading, setLoading] = useState(true);
    const [currentIdx, setCurrentIdx] = useState(0);
    const [selectedOption, setSelectedOption] = useState<number | null>(null);
    const [isRevealed, setIsRevealed] = useState(false);
    const [correctCount, setCorrectCount] = useState(0);
    const [answers, setAnswers] = useState<QuizAnswerDetail[]>([]);
    const [showCoinPop, setShowCoinPop] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [outcome, setOutcome] = useState<QuizOutcome | null>(null);

    useEffect(() => {
      let active = true;
      const maxForSession = Math.min(GAME_RULES.QUESTIONS_PER_SESSION, availableEnergy);

      const load = async () => {
        if (maxForSession <= 0) {
          setLoading(false);
          return;
        }
        setLoading(true);
        try {
          const data = await fetchQuestionsByZone(
            zoneMeta.zone,
            zoneMeta.topic,
            maxForSession,
            zoneMeta.id
          );
          if (active) setQuestions(data);
        } finally {
          if (active) setLoading(false);
        }
      };

      load();
      return () => {
        active = false;
      };
    }, [zoneMeta.zone, zoneMeta.topic, zoneMeta.id, availableEnergy]);

    const currentQuestion = questions[currentIdx];

    const handleConfirmAnswer = () => {
      if (selectedOption === null || !currentQuestion || isRevealed) return;
      const isCorrect = selectedOption === currentQuestion.correctIndex;

      if (isCorrect) {
        setCorrectCount((prev) => prev + 1);
        playCorrectSound();
        setShowCoinPop(true);
        setTimeout(() => setShowCoinPop(false), 1300);
      } else {
        playWrongSound();
      }

      setAnswers((prev) => [
        ...prev,
        {
          questionId: currentQuestion.id,
          prompt: currentQuestion.prompt,
          options: currentQuestion.options,
          selectedIndex: selectedOption,
          correctIndex: currentQuestion.correctIndex,
          isCorrect,
        },
      ]);
      setIsRevealed(true);
    };

    const handleNext = async () => {
      if (!currentQuestion) return;
      const isLast = currentIdx >= questions.length - 1;
      if (!isLast) {
        setCurrentIdx((prev) => prev + 1);
        setSelectedOption(null);
        setIsRevealed(false);
        return;
      }

      setSubmitting(true);
      try {
        const result = await onCompleteQuiz(correctCount, questions.length, answers);
        setOutcome(result);
        if (result.diceTurnsEarned > 0) {
          playCelebrationSound();
        }
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs">
        <div className="relative w-full max-w-2xl overflow-hidden rounded-3xl bg-white p-6 shadow-2xl animate-pop-in">
          {/* Hiệu ứng pháo hoa giấy khi đạt phần thưởng xúc xắc */}
          {outcome && outcome.diceTurnsEarned > 0 && (
            <div className="pointer-events-none absolute inset-x-0 top-0 h-44 overflow-hidden">
              {Array.from({ length: 18 }).map((_, i) => (
                <span
                  key={i}
                  style={{
                    left: `${5 + ((i * 5.2) % 90)}%`,
                    backgroundColor: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
                    animationDelay: `${(i % 5) * 0.1}s`,
                  }}
                  className="absolute top-0 h-2.5 w-2 rounded-xs animate-confetti"
                />
              ))}
            </div>
          )}

          {/* Header */}
          <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-block rounded-full bg-gradient-to-r ${zoneMeta.accentClass} px-2.5 py-0.5 text-[11px] font-bold text-white`}
                >
                  {zoneMeta.badge}
                </span>
                {isTeacherPreview && (
                  <span className="rounded-full bg-violet-100 px-2.5 py-0.5 text-[10px] font-extrabold text-violet-700">
                    Làm thử Giáo viên
                  </span>
                )}
              </div>
              <h3 className="mt-1 text-lg font-extrabold text-slate-900">{zoneMeta.title}</h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Nội dung */}
          {availableEnergy <= 0 ? (
            <div className="py-8 text-center">
              <p className="text-base font-bold text-rose-700">
                Bạn đã hết năng lượng (0/{GAME_RULES.MAX_ENERGY})!
              </p>
              <p className="mt-1 text-sm text-slate-600">
                Hãy nhấn nút <strong>Hồi</strong> trên thanh trạng thái phía trên trước khi làm bộ câu
                hỏi mới.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-4 rounded-xl bg-slate-800 px-5 py-2 text-sm font-bold text-white cursor-pointer"
              >
                Đóng
              </button>
            </div>
          ) : loading ? (
            <div className="flex flex-col items-center justify-center py-12 text-slate-600">
              <Loader2 className="h-8 w-8 animate-spin text-sky-600" />
              <p className="mt-2 text-sm font-medium">Đang tải bộ câu hỏi theo khu vực...</p>
            </div>
          ) : outcome ? (
            /* Màn hình tổng kết sau lượt làm bài */
            <div className="relative space-y-4 py-2 text-center animate-pop-in">
              <div className="text-5xl animate-float-slow">
                {outcome.diceTurnsEarned > 0 ? '🎉' : '📘'}
              </div>
              <h4 className="text-xl font-extrabold text-slate-900">
                Hoàn thành {outcome.correctCount}/{outcome.totalQuestions} câu đúng!
              </h4>

              <div className="grid grid-cols-2 gap-3 text-left sm:grid-cols-4">
                <div className="rounded-2xl bg-amber-50 p-3">
                  <div className="text-[11px] font-medium text-amber-700">Xu nhận được</div>
                  <div className="text-lg font-extrabold text-amber-900">
                    +{outcome.coinsEarned}
                  </div>
                </div>
                <div className="rounded-2xl bg-indigo-50 p-3">
                  <div className="text-[11px] font-medium text-indigo-700">Lượt xúc xắc</div>
                  <div className="text-lg font-extrabold text-indigo-900">
                    +{outcome.diceTurnsEarned}
                  </div>
                </div>
                <div className="rounded-2xl bg-emerald-50 p-3">
                  <div className="text-[11px] font-medium text-emerald-700">Môi trường xanh</div>
                  <div className="text-lg font-extrabold text-emerald-900">
                    {outcome.greenDelta >= 0 ? `+${outcome.greenDelta}%` : `${outcome.greenDelta}%`}
                  </div>
                </div>
                <div className="rounded-2xl bg-violet-50 p-3">
                  <div className="text-[11px] font-medium text-violet-700">Điểm Đồ Sộ</div>
                  <div className="text-lg font-extrabold text-violet-900">
                    +{outcome.scoreEarned}
                  </div>
                </div>
              </div>

              {outcome.environmentPenaltyCoins > 0 && (
                <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
                  ⚠️ Chỉ số môi trường xanh dưới 50%: bạn bị trừ{' '}
                  {outcome.environmentPenaltyCoins} xu phí khắc phục ô nhiễm! Hãy xây thêm cây xanh
                  nhé.
                </div>
              )}

              <p className="text-xs text-slate-600">
                {outcome.diceTurnsEarned > 0
                  ? 'Tuyệt vời! Bạn đạt trên 50% số câu đúng nên nhận được 2 lượt tung xúc xắc.'
                  : 'Bạn cần trả lời đúng trên 50% số câu để nhận lượt tung xúc xắc ở lần sau.'}
              </p>

              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-gradient-to-r from-emerald-500 to-sky-600 px-6 py-2.5 text-sm font-extrabold text-white shadow-sm hover:brightness-105 cursor-pointer"
              >
                Quay lại bản đồ đảo
              </button>
            </div>
          ) : !currentQuestion ? (
            <div className="py-8 text-center text-sm text-slate-600">
              Chưa có câu hỏi nào trong khu vực này. Giáo viên có thể thêm câu hỏi tại Bảng điều
              khiển Giáo viên!
            </div>
          ) : (
            /* Giao diện trả lời từng câu */
            <div className="relative">
              {showCoinPop && (
                <div className="pointer-events-none absolute -top-2 right-4 z-20 flex items-center gap-1 rounded-full bg-amber-400 px-3 py-1 text-xs font-extrabold text-white shadow-md animate-float-up">
                  <Sparkles className="h-3.5 w-3.5" /> +10 xu!
                </div>
              )}

              <div className="mb-3 flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>
                  Câu {currentIdx + 1} / {questions.length}
                </span>
                <span className="rounded-full bg-amber-50 px-2.5 py-0.5 font-bold text-amber-700">
                  Đúng hiện tại: {correctCount} câu (+{correctCount * 10} xu)
                </span>
              </div>

              <div className="mb-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-all duration-300"
                  style={{ width: `${((currentIdx + 1) / questions.length) * 100}%` }}
                />
              </div>

              <p className="mb-4 text-base font-extrabold text-slate-900">
                {currentQuestion.prompt}
              </p>

              <div className="space-y-2.5">
                {currentQuestion.options.map((opt, idx) => {
                  const isSelected = selectedOption === idx;
                  const isCorrect = idx === currentQuestion.correctIndex;

                  let styleClass =
                    'border-slate-200 bg-white hover:border-sky-400 hover:bg-sky-50/40';
                  if (isRevealed) {
                    if (isCorrect) styleClass = 'border-emerald-500 bg-emerald-50 text-emerald-950';
                    else if (isSelected) styleClass = 'border-rose-400 bg-rose-50 text-rose-900';
                  } else if (isSelected) {
                    styleClass = 'border-sky-600 bg-sky-50 text-sky-950 shadow-2xs';
                  }

                  return (
                    <button
                      key={`${currentQuestion.id}-${idx}`}
                      type="button"
                      disabled={isRevealed}
                      onClick={() => setSelectedOption(idx)}
                      className={`flex w-full items-center justify-between rounded-2xl border-2 px-4 py-3 text-left text-sm font-semibold transition cursor-pointer ${styleClass}`}
                    >
                      <span>
                        <strong className="mr-2">{String.fromCharCode(65 + idx)}.</strong>
                        {opt}
                      </span>
                      {isRevealed && isCorrect && (
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                      )}
                      {isRevealed && isSelected && !isCorrect && (
                        <XCircle className="h-5 w-5 shrink-0 text-rose-600" />
                      )}
                    </button>
                  );
                })}
              </div>

              {isRevealed && currentQuestion.explanation && (
                <div className="mt-4 flex items-start gap-2 rounded-2xl bg-sky-50 p-3 text-xs text-sky-900 animate-pop-in">
                  <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                  <span>{currentQuestion.explanation}</span>
                </div>
              )}

              <div className="mt-5 flex justify-end gap-2">
                {!isRevealed ? (
                  <button
                    type="button"
                    disabled={selectedOption === null}
                    onClick={handleConfirmAnswer}
                    className="rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-45 hover:bg-sky-700 cursor-pointer"
                  >
                    Kiểm tra đáp án
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleNext}
                    className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    {submitting
                      ? 'Đang lưu kết quả...'
                      : currentIdx >= questions.length - 1
                        ? 'Xem tổng kết'
                        : 'Câu tiếp theo →'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }
);

QuizModal.displayName = 'QuizModal';
