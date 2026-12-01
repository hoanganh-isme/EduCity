import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Check, ChevronRight, CircleAlert, Hammer, MapPin, Plus, Trophy } from 'lucide-react';
import { ISLAND_PLOTS, ISLAND_ZONES, type IslandZoneMeta } from '../constants/gameConfig';
import type { StudentProfile } from '../types/game';
import type { BuildingJob } from '../types/cityWorld';
import { Sprite, type SpriteKey } from './sprites';
import { lessonArt, plotArt, plaza, type WorldPoint } from './worldLayout';
import { WorldCamera } from './WorldCamera';
import { WorldTerrain } from './WorldTerrain';
import './scene.css';

interface Props {
  student: StudentProfile;
  activeLessonId?: string;
  cityClockOffset: number;
  warningThreshold: number;
  onSelectZone: (zone: IslandZoneMeta) => void;
  onOpenPlot: (id: string) => void;
  onLeaderboard: () => void;
  onCleanup: () => void;
}

type Effect = { kind: 'upgrade' | 'clean' | 'plant'; point: WorldPoint; green?: number };
const plotSprites: Record<string, SpriteKey> = {
  'knowledge-library': 'library', 'recycling-hub': 'lab', 'solar-plant': 'observatory', 'eco-park': 'park',
};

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

export function LearningScene({ student, activeLessonId, cityClockOffset, warningThreshold, onSelectZone, onOpenPlot,
  onLeaderboard, onCleanup }: Props) {
  const previous = useRef(student);
  const [burst, setBurst] = useState<{ revision: number; effects: Effect[] } | null>(null);

  useEffect(() => {
    const before = previous.current;
    previous.current = student;
    if (before.id !== student.id) { setBurst(null); return; }
    const events: Effect[] = [];
    const green = student.greenIndex - before.greenIndex;
    for (const [id, point] of Object.entries(lessonArt)) {
      if ((before.litter?.[id] ?? 0) > (student.litter?.[id] ?? 0)) events.push({ kind: 'clean', point, green });
      if ((before.plantedTrees?.[id] ?? 0) < (student.plantedTrees?.[id] ?? 0)) events.push({ kind: 'plant', point, green });
    }
    for (const building of student.buildings) {
      const previousLevel = before.buildings.find(({ plotId }) => plotId === building.plotId)?.level ?? 0;
      const point = plotArt[building.plotId];
      if (point && building.level > previousLevel) events.push({ kind: 'upgrade', point });
    }
    if (events.length) setBurst((current) => ({ revision: (current?.revision ?? 0) + 1, effects: events.slice(0, 5) }));
  }, [student]);

  useEffect(() => {
    if (!burst) return;
    const timer = window.setTimeout(() => setBurst(null), 1700);
    return () => window.clearTimeout(timer);
  }, [burst]);

  const lessons = ISLAND_ZONES.map((zone, index) => ({
    zone,
    art: lessonArt[zone.id] ?? { x: 150 + (index % 6) * 180, y: 540 + (index % 2) * 125, asset: 'library' as const, size: 145 },
    done: student.completedZoneIds?.includes(zone.id) ?? false,
  }));
  const completed = lessons.filter(({ done }) => done).length;
  const dirty = student.greenIndex < warningThreshold;

  return <main className="edu25d-content">
    <div className="edu25d-heading">
      <div><span className="edu25d-overline"><MapPin size={15} /> Thành phố của {student.name}</span>
        <h1>Đảo học tập</h1>
        <p>Chọn công trình để mở bài học hoặc chăm sóc thành phố của em.</p>
      </div>
      <div className="edu25d-mission">
        <Sprite asset="trophy" />
        <div><b>{completed}/{lessons.length} nhiệm vụ</b>
          <progress max={Math.max(1, lessons.length)} value={completed} aria-label="Tiến độ học tập" />
        </div>
      </div>
    </div>
    {dirty && <div role="status" className="edu25d-environment-warning">
      <CircleAlert size={20} /> Chỉ số Xanh thấp. Dọn rác hoặc trồng cây để phục hồi thành phố.
      <button type="button" onClick={onCleanup}>Mở túi đồ <ChevronRight size={15} /></button>
    </div>}
    <WorldCamera>
      <WorldTerrain greenIndex={student.greenIndex} />
      <button type="button" className="edu25d-site edu25d-plaza" style={project(plaza)} onClick={onLeaderboard}
        aria-label="Quảng trường thành tích, mở bảng xếp hạng">
        <Sprite asset="plaza" /><span className="edu25d-sign">Quảng trường thành tích</span>
      </button>
      {lessons.map(({ zone, art, done }) => {
        const trash = student.litter?.[zone.id] ?? 0;
        const trees = student.plantedTrees?.[zone.id] ?? 0;
        return <div className="edu25d-site-anchor" key={zone.id} style={project(art)}>
          {trash > 0 && <div className="edu25d-litter" title={`${trash} rác`} data-litter-zone={zone.id}>
            <Sprite asset="litter" /><span>{trash}</span>
          </div>}
          {trees > 0 && <div className="edu25d-grown" title={`${trees} cây đã trồng`}><Sprite asset="tree" /></div>}
          <button type="button" className={`edu25d-site ${done ? 'is-complete' : ''}`}
            aria-label={`${zone.shortLabel} · ${done ? 'Đã hoàn thành' : activeLessonId === zone.id ? 'Đang học' : 'Mở bài học'}`}
            title={zone.title} onClick={() => onSelectZone(zone)} data-lesson-site={zone.id}
            style={{ '--site-width': `${art.size}px`, '--site-hue': `${art.hue ?? 0}deg` } as CSSProperties}>
            <Sprite asset={art.asset} />
            <span className="edu25d-sign">{done && <Check size={15} />}{zone.shortLabel}</span>
          </button>
        </div>;
      })}
      {ISLAND_PLOTS.map((plot) => {
        const point = plotArt[plot.id];
        const built = student.buildings.find(({ plotId }) => plotId === plot.id);
        const job = student.buildingJobs?.find(({ plotId }) => plotId === plot.id);
        const asset = built?.buildingType === 'eco-park' && built.level >= 2 ? 'park-upgraded'
          : built ? plotSprites[built.buildingType] ?? 'park' : null;
        if (!point) return null;
        return <button type="button" key={plot.id} className={`edu25d-site edu25d-plot ${job ? 'is-building' : ''}`}
          style={project(point)} data-plot={plot.id} data-level={built?.level ?? 0}
          aria-label={job ? `${plot.label} · Đang thi công cấp ${job.targetLevel}`
            : built ? `${built.name} · Cấp ${built.level} · ${plot.label}` : plot.shortLabel}
          title={plot.label} onClick={() => onOpenPlot(plot.id)}>
          {asset ? <Sprite asset={asset} className={`edu25d-plot-art edu25d-level-${built?.level}`} /> : <span className="edu25d-plot-empty"><Plus /></span>}
          {job && <><Sprite asset="scaffold" className="edu25d-scaffold" /><ConstructionProgress job={job} clockOffset={cityClockOffset} /></>}
          {built && !job && <span className="edu25d-sign">Cấp {built.level}</span>}
        </button>;
      })}
      {burst && <MapEffects key={burst.revision} effects={burst.effects} />}
    </WorldCamera>
    <nav aria-label="Đi nhanh tới bài học" className="edu25d-lesson-list">
      {lessons.map(({ zone, done }) => <button key={zone.id} type="button" onClick={() => onSelectZone(zone)}>
        {done ? <Check size={15} /> : <MapPin size={15} />} {zone.shortLabel}
      </button>)}
      <button type="button" onClick={onLeaderboard}><Trophy size={15} /> Bảng xếp hạng</button>
    </nav>
  </main>;
}
