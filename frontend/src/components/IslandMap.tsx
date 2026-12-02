import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  Hammer,
  Heart,
  Plus,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import {
  BUILDING_CATALOG,
  GAME_RULES,
  getMayorTitle,
  ISLAND_PLOTS,
  ISLAND_ZONES,
  IslandZoneMeta,
} from '../constants/gameConfig';
import { BuiltStructure, VisitCity } from '../types/game';
import { mathCompletions } from '../types/mathBank';
import { accelerationCost, type BuildingJob, type ConstructionSettings, type Currency } from '../types/cityWorld';
import { playBuildSound, playCelebrationSound, playClickSound } from '../utils/soundEffects';
import { PlotBuildingSvg, TrophyPodiumSvg, ZoneBuildingSvg } from './IslandArtwork';
import { buildingSprite, Sprite } from '../game/sprites';
import { useDialogFocus } from '../game/useDialogFocus';

export interface IslandVisitMode {
  target: VisitCity;
  hasLiked: boolean;
  heartsUsed: number;
  maxHearts: number;
  onSendHeart: () => Promise<void>;
  onExitVisit: () => void;
}

interface IslandMapProps {
  studentName: string;
  buildings: BuiltStructure[];
  completedZoneIds: string[];
  coins: number;
  diamonds: number;
  competitionScore: number;
  visitMode?: IslandVisitMode | null;
  onSelectZone: (zone: IslandZoneMeta) => void;
  jobs: BuildingJob[];
  construction: ConstructionSettings;
  cityClockOffset: number;
  onConstruction: (order: { plotId: string; buildingType: string; expectedLevel: number; currency: Currency }) => Promise<boolean>;
  onAccelerate: (jobId: string) => Promise<void>;
  litter: Record<string, number>;
  plantedTrees: Record<string, number>;
  needsCleanup: boolean;
  onOpenCleanup: () => void;
  onOpenLeaderboard: () => void;
  onRefresh: () => void;
  renderScene?: (openPlot: (plotId: string) => void) => React.ReactNode;
}

const coinButton = 'w-full rounded-lg bg-amber-100 p-2 text-xs font-bold text-amber-950 hover:bg-amber-200 disabled:opacity-50';
const diamondButton = 'w-full rounded-lg bg-sky-600 p-2 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-50';
const signed = (n: number) => n > 0 ? '+' + n : String(n);
const formatDuration = (seconds: number) => {
  const rounded = Math.ceil(seconds);
  const minutes = Math.floor(rounded / 60);
  return minutes > 0 ? minutes + ' phút ' + rounded % 60 + ' giây' : rounded + ' giây';
};

/**
 * Bản đồ Đảo Thành Phố EduCity 2.5D sinh động giống ảnh tham chiếu
 */
export const IslandMap: React.FC<IslandMapProps> = React.memo(
  ({
    studentName,
    buildings,
    completedZoneIds,
    coins,
    diamonds,
    competitionScore,
    visitMode,
    onSelectZone,
    jobs,
    construction,
    cityClockOffset,
    onConstruction,
    onAccelerate,
    litter,
    plantedTrees,
    needsCleanup,
    onOpenCleanup,
    onOpenLeaderboard,
    onRefresh,
    renderScene,
  }) => {
    const [activePlotId, setActivePlotId] = useState<string | null>(null);
    const [buildingError, setBuildingError] = useState<string | null>(null);
    const [isBuilding, setIsBuilding] = useState(false);
    const [sendingHeart, setSendingHeart] = useState(false);
    const [floatingToast, setFloatingToast] = useState<string | null>(null);
    const dialogFocus = useDialogFocus<HTMLDivElement>(Boolean(activePlotId && renderScene), () => { if (!isBuilding) setActivePlotId(null); });

    const displayedBuildings = visitMode ? visitMode.target.buildings : buildings;
    const displayedCompletedIds = visitMode
      ? mathCompletions(visitMode.target.completedZoneIds)
      : completedZoneIds;
    const displayedName = visitMode ? visitMode.target.name : studentName;
    const displayedScore = visitMode ? visitMode.target.competitionScore : competitionScore;

    const builtMap = useMemo(() => {
      const map = new Map<string, BuiltStructure>();
      for (const b of displayedBuildings) map.set(b.plotId, b);
      return map;
    }, [displayedBuildings]);

    const completedSet = useMemo(() => new Set(displayedCompletedIds), [displayedCompletedIds]);
    const completedCount = displayedCompletedIds.length;
    const missionProgressPct = Math.round((completedCount / ISLAND_ZONES.length) * 100);

    const activeBuilt = activePlotId ? builtMap.get(activePlotId) : undefined;
    const activeJob = jobs.find((job) => job.plotId === activePlotId);
    const activeTier = activeBuilt ? construction.tiers[activeBuilt.buildingType]?.[activeBuilt.level] : undefined;
    const [now, setNow] = useState(() => Date.now() + cityClockOffset);
    useEffect(() => {
      if (!activeJob) return;
      const tick = () => setNow(Date.now() + cityClockOffset);
      tick();
      const timer = window.setInterval(tick, 1000);
      return () => window.clearInterval(timer);
    }, [activeJob, cityClockOffset]);
    const activePlotMeta = activePlotId
      ? ISLAND_PLOTS.find((p) => p.id === activePlotId)
      : undefined;

    const showToast = (msg: string) => {
      setFloatingToast(msg);
      setTimeout(() => setFloatingToast(null), 2200);
    };

    const handleOpenPlot = (plotId: string) => {
      playClickSound();
      if (visitMode) {
        const built = builtMap.get(plotId);
        if (built) {
          showToast(`${built.name} (Lv.${built.level}) trên đảo của ${visitMode.target.name}`);
        } else {
          showToast(`Ô đất trống trên đảo của ${visitMode.target.name}`);
        }
        return;
      }
      setBuildingError(null);
      setActivePlotId(plotId);
    };

    const handleSendHeart = async () => {
      if (!visitMode || sendingHeart) return;
      setSendingHeart(true);
      try {
        await visitMode.onSendHeart();
        playCelebrationSound();
        showToast(`❤️ Đã thả tim cho ${visitMode.target.name}! +${GAME_RULES.HEART_REWARD_COINS} Xu!`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Không thể thả tim.');
      } finally {
        setSendingHeart(false);
      }
    };

    const handleOrder = async (buildingType: string, expectedLevel: number, currency: Currency) => {
      if (!activePlotId || isBuilding) return;
      setBuildingError(null);
      setIsBuilding(true);
      try {
        const queued = await onConstruction({ plotId: activePlotId, buildingType, expectedLevel, currency });
        playBuildSound();
        showToast(queued ? 'Công trình đã bắt đầu thi công.' : 'Đã hoàn thành công trình!');
        if (renderScene && !queued) setActivePlotId(null);
      } catch (err) {
        setBuildingError(err instanceof Error ? err.message : 'Không thể cập nhật công trình.');
      } finally {
        setIsBuilding(false);
      }
    };

    return (
      <div className={renderScene ? undefined : 'min-h-[calc(100vh-64px)] bg-gradient-to-b from-[#9c79c8] via-[#a683d3] to-[#8d68be] px-3 py-4 sm:px-6 sm:py-5'}>
        {renderScene ? <>
          {renderScene(handleOpenPlot)}
          {visitMode && floatingToast && <span className="edu25d-map-toast" role="status">{floatingToast}</span>}
        </> : <div className="mx-auto max-w-6xl space-y-4">
          {!visitMode && needsCleanup && <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-rose-100 p-3 text-sm font-semibold text-rose-900">
            Nhiệm vụ vệ sinh: hãy dọn rác hoặc trồng cây để phục hồi chỉ số Xanh.
            <button type="button" onClick={onOpenCleanup} className="rounded-lg bg-rose-700 px-3 py-2 text-white">Mở túi đồ</button>
          </div>}
          {/* Banner Chế độ Tham quan Đảo Bạn học HOẶC Banner Nhiệm vụ 7 Khu Vực */}
          {visitMode ? (
            <div className="flex flex-col justify-between gap-3 rounded-2xl border-2 border-pink-200 bg-white/95 px-5 py-3.5 shadow-md sm:flex-row sm:items-center animate-pop-in">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-extrabold text-indigo-700">
                    <Eye className="h-3.5 w-3.5" />
                    Đang tham quan thành phố
                  </span>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-700">
                    🌱 {visitMode.target.greenIndex}% Xanh
                  </span>
                </div>
                <h2 className="mt-1 text-base font-extrabold text-slate-900">
                  Đảo của {visitMode.target.name} • Lớp {visitMode.target.className}
                </h2>
                <p className="text-xs text-slate-600">
                  Danh hiệu: <strong>{getMayorTitle(visitMode.target.competitionScore)}</strong> •{' '}
                  {displayedBuildings.length}/{ISLAND_PLOTS.length} công trình •{' '}
                  {completedCount}/{ISLAND_ZONES.length} bài hoàn thành
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={
                    sendingHeart ||
                    visitMode.hasLiked ||
                    visitMode.heartsUsed >= visitMode.maxHearts
                  }
                  onClick={handleSendHeart}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold shadow-sm transition cursor-pointer ${
                    visitMode.hasLiked
                      ? 'bg-rose-100 text-rose-700'
                      : visitMode.heartsUsed >= visitMode.maxHearts
                        ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                        : 'bg-gradient-to-r from-rose-500 to-pink-500 text-white hover:brightness-105'
                  }`}
                >
                  <Heart
                    className={`h-4 w-4 ${visitMode.hasLiked ? 'fill-rose-500 text-rose-500' : ''}`}
                  />
                  {visitMode.hasLiked
                    ? 'Đã thả tim'
                    : visitMode.heartsUsed >= visitMode.maxHearts
                      ? `Hết lượt tim (${visitMode.heartsUsed}/${visitMode.maxHearts})`
                      : `Thả tim (+${GAME_RULES.HEART_REWARD_COINS} Xu)`}
                </button>

                <button
                  type="button"
                  onClick={visitMode.onExitVisit}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-extrabold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Về Đảo của tôi
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col justify-between gap-3 rounded-2xl bg-white/95 px-5 py-3.5 shadow-md sm:flex-row sm:items-center">
              <div className="max-w-3xl">
                <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 sm:text-base">
                  <span>🌴</span>
                  Đảo Thành Phố EduCity — {ISLAND_ZONES.length} Khu Vực Bài Học
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  Mỗi khu vực trên đảo là một{' '}
                  <span className="font-bold text-sky-600">
                    bài học &amp; tình huống nhiệm vụ riêng
                  </span>
                  . Hoàn thành nhiệm vụ để nhận{' '}
                  <span className="font-bold text-rose-500">lượt tung xúc xắc Board Game</span>, kiếm
                  Xu xây dựng thành phố và đua hạng trên{' '}
                  <span className="font-bold text-amber-600">Bục Cúp Vàng!</span>
                </p>
              </div>

              <div className="min-w-[205px] rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2">
                <div className="mb-1 flex items-center justify-between text-[11px] font-bold">
                  <span className="text-slate-600">Nhiệm vụ đã hoàn thành</span>
                  <span className="text-violet-700">
                    {completedCount}/{ISLAND_ZONES.length} bài
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-sky-500 transition-all duration-500"
                    style={{ width: `${missionProgressPct}%` }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Sân khấu Bản đồ Đảo 2.5D */}
          <section className="relative overflow-hidden rounded-3xl border border-white/25 bg-[#a783d3]/65 p-3 shadow-xl backdrop-blur-xs sm:p-4">
            {/* Thanh thông tin trên đỉnh bản đồ */}
            <div className="relative z-20 mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/95 px-3.5 py-1.5 text-xs font-extrabold text-slate-800 shadow-xs">
                <span
                  className={`h-2.5 w-2.5 rounded-full animate-pulse ${
                    visitMode ? 'bg-pink-500' : 'bg-emerald-500'
                  }`}
                />
                ĐẢO CỦA {displayedName.toUpperCase()} ({displayedBuildings.length}/{ISLAND_PLOTS.length} CÔNG TRÌNH)
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-white/25 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur-xs">
                  💡 Nhấn vào công trình trên đảo để tương tác
                </span>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    onRefresh();
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-white/90 px-3 py-1 text-[11px] font-bold text-slate-700 shadow-xs hover:bg-white cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" />
                  Làm mới
                </button>
              </div>
            </div>

            {floatingToast && (
              <div className="pointer-events-none absolute top-14 left-1/2 z-30 -translate-x-1/2 rounded-full bg-emerald-600 px-4 py-1.5 text-xs font-extrabold text-white shadow-lg animate-pop-in">
                {floatingToast}
              </div>
            )}

            {/* Canvas Đảo SVG + Các điểm tương tác */}
            <div className="relative mx-auto w-full overflow-x-auto">
              <div className="relative mx-auto min-w-[740px] aspect-[16/9] max-h-[560px]">
                {/* Mây trôi nền */}
                <div className="pointer-events-none absolute top-[7%] left-[8%] h-7 w-20 rounded-full bg-white/20 animate-cloud-slow" />
                <div className="pointer-events-none absolute top-[10%] right-[12%] h-8 w-24 rounded-full bg-white/20 animate-cloud-slow" />
                <div className="pointer-events-none absolute bottom-[8%] left-[12%] h-5 w-16 rounded-full bg-white/15" />
                <div className="pointer-events-none absolute bottom-[6%] right-[10%] h-5 w-20 rounded-full bg-white/15" />

                {/* SVG Đảo 2.5D, Hồ nước, Đường nối & Cây xanh */}
                <svg
                  viewBox="0 0 1000 560"
                  className="h-full w-full select-none"
                  preserveAspectRatio="xMidYMid meet"
                >
                  {/* Đế đất nâu 3D tạo chiều sâu */}
                  <path
                    d="M115,285 C105,210 210,120 390,95 C565,70 765,105 855,195 C925,265 910,380 820,440 C705,515 495,525 320,505 C185,490 125,385 115,285 Z"
                    transform="translate(0, 22)"
                    fill="#6D4C37"
                  />
                  {/* Viền đất trung gian */}
                  <path
                    d="M115,285 C105,210 210,120 390,95 C565,70 765,105 855,195 C925,265 910,380 820,440 C705,515 495,525 320,505 C185,490 125,385 115,285 Z"
                    transform="translate(0, 10)"
                    fill="#8A6144"
                  />
                  {/* Bề mặt thảm cỏ xanh */}
                  <path
                    d="M115,285 C105,210 210,120 390,95 C565,70 765,105 855,195 C925,265 910,380 820,440 C705,515 495,525 320,505 C185,490 125,385 115,285 Z"
                    fill="#82D15E"
                  />
                  {/* Mảng cỏ sáng trung tâm */}
                  <ellipse cx="495" cy="300" rx="280" ry="135" fill="#92DB6B" opacity="0.55" />

                  {/* Hồ nước xanh góc trái */}
                  <path
                    d="M120,335 C110,305 160,295 205,310 C245,323 230,365 185,375 C140,382 128,358 120,335 Z"
                    fill="#5DC4EE"
                  />

                  {/* Mạng đường đi màu kem nối các bài học & ô xây dựng */}
                  <g
                    fill="none"
                    stroke="#ECE6CC"
                    strokeWidth="11"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M240,175 L420,160 L570,165 L730,225" />
                    <path d="M240,175 L250,310 L165,315 L200,400 L300,415 L410,415 L530,405 L640,375 L750,355 L730,225" />
                    <path d="M350,248 L485,315 L610,280 L640,375" />
                    <path d="M490,220 L485,315" />
                    <path d="M250,310 L350,248" />
                  </g>

                  {/* Cây xanh trang trí quanh đảo */}
                  {[
                    [165, 220],
                    [335, 130],
                    [650, 145],
                    [820, 225],
                    [785, 395],
                    [365, 470],
                    [175, 430],
                    [670, 290],
                  ].map(([cx, cy], idx) => (
                    <g key={idx} transform={`translate(${cx}, ${cy})`}>
                      <rect x="-3" y="4" width="6" height="12" rx="2" fill="#6D4C41" />
                      <circle cx="0" cy="-2" r="12" fill="#43A047" />
                      <circle cx="-4" cy="-6" r="7" fill="#66BB6A" />
                    </g>
                  ))}

                  {/* Hoa nhỏ trang trí */}
                  {[
                    [295, 275],
                    [585, 235],
                    [445, 365],
                    [690, 345],
                    [220, 355],
                  ].map(([fx, fy], idx) => (
                    <g key={idx} transform={`translate(${fx}, ${fy})`}>
                      <circle cx="0" cy="0" r="3.5" fill={idx % 2 === 0 ? '#EF5350' : '#FDD835'} />
                      <line x1="0" y1="3" x2="0" y2="8" stroke="#2E7D32" strokeWidth="1.5" />
                    </g>
                  ))}
                </svg>

                {/* 7 Công trình Khu Vực Bài Học */}
                {ISLAND_ZONES.map((zone) => {
                  const isCompleted = completedSet.has(zone.id);
                  const trashCount = (visitMode ? visitMode.target.litter : litter)?.[zone.id] ?? 0;
                  const trees = (visitMode ? visitMode.target.plantedTrees : plantedTrees)?.[zone.id] ?? 0;

                  return (
                    <button
                      key={zone.id}
                      type="button"
                      onClick={() => {
                        playClickSound();
                        if (visitMode) {
                          showToast(
                            `Bạn đang thăm đảo của ${visitMode.target.name}. Về đảo của bạn để làm nhiệm vụ nhé!`
                          );
                          return;
                        }
                        onSelectZone(zone);
                      }}
                      style={{ left: `${zone.mapX}%`, top: `${zone.mapY}%` }}
                      className="group absolute z-10 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center cursor-pointer focus:outline-none"
                    >
                      <div className="transition-transform duration-200 group-hover:-translate-y-1.5 group-hover:scale-105 animate-float-slow">
                        <ZoneBuildingSvg type={zone.artType} />
                        {(trashCount > 0 || trees > 0) && <span className="absolute -right-3 top-0 whitespace-nowrap rounded-full bg-white/95 px-1 text-[10px] font-bold shadow" aria-label={`${trashCount} rác, ${trees} cây`}>
                          {trashCount > 0 && '🗑️ ' + trashCount} {trees > 0 && '🌳 ' + trees}
                        </span>}
                      </div>
                      <div
                        className={`-mt-1 rounded-xl border px-2.5 py-1 text-center shadow-md transition ${
                          isCompleted
                            ? 'border-emerald-300 bg-emerald-50/95'
                            : 'border-white/90 bg-white/95 group-hover:border-sky-300'
                        }`}
                      >
                        <div className="whitespace-nowrap text-[10px] font-extrabold tracking-tight text-slate-900">
                          {zone.shortLabel}
                        </div>
                        <div
                          className={`flex items-center justify-center gap-1 whitespace-nowrap text-[9px] font-bold ${
                            isCompleted
                              ? 'text-emerald-700'
                              : 'text-violet-600'
                          }`}
                        >
                          {isCompleted ? (
                            <>
                              <CheckCircle2 className="h-2.5 w-2.5" />
                              Đã hoàn thành
                            </>
                          ) : visitMode ? (
                            'Đang tham quan'
                          ) : (
                            '🎯 Bấm nhận nhiệm vụ'
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}

                {/* Bục Cúp Vàng Bảng Xếp Hạng ở trung tâm đảo */}
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    onOpenLeaderboard();
                  }}
                  style={{ left: '48%', top: '57%' }}
                  className="group absolute z-10 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center cursor-pointer"
                >
                  <div className="transition-transform duration-200 group-hover:-translate-y-1 group-hover:scale-105">
                    <TrophyPodiumSvg />
                  </div>
                  <div className="-mt-1 rounded-xl border border-amber-200 bg-white/95 px-3 py-1 text-center shadow-md group-hover:border-amber-400">
                    <div className="whitespace-nowrap text-[10px] font-extrabold text-slate-900">
                      🏆 BẢNG XẾP HẠNG
                    </div>
                    <div className="whitespace-nowrap text-[9px] font-bold text-violet-700">
                      Điểm Đồ Sộ: {displayedScore}
                    </div>
                  </div>
                </button>

                {/* 8 Ô Đất Xây Dựng & Nâng Cấp Công Trình */}
                {ISLAND_PLOTS.map((plot) => {
                  const built = builtMap.get(plot.id);
                  const job = !visitMode && jobs.find((item) => item.plotId === plot.id);
                  return (
                    <button
                      key={plot.id}
                      type="button"
                      onClick={() => handleOpenPlot(plot.id)}
                      style={{ left: `${plot.mapX}%`, top: `${plot.mapY}%` }}
                      className="group absolute z-10 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center cursor-pointer"
                    >
                      {job ? <span className="rounded-full bg-amber-100 px-2 py-1 text-[10px] font-extrabold text-amber-900">🚧 Đang thi công</span> : built ? (
                        <>
                          <div className="transition-transform duration-200 group-hover:-translate-y-1 group-hover:scale-105 animate-float-slow">
                            <PlotBuildingSvg buildingType={built.buildingType} />
                          </div>
                          <span className="mt-0.5 whitespace-nowrap rounded-full border border-emerald-300 bg-white/95 px-2 py-0.5 text-[9px] font-extrabold text-emerald-800 shadow-sm">
                            Lv.{built.level}
                            {!visitMode &&
                              ` • ${built.level < GAME_RULES.MAX_BUILDING_LEVEL ? 'Nâng cấp' : 'Tối đa'}`}
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-dashed border-emerald-600 bg-white/90 text-emerald-600 shadow-sm transition group-hover:scale-110 group-hover:bg-emerald-50">
                            <Plus className="h-4 w-4 stroke-[3]" />
                          </span>
                          <span className="mt-0.5 whitespace-nowrap rounded-full bg-emerald-900/65 px-1.5 py-0.5 text-[9px] font-bold text-white">
                            {plot.shortLabel}
                          </span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 3 Thẻ Hướng Dẫn Ở Đáy giống ảnh mẫu */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="flex items-center gap-3 rounded-2xl bg-white/95 px-4 py-3 shadow-sm">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-lg">
                📚
              </div>
              <div>
                <div className="text-xs font-extrabold text-slate-900">1. Hoàn thành tình huống</div>
                <div className="text-[11px] text-slate-600">
                  Đúng &gt; 50% câu hỏi nhận ngay 2 lượt xúc xắc!
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-2xl bg-white/95 px-4 py-3 shadow-sm">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-lg">
                🎲
              </div>
              <div>
                <div className="text-xs font-extrabold text-slate-900">2. Chơi Board Game</div>
                <div className="text-[11px] text-slate-600">
                  Tung xúc xắc săn xu, kim cương và chỉ số Xanh.
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-2xl bg-white/95 px-4 py-3 shadow-sm">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-lg">
                🏆
              </div>
              <div>
                <div className="text-xs font-extrabold text-slate-900">3. Xây dựng &amp; Đua hạng</div>
                <div className="text-[11px] text-slate-600">
                  Nâng cấp công trình lên Lv.{GAME_RULES.MAX_BUILDING_LEVEL} để đứng Top lớp!
                </div>
              </div>
            </div>
          </div>
        </div>}

        {/* Modal Xây mới hoặc Nâng cấp công trình */}
        {activePlotId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
            <div {...(renderScene ? dialogFocus : {})} role="dialog" aria-modal="true" aria-labelledby="construction-title"
              className={renderScene ? 'edu25d-dialog max-w-lg' : 'max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl animate-pop-in'}>
              <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h4 id="construction-title" className="flex items-center gap-2 text-base font-extrabold text-slate-900">
                    <Hammer className="h-4 w-4 text-emerald-600" />
                    {activeBuilt
                      ? `Quản lý công trình (${activePlotMeta?.label ?? ''})`
                      : `Chọn công trình xây tại ${activePlotMeta?.label ?? ''}`}
                  </h4>
                  <p className="text-xs text-slate-600">
                    Số dư: <span className="font-extrabold text-amber-700">{coins} xu</span> •{' '}
                    <span className="font-extrabold text-cyan-700">{diamonds} 💎</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePlotId(null)}
                  aria-label="Đóng quản lý công trình"
                  className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {buildingError && (
                <div className="mb-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                  {buildingError}
                </div>
              )}

              {activeJob ? (
                <div className="space-y-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-950">
                  <h5 className="font-extrabold">Đang thi công lên Lv.{activeJob.targetLevel}</h5>
                  <progress className="h-3 w-full accent-amber-600" max={100}
                    value={Math.max(0, Math.min(100, (now - activeJob.startedAt) * 100 / (activeJob.finishesAt - activeJob.startedAt)))} />
                  <p>{activeJob.finishesAt > now ? `Còn ${formatDuration((activeJob.finishesAt - now) / 1000)}` : 'Đang xác nhận hoàn thành…'}</p>
                  {construction.earlyCompletion && activeJob.finishesAt > now &&
                    <button type="button" className={diamondButton} disabled={isBuilding || diamonds < accelerationCost(activeJob, now)}
                      onClick={async () => {
                        setIsBuilding(true);
                        setBuildingError(null);
                        try {
                          await onAccelerate(activeJob.id);
                          showToast('Đã hoàn thành công trình!');
                          if (renderScene) setActivePlotId(null);
                        }
                        catch (error) { setBuildingError(error instanceof Error ? error.message : 'Không thể hoàn thành sớm.'); }
                        finally { setIsBuilding(false); }
                      }}>Hoàn thành sớm ({accelerationCost(activeJob, now)} 💎)</button>}
                </div>
              ) : activeBuilt ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                    {renderScene ? <Sprite asset={buildingSprite(activeBuilt.buildingType, activeBuilt.level)}
                      style={{ width: 110, height: 88, objectFit: 'contain' }} /> : <PlotBuildingSvg buildingType={activeBuilt.buildingType} />}
                    <div>
                      <p className="font-extrabold text-emerald-950">{activeBuilt.name} · Lv.{activeBuilt.level}</p>
                      {activeTier && <p className="text-xs text-emerald-900">Khi hoàn thành: {signed(activeTier.greenDelta)} điểm Xanh · +{activeTier.score} Đồ Sộ</p>}
                    </div>
                  </div>
                  {activeTier ? (
                    <div className="grid gap-2 sm:grid-cols-2">
                      <button type="button" className={coinButton} disabled={isBuilding || coins < activeTier.coins}
                        onClick={() => handleOrder(activeBuilt.buildingType, activeBuilt.level, 'coins')}>
                        Nâng cấp · {activeTier.coins} xu · {formatDuration(activeTier.seconds)}
                      </button>
                      <button type="button" className={diamondButton} disabled={isBuilding || diamonds < activeTier.diamonds}
                        onClick={() => handleOrder(activeBuilt.buildingType, activeBuilt.level, 'diamonds')}>
                        Nâng ngay · {activeTier.diamonds} 💎
                      </button>
                    </div>
                  ) : <p className="rounded-xl bg-amber-50 p-3 text-sm font-bold">Công trình đã đạt cấp tối đa.</p>}
                </div>
              ) : (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {BUILDING_CATALOG.map((item) => {
                    const tier = construction.tiers[item.type][0];
                    return (
                      <article key={item.type} className="space-y-2 rounded-xl border border-slate-200 p-3">
                        {renderScene && <div className="edu25d-build-preview"><Sprite asset={buildingSprite(item.type, 1)} /></div>}
                        <h5 className="text-sm font-extrabold">{!renderScene && item.icon} {item.name}</h5>
                        <p className="text-xs text-slate-600">{signed(tier.greenDelta)} điểm Xanh · +{tier.score} Đồ Sộ</p>
                        <button type="button" className={coinButton} disabled={isBuilding || coins < tier.coins}
                          onClick={() => handleOrder(item.type, 0, 'coins')}>{tier.coins} xu · {formatDuration(tier.seconds)}</button>
                        <button type="button" className={diamondButton} disabled={isBuilding || diamonds < tier.diamonds}
                          onClick={() => handleOrder(item.type, 0, 'diamonds')}>Xây ngay · {tier.diamonds} 💎</button>
                      </article>
                    );
                  })}
                </div>
              )}

              <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
                <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                Làm bài tại các khu vực trên đảo để kiếm thêm nhiều Xu!
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }
);

IslandMap.displayName = 'IslandMap';
