import type { SpriteKey } from './sprites';

export const WORLD_WIDTH = 1200;
export const WORLD_HEIGHT = 735;

export interface WorldPoint { x: number; y: number }
interface SiteArt extends WorldPoint { asset: SpriteKey; size: number; hue?: number; }

export const lessonArt: Record<string, SiteArt> = {
  'zone-lesson-1': { x: 405, y: 237, asset: 'library', size: 163 },
  'zone-lesson-2': { x: 208, y: 371, asset: 'observatory', size: 158, hue: -24 },
  'zone-lesson-3': { x: 837, y: 238, asset: 'lab', size: 179 },
  'zone-lesson-4': { x: 373, y: 626, asset: 'library', size: 167, hue: 24 },
  'zone-lesson-5': { x: 1001, y: 414, asset: 'park-upgraded', size: 178 },
  'zone-lesson-6': { x: 824, y: 615, asset: 'lab', size: 171, hue: -37 },
  'zone-lesson-7': { x: 622, y: 204, asset: 'observatory', size: 165 },
};

export const plotArt: Record<string, WorldPoint> = {
  'plot-1': { x: 621, y: 626 },
  'plot-2': { x: 310, y: 294 },
  'plot-3': { x: 276, y: 515 },
  'plot-4': { x: 471, y: 535 },
  'plot-5': { x: 724, y: 527 },
  'plot-6': { x: 955, y: 553 },
  'plot-7': { x: 897, y: 333 },
  'plot-8': { x: 517, y: 322 },
};

export const plaza = { x: 607, y: 433 };

export const groves: ReadonlyArray<readonly [number, number, number]> = [
  [42, 220, 77], [88, 243, 82], [124, 229, 64], [267, 193, 86],
  [315, 207, 65], [504, 160, 75], [714, 151, 69], [944, 184, 86],
  [995, 193, 71], [1068, 229, 94], [1132, 296, 114], [1165, 337, 85],
  [81, 355, 120], [37, 411, 95], [120, 472, 95], [448, 383, 75],
  [760, 363, 70], [365, 511, 68], [667, 545, 63], [1035, 574, 85],
  [1145, 609, 145], [1080, 663, 124], [900, 686, 86], [527, 693, 97],
  [254, 715, 136], [179, 729, 140], [100, 702, 108], [42, 727, 125],
];

export const gardens: ReadonlyArray<readonly [number, number, number]> = [
  [93, 360, 50], [234, 207, 51], [433, 170, 51], [548, 226, 46],
  [727, 225, 53], [1058, 298, 63], [401, 384, 47], [766, 397, 56],
  [490, 465, 63], [727, 467, 58], [1043, 500, 56], [312, 546, 49],
  [426, 675, 61], [755, 684, 58], [1010, 692, 72], [1151, 695, 68],
];
