import React from 'react';
import { RefreshCw, Trophy } from 'lucide-react';
import { LeaderboardEntry } from '../types/game';

interface LeaderboardPanelProps {
  entries: LeaderboardEntry[];
  currentStudentId: string;
  loading: boolean;
  onRefresh: () => void;
}

/** Bảng xếp hạng học sinh theo điểm thi đua */
export const LeaderboardPanel: React.FC<LeaderboardPanelProps> = React.memo(
  ({ entries, currentStudentId, loading, onRefresh }) => {
    return (
      <aside className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
              <Trophy className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">Bảng xếp hạng</h2>
              <p className="text-[11px] text-slate-500">Top kiến trúc sư nhí EduCity</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Làm mới
          </button>
        </div>

        <div className="space-y-2">
          {entries.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              Chưa có dữ liệu xếp hạng.
            </p>
          ) : (
            entries.map((entry, idx) => {
              const isMe = entry.id === currentStudentId;
              return (
                <div
                  key={entry.id}
                  className={`flex items-center justify-between rounded-2xl border px-3 py-2.5 ${
                    isMe
                      ? 'border-sky-300 bg-sky-50/80'
                      : 'border-slate-100 bg-slate-50/60'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-extrabold ${
                        idx === 0
                          ? 'bg-amber-400 text-white'
                          : idx === 1
                            ? 'bg-slate-400 text-white'
                            : idx === 2
                              ? 'bg-orange-400 text-white'
                              : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        {entry.name} {isMe && <span className="text-sky-600">(Bạn)</span>}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Lớp {entry.className} • {entry.buildingCount} công trình • 🌱 {entry.greenIndex}%
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-xs font-extrabold text-violet-700">
                      {entry.competitionScore} đ
                    </div>
                    <div className="text-[10px] font-medium text-amber-700">{entry.coins} xu</div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>
    );
  }
);

LeaderboardPanel.displayName = 'LeaderboardPanel';
