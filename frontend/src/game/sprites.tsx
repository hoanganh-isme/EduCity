import type { CSSProperties } from 'react';

const landmarks = {
  library: 'library',
  lab: 'lab',
  observatory: 'observatory',
  plaza: 'plaza',
  park: 'park',
  'park-upgraded': 'park-upgraded',
} as const;

const objects = {
  tree: 'tree', flowers: 'flowers', cloud: 'cloud', explorer: 'explorer',
  coin: 'coin', gem: 'gem', seedling: 'seedling', broom: 'broom',
  litter: 'litter', warning: 'warning', scaffold: 'scaffold', trophy: 'trophy',
} as const;

export type SpriteKey = keyof typeof landmarks | keyof typeof objects;

export function Sprite({ asset, className, style }: {
  asset: SpriteKey;
  className?: string;
  style?: CSSProperties;
}) {
  return <img alt="" aria-hidden="true" draggable={false} decoding="async"
    src={`${import.meta.env.BASE_URL}assets/game/phase-1/${asset}.webp`}
    className={`edu25d-sprite ${className ?? ''}`} style={style} />;
}
