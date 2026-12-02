import { useEffect, useState, type ReactNode } from 'react';
import { Hammer, LockKeyhole, Sparkles, X } from 'lucide-react';
import {
  BUILDING_CATALOG,
  BUILD_GREEN_REQUIREMENT,
  GAME_RULES,
  ISLAND_PLOTS,
} from '../constants/gameConfig';
import type { BuiltStructure, VisitCity } from '../types/game';
import { accelerationCost, type BuildingJob, type ConstructionSettings, type Currency } from '../types/cityWorld';
import { playBuildSound, playClickSound } from '../utils/soundEffects';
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
  buildings: BuiltStructure[];
  coins: number;
  diamonds: number;
  greenIndex: number;
  visitMode?: IslandVisitMode | null;
  jobs: BuildingJob[];
  construction: ConstructionSettings;
  cityClockOffset: number;
  onConstruction: (order: { plotId: string; buildingType: string; expectedLevel: number; currency: Currency }) => Promise<boolean>;
  onAccelerate: (jobId: string) => Promise<void>;
  renderScene: (openPlot: (plotId: string) => void) => ReactNode;
}

const coinButton = 'w-full rounded-lg bg-amber-100 p-2 text-xs font-bold text-amber-950 hover:bg-amber-200 disabled:opacity-50';
const diamondButton = 'w-full rounded-lg bg-sky-600 p-2 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-50';
const signed = (n: number) => n > 0 ? '+' + n : String(n);
const formatDuration = (seconds: number) => {
  const rounded = Math.ceil(seconds);
  const minutes = Math.floor(rounded / 60);
  return minutes > 0 ? minutes + ' phút ' + rounded % 60 + ' giây' : rounded + ' giây';
};

export function IslandMap({
  buildings,
  coins,
  diamonds,
  greenIndex,
  visitMode,
  jobs,
  construction,
  cityClockOffset,
  onConstruction,
  onAccelerate,
  renderScene,
}: IslandMapProps) {
  const [activePlotId, setActivePlotId] = useState<string | null>(null);
  const [buildingError, setBuildingError] = useState<string | null>(null);
  const [isBuilding, setIsBuilding] = useState(false);
  const [floatingToast, setFloatingToast] = useState<string | null>(null);
  const dialogFocus = useDialogFocus<HTMLDivElement>(Boolean(activePlotId), () => { if (!isBuilding) setActivePlotId(null); });

  const activeBuilt = buildings.find(({ plotId }) => plotId === activePlotId);
  const activeJob = jobs.find((job) => job.plotId === activePlotId);
  const activeTier = activeBuilt ? construction.tiers[activeBuilt.buildingType]?.[activeBuilt.level] : undefined;
  const greenLocked = greenIndex < GAME_RULES.MIN_GREEN_TO_BUILD;
  const showBuildLock = greenLocked && !activeJob && (!activeBuilt || Boolean(activeTier));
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
      const built = visitMode.target.buildings.find((item) => item.plotId === plotId);
      if (built) {
        showToast(`${built.name} (Lv.${built.level}) tại thành phố của ${visitMode.target.name}`);
      } else {
        showToast(`Ô đất trống tại thành phố của ${visitMode.target.name}`);
      }
      return;
    }
    setBuildingError(null);
    setActivePlotId(plotId);
  };

  const handleOrder = async (buildingType: string, expectedLevel: number, currency: Currency) => {
    if (!activePlotId || isBuilding) return;
    setBuildingError(null);
    setIsBuilding(true);
    try {
      const queued = await onConstruction({ plotId: activePlotId, buildingType, expectedLevel, currency });
      playBuildSound();
      if (!queued) setActivePlotId(null);
    } catch (err) {
      setBuildingError(err instanceof Error ? err.message : 'Không thể cập nhật công trình.');
    } finally {
      setIsBuilding(false);
    }
  };

  return (
    <div>
      {renderScene(handleOpenPlot)}
      {visitMode && floatingToast && <span className="edu25d-map-toast" role="status">{floatingToast}</span>}

      {/* Modal Xây mới hoặc Nâng cấp công trình */}
      {activePlotId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div {...dialogFocus} role="dialog" aria-modal="true" aria-labelledby="construction-title" className="edu25d-dialog max-w-lg">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h4 id="construction-title" className="flex items-center gap-2 text-base font-extrabold text-slate-900">
                  <Hammer className="h-4 w-4 text-emerald-600" />
                  {showBuildLock && !activeBuilt ? `Ô đất tạm khóa (${activePlotMeta?.label ?? ''})` : activeBuilt || activeJob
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

            {showBuildLock && <div className="mb-3 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
              <LockKeyhole size={19} className="shrink-0" aria-hidden="true" />
              <div>
                <p className="font-extrabold">{BUILD_GREEN_REQUIREMENT}</p>
                <p className="mt-1">Thành phố của em đang có {greenIndex}% Xanh. Em có thể làm bài, dọn rác hoặc trồng cây để phục hồi.</p>
              </div>
            </div>}

            {activeJob ? (
              <div className="space-y-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-950">
                <h5 className="font-extrabold">Đang thi công lên Lv.{activeJob.targetLevel}</h5>
                <progress className="h-3 w-full accent-amber-600" max={100}
                  value={Math.max(0, Math.min(100, (now - activeJob.startedAt) * 100 / (activeJob.finishesAt - activeJob.startedAt)))} />
                <p>{activeJob.finishesAt > now ? `Còn ${formatDuration((activeJob.finishesAt - now) / 1000)}` : 'Đang xác nhận hoàn thành…'}</p>
                {construction.earlyCompletion && activeJob.finishesAt > now && (greenLocked
                  ? <p>Cần đạt ít nhất {GAME_RULES.MIN_GREEN_TO_BUILD}% Xanh để hoàn thành sớm.</p> :
                  <button type="button" className={diamondButton} disabled={isBuilding || diamonds < accelerationCost(activeJob, now)}
                    onClick={async () => {
                      setIsBuilding(true);
                      setBuildingError(null);
                      try {
                        await onAccelerate(activeJob.id);
                        setActivePlotId(null);
                      }
                      catch (error) { setBuildingError(error instanceof Error ? error.message : 'Không thể hoàn thành sớm.'); }
                      finally { setIsBuilding(false); }
                    }}>Hoàn thành sớm ({accelerationCost(activeJob, now)} 💎)</button>)}
              </div>
            ) : activeBuilt ? (
              <div className="space-y-3">
                <div className="flex items-center gap-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                  <Sprite asset={buildingSprite(activeBuilt.buildingType, activeBuilt.level)}
                    style={{ width: 110, height: 88, objectFit: 'contain' }} />
                  <div>
                    <p className="font-extrabold text-emerald-950">{activeBuilt.name} · Lv.{activeBuilt.level}</p>
                    {activeTier && <p className="text-xs text-emerald-900">Khi hoàn thành: {signed(activeTier.greenDelta)} điểm Xanh · +{activeTier.score} Đồ Sộ</p>}
                  </div>
                </div>
                {activeTier && !showBuildLock && (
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
                )}
                {!activeTier && <p className="rounded-xl bg-amber-50 p-3 text-sm font-bold">Công trình đã đạt cấp tối đa.</p>}
              </div>
            ) : !showBuildLock && (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {BUILDING_CATALOG.map((item) => {
                  const tier = construction.tiers[item.type][0];
                  return (
                    <article key={item.type} className="space-y-2 rounded-xl border border-slate-200 p-3">
                      <div className="edu25d-build-preview"><Sprite asset={buildingSprite(item.type, 1)} /></div>
                      <h5 className="text-sm font-extrabold">{item.name}</h5>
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

            {!showBuildLock && <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              Làm bài ở các khu vực trong thành phố để kiếm thêm xu!
            </div>}
          </div>
        </div>
      )}
    </div>
  );
}
