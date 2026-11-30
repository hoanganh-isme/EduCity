import React, { useState } from 'react';
import {
  BatteryCharging,
  Building2,
  Coins,
  Dices,
  Eye,
  Leaf,
  LogOut,
  Pencil,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GAME_RULES } from '../constants/gameConfig';
import { isFirebaseConfigured } from '../lib/firebase';
import { StudentProfile } from '../types/game';

interface TopHudProps {
  student: StudentProfile;
  myRank: number | null;
  soundOn: boolean;
  isTeacherPreview?: boolean;
  onToggleSound: () => void;
  onRestEnergy: () => void;
  onOpenDiceGame: () => void;
  onOpenLeaderboard: () => void;
  onUpdateIdentity: (name: string, className: string) => Promise<void>;
  onExitToRoleSelect: () => void;
  onReturnToTeacher?: () => void;
}

/**
 * Thanh trạng thái trên cùng (HUD) phong cách game Đảo Xanh sinh động
 */
export const TopHud: React.FC<TopHudProps> = React.memo(
  ({
    student,
    myRank,
    soundOn,
    isTeacherPreview,
    onToggleSound,
    onRestEnergy,
    onOpenDiceGame,
    onOpenLeaderboard,
    onUpdateIdentity,
    onExitToRoleSelect,
    onReturnToTeacher,
  }) => {
    const [editing, setEditing] = useState(false);
    const [draftName, setDraftName] = useState(student.name);
    const [draftClass, setDraftClass] = useState(student.className);

    const isGreenDanger = student.greenIndex < GAME_RULES.GREEN_THRESHOLD;
    const isExhausted = student.energy <= 0;

    const handleSaveIdentity = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!draftName.trim() || !draftClass.trim()) return;
      await onUpdateIdentity(draftName, draftClass);
      setEditing(false);
    };

    return (
      <header className="sticky top-0 z-30 border-b border-white/60 bg-white/95 backdrop-blur-md shadow-sm">
        {isTeacherPreview && (
          <div className="bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-1.5 text-white">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-1.5 font-semibold">
                <Eye className="h-3.5 w-3.5" />
                Chế độ Giáo viên đang làm thử như Học sinh (dữ liệu thật của lớp không bị ảnh hưởng)
              </span>
              {onReturnToTeacher && (
                <button
                  type="button"
                  onClick={onReturnToTeacher}
                  className="rounded-lg bg-white px-3 py-1 text-[11px] font-extrabold text-violet-700 shadow-xs hover:bg-violet-50 cursor-pointer"
                >
                  Quay lại Màn hình Giáo viên
                </button>
              )}
            </div>
          </div>
        )}

        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          {/* Thương hiệu & Tên Thị trưởng */}
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-sky-600 text-lg text-white shadow-sm">
              🏝️
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <h1 className="text-base font-extrabold tracking-tight text-slate-900">EduCity</h1>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                  Chương 1
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    isFirebaseConfigured
                      ? 'bg-sky-100 text-sky-700'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {isFirebaseConfigured ? 'Firestore Live' : 'Demo Local'}
                </span>
              </div>

              {editing ? (
                <form onSubmit={handleSaveIdentity} className="mt-0.5 flex items-center gap-1.5">
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    className="w-24 rounded-md border border-slate-300 px-1.5 py-0.5 text-xs"
                  />
                  <input
                    type="text"
                    value={draftClass}
                    onChange={(e) => setDraftClass(e.target.value)}
                    className="w-14 rounded-md border border-slate-300 px-1.5 py-0.5 text-xs"
                  />
                  <button
                    type="submit"
                    className="rounded-md bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white cursor-pointer"
                  >
                    Lưu
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-1 text-xs text-slate-600">
                  <span>
                    Thị trưởng: <strong className="text-slate-900">{student.name}</strong> •{' '}
                    <span className="font-semibold text-sky-700">{student.className}</span>
                  </span>
                  {!isTeacherPreview && (
                    <button
                      type="button"
                      onClick={() => {
                        setDraftName(student.name);
                        setDraftClass(student.className);
                        setEditing(true);
                      }}
                      className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                      title="Đổi tên Thị trưởng / Lớp"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Các pill chỉ số tài nguyên ở giữa giống ảnh mẫu */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Xu vàng */}
            <div className="flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 shadow-2xs">
              <Coins className="h-4 w-4 text-amber-500" />
              <span className="text-sm font-extrabold text-amber-900">{student.coins}</span>
            </div>

            {/* Kim cương */}
            <div
              className="flex items-center gap-1.5 rounded-full border border-cyan-200 bg-cyan-50 px-3 py-1.5 shadow-2xs"
              title="Kim cương dùng để nâng cấp nhanh công trình"
            >
              <span className="text-sm leading-none">💎</span>
              <span className="text-sm font-extrabold text-cyan-900">
                {student.diamonds ?? GAME_RULES.INITIAL_DIAMONDS}
              </span>
            </div>

            {/* Năng lượng */}
            <div className="flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-1.5 shadow-2xs">
              <BatteryCharging className={`h-4 w-4 ${isExhausted ? 'text-rose-500' : 'text-sky-500'}`} />
              <span className={`text-xs font-extrabold ${isExhausted ? 'text-rose-700' : 'text-sky-900'}`}>
                {student.energy}/{student.maxEnergy} NL
              </span>
              {student.energy < student.maxEnergy && (
                <button
                  type="button"
                  onClick={onRestEnergy}
                  className="ml-0.5 inline-flex items-center gap-0.5 rounded-full bg-sky-600 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-sky-700 cursor-pointer"
                  title="Nghỉ ngơi hồi đầy năng lượng"
                >
                  <Sparkles className="h-2.5 w-2.5" />
                  Hồi
                </button>
              )}
            </div>

            {/* Môi trường xanh */}
            <div
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 shadow-2xs ${
                isGreenDanger
                  ? 'border-rose-300 bg-rose-50 text-rose-700 animate-pulse'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
              title={
                isGreenDanger
                  ? `Cảnh báo dưới 50%: bị trừ ${GAME_RULES.POLLUTION_PENALTY_COINS} xu sau mỗi bài!`
                  : 'Chỉ số môi trường xanh của đảo'
              }
            >
              <Leaf className="h-4 w-4" />
              <span className="text-xs font-extrabold">{student.greenIndex}% Xanh</span>
            </div>

            {/* Điểm Đồ Sộ / Thi đua */}
            <div className="flex items-center gap-1.5 rounded-full border border-violet-200 bg-violet-50 px-3 py-1.5 shadow-2xs">
              <Building2 className="h-4 w-4 text-violet-600" />
              <span className="text-xs font-extrabold text-violet-900">
                {student.competitionScore} <span className="font-semibold text-violet-600">Đồ Sộ</span>
              </span>
            </div>
          </div>

          {/* Cụm nút hành động bên phải */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenDiceGame}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-orange-500 to-amber-500 px-3.5 py-1.5 text-xs font-extrabold text-white shadow-sm transition hover:brightness-105 cursor-pointer"
            >
              <Dices className="h-4 w-4" />
              Board Game
              <span className="rounded-full bg-white/25 px-1.5 py-0.5 text-[11px]">
                {student.diceTurns}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenLeaderboard}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 px-3.5 py-1.5 text-xs font-extrabold text-white shadow-sm transition hover:brightness-105 cursor-pointer"
            >
              <Trophy className="h-4 w-4" />
              Xếp Hạng
              {myRank !== null && (
                <span className="rounded-full bg-white/25 px-1.5 py-0.5 text-[11px]">#{myRank}</span>
              )}
            </button>

            <button
              type="button"
              onClick={onToggleSound}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 cursor-pointer"
              title={soundOn ? 'Tắt âm thanh hiệu ứng' : 'Bật âm thanh hiệu ứng'}
            >
              {soundOn ? <Volume2 className="h-4 w-4 text-sky-600" /> : <VolumeX className="h-4 w-4" />}
            </button>

            {!isTeacherPreview && (
              <button
                type="button"
                onClick={onExitToRoleSelect}
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                title="Đổi vai trò Học sinh / Giáo viên"
              >
                <LogOut className="h-3.5 w-3.5" />
                Đổi vai trò
              </button>
            )}
          </div>
        </div>
      </header>
    );
  }
);

TopHud.displayName = 'TopHud';
