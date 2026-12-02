import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MATH_CURRICULUM } from '../types/mathBank';
import type { IslandZoneMeta } from '../constants/gameConfig';
import { loadQuestionReport, timedQuizApi } from '../services/gameplayApi';
import { mergeQuestionPages, type QuestionPerformance, type ReportCursor } from '../services/questionReport';
import type { StudentProfile } from '../types/game';
import { citySettingButton as button, citySettingInput as field } from './CitySettingsPanel';

function dateField(daysBack: number) {
  const date = new Date();
  date.setDate(date.getDate() - daysBack);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

const percent = (top: number, base: number) => base > 0 ? Math.round(top * 1000 / base) / 10 + '%' : '—';

export function QuestionReportPanel({ students, lessons }: { students: StudentProfile[]; lessons: IslandZoneMeta[] }) {
  const [from, setFrom] = useState(() => dateField(29));
  const [to, setTo] = useState(() => dateField(0));
  const [className, setClassName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [lessonId, setLessonId] = useState('');
  const [examId, setExamId] = useState('');
  const [exams, setExams] = useState<{ id: string; title: string }[]>([]);
  const [rows, setRows] = useState<QuestionPerformance[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [scanned, setScanned] = useState(0);
  const [error, setError] = useState('');
  const request = useRef(0);

  useEffect(() => {
    let live = true;
    timedQuizApi.settings().then(({ exams }) => { if (live) setExams(exams); }).catch(console.error);
    return () => { live = false; request.current += 1; };
  }, []);

  async function load(event: FormEvent) {
    event.preventDefault();
    const job = ++request.current;
    setBusy(true);
    setRows(null);
    setError('');
    setScanned(0);
    const start = new Date(from + 'T00:00:00');
    const end = new Date(to + 'T00:00:00');
    end.setDate(end.getDate() + 1);
    const filter = { from: start.getTime(), until: end.getTime(), className, studentId, lessonId, examId, curriculumVersion: MATH_CURRICULUM };
    const aggregate = new Map<string, QuestionPerformance>();
    let cursor: ReportCursor | null = null;
    let count = 0;
    try {
      do {
        const result = await loadQuestionReport(filter, cursor);
        if (request.current !== job) return;
        mergeQuestionPages(aggregate, result.rows);
        count += result.scanned;
        setScanned(count);
        cursor = result.cursor;
      } while (cursor);
      setRows([...aggregate.values()].sort((a, b) =>
        (b.firstResponses ? b.firstWrong / b.firstResponses : -1) -
        (a.firstResponses ? a.firstWrong / a.firstResponses : -1) || b.firstResponses - a.firstResponses));
    } catch (err) {
      if (request.current === job) setError(err instanceof Error ? err.message : 'Không tải được báo cáo.');
    } finally {
      if (request.current === job) setBusy(false);
    }
  }

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div>
        <h2 className="font-extrabold">Câu hỏi có tỷ lệ sai lần đầu cao</h2>
        <p className="mt-1 text-xs text-slate-600">Tỷ lệ tính trên số câu đã trả lời lần đầu. Lượt làm thử và bài dùng ngân hàng luyện tập của MATHZONE được tách khỏi báo cáo chính thức.</p>
      </div>
      <form onSubmit={load} className="grid gap-2 text-sm sm:grid-cols-2 xl:grid-cols-3">
        <label>Từ ngày<input required type="date" className={field} value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>Đến ngày<input required type="date" className={field} value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <label>Lớp<input list="report-classes" className={field} value={className} onChange={(e) => setClassName(e.target.value)} /></label>
        <datalist id="report-classes">{[...new Set(students.map((student) => student.className))].map((name) => <option key={name} value={name} />)}</datalist>
        <label>Học sinh<input list="report-students" placeholder="UID học sinh hoặc để trống" className={field} value={studentId} onChange={(e) => setStudentId(e.target.value)} /></label>
        <datalist id="report-students">{students.map((student) => <option key={student.id} value={student.id}>{student.name} · {student.className}</option>)}</datalist>
        <label>Bài học<select className={field} value={lessonId} onChange={(e) => setLessonId(e.target.value)}>
          <option value="">Tất cả bài</option>{lessons.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
        </select></label>
        <label>Đề thi<input list="report-exams" placeholder="ID đề hoặc để trống" className={field} value={examId} onChange={(e) => setExamId(e.target.value)} /></label>
        <datalist id="report-exams">{exams.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}</datalist>
        <button type="submit" className={button} disabled={busy}>Xem báo cáo</button>
      </form>
      {busy && <p role="status" className="text-sm text-slate-600">Đang tổng hợp · đã đọc {scanned} lượt trong khoảng ngày.</p>}
      {error && <p role="alert" className="text-sm font-semibold text-rose-700">{error}</p>}
      {rows?.length === 0 && <p className="text-sm text-slate-600">Chưa có kết quả cho bộ lọc đã chọn.</p>}
      {rows && rows.length > 0 && <div className="overflow-x-auto">
        <table className="w-full min-w-[740px] text-left text-xs">
          <thead className="bg-slate-50 text-slate-700"><tr>
            {['Câu hỏi', 'Mẫu lần đầu', 'Sai lần đầu', 'Bỏ qua', 'Gợi ý miễn phí / trả xu', 'Đúng sau hỗ trợ', 'Thời gian TB'].map((label) => <th className="p-2" key={label}>{label}</th>)}
          </tr></thead>
          <tbody>
            {rows.map((row) => <tr className="border-b border-slate-100" key={row.key}>
              <td className="p-2 font-bold">{row.prompt}<small className="block font-normal text-slate-600">{row.lessonTitle}</small></td>
              <td className="p-2">{row.firstResponses}{row.firstResponses < 10 && <small className="ml-1 text-amber-800">mẫu nhỏ</small>}</td>
              <td className="p-2">{row.firstWrong} · {percent(row.firstWrong, row.firstResponses)}</td>
              <td className="p-2">{row.skipped}</td>
              <td className="p-2">{row.freeHints} / {row.paidHints}</td>
              <td className="p-2">{row.correctAfterSupport}/{row.supported} · {percent(row.correctAfterSupport, row.supported)}</td>
              <td className="p-2">{row.timedResponses ? Math.round(row.totalSeconds / row.timedResponses) + ' giây' : '—'}</td>
            </tr>)}
          </tbody>
        </table>
      </div>}
    </section>
  );
}
