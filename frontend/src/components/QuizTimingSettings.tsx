import { useEffect, useState, type FormEvent } from 'react';
import type { IslandZoneMeta } from '../constants/gameConfig';
import { timedQuizApi } from '../services/gameplayApi';
import {
  getQuizSeconds, MAX_QUIZ_SECONDS, MIN_QUIZ_SECONDS, type QuizSettingsView,
} from '../types/timedQuiz';

type Scope = 'default' | 'lesson' | 'exam';

export function QuizTimingSettings({ lessons }: { lessons: IslandZoneMeta[] }) {
  const [view, setView] = useState<QuizSettingsView | null>(null);
  const [scope, setScope] = useState<Scope>('lesson');
  const [id, setId] = useState('');
  const [seconds, setSeconds] = useState('');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState(false);

  function select(view: QuizSettingsView, scope: Scope, id = '') {
    setScope(scope);
    const target = id || (scope === 'lesson' ? view.editableLessonIds[0] : view.exams[0]?.id) || '';
    setId(scope === 'default' ? '' : target);
    const value = scope === 'default' ? view.timing.defaultSeconds
      : scope === 'lesson' ? view.timing.lessonSeconds[target]
        : view.timing.examSeconds[target];
    setSeconds(value === undefined ? '' : String(value));
  }

  useEffect(() => {
    let active = true;
    timedQuizApi.settings().then((value) => {
      if (!active) return;
      setView(value);
      select(value, value.canEditDefault ? 'default' : 'lesson');
    }).catch((err) => {
      if (!active) return;
      setError(true);
      setFeedback(err instanceof Error ? err.message : 'Không tải được cấu hình.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function save(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setFeedback('');
    try {
      const result = await timedQuizApi.saveSetting(scope, id, seconds === '' ? null : Number(seconds));
      setView(result);
      select(result, scope, id);
      setError(false);
      setFeedback('Đã lưu thời gian áp dụng cho các lượt bắt đầu sau khi lưu.');
    } catch (err) {
      setError(true);
      setFeedback(err instanceof Error ? err.message : 'Không lưu được cấu hình.');
    } finally {
      setLoading(false);
    }
  }

  const options = scope === 'lesson'
    ? lessons.filter((zone) => view?.editableLessonIds.includes(zone.id))
    : view?.exams ?? [];
  const examLesson = view?.exams.find((exam) => exam.id === id)?.lessonId;
  const applied = view && getQuizSeconds(view.timing, scope === 'exam' ? examLesson ?? '' : id, scope === 'exam' ? id : undefined);
  const editable = view && (view.canEditDefault || view.editableLessonIds.length > 0);

  return (
    <section className="max-w-xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="mb-3 font-extrabold text-slate-900">Thời gian làm bài</h2>
      {loading && !view && <p role="status" className="text-sm">Đang tải cấu hình…</p>}
      {view && !editable && <p className="text-sm text-slate-600">Chưa có bài học được phân công. Thời gian mặc định là {view.timing.defaultSeconds} giây.</p>}
      {editable && (
        <form onSubmit={save} className="space-y-4 text-sm">
          <label className="block">Phạm vi
            <select className="mt-1 block w-full rounded-lg border p-2" value={scope}
              onChange={(event) => select(view, event.target.value as Scope)}>
              {view.canEditDefault && <option value="default">Mặc định</option>}
              {view.editableLessonIds.length > 0 && <option value="lesson">Bài học</option>}
              {view.exams.length > 0 && <option value="exam">Đề thi</option>}
            </select>
          </label>
          {scope !== 'default' && (
            <label className="block">{scope === 'lesson' ? 'Bài học' : 'Đề thi'}
              <select className="mt-1 block w-full rounded-lg border p-2" value={id}
                onChange={(event) => select(view, scope, event.target.value)}>
                {options.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
              </select>
            </label>
          )}
          <label className="block">Thời lượng (giây)
            <input type="number" min={MIN_QUIZ_SECONDS} max={MAX_QUIZ_SECONDS} step={1} required={scope === 'default'}
              placeholder={scope === 'default' ? undefined : 'Để trống để kế thừa'}
              className="mt-1 block w-full rounded-lg border p-2" value={seconds} onChange={(event) => setSeconds(event.target.value)} />
          </label>
          <p className="text-slate-600">Đang áp dụng {applied} giây. Đề thi ưu tiên hơn bài học và thời gian mặc định.</p>
          <button type="submit" disabled={loading || (scope !== 'default' && !id)}
            className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Lưu cấu hình</button>
        </form>
      )}
      {feedback && <p role={error ? 'alert' : 'status'} className={`mt-3 text-sm ${error ? 'text-rose-700' : 'text-emerald-700'}`}>{feedback}</p>}
    </section>
  );
}
