import React, { useState } from 'react';
import { GraduationCap, ShieldCheck, Sparkles, UserCheck } from 'lucide-react';
import { GAME_RULES } from '../constants/gameConfig';
import { UserRole } from '../types/game';

interface StudentOnboardingModalProps {
  onSelectStudent: (name: string, className: string) => Promise<void>;
  onSelectTeacher: () => void;
}

/** Màn hình chào chọn vai trò (Học sinh hoặc Giáo viên) */
export const StudentOnboardingModal: React.FC<StudentOnboardingModalProps> = ({
  onSelectStudent,
  onSelectTeacher,
}) => {
  const [selectedRole, setSelectedRole] = useState<UserRole>('student');
  const [name, setName] = useState('');
  const [className, setClassName] = useState('5A1');
  const [teacherPin, setTeacherPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleJoinStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !className.trim()) return;
    setLoading(true);
    try {
      await onSelectStudent(name, className);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickDemoStudent = async () => {
    setLoading(true);
    try {
      await onSelectStudent('Minh Khôi', '5A1');
    } finally {
      setLoading(false);
    }
  };

  const handleEnterTeacher = (e: React.FormEvent) => {
    e.preventDefault();
    if (teacherPin.trim() !== GAME_RULES.TEACHER_PIN) {
      setPinError(`Mã PIN chưa đúng (Gợi ý Demo: ${GAME_RULES.TEACHER_PIN}).`);
      return;
    }
    setPinError(null);
    onSelectTeacher();
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-[#8c68bd] via-[#9c78cc] to-[#7451a8] p-4">
      {/* Mây trang trí */}
      <div className="pointer-events-none absolute top-14 left-12 h-10 w-28 rounded-full bg-white/15 blur-[1px] animate-cloud-slow" />
      <div className="pointer-events-none absolute bottom-16 right-16 h-12 w-36 rounded-full bg-white/15 blur-[1px] animate-cloud-slow" />

      <div className="w-full max-w-2xl rounded-3xl border border-white/40 bg-white/95 p-6 shadow-2xl backdrop-blur-md sm:p-8 animate-pop-in">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-sky-600 text-3xl text-white shadow-md animate-float-slow">
            🏝️
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Chào mừng đến với MATHZONE
          </h1>
          <p className="mt-1 text-xs text-slate-600 sm:text-sm">
            Chọn vai trò để bắt đầu xây dựng thành phố xanh hoặc quản lý lớp học
          </p>
        </div>

        {/* Bộ chọn 2 vai trò riêng biệt */}
        <div className="mb-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              setSelectedRole('student');
              setPinError(null);
            }}
            className={`flex items-center gap-3 rounded-2xl border-2 p-3.5 text-left transition cursor-pointer ${
              selectedRole === 'student'
                ? 'border-emerald-500 bg-emerald-50/80 shadow-sm'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-white">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-slate-900">Học sinh</div>
              <div className="text-[11px] text-slate-600">Khám phá thành phố, làm bài &amp; xây nhà</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedRole('teacher');
              setPinError(null);
            }}
            className={`flex items-center gap-3 rounded-2xl border-2 p-3.5 text-left transition cursor-pointer ${
              selectedRole === 'teacher'
                ? 'border-violet-500 bg-violet-50/80 shadow-sm'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-slate-900">Giáo viên</div>
              <div className="text-[11px] text-slate-600">Thống kê, thêm câu hỏi &amp; kiểm tra</div>
            </div>
          </button>
        </div>

        {selectedRole === 'student' ? (
          <div className="space-y-3">
            <form onSubmit={handleJoinStudent} className="space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-xs font-bold text-slate-700">
                    Họ và tên Thị trưởng (Học sinh)
                  </span>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ví dụ: Minh Khôi"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-bold text-slate-700">Lớp</span>
                  <input
                    type="text"
                    required
                    value={className}
                    onChange={(e) => setClassName(e.target.value)}
                    placeholder="Ví dụ: 5A1"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-600 py-3 text-sm font-extrabold text-white shadow-md transition hover:brightness-105 cursor-pointer"
              >
                <Sparkles className="h-4 w-4" />
                {loading ? 'Đang khởi tạo thành phố...' : 'Bắt đầu khám phá thành phố'}
              </button>
            </form>

            <button
              type="button"
              disabled={loading}
              onClick={handleQuickDemoStudent}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100 cursor-pointer"
            >
              Vào nhanh với tài khoản Demo (Thị trưởng Minh Khôi • Lớp 5A1)
            </button>
          </div>
        ) : (
          <form onSubmit={handleEnterTeacher} className="space-y-3.5">
            <div className="rounded-2xl border border-violet-200 bg-violet-50/70 p-3.5 text-xs text-violet-900">
              <strong>Màn hình Giáo viên riêng biệt:</strong> Xem thống kê lớp học, quản lý &amp;
              thêm ngân hàng câu hỏi, kiểm tra chi tiết từng bài làm và dùng chế độ{' '}
              <em>Làm thử như học sinh</em>.
            </div>

            <label className="block">
              <span className="mb-1 block text-xs font-bold text-slate-700">
                Mã PIN Giáo viên (Mặc định Demo: <code className="text-violet-700">1234</code>)
              </span>
              <input
                type="password"
                value={teacherPin}
                onChange={(e) => setTeacherPin(e.target.value)}
                placeholder="Nhập mã PIN giáo viên..."
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-violet-500"
              />
            </label>

            {pinError && (
              <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                {pinError}
              </div>
            )}

            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="submit"
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 py-3 text-sm font-extrabold text-white shadow-md transition hover:brightness-105 cursor-pointer"
              >
                <UserCheck className="h-4 w-4" />
                Vào Bảng điều khiển Giáo viên
              </button>
              <button
                type="button"
                onClick={onSelectTeacher}
                className="rounded-xl border border-violet-200 bg-white px-4 py-3 text-xs font-bold text-violet-700 hover:bg-violet-50 cursor-pointer"
              >
                Vào nhanh Demo
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
