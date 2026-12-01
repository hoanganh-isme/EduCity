import { useEffect, useState } from 'react';
import { BookOpenCheck, X } from 'lucide-react';
import { timedQuizApi } from '../services/gameplayApi';
import type { StudentQuizHistory } from '../types/lessonCatalog';
import { Sprite } from './sprites';
import { useDialogFocus } from './useDialogFocus';
import './scene.css';

export function QuizHistoryDialog({ onClose }: { onClose: () => void }) {
  const [rows, setRows] = useState<StudentQuizHistory[] | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const focus = useDialogFocus(true, onClose);
  useEffect(() => {
    let live = true;
    setError('');
    timedQuizApi.history().then((history) => { if (live) setRows(history); })
      .catch((cause: unknown) => { if (live) setError(cause instanceof Error ? cause.message : 'Chưa tải được lịch sử.'); });
    return () => { live = false; };
  }, [retry]);
  return <div className="edu25d-modal-backdrop">
    <section {...focus} role="dialog" aria-modal="true" aria-labelledby="edu25d-history-title" className="edu25d-dialog edu25d-history">
      <header className="edu25d-dialog-header">
        <BookOpenCheck aria-hidden="true" /><h2 id="edu25d-history-title">Lịch sử làm bài</h2>
        <button type="button" aria-label="Đóng lịch sử" className="edu25d-icon-button" onClick={onClose}><X size={20} /></button>
      </header>
      {error ? <div className="edu25d-message is-error"><p role="alert">{error}</p>
        <button type="button" className="edu25d-action" onClick={() => setRetry((count) => count + 1)}>Thử lại</button>
      </div> : !rows ? <p role="status">Đang tải lịch sử…</p> : rows.length === 0 ? <p>Em chưa nộp bài nào.</p>
        : <ul className="edu25d-history-list">
          {rows.map((row) => {
            const date = new Date(row.completedAt);
            return <li key={row.id}>
              <div><b>{row.zoneTitle || 'Bài học EduCity'}</b><p>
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
