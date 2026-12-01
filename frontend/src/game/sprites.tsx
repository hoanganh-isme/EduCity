import type { CSSProperties } from 'react';
import type { ZoneArtType } from '../constants/gameConfig';

const original = [
  'library', 'lab', 'observatory', 'plaza', 'park', 'park-upgraded', 'tree', 'flowers', 'cloud',
  'explorer', 'coin', 'gem', 'seedling', 'broom', 'litter', 'warning', 'scaffold', 'trophy',
] as const;
const added = [
  'geometry', 'community', 'greenhouse', 'depot', 'solar-1', 'solar-2', 'solar-3', 'park-3',
  'recycle-1', 'recycle-2', 'recycle-3', 'bridge', 'library-1', 'library-2', 'library-3', 'cleanup-kit', 'truck', 'die',
] as const;
const originalSet: ReadonlySet<string> = new Set(original);
export type SpriteKey = typeof original[number] | typeof added[number];

export const lessonSprite: Record<ZoneArtType, SpriteKey> = {
  book: 'library', hydro: 'geometry', electric: 'lab', coop: 'community',
  bio: 'greenhouse', granary: 'depot', compass: 'observatory',
};

const buildings: Record<string, readonly SpriteKey[]> = {
  'eco-park': ['park', 'park-upgraded', 'park-3'],
  'knowledge-library': ['library-1', 'library-2', 'library-3'],
  'recycling-hub': ['recycle-1', 'recycle-2', 'recycle-3'],
  'solar-plant': ['solar-1', 'solar-2', 'solar-3'],
};

export function buildingSprite(type: string, level: number): SpriteKey {
  const family = buildings[type];
  return family?.[Math.max(0, level - 1)] ?? family?.at(-1) ?? 'scaffold';
}

export function itemSprite(id: string, kind: 'plant' | 'cleanup'): SpriteKey {
  if (kind === 'plant') return 'seedling';
  if (id === 'cleanup-kit' || id === 'truck') return id;
  return 'broom';
}

export function Sprite({ asset, className, style }: {
  asset: SpriteKey;
  className?: string;
  style?: CSSProperties;
}) {
  return <img alt="" aria-hidden="true" draggable={false} decoding="async"
    src={`${import.meta.env.BASE_URL}assets/game/${originalSet.has(asset) ? 'phase-1' : 'phase-2'}/${asset}.webp`}
    className={`edu25d-sprite ${className ?? ''}`} style={style} />;
}
