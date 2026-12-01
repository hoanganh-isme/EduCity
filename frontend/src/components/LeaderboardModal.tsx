import React from 'react';
import { Building2, Eye, Heart, RefreshCw, Trophy, X } from 'lucide-react';
import { GAME_RULES, getMayorTitle } from '../constants/gameConfig';
import { LeaderboardEntry } from '../types/game';

interface LeaderboardModalProps {
  entries: LeaderboardEntry[];
  currentStudentId: string;
  likedStudentIds: string[];
  loading: boolean;
  error?: string;
  onRefresh: () => void;
  onVisitStudent: (studentId: string) => void;
  onClose: () => void;
}

const AVATARS = ['🧑‍🎓', '👩‍🎓', '🧑‍🚀', '👩‍🔬', '🧑‍🌾'];

function getAvatarForId(id: string): string {
  let sum = 0;
  for (let i = 0; i < id.length; i += 1) sum += id.charCodeAt(i);
  return AVATARS[sum % AVATARS.length];
}

/** Modal Bảng Xếp Hạng Thành Phố giống ảnh mẫu (Top 3 Podium + Thăm thành phố bạn học) */
export const LeaderboardModal: React.FC<LeaderboardModalProps> = React.memo(
  ({
    entries,
    currentStudentId,
    likedStudentIds,
    loading,
    error,
    onRefresh,
    onVisitStudent,
    onClose,
  }) => {
    const likedSet = new Set(likedStudentIds);
    const top1 = entries[0];
    const top2 = entries[1];
    const top3 = entries[2];

    const podiumOrder = [
      top2 ? { entry: top2, rank: 2 } : null,
      top1 ? { entry: top1, rank: 1 } : null,
      top3 ? { entry: top3, rank: 3 } : null,
    ].filter(Boolean) as { entry: LeaderboardEntry; rank: 1 | 2 | 3 }[];

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-xs sm:p-4">
        <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white shadow-2xl animate-pop-in">
          {/* Header tím -> hồng */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-500 px-6 py-4 text-white">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/20 text-amber-300 backdrop-blur-xs">
                <Trophy className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold sm:text-lg">Bảng Xếp Hạng Lớp Học</h3>
                <p className="text-xs text-white/90">
                  Đua Điểm Đồ Sộ • Ghé thăm thành phố &amp; thả tim nhận +{GAME_RULES.HEART_REWARD_COINS} Xu!
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onRefresh}
                disabled={loading}
                className="inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/30 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                Làm mới
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 text-white hover:bg-white/30 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="p-5">
            {error && <p role="alert" className="mb-4 rounded-xl bg-rose-50 p-2 text-sm text-rose-800">{error}</p>}
            {/* Top 3 Podium */}
            {podiumOrder.length > 0 && (
              <div className="mb-6 grid grid-cols-3 items-end gap-3">
                {podiumOrder.map(({ entry, rank }) => {
                  const isMe = entry.id === currentStudentId;
                  const isFirst = rank === 1;
                  return (
                    <div
                      key={entry.id}
                      onClick={() => !isMe && onVisitStudent(entry.id)}
                      className={`flex flex-col items-center rounded-2xl border p-3 text-center transition ${
                        isFirst
                          ? 'border-amber-300 bg-amber-50/75 py-4 shadow-sm'
                          : 'border-slate-200 bg-slate-50/60'
                      } ${!isMe ? 'hover:-translate-y-0.5 hover:shadow-md cursor-pointer' : ''}`}
                    >
                      <span
                        className={`mb-2 flex h-7 w-7 items-center justify-center rounded-full text-xs font-extrabold text-white shadow-xs ${
                          rank === 1
                            ? 'bg-amber-400'
                            : rank === 2
                              ? 'bg-slate-400'
                              : 'bg-orange-400'
                        }`}
                      >
                        {rank}
                      </span>

                      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-2xl shadow-2xs">
                        {getAvatarForId(entry.id)}
                      </div>

                      <div className="mt-2 line-clamp-1 text-xs font-extrabold text-slate-900 sm:text-sm">
                        {entry.name}
                      </div>
                      <div className="line-clamp-1 text-[10px] font-medium text-slate-500">
                        {getMayorTitle(entry.competitionScore)}
                      </div>

                      <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-violet-100/80 px-2.5 py-0.5 text-[11px] font-extrabold text-violet-800">
                        <Building2 className="h-3 w-3" />
                        {entry.competitionScore}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Header danh sách lớp & bộ đếm thả tim */}
            <div className="mb-3 flex items-center justify-between text-[11px] font-extrabold tracking-wide text-slate-500">
              <span>DANH SÁCH LỚP ({entries.length} HỌC SINH)</span>
              <span className="inline-flex items-center gap-1 text-rose-600">
                <Heart className="h-3.5 w-3.5 fill-rose-500 text-rose-500" />
                ĐÃ THẢ TIM: {likedStudentIds.length}/{GAME_RULES.MAX_HEARTS_PER_DAY}
              </span>
            </div>

            {/* Danh sách từng học sinh */}
            <div className="space-y-2">
              {entries.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">Chưa có dữ liệu xếp hạng.</p>
              ) : (
                entries.map((entry, idx) => {
                  const isMe = entry.id === currentStudentId;
                  const hasLiked = likedSet.has(entry.id);

                  return (
                    <div
                      key={entry.id}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 transition ${
                        isMe
                          ? 'border-sky-300 bg-sky-50/75 ring-1 ring-sky-200'
                          : 'border-slate-100 bg-white hover:border-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`w-6 text-center text-xs font-extrabold ${
                            idx === 0
                              ? 'text-amber-500'
                              : idx === 1
                                ? 'text-slate-500'
                                : idx === 2
                                  ? 'text-orange-500'
                                  : 'text-slate-400'
                          }`}
                        >
                          #{idx + 1}
                        </span>

                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-lg">
                          {getAvatarForId(entry.id)}
                        </div>

                        <div>
                          <div className="text-xs font-extrabold text-slate-900 sm:text-sm">
                            {entry.name}{' '}
                            {isMe && <span className="text-sky-600">(Bạn)</span>}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {getMayorTitle(entry.competitionScore)} • {entry.buildingCount} công trình • Lớp{' '}
                            {entry.className}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2.5 py-1 text-xs font-extrabold text-violet-800">
                          <Building2 className="h-3.5 w-3.5 text-violet-600" />
                          {entry.competitionScore}
                        </span>

                        {!isMe && (
                          <button
                            type="button"
                            onClick={() => onVisitStudent(entry.id)}
                            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-3 py-1.5 text-xs font-extrabold text-white shadow-xs transition hover:brightness-110 cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Thăm
                            {hasLiked && (
                              <Heart className="h-3.5 w-3.5 fill-rose-400 text-rose-400" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }
);

LeaderboardModal.displayName = 'LeaderboardModal';
