import { useEffect, useState } from 'react';
import { BookOpenCheck, X } from 'lucide-react';
import { timedQuizApi } from '../services/gameplayApi';
import type { QuizAnswerDetail } from '../types/game';
import type { StudentQuizHistory, StudentQuizHistoryDetail } from '../types/lessonCatalog';
import { QuestionContent } from '../components/QuestionContent';
import { Sprite } from './sprites';
import { useDialogFocus } from './useDialogFocus';
import './scene.css';

const outcomeLabels = {
  wrong: 'Sai', correct: 'Đúng', recovered: 'Đúng sau khi làm lại', skipped: 'Đã bỏ qua', unfinished: 'Chưa hoàn thành',
};

function HistoryAnswer({ answer, questionNumber }: { answer: QuizAnswerDetail; questionNumber: number }) {
  const first = answer.firstSelectedIndex ?? answer.answerAttempts?.[0]?.selectedIndex;
  const selected = answer.finalSelectedIndex ?? answer.selectedIndex;
  const correct = answer.finalAnswerCorrect ?? answer.isCorrect;
  const hadWrongAnswer = answer.firstAnswerCorrect === false || answer.answerAttempts?.some((attempt) => !attempt.correct);
  const result = answer.status === 'skipped' ? 'skipped'
    : answer.status === 'unanswered' || (!answer.status && selected == null && !correct) ? 'unfinished'
      : correct ? (hadWrongAnswer ? 'recovered' : 'correct') : 'wrong';
  const finalChoice = result !== 'skipped' && result !== 'unfinished' && selected != null ? answer.options[selected] : undefined;
  const firstChoice = first != null && (first !== selected || !finalChoice) ? answer.options[first] : undefined;
  return <section className="edu25d-history-answer" data-result={result} aria-label={`Câu ${questionNumber} · ${outcomeLabels[result]}`}>
    <div className="edu25d-history-answer-heading">
      <h4>Câu {questionNumber}</h4><span>{outcomeLabels[result]}</span>
    </div>
    <QuestionContent prompt={answer.prompt} blocks={answer.blocks} />
    {firstChoice && <p>Lần đầu em chọn: {firstChoice}</p>}
    {finalChoice && <p>Em đã chọn: {finalChoice}</p>}
    <p>Đáp án đúng: {answer.options[answer.correctIndex]}</p>
    {(result === 'wrong' || result === 'recovered') && answer.explanation && <p>Lời giải: {answer.explanation}</p>}
  </section>;
}

export function QuizHistoryDialog({ onClose }: { onClose: () => void }) {
  const [rows, setRows] = useState<StudentQuizHistory[] | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [details, setDetails] = useState<StudentQuizHistoryDetail | null>(null);
  const [detailError, setDetailError] = useState('');
  const focus = useDialogFocus(true, onClose);
  function openAttempt(id: string) {
    setDetails(null);
    setDetailError('');
    setSelected(id);
  }
  useEffect(() => {
    let live = true;
    setError('');
    timedQuizApi.history().then((history) => { if (live) setRows(history); })
      .catch((cause: unknown) => { if (live) setError(cause instanceof Error ? cause.message : 'Chưa tải được lịch sử.'); });
    return () => { live = false; };
  }, [retry]);
  useEffect(() => {
    if (!selected) return;
    let live = true;
    timedQuizApi.historyDetail(selected).then((detail) => { if (live) setDetails(detail); })
      .catch((cause: unknown) => { if (live) setDetailError(cause instanceof Error ? cause.message : 'Chưa tải được lượt làm.'); });
    return () => { live = false; };
  }, [selected]);
  return <div className="edu25d-modal-backdrop">
    <section {...focus} role="dialog" aria-modal="true" aria-labelledby="edu25d-history-title" className="edu25d-dialog edu25d-history">
      <header className="edu25d-dialog-header">
        <BookOpenCheck aria-hidden="true" /><h2 id="edu25d-history-title">Lịch sử làm bài</h2>
        <button type="button" aria-label="Đóng lịch sử" className="edu25d-icon-button" onClick={onClose}><X size={20} /></button>
      </header>
      {selected ? <div className="space-y-3">
        <button type="button" className="edu25d-action" onClick={() => setSelected(null)}>Về danh sách</button>
        {detailError ? <p role="alert">{detailError}</p> : !details ? <p role="status">Đang tải lượt làm…</p> : <>
          <h3 className="font-bold">{details.zoneTitle}</h3>
          {details.answers.map((answer, index) => <HistoryAnswer key={answer.questionId} answer={answer} questionNumber={index + 1} />)}
        </>}
      </div> : error ? <div className="edu25d-message is-error"><p role="alert">{error}</p>
        <button type="button" className="edu25d-action" onClick={() => setRetry((count) => count + 1)}>Thử lại</button>
      </div> : !rows ? <p role="status">Đang tải lịch sử…</p> : rows.length === 0 ? <p>Em chưa nộp bài nào.</p>
        : <ul className="edu25d-history-list">
          {rows.map((row) => {
            const date = new Date(row.completedAt);
            return <li key={row.id} data-incomplete={row.correctCount < row.totalQuestions || undefined}>
              <div><button type="button" className="font-bold underline" onClick={() => openAttempt(row.id)}>{row.zoneTitle || 'Bài học MATHZONE'}</button><p>
                {Number.isFinite(date.getTime()) && <time dateTime={date.toISOString()}>{date.toLocaleString('vi-VN')}</time>}
                {row.questionSource === 'builtin' && ' · Luyện tập'}
              </p></div>
              <b>{row.correctCount}/{row.totalQuestions}</b><span><Sprite asset="coin" /> {row.coinsEarned} xu</span>
            </li>;
          })}
        </ul>}
    </section>
  </div>;
}
