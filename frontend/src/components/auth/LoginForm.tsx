import React, { useState } from 'react';
import { Eye, EyeOff, Loader2, LogIn, ShieldCheck, User } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { validateUsername } from '../../services/authService';

interface LoginFormProps {
  onSwitchToRegister: () => void;
  onSwitchToTeacherLogin: () => void;
  successBanner?: string | null;
}

/** Màn hình Đăng nhập bằng Username và Password */
export const LoginForm: React.FC<LoginFormProps> = ({
  onSwitchToRegister,
  onSwitchToTeacherLogin,
  successBanner,
}) => {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const usernameError = validateUsername(username);
    if (usernameError) {
      setError(usernameError);
      return;
    }
    if (!password) {
      setError('Vui lòng nhập mật khẩu.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await login(username, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng nhập thất bại. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-[#8c68bd] via-[#9c78cc] to-[#7451a8] p-4">
      <div className="pointer-events-none absolute top-14 left-12 h-10 w-28 rounded-full bg-white/15 blur-[1px] animate-cloud-slow" />
      <div className="pointer-events-none absolute bottom-16 right-16 h-12 w-36 rounded-full bg-white/15 blur-[1px] animate-cloud-slow" />

      <div className="w-full max-w-md rounded-3xl border border-white/40 bg-white/95 p-6 shadow-2xl backdrop-blur-md sm:p-8 animate-pop-in">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-sky-600 text-3xl text-white shadow-md animate-float-slow">
            🏝️
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Đăng nhập EduCity
          </h1>
          <p className="mt-1 text-xs text-slate-600 sm:text-sm">
            Nhập tên tài khoản và mật khẩu để vào Thành phố Đảo Xanh
          </p>
        </div>

        {successBanner && (
          <div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
            {successBanner}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block">
            <span className="mb-1 block text-xs font-bold text-slate-700">Tên tài khoản (Username)</span>
            <div className="relative">
              <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                autoComplete="username"
                disabled={submitting}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Ví dụ: hoanganh"
                className="w-full rounded-xl border border-slate-300 py-2.5 pr-3.5 pl-10 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50"
              />
            </div>
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-bold text-slate-700">Mật khẩu</span>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                disabled={submitting}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu..."
                className="w-full rounded-xl border border-slate-300 py-2.5 pr-10 pl-3.5 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50"
              />
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute top-1/2 right-3 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-600 py-3 text-sm font-extrabold text-white shadow-md transition hover:brightness-105 disabled:opacity-60 cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Đang đăng nhập...
              </>
            ) : (
              <>
                <LogIn className="h-4 w-4" />
                Đăng nhập
              </>
            )}
          </button>
        </form>

        <div className="mt-5 space-y-3 border-t border-slate-100 pt-4 text-center text-xs text-slate-600">
          <div>
            Chưa có tài khoản?{' '}
            <button
              type="button"
              disabled={submitting}
              onClick={onSwitchToRegister}
              className="font-extrabold text-emerald-600 hover:text-emerald-700 hover:underline cursor-pointer"
            >
              Đăng ký
            </button>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onSwitchToTeacherLogin}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50/70 py-2.5 text-xs font-extrabold text-violet-700 transition hover:bg-violet-100/80 cursor-pointer"
          >
            <ShieldCheck className="h-4 w-4" />
            Chuyển sang trang đăng nhập Giáo viên
          </button>
        </div>
      </div>
    </div>
  );
};
