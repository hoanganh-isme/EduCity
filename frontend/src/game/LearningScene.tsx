import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ArrowLeft, BookOpen, Check, ChevronLeft, ChevronRight, CircleAlert, Hammer, Heart, LockKeyhole, Plus, Sprout, Trophy } from 'lucide-react';
import { BUILD_GREEN_REQUIREMENT, GAME_RULES, ISLAND_PLOTS, TREE_PLOTS, type IslandZoneMeta } from '../constants/gameConfig';
import type { StudentProfile } from '../types/game';
import type { BuildingJob } from '../types/cityWorld';
import { visibleLitter } from '../types/environment';
import { mathCompletions } from '../types/mathBank';
import type { IslandVisitMode } from '../components/IslandMap';
import { buildingSprite, lessonSprite, Sprite, type SpriteKey } from './sprites';
import { lessonArt, plotArt, plaza, type WorldPoint } from './worldLayout';
import { WorldCamera } from './WorldCamera';
import { WorldTerrain } from './WorldTerrain';
import './scene.css';

interface Props {
  student: StudentProfile;
  zones: IslandZoneMeta[];
  visit?: IslandVisitMode | null;
  rank: number | null;
  activeLessonId?: string;
  cityClockOffset: number;
  warningThreshold: number;
  onSelectZone: (zone: IslandZoneMeta) => void;
  onOpenPlot: (id: string) => void;
  onLeaderboard: () => void;
  onCleanup: (zoneId?: string) => void;
  onPlant: (plotId: string) => void;
}

type Effect = { kind: 'upgrade' | 'clean' | 'plant'; point: WorldPoint; green?: number };
const slots = Object.entries(lessonArt);

function arrangeLessons(zones: IslandZoneMeta[]) {
  const districts = [];
  for (let offset = 0; offset < zones.length; offset += slots.length) {
    const page = zones.slice(offset, offset + slots.length);
    const reserved = new Set(page.map(({ id }) => id));
    const available = slots.filter(([id]) => !reserved.has(id)).map(([, art]) => art);
    districts.push(page.map((zone) => ({
      zone, art: lessonArt[zone.id] ?? available.shift()!,
    })));
  }
  return districts;
}

function project(point: WorldPoint): CSSProperties {
  return { left: point.x, top: point.y, zIndex: Math.round(point.y) };
}

function ConstructionProgress({ job, clockOffset }: { job: BuildingJob; clockOffset: number }) {
  const [now, setNow] = useState(() => Date.now() + clockOffset);
  useEffect(() => {
    const tick = () => { if (!document.hidden) setNow(Date.now() + clockOffset); };
    tick();
    const timer = window.setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
  }, [clockOffset, job.id]);
  const seconds = Math.max(0, Math.ceil((job.finishesAt - now) / 1000));
  const progress = Math.min(100, Math.max(0, (now - job.startedAt) * 100 / Math.max(1, job.finishesAt - job.startedAt)));
  return <span className="edu25d-build-progress">
    <span><Hammer size={13} /> {seconds ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : 'Đang chốt'}</span>
    <span className="edu25d-progress-track" role="progressbar" aria-label="Tiến độ thi công" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}>
      <span style={{ width: `${progress}%` }} />
    </span>
  </span>;
}

const effectSprites: Record<Effect['kind'], SpriteKey> = { clean: 'broom', plant: 'tree', upgrade: 'trophy' };

function MapEffects({ effects }: { effects: Effect[] }) {
  return <>{effects.map(({ kind, point, green }, index) =>
    <div key={index} data-scene-effect={kind} aria-hidden="true"
      className={`edu25d-effect edu25d-effect--${kind}`} style={{ left: point.x, top: point.y, zIndex: 1000 }}>
      <Sprite asset={effectSprites[kind]} />
      {Array.from({ length: 8 }, (_, i) => <i key={i} style={{ '--ray': `${i * 45}deg`, '--delay': `${i * 25}ms` } as CSSProperties} />)}
      {green !== undefined && green > 0 && <span>+{green}% Xanh</span>}
    </div>)}</>;
}

export function LearningScene({ student, zones, visit, rank, activeLessonId, cityClockOffset, warningThreshold, onSelectZone, onOpenPlot,
  onLeaderboard, onCleanup, onPlant }: Props) {
  const previous = useRef(student);
  const [burst, setBurst] = useState<{ revision: number; effects: Effect[] } | null>(null);
  const [district, setDistrict] = useState(0);
  const [heartPending, setHeartPending] = useState(false);
  const [visitMessage, setVisitMessage] = useState('');
  const districts = useMemo(() => arrangeLessons(zones), [zones]);
  const districtIndex = Math.min(district, Math.max(0, districts.length - 1));
  const currentLessons = districts[districtIndex] ?? [];

  useEffect(() => {
    const before = previous.current;
    previous.current = student;
    if (before.id !== student.id) { setBurst(null); return; }
    const affected: (Effect & { district: number })[] = [];
    const green = student.greenIndex - before.greenIndex;
    for (const plot of TREE_PLOTS) {
      if (!(before.plantedTrees?.[plot.id] ?? 0) && (student.plantedTrees?.[plot.id] ?? 0) > 0) {
        affected.push({ kind: 'plant', point: plot, green, district: districtIndex });
      }
    }
    for (const [index, page] of districts.entries()) {
      for (const { zone: { id }, art: point } of page) {
        const cleaned = (before.litter?.[id] ?? 0) > (student.litter?.[id] ?? 0);
        const planted = (before.plantedTrees?.[id] ?? 0) < (student.plantedTrees?.[id] ?? 0);
        if (cleaned || planted) {
          affected.push({ kind: planted ? 'plant' : 'clean', point, green, district: index });
        }
      }
    }
    const effectDistrict = student.greenIndex >= 100 ? districtIndex : affected[0]?.district ?? districtIndex;
    if (effectDistrict !== districtIndex) setDistrict(effectDistrict);
    const events: Effect[] = affected.filter(({ district }) => district === effectDistrict);
    for (const building of student.buildings) {
      const previousLevel = before.buildings.find(({ plotId }) => plotId === building.plotId)?.level ?? 0;
      const point = plotArt[building.plotId];
      if (point && building.level > previousLevel) events.push({ kind: 'upgrade', point });
    }
    if (events.length) setBurst((current) => ({ revision: (current?.revision ?? 0) + 1, effects: events.slice(0, 5) }));
  }, [student, districts, districtIndex]);

  useEffect(() => {
    if (!burst) return;
    const timer = window.setTimeout(() => setBurst(null), 1700);
    return () => window.clearTimeout(timer);
  }, [burst]);

  const doneIds = new Set(mathCompletions(student.completedZoneIds));
  const lessons = currentLessons.map((site) => ({ ...site, done: doneIds.has(site.zone.id) }));
  const dirty = student.greenIndex < warningThreshold;
  const buildLocked = !visit && student.greenIndex < GAME_RULES.MIN_GREEN_TO_BUILD;
  const litter = visibleLitter(student);

  async function sendHeart() {
    if (!visit || heartPending) return;
    setHeartPending(true);
    setVisitMessage('');
    try { await visit.onSendHeart(); setVisitMessage('Đã thả tim cho thành phố này.'); }
    catch (issue) { setVisitMessage(issue instanceof Error ? issue.message : 'Chưa gửi được lượt tim.'); }
    finally { setHeartPending(false); }
  }

  return <main className="edu25d-content">
    <div className="edu25d-heading">
      <h1>{visit ? `Thành phố của ${student.name}` : 'Thành phố của em'}</h1>
      <p>{visit ? `${student.greenIndex}% Xanh · ${student.competitionScore} Đồ Sộ`
        : 'Chạm vào bài học, ô xây dựng, công trình hoặc ô trồng cây.'}</p>
    </div>
    {visit ? <div className="edu25d-map-toolbar">
      <button type="button" onClick={visit.onExitVisit}><ArrowLeft size={17} /> Về thành phố của em</button>
      <button type="button" disabled={heartPending || visit.hasLiked || visit.heartsUsed >= visit.maxHearts} onClick={sendHeart}>
        <Heart size={17} /> {visit.hasLiked ? 'Đã thả tim' : 'Thả tim'} · {visit.heartsUsed}/{visit.maxHearts}
      </button>
      {visitMessage && <span role="status">{visitMessage}</span>}
    </div> : <div className="edu25d-map-toolbar">
      <div className="edu25d-city-stats" role="group" aria-label="Thành tích của em">
        <span>{student.learningScore ?? 0} điểm học tập</span> <span>{student.competitionScore} Đồ Sộ</span>
        {rank !== null && <button type="button" aria-label={`Xếp hạng ${rank}`} onClick={onLeaderboard}><Trophy size={14} /> #{rank}</button>}
      </div>
      {districts.length > 1 && <div className="edu25d-district" role="group" aria-label="Khu học tập">
        <button type="button" aria-label="Khu trước" disabled={districtIndex === 0} onClick={() => setDistrict(districtIndex - 1)}><ChevronLeft size={18} /></button>
        <span aria-live="polite">Khu {districtIndex + 1}/{districts.length}</span>
        <button type="button" aria-label="Khu tiếp theo" disabled={districtIndex + 1 >= districts.length} onClick={() => setDistrict(districtIndex + 1)}><ChevronRight size={18} /></button>
      </div>}
    </div>}
    {!visit && (dirty || buildLocked) && <div role="status" className="edu25d-environment-warning">
      <CircleAlert size={20} />
      <span>{buildLocked ? `${BUILD_GREEN_REQUIREMENT} Trồng cây hoặc dọn rác để phục hồi.` : 'Chỉ số Xanh thấp. Trồng cây hoặc dọn rác để phục hồi.'}</span>
      <button type="button" onClick={() => onCleanup()}>Mở túi đồ <ChevronRight size={15} /></button>
    </div>}
    <WorldCamera key={districtIndex}>
      <WorldTerrain greenIndex={student.greenIndex} />
      <button type="button" className="edu25d-site edu25d-plaza" style={project(plaza)} onClick={onLeaderboard}
        aria-label="Quảng trường thành tích, mở bảng xếp hạng">
        <Sprite asset="plaza" />
        <span className="edu25d-fountain-motion" aria-hidden="true">
          <i className="edu25d-fountain-flow edu25d-ambient-motion" />
          <i className="edu25d-fountain-flow edu25d-ambient-motion" />
          <i className="edu25d-fountain-glint edu25d-ambient-motion" />
        </span>
        <span className="edu25d-sign">Quảng trường thành tích</span>
      </button>
      {lessons.map(({ zone, art, done }) => {
        const trash = litter[zone.id] ?? 0;
        const trees = student.plantedTrees?.[zone.id] ?? 0;
        const litterPosition = { left: art.litter.x - art.x, top: art.litter.y - art.y };
        const plantingPosition = { left: art.planting.x - art.x, top: art.planting.y - art.y };
        const pile = <><Sprite asset="litter" />{trash > 1 && <Sprite asset="litter" className="edu25d-litter-extra" />}
          <span>Cấp {trash}</span></>;
        return <div className="edu25d-site-anchor" key={zone.id} style={project(art)}>
          {trash > 0 && (visit ? <div className="edu25d-litter" style={litterPosition} title={`Rác cấp ${trash}`} data-litter-zone={zone.id}>{pile}</div>
            : <button type="button" className="edu25d-litter" style={litterPosition} aria-label={`Dọn rác cấp ${trash} tại ${zone.shortLabel}`}
              title={`Dọn rác cấp ${trash}`} data-litter-zone={zone.id} onClick={() => onCleanup(zone.id)}>{pile}</button>)}
          {trees > 0 && <div className="edu25d-grown" style={plantingPosition} title={`${trees} cây đã trồng`}><Sprite asset="tree" />{trees > 1 && <Sprite asset="tree" className="edu25d-grown-extra" />}</div>}
          <button type="button" className={`edu25d-site ${done ? 'is-complete' : ''} ${activeLessonId === zone.id ? 'is-studying' : ''}`}
            aria-label={`${zone.shortLabel} · ${done ? 'Đã hoàn thành' : activeLessonId === zone.id ? 'Đang học' : 'Mở bài học'}`}
            title={zone.title} disabled={Boolean(visit)} onClick={() => onSelectZone(zone)} data-lesson-site={zone.id}
            style={{ '--site-width': `${art.size}px` } as CSSProperties}>
            <Sprite asset={lessonSprite[zone.artType]} />
            <span className="edu25d-sign">{done && <Check size={15} />}{zone.shortLabel}{activeLessonId === zone.id && !done && <BookOpen size={13} />}</span>
          </button>
        </div>;
      })}
      {ISLAND_PLOTS.map((plot) => {
        const point = plotArt[plot.id];
        const built = student.buildings.find(({ plotId }) => plotId === plot.id);
        const job = student.buildingJobs?.find(({ plotId }) => plotId === plot.id);
        const asset = built ? buildingSprite(built.buildingType, built.level) : null;
        const locked = buildLocked && !built && !job;
        if (!point) return null;
        return <button type="button" key={plot.id} className={`edu25d-site edu25d-plot ${job ? 'is-building' : ''} ${locked ? 'is-locked' : ''}`}
          style={project(point)} data-plot={plot.id} data-level={built?.level ?? 0}
          aria-label={job ? `${plot.label} · Đang thi công cấp ${job.targetLevel}`
            : built ? `${built.name} · Cấp ${built.level} · ${plot.label}` : plot.shortLabel}
          aria-description={locked ? BUILD_GREEN_REQUIREMENT : undefined}
          title={plot.label} onClick={() => onOpenPlot(plot.id)}>
          {asset ? <Sprite asset={asset} className={`edu25d-plot-art edu25d-level-${built?.level}`} />
            : <span className="edu25d-plot-empty" aria-hidden="true">{locked ? <LockKeyhole /> : <Plus />}</span>}
          {job && <><Sprite asset="scaffold" className="edu25d-scaffold" /><ConstructionProgress job={job} clockOffset={cityClockOffset} /></>}
          {built && !job && <span className="edu25d-sign">Cấp {built.level}</span>}
        </button>;
      })}
      {TREE_PLOTS.map((plot) => {
        const planted = (student.plantedTrees?.[plot.id] ?? 0) > 0;
        return planted || visit ? <div key={plot.id} className="edu25d-tree-plot" style={project(plot)}
          data-tree-plot={plot.id} data-planted={planted} aria-label={planted ? `Đã trồng cây tại ${plot.name}` : undefined}
          role={planted ? 'img' : undefined} aria-hidden={!planted || undefined}>
          {planted ? <Sprite asset="tree" /> : <span className="edu25d-tree-empty" />}
        </div> : <button type="button" key={plot.id} className="edu25d-tree-plot" style={project(plot)}
          data-tree-plot={plot.id} data-planted={false} aria-label={`Trồng cây · ${plot.name}`}
          title={plot.name} onClick={() => onPlant(plot.id)}>
          <span className="edu25d-tree-empty"><Sprout aria-hidden="true" /></span>
        </button>;
      })}
      {burst && <MapEffects key={burst.revision} effects={burst.effects} />}
    </WorldCamera>
  </main>;
}
