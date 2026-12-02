import React, { useState } from 'react';
import { Pencil, PlusCircle, X } from 'lucide-react';
import type { IslandZoneMeta } from '../constants/gameConfig';
import { createQuestion, updateQuestion } from '../services/questionService';
import { LessonTopic, Question, QuestionDifficulty, QuestionZone } from '../types/game';
import { MATH_CURRICULUM, MATH_REVIEW_LESSON } from '../types/mathBank';

interface TeacherQuestionModalProps {
  lessons: IslandZoneMeta[];
  initialQuestion?: Question | null;
  onSaved?: () => void;
  onClose: () => void;
}

/** Form dành cho Giáo viên/Admin thêm mới hoặc chỉnh sửa câu hỏi */
export const TeacherQuestionModal: React.FC<TeacherQuestionModalProps> = React.memo(
  ({ initialQuestion, lessons, onSaved, onClose }) => {
    const isEdit = Boolean(initialQuestion);
    const [zone, setZone] = useState<QuestionZone>(initialQuestion?.zone ?? 'lesson');
    const [zoneId, setZoneId] = useState<string>(initialQuestion?.lessonId ?? initialQuestion?.zoneId ?? '');
    const [lessonTopic, setLessonTopic] = useState<LessonTopic>(
      initialQuestion?.lessonTopic ?? 'Toán học'
    );
    const [difficulty, setDifficulty] = useState<QuestionDifficulty>(
      initialQuestion?.difficulty ?? 'medium'
    );
    const [prompt, setPrompt] = useState(initialQuestion?.prompt ?? '');
    const [options, setOptions] = useState<string[]>(initialQuestion?.options ?? ['', '', '', '']);
    const [correctIndex, setCorrectIndex] = useState(initialQuestion?.correctIndex ?? -1);
    const [status, setStatus] = useState<NonNullable<Question['status']>>(initialQuestion?.status ?? 'active');
    const math = !initialQuestion || initialQuestion.curriculumVersion === MATH_CURRICULUM;
    const [hintLevel1, setHintLevel1] = useState(initialQuestion?.hintLevel1 ?? '');
    const [hintLevel2, setHintLevel2] = useState(initialQuestion?.hintLevel2 ?? '');
    const [explanation, setExplanation] = useState(initialQuestion?.explanation ?? '');
    const [saving, setSaving] = useState(false);
    const [feedback, setFeedback] = useState<string | null>(null);

    const handleOptionChange = (idx: number, val: string) => {
      setOptions((prev) => prev.map((item, i) => (i === idx ? val : item)));
    };

    const handleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!prompt.trim() || options.some((o) => !o.trim()) || (math && (!zoneId || zoneId === MATH_REVIEW_LESSON))) {
        setFeedback('Hãy chọn bài nguồn và nhập đầy đủ nội dung, phương án.');
        return;
      }
      if (status === 'active' && (correctIndex < 0 || correctIndex >= options.length)) {
        setFeedback('Hãy chọn đáp án đúng trước khi cho học sinh sử dụng câu hỏi.');
        return;
      }

      setSaving(true);
      setFeedback(null);
      try {
        const payload = {
          zone,
          zoneId: zoneId || undefined,
          lessonTopic: zone === 'lesson' ? lessonTopic : undefined,
          difficulty,
          prompt,
          options,
          correctIndex,
          status,
          ...(math ? { curriculumVersion: MATH_CURRICULUM } : {}),
          sourceSha256: initialQuestion?.sourceSha256,
          explanation,
          hintLevel1,
          hintLevel2,
          createdBy: 'teacher' as const,
        };

        if (isEdit && initialQuestion) {
          await updateQuestion(initialQuestion.id, payload);
          setFeedback('Đã cập nhật câu hỏi thành công!');
        } else {
          await createQuestion(payload);
          setFeedback('Đã lưu câu hỏi mới thành công!');
          setPrompt('');
          setOptions(['', '', '', '']);
          setCorrectIndex(-1);
          setExplanation('');
          setHintLevel1('');
          setHintLevel2('');
        }
        onSaved?.();
      } catch (err) {
        setFeedback(err instanceof Error ? err.message : 'Lỗi khi lưu câu hỏi.');
      } finally {
        setSaving(false);
      }
    };

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs">
        <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl animate-pop-in">
          <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              {isEdit ? (
                <Pencil className="h-5 w-5 text-violet-600" />
              ) : (
                <PlusCircle className="h-5 w-5 text-emerald-600" />
              )}
              <h3 className="text-base font-extrabold text-slate-900">
                {isEdit ? 'Chỉnh sửa câu hỏi' : 'Giáo viên: Tạo câu hỏi mới'}
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5 text-sm">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {!math && <label className="block">
                <span className="mb-1 block text-xs font-bold text-slate-700">Khu vực</span>
                <select
                  value={zone}
                  onChange={(e) => setZone(e.target.value as QuestionZone)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium"
                >
                  <option value="lesson">Khu Bài học</option>
                  <option value="synthesis">Khu Tổng hợp</option>
                  <option value="competition">Thi đấu nâng cao</option>
                </select>
              </label>}

              {!math && zone === 'lesson' && (
                <label className="block">
                  <span className="mb-1 block text-xs font-bold text-slate-700">Chủ đề bài học</span>
                  <select
                    value={lessonTopic}
                    onChange={(e) => setLessonTopic(e.target.value as LessonTopic)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium"
                  >
                    <option value="Toán học">Toán học</option>
                    <option value="Khoa học">Khoa học</option>
                    <option value="Môi trường">Môi trường</option>
                  </select>
                </label>
              )}

              <label className="block">
                <span className="mb-1 block text-xs font-bold text-slate-700">
                  {math ? 'Bài học nguồn' : 'Gắn riêng cho công trình (tùy chọn)'}
                </span>
                <select
                  value={zoneId}
                  onChange={(event) => {
                    const id = event.target.value;
                    setZoneId(id);
                    const linked = lessons.find((lesson) => lesson.id === id);
                    if (linked) {
                      setZone(linked.zone);
                      if (linked.topic) setLessonTopic(linked.topic);
                    }
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium"
                >
                  <option value="">{math ? 'Chọn bài học' : 'Dùng chung theo khu vực / chủ đề'}</option>
                  {lessons.filter((lesson) => !math || lesson.id !== MATH_REVIEW_LESSON).map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.shortLabel} ({z.badge})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-bold text-slate-700">Độ khó</span>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as QuestionDifficulty)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium"
                >
                  <option value="easy">Dễ</option>
                  <option value="medium">Trung bình</option>
                  <option value="hard">Nâng cao</option>
                </select>
              </label>
            </div>

            <label className="block">
              <span className="mb-1 block text-xs font-bold text-slate-700">Nội dung câu hỏi</span>
              <textarea
                rows={2}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Ví dụ: Nguồn năng lượng nào thân thiện với môi trường?"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </label>

            <div className="space-y-2">
              <span className="block text-xs font-bold text-slate-700">
                Phương án trả lời (chọn nút tròn cho đáp án đúng)
              </span>
              <label>Số phương án <select value={options.length} onChange={(event) => {
                const count = Number(event.target.value);
                setOptions((previous) => Array.from({ length: count }, (_, index) => previous[index] ?? ''));
                if (correctIndex >= count) setCorrectIndex(-1);
              }}><option>3</option><option>4</option></select></label>
              {options.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="correctOption"
                    checked={correctIndex === idx}
                    onChange={() => setCorrectIndex(idx)}
                    className="h-4 w-4 accent-emerald-600"
                  />
                  <input
                    type="text"
                    value={opt}
                    onChange={(e) => handleOptionChange(idx, e.target.value)}
                    placeholder={`Đáp án ${String.fromCharCode(65 + idx)}`}
                    className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
              ))}
            </div>

            <label className="block text-xs font-bold">Trạng thái
              <select value={status} onChange={(event) => setStatus(event.target.value as NonNullable<Question['status']>)}
                className="mt-1 block w-full rounded-xl border border-slate-300 p-2">
                <option value="active">Cho học sinh sử dụng</option>
                <option value="needsReview">Cần xác minh</option>
                <option value="inactive">Tạm ẩn</option>
              </select>
            </label>

            <div className="grid gap-2 sm:grid-cols-2">
              <label className="text-xs font-bold text-slate-700">Gợi ý miễn phí
                <textarea rows={2} maxLength={600} value={hintLevel1} onChange={(event) => setHintLevel1(event.target.value)}
                  placeholder="Gợi mở cách nghĩ" className="mt-1 w-full rounded-xl border border-slate-300 p-2 font-normal" />
              </label>
              <label className="text-xs font-bold text-slate-700">Gợi ý trả xu
                <textarea rows={2} maxLength={600} value={hintLevel2} onChange={(event) => setHintLevel2(event.target.value)}
                  placeholder="Gợi ý thêm một bước" className="mt-1 w-full rounded-xl border border-slate-300 p-2 font-normal" />
              </label>
            </div>

            <label className="block">
              <span className="mb-1 block text-xs font-bold text-slate-700">
                Giải thích (tùy chọn)
              </span>
              <input
                type="text"
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                placeholder="Hiển thị sau khi học sinh trả lời..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </label>

            {feedback && (
              <div className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                {feedback}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
              >
                {saving ? 'Đang lưu...' : isEdit ? 'Cập nhật câu hỏi' : 'Lưu câu hỏi'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }
);

TeacherQuestionModal.displayName = 'TeacherQuestionModal';
