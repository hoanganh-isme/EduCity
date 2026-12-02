import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpenCheck,
  CheckCircle2,
  ClipboardList,
  Eye,
  LogOut,
  Pencil,
  PlusCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { ISLAND_ZONES } from '../constants/gameConfig';
import { isFirebaseConfigured } from '../lib/firebase';
import { fetchQuizAttempts } from '../services/attemptService';
import { deleteQuestion, fetchAllQuestions } from '../services/questionService';
import { listAllStudents } from '../services/studentService';
import { Question, QuizAttempt, StudentProfile } from '../types/game';
import { QuizTimingSettings } from './QuizTimingSettings';
import { TeacherQuestionModal } from './TeacherQuestionModal';
import { EnvironmentSettingsPanel } from './EnvironmentSettingsPanel';
import { HintSettingsPanel } from './HintSettingsPanel';
import { QuestionReportPanel } from './QuestionReportPanel';
import { isOfficialAttempt } from '../services/questionReport';
import { BoardSettingsPanel } from './BoardSettingsPanel';
import { CitySettingsPanel } from './CitySettingsPanel';
import { EnergySettingsPanel } from './EnergySettingsPanel';
import { useAuth } from '../contexts/AuthContext';
import { MATH_CURRICULUM, MATH_REVIEW_LESSON, mathCompletions } from '../types/mathBank';
import { QuestionContent } from './QuestionContent';

interface TeacherDashboardProps {
  onLaunchStudentPreview: () => void;
  onExitToRoleSelect: () => void;
}

type TeacherTab = 'stats' | 'questions' | 'attempts' | 'settings' | 'question-report';

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({
  onLaunchStudentPreview,
  onExitToRoleSelect,
}) => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<TeacherTab>('stats');
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const lessons = ISLAND_ZONES;

  // Bộ lọc ngân hàng câu hỏi
  const [searchTerm, setSearchTerm] = useState('');
  const [zoneFilter, setZoneFilter] = useState<string>('all');
  const [bankFilter, setBankFilter] = useState<'math' | 'archive' | 'review'>('math');
  const [diffFilter, setDiffFilter] = useState<string>('all');

  // Bộ lọc dữ liệu làm bài
  const [attemptStudentFilter, setAttemptStudentFilter] = useState<string>('all');
  const [selectedAttempt, setSelectedAttempt] = useState<QuizAttempt | null>(null);

  // Modal tạo/sửa câu hỏi
  const [showQuestionModal, setShowQuestionModal] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);

  const loadAllData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [studentList, questionList, attemptList] = await Promise.all([
        listAllStudents(),
        fetchAllQuestions(),
        fetchQuizAttempts(),
      ]);
      setStudents(studentList);
      setQuestions(questionList);
      setAttempts(attemptList);
      setSelectedAttempt((prev) =>
        prev ? attemptList.find((a) => a.id === prev.id) ?? attemptList[0] ?? null : attemptList[0] ?? null
      );
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Không tải được dữ liệu.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  const officialAttempts = useMemo(() => attempts.filter(isOfficialAttempt), [attempts]);

  // Thống kê tổng quan
  const summaryStats = useMemo(() => {
    const totalStudents = students.length;
    const totalAttempts = officialAttempts.length;
    const totalAnswered = officialAttempts.reduce((acc, a) => acc + a.totalQuestions, 0);
    const totalCorrect = officialAttempts.reduce((acc, a) => acc + a.correctCount, 0);
    const avgAccuracy = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;
    const avgGreen =
      totalStudents > 0
        ? Math.round(students.reduce((acc, s) => acc + s.greenIndex, 0) / totalStudents)
        : 0;
    return { totalStudents, totalAttempts, avgAccuracy, avgGreen };
  }, [students, officialAttempts]);

  // Thống kê theo từng khu vực bài học
  const zoneBreakdown = useMemo(() => {
    return lessons.map((z) => {
      const matching = officialAttempts.filter((a) => a.curriculumVersion === MATH_CURRICULUM && a.zoneId === z.id);
      const qTotal = matching.reduce((acc, a) => acc + a.totalQuestions, 0);
      const qCorrect = matching.reduce((acc, a) => acc + a.correctCount, 0);
      const accuracy = qTotal > 0 ? Math.round((qCorrect / qTotal) * 100) : null;
      return {
        id: z.id,
        label: z.shortLabel,
        badge: z.badge,
        attemptsCount: matching.length,
        accuracy,
      };
    });
  }, [lessons, officialAttempts]);

  const filteredQuestions = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();
    return questions.filter((q) => {
      const current = q.curriculumVersion === MATH_CURRICULUM;
      if (bankFilter === 'archive' ? current : !current) return false;
      if (bankFilter === 'review' && q.status !== 'needsReview') return false;
      if (zoneFilter !== 'all' && (q.lessonId ?? q.zoneId) !== zoneFilter) return false;
      if (diffFilter !== 'all' && q.difficulty !== diffFilter) return false;
      if (
        keyword &&
        !q.prompt.toLowerCase().includes(keyword) &&
        !(q.lessonTopic ?? '').toLowerCase().includes(keyword)
      ) {
        return false;
      }
      return true;
    });
  }, [questions, searchTerm, zoneFilter, diffFilter, bankFilter]);

  const filteredAttempts = useMemo(() => {
    if (attemptStudentFilter === 'all') return attempts;
    return attempts.filter((a) => a.studentId === attemptStudentFilter);
  }, [attempts, attemptStudentFilter]);

  const handleDeleteQuestion = async (id: string) => {
    await deleteQuestion(id);
    await loadAllData();
  };

  const handleInspectStudentAttempts = (studentId: string) => {
    setAttemptStudentFilter(studentId);
    const first = attempts.find((a) => a.studentId === studentId) ?? null;
    setSelectedAttempt(first);
    setActiveTab('attempts');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      {/* Header Giáo viên */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md shadow-xs">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white shadow-sm">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-extrabold text-slate-900">
                  MATHZONE — Màn hình Giáo viên
                </h1>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    isFirebaseConfigured
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {isFirebaseConfigured ? 'Firestore Live' : 'Demo Local'}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Thống kê lớp học • Quản lý ngân hàng câu hỏi • Kiểm tra dữ liệu làm bài
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadAllData}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Làm mới
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingQuestion(null);
                setShowQuestionModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-emerald-700 cursor-pointer"
            >
              <PlusCircle className="h-4 w-4" />
              Thêm câu hỏi
            </button>

            <button
              type="button"
              onClick={onLaunchStudentPreview}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-xs hover:brightness-105 cursor-pointer"
              title="Thăm thành phố và làm bài như học sinh để kiểm tra bộ đề"
            >
              <Eye className="h-4 w-4" />
              Kiểm tra như Học sinh
            </button>

            <button
              type="button"
              onClick={onExitToRoleSelect}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Đăng xuất
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-4 pb-2.5">
          <button
            type="button"
            onClick={() => setActiveTab('stats')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition cursor-pointer ${
              activeTab === 'stats'
                ? 'bg-violet-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <BarChart3 className="h-4 w-4" />
            Thống kê &amp; Học sinh ({students.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('questions')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition cursor-pointer ${
              activeTab === 'questions'
                ? 'bg-violet-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <BookOpenCheck className="h-4 w-4" />
            Ngân hàng câu hỏi ({questions.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('attempts')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition cursor-pointer ${
              activeTab === 'attempts'
                ? 'bg-violet-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <ClipboardList className="h-4 w-4" />
            Dữ liệu làm bài ({attempts.length})
          </button>
          <button type="button" onClick={() => setActiveTab('settings')}
            className={`rounded-xl px-4 py-2 text-xs font-extrabold ${activeTab === 'settings' ? 'bg-violet-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
            Cấu hình trò chơi
          </button>
          <button type="button" onClick={() => setActiveTab('question-report')} aria-pressed={activeTab === 'question-report'}
            className="rounded-xl bg-slate-100 px-4 py-2 text-xs font-extrabold aria-pressed:bg-violet-600 aria-pressed:text-white">Câu hỏi hay sai</button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6">
        {loadError && activeTab !== 'settings' && <p role="alert" className="mb-4 text-sm text-rose-800">Không tải được dữ liệu. {loadError}</p>}
        {activeTab === 'settings' && <div className="grid gap-4 lg:grid-cols-2">
          <QuizTimingSettings lessons={lessons} />
          <EnergySettingsPanel />
          {user?.role === 'admin' && <><CitySettingsPanel /><EnvironmentSettingsPanel /><BoardSettingsPanel /><HintSettingsPanel /></>}
        </div>}
        {/* TAB 1: THỐNG KÊ & HỌC SINH */}
        {activeTab === 'question-report' && <QuestionReportPanel students={students} lessons={lessons} />}
        {activeTab === 'stats' && (
          <div className="space-y-6">
            {/* KPI Cards */}
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                  <span>Học sinh tham gia</span>
                  <Users className="h-4 w-4 text-sky-600" />
                </div>
                <div className="mt-2 text-2xl font-extrabold text-slate-900">
                  {summaryStats.totalStudents}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">Hồ sơ đang hoạt động</div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                  <span>Lượt làm gần đây</span>
                  <ClipboardList className="h-4 w-4 text-violet-600" />
                </div>
                <div className="mt-2 text-2xl font-extrabold text-slate-900">
                  {summaryStats.totalAttempts}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">Có lưu chi tiết từng câu</div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                  <span>Tỷ lệ trả lời đúng TB</span>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                </div>
                <div className="mt-2 text-2xl font-extrabold text-emerald-700">
                  {summaryStats.avgAccuracy}%
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">Trên tổng số câu đã nộp</div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                  <span>Chỉ số Xanh trung bình</span>
                  <span className="text-sm">🌱</span>
                </div>
                <div className="mt-2 text-2xl font-extrabold text-sky-700">
                  {summaryStats.avgGreen}%
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">Mục tiêu an toàn ≥ 50%</div>
              </div>
            </div>

            {/* Thống kê theo 7 khu vực bài học */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
              <h2 className="mb-3 text-sm font-extrabold text-slate-900">
                Thống kê kết quả theo 7 khu vực bài học trong thành phố
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {zoneBreakdown.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-slate-900">{item.label}</span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-slate-600">
                        {item.badge}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-xs">
                      <span className="text-slate-500">{item.attemptsCount} lượt nộp</span>
                      <span className="font-extrabold text-emerald-700">
                        {item.accuracy !== null ? `${item.accuracy}% đúng` : 'Chưa có lượt'}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-emerald-500"
                        style={{ width: `${item.accuracy ?? 0}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Bảng chi tiết học sinh */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
                <h2 className="text-sm font-extrabold text-slate-900">
                  Bảng theo dõi tiến độ từng học sinh
                </h2>
                <span className="text-xs text-slate-500">
                  Nhấn &quot;Xem bài làm&quot; để kiểm tra từng câu trả lời
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] font-extrabold uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Học sinh</th>
                      <th className="px-4 py-3">Lớp</th>
                      <th className="px-4 py-3">Bài hoàn thành</th>
                      <th className="px-4 py-3">Công trình</th>
                      <th className="px-4 py-3">Môi trường xanh</th>
                      <th className="px-4 py-3">Xu</th>
                      <th className="px-4 py-3">Điểm Đồ Sộ</th>
                      <th className="px-4 py-3 text-right">Kiểm tra</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {students.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-bold text-slate-900">{s.name}</td>
                        <td className="px-4 py-3 text-slate-600">{s.className}</td>
                        <td className="px-4 py-3 font-semibold text-sky-700">
                          {mathCompletions(s.completedZoneIds).length}/{lessons.length} bài
                        </td>
                        <td className="px-4 py-3 text-slate-700">{s.buildings.length} công trình</td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2 py-0.5 font-bold ${
                              s.greenIndex < 50
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {s.greenIndex}%
                          </span>
                        </td>
                        <td className="px-4 py-3 font-bold text-amber-700">{s.coins}</td>
                        <td className="px-4 py-3 font-extrabold text-violet-700">
                          {s.competitionScore}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleInspectStudentAttempts(s.id)}
                            className="rounded-lg bg-violet-50 px-2.5 py-1 text-[11px] font-bold text-violet-700 hover:bg-violet-100 cursor-pointer"
                          >
                            Xem bài làm
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: NGÂN HÀNG CÂU HỎI */}
        {activeTab === 'questions' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Tìm nội dung câu hỏi hoặc chủ đề..."
                    className="w-64 rounded-xl border border-slate-300 py-2 pr-3 pl-9 text-xs outline-none focus:border-violet-500"
                  />
                </div>

                <select
                  aria-label="Chương trình câu hỏi"
                  value={bankFilter} onChange={(event) => {
                    setBankFilter(event.target.value as typeof bankFilter);
                    setZoneFilter('all');
                  }} className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                >
                  <option value="math">Ngân hàng Toán hiện tại</option>
                  <option value="review">Cần xác minh</option>
                  <option value="archive">Ngân hàng cũ</option>
                </select>
                {bankFilter !== 'archive' && <select
                  aria-label="Lọc theo bài học"
                  value={zoneFilter}
                  onChange={(e) => setZoneFilter(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                >
                  <option value="all">Tất cả khu vực</option>
                  {lessons.filter(({ id }) => id !== MATH_REVIEW_LESSON).map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
                </select>}

                <select
                  value={diffFilter}
                  onChange={(e) => setDiffFilter(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                >
                  <option value="all">Tất cả độ khó</option>
                  <option value="easy">Dễ</option>
                  <option value="medium">Trung bình</option>
                  <option value="hard">Nâng cao</option>
                </select>
              </div>

              <button
                type="button"
                onClick={() => {
                  setEditingQuestion(null);
                  setShowQuestionModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
              >
                <PlusCircle className="h-4 w-4" />
                Thêm câu hỏi mới
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {filteredQuestions.map((q) => (
                <div
                  key={q.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
                >
                  <div>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-extrabold">
                        <span className="rounded-full bg-sky-100 px-2 py-0.5 text-sky-800">
                          {q.curriculumVersion === MATH_CURRICULUM
                            ? lessons.find(({ id }) => id === (q.lessonId ?? q.zoneId))?.title
                            : q.zone === 'lesson'
                            ? `Bài học: ${q.lessonTopic ?? 'Chung'}`
                            : q.zone === 'synthesis'
                              ? 'Tổng hợp'
                              : 'Thi đấu'}
                        </span>
                        {q.status === 'needsReview' && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-900">Cần xác minh</span>}
                        {q.status === 'inactive' && <span className="rounded-full bg-slate-100 px-2 py-0.5">Tạm ẩn</span>}
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">
                          {q.difficulty === 'easy'
                            ? 'Dễ'
                            : q.difficulty === 'medium'
                              ? 'Trung bình'
                              : 'Nâng cao'}
                        </span>
                        {q.createdBy === 'teacher' && (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-700">
                            GV tạo
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingQuestion(q);
                            setShowQuestionModal(true);
                          }}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-violet-700 cursor-pointer"
                          title="Chỉnh sửa câu hỏi"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteQuestion(q.id)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          title="Xóa câu hỏi"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="text-sm font-bold text-slate-900"><QuestionContent prompt={q.prompt} blocks={q.blocks} /></div>

                    <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {q.options.map((opt, idx) => (
                        <div
                          key={idx}
                          className={`rounded-xl border px-2.5 py-1.5 text-xs ${
                            idx === q.correctIndex
                              ? 'border-emerald-300 bg-emerald-50 font-bold text-emerald-900'
                              : 'border-slate-100 bg-slate-50 text-slate-700'
                          }`}
                        >
                          {String.fromCharCode(65 + idx)}. {opt}
                        </div>
                      ))}
                    </div>
                  </div>

                  {q.explanation && (
                    <p className="mt-2.5 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                      💡 {q.explanation}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: KIỂM TRA DỮ LIỆU LÀM BÀI CHI TIẾT */}
        {activeTab === 'attempts' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Danh sách lượt làm bài bên trái */}
            <div className="space-y-3 lg:col-span-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
                <label className="block">
                  <span className="mb-1 block text-[11px] font-extrabold text-slate-600">
                    Lọc theo học sinh
                  </span>
                  <select
                    value={attemptStudentFilter}
                    onChange={(e) => setAttemptStudentFilter(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                  >
                    <option value="all">Tất cả học sinh ({attempts.length} lượt)</option>
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} (Lớp {s.className})
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="space-y-2">
                {filteredAttempts.length === 0 ? (
                  <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
                    Chưa có lượt làm bài nào cho bộ lọc này.
                  </div>
                ) : (
                  filteredAttempts.map((att) => {
                    const active = selectedAttempt?.id === att.id;
                    return (
                      <button
                        key={att.id}
                        type="button"
                        onClick={() => setSelectedAttempt(att)}
                        className={`w-full rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                          active
                            ? 'border-violet-500 bg-violet-50/70 ring-2 ring-violet-200'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-slate-900">
                            {att.studentName} • Lớp {att.className}
                          </span>
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-extrabold text-emerald-800">
                            {att.correctCount}/{att.totalQuestions} đúng
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[11px] text-slate-600">
                          <span>{att.zoneTitle}</span>
                          <span>{new Date(att.completedAt).toLocaleString('vi-VN')}</span>
                        </div>
                        {att.questionSource === 'builtin' && <span className="text-[10px] font-bold text-violet-700">Luyện tập MATHZONE</span>}
                        {att.isTeacherPreview && (
                          <span className="mt-1 inline-block rounded-full bg-violet-200 px-2 py-0.5 text-[10px] font-bold text-violet-900">
                            Lượt làm thử của Giáo viên
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Chi tiết từng câu trả lời bên phải */}
            <div className="lg:col-span-7">
              {selectedAttempt ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                  <div className="mb-4 border-b border-slate-100 pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-base font-extrabold text-slate-900">
                          Chi tiết bài làm: {selectedAttempt.studentName} (Lớp{' '}
                          {selectedAttempt.className})
                        </h3>
                        <p className="text-xs text-slate-500">
                          {selectedAttempt.zoneTitle} • Nộp lúc{' '}
                          {new Date(selectedAttempt.completedAt).toLocaleString('vi-VN')}
                        </p>
                      </div>
                      <div className="flex gap-2 text-xs font-extrabold">
                        <span className="rounded-xl bg-amber-50 px-3 py-1.5 text-amber-800">
                          +{selectedAttempt.coinsEarned} xu
                        </span>
                        <span className="rounded-xl bg-violet-50 px-3 py-1.5 text-violet-800">
                          +{selectedAttempt.scoreEarned} Đồ Sộ
                        </span>
                      </div>
                    </div>
                  </div>

                  {selectedAttempt.answers.length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-500">
                      Không có dữ liệu chi tiết từng câu cho lượt này.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {selectedAttempt.answers.map((ans, idx) => (
                        <div
                          key={`${ans.questionId}-${idx}`}
                          className={`rounded-2xl border p-3.5 ${
                            ans.isCorrect
                              ? 'border-emerald-200 bg-emerald-50/40'
                              : 'border-rose-200 bg-rose-50/40'
                          }`}
                        >
                          <div className="mb-2 flex items-start justify-between gap-2">
                            <p className="text-xs font-extrabold text-slate-900">
                              Câu {idx + 1}
                            </p>
                            {ans.isCorrect ? (
                              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                                <CheckCircle2 className="h-3 w-3" /> Đúng
                              </span>
                            ) : (
                              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-extrabold text-rose-700">
                                <XCircle className="h-3 w-3" /> {ans.status === 'skipped' ? 'Bỏ qua' : ans.status === 'unanswered' ? 'Chưa trả lời' : 'Sai'}
                              </span>
                            )}
                          </div>
                          <QuestionContent prompt={ans.prompt} blocks={ans.blocks} />

                          <div className="space-y-1 text-xs">
                            <div className="text-slate-700">
                              <strong>{ans.status === 'skipped' ? 'Đã bỏ qua' : ans.status === 'unanswered' ? 'Chưa trả lời' : 'Học sinh chọn:'}</strong>{' '}
                              {ans.selectedIndex != null && <span className={ans.isCorrect ? 'font-bold text-emerald-700' : 'font-bold text-rose-700'}>
                                {String.fromCharCode(65 + ans.selectedIndex)}. {ans.options[ans.selectedIndex] ?? ''}
                              </span>}
                              {ans.status === 'skipped' && ans.firstSelectedIndex != null && (
                                <span> · Lần đầu chọn: {ans.options[ans.firstSelectedIndex]}</span>
                              )}
                            </div>
                            {!ans.isCorrect && (
                              <div className="text-emerald-800">
                                <strong>Đáp án đúng:</strong>{' '}
                                {String.fromCharCode(65 + ans.correctIndex)}.{' '}
                                {ans.options[ans.correctIndex] ?? ''}
                              </div>
                            )}
                            {(ans.freeHintUsed || ans.paidHintUsed) && <p className="text-slate-600">
                              Đã dùng gợi ý{ans.paidHintUsed ? ' · ' + ans.hintCost + ' xu' : ''}
                              {ans.firstSelectedIndex != null && ' · Lần đầu: ' + ans.options[ans.firstSelectedIndex]}
                            </p>}
                            {ans.explanation && <p className="text-slate-600">{ans.explanation}</p>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
                  Chọn một lượt làm bài ở cột bên trái để kiểm tra chi tiết câu trả lời của học
                  sinh.
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {showQuestionModal && (
        <TeacherQuestionModal
          lessons={lessons}
          initialQuestion={editingQuestion}
          onSaved={loadAllData}
          onClose={() => {
            setShowQuestionModal(false);
            setEditingQuestion(null);
          }}
        />
      )}
    </div>
  );
};
