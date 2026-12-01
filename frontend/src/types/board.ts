import { DICE_BOARD_TILES } from '../constants/gameConfig.js';

export type BoardKind = 'coins' | 'diamond' | 'challenge' | 'pollution' | 'tree' | 'item' | 'event';

export interface BoardEffect {
  coins: number;
  diamonds: number;
  greenDelta: number;
  itemId: string;
}

export interface BoardTile extends BoardEffect {
  index: number;
  title: string;
  kind: BoardKind;
  gridRow: number;
  gridCol: number;
}

export interface BoardChallenge {
  id: string;
  prompt: string;
  situation: string;
  options: string[];
}

export interface ChallengeSetting extends BoardChallenge {
  correctIndex: number;
  reward: BoardEffect;
  active: boolean;
}

export interface BoardEvent extends BoardEffect {
  id: string;
  title: string;
  active: boolean;
}

export interface BoardSettings {
  tiles: BoardTile[];
  challenges: ChallengeSetting[];
  events: BoardEvent[];
}

export interface BoardRoll {
  roll: number;
  start: number;
  end: number;
  message: string;
  celebrate: boolean;
}

export const noBoardEffect: BoardEffect = { coins: 0, diamonds: 0, greenDelta: 0, itemId: '' };
export const boardKinds = {
  coins: '🪙 Xu', diamond: '💎 Kim cương', challenge: '❓ Thử thách',
  pollution: '🗑️ Ô nhiễm', tree: '🌳 Cây xanh', item: '🧹 Vật phẩm', event: '✨ Sự kiện',
} satisfies Record<BoardKind, string>;

export const defaultBoardTiles: BoardTile[] = DICE_BOARD_TILES.map(({ index, title, kind, gridRow, gridCol, coinsDelta, diamondsDelta }) => {
  const base = { ...noBoardEffect, index, title, gridRow, gridCol };
  if (index === 6) return { ...base, title: 'Ô nhiễm', kind: 'pollution', greenDelta: -4 };
  if (index === 8) return { ...base, title: 'Vật phẩm vệ sinh', kind: 'item', itemId: 'broom' };
  if (index === 13) return { ...base, title: 'Vườn ươm', kind: 'tree', itemId: 'tree' };
  return { ...base, kind: kind === 'chance' ? 'event' : kind === 'start' || kind === 'treasure' ? 'coins' : kind,
    coins: coinsDelta ?? 0, diamonds: diamondsDelta ?? 0 };
});
