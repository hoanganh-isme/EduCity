import { useRef, useState, type FormEvent } from 'react';
import type { IslandZoneMeta } from '../constants/gameConfig';
import { lessonCatalogApi } from '../services/gameplayApi';
import { lessonTopics, type CatalogLesson } from '../types/lessonCatalog';

const illustrations: Record<IslandZoneMeta['artType'], string> = {
  book: 'Thư viện', hydro: 'Nhà hình học', electric: 'Phòng thí nghiệm', coop: 'Hội trường',
  bio: 'Nhà kính', granary: 'Kho tài nguyên', compass: 'Đài thiên văn',
};
const fresh: Pick<CatalogLesson, 'title' | 'shortLabel' | 'subtitle' | 'artType' | 'zone' | 'topic' | 'active' | 'order'> = {
  title: '', shortLabel: '', subtitle: '', artType: 'book', zone: 'lesson', topic: 'Toán học', active: true, order: 100,
};
type Draft = typeof fresh & { id?: string };

export function LessonCatalogPanel({ lessons, onSaved }: { lessons: CatalogLesson[]; onSaved: () => Promise<void> }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const requestId = useRef('');
  const field = 'mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm';

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || busy) return;
    setBusy(true);
    setMessage('');
    setFailed(false);
    try {
      requestId.current ||= crypto.randomUUID();
      await lessonCatalogApi.save({ ...draft, requestId: requestId.current });
      await onSaved();
      setDraft(null);
      setMessage('Đã lưu bài học.');
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Không thể lưu bài học.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="grid gap-4 rounded-2xl border border-emerald-100 bg-white p-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="font-extrabold text-emerald-950">Danh mục bài học</h2>
      <button type="button" disabled={busy} onClick={() => { requestId.current = ''; setDraft({ ...fresh }); setMessage(''); }}
        className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-bold text-white">Thêm bài học</button>
    </div>
    {message && <p role={failed ? 'alert' : 'status'} className={failed ? 'text-sm text-rose-700' : 'text-sm text-emerald-800'}>{message}</p>}
    {draft && <form onSubmit={save} className="grid gap-3 rounded-xl bg-emerald-50 p-4 sm:grid-cols-2">
      <label className="text-sm font-semibold">Tên bài học<input className={field} required maxLength={100}
        value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></label>
      <label className="text-sm font-semibold">Nhãn trên bản đồ<input className={field} maxLength={42}
        value={draft.shortLabel} onChange={(event) => setDraft({ ...draft, shortLabel: event.target.value })} /></label>
      <label className="text-sm font-semibold sm:col-span-2">Mô tả<textarea className={field} maxLength={300}
        value={draft.subtitle} onChange={(event) => setDraft({ ...draft, subtitle: event.target.value })} /></label>
      <label className="text-sm font-semibold">Loại bài<select className={field} value={draft.zone}
        onChange={(event) => setDraft({ ...draft, zone: event.target.value as Draft['zone'] })}>
        <option value="lesson">Bài học</option><option value="synthesis">Tổng hợp</option><option value="competition">Thi đấu</option>
      </select></label>
      <label className="text-sm font-semibold">Chủ đề<select className={field} required={draft.zone === 'lesson'} value={draft.topic ?? ''}
        onChange={(event) => setDraft({ ...draft, topic: (event.target.value || undefined) as Draft['topic'] })}>
        <option value="">Chọn chủ đề</option>{lessonTopics.map((topic) => <option key={topic}>{topic}</option>)}
      </select></label>
      <label className="text-sm font-semibold">Công trình<select className={field} value={draft.artType}
        onChange={(event) => setDraft({ ...draft, artType: event.target.value as Draft['artType'] })}>
        {Object.entries(illustrations).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
      </select></label>
      <label className="text-sm font-semibold">Thứ tự<input className={field} type="number" min={0} max={10000} required value={draft.order}
        onChange={(event) => setDraft({ ...draft, order: event.target.valueAsNumber })} /></label>
      <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={draft.active}
        onChange={(event) => setDraft({ ...draft, active: event.target.checked })} /> Hiện trên bản đồ</label>
      <div className="flex justify-end gap-3">
        <button type="button" disabled={busy} onClick={() => setDraft(null)} className="rounded-lg bg-white px-3 py-2 text-sm">Hủy</button>
        <button type="submit" disabled={busy} className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-bold text-white">{busy ? 'Đang lưu…' : 'Lưu bài học'}</button>
      </div>
    </form>}
    <ul className="grid divide-y divide-emerald-100">
      {lessons.map((lesson) => <li key={lesson.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
        <div><strong>{lesson.title}</strong><p className="text-slate-600">{lesson.badge} · {lesson.active ? 'Đang hiển thị' : 'Đã ẩn'}</p></div>
        {lesson.editable && <button className="rounded-lg bg-emerald-50 px-3 py-2 font-semibold text-emerald-800"
          type="button" disabled={busy} onClick={() => { requestId.current = ''; setDraft(lesson); setMessage(''); }}>Sửa bài</button>}
      </li>)}
    </ul>
  </section>;
}
