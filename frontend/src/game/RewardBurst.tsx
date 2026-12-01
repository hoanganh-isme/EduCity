import type { CSSProperties } from 'react';
import { Sprite, type SpriteKey } from './sprites';

export function RewardBurst({ asset, label, className }: { asset: SpriteKey; label: string; className?: string }) {
  return <div className={`edu25d-reward-burst ${className ?? ''}`} role="status">
    {Array.from({ length: 10 }, (_, i) => <i key={i} aria-hidden="true"
      style={{ '--ray': `${i * 36}deg`, '--delay': `${i * 19}ms` } as CSSProperties} />)}
    <Sprite asset={asset} /><span>{label}</span>
  </div>;
}
