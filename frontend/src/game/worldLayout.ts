export const WORLD_WIDTH = 1200;
export const WORLD_HEIGHT = 735;

export interface WorldPoint { x: number; y: number }
interface SiteArt extends WorldPoint {
  size: number;
  litter: WorldPoint;
  planting: WorldPoint;
}

export const lessonArt: Record<string, SiteArt> = {
  'zone-lesson-1': { x: 405, y: 237, size: 163, litter: { x: 512, y: 246 }, planting: { x: 289, y: 220 } },
  'zone-lesson-2': { x: 208, y: 371, size: 158, litter: { x: 311, y: 418 }, planting: { x: 111, y: 399 } },
  'zone-lesson-3': { x: 837, y: 238, size: 179, litter: { x: 956, y: 247 }, planting: { x: 779, y: 297 } },
  'zone-lesson-4': { x: 373, y: 626, size: 167, litter: { x: 488, y: 647 }, planting: { x: 269, y: 627 } },
  'zone-lesson-5': { x: 1001, y: 414, size: 178, litter: { x: 1119, y: 431 }, planting: { x: 1098, y: 492 } },
  'zone-lesson-6': { x: 824, y: 615, size: 171, litter: { x: 933, y: 650 }, planting: { x: 900, y: 704 } },
  'zone-lesson-7': { x: 622, y: 204, size: 165, litter: { x: 715, y: 261 }, planting: { x: 560, y: 267 } },
};

export const plotArt: Record<string, WorldPoint> = {
  'plot-1': { x: 562, y: 642 },
  'plot-2': { x: 344, y: 349 },
  'plot-3': { x: 232, y: 524 },
  'plot-4': { x: 429, y: 459 },
  'plot-5': { x: 686, y: 560 },
  'plot-6': { x: 1000, y: 568 },
  'plot-7': { x: 856, y: 365 },
  'plot-8': { x: 458, y: 349 },
};

export const plaza = { x: 607, y: 433 };

export const groves: ReadonlyArray<readonly [number, number, number]> = [
  [42, 220, 77], [88, 243, 82], [124, 229, 64], [240, 187, 62],
  [319, 162, 56], [504, 160, 75], [714, 151, 69], [944, 184, 86],
  [995, 193, 71], [1068, 229, 94], [1132, 296, 114], [1165, 337, 85],
  [65, 340, 104], [37, 411, 95], [120, 472, 95], [338, 466, 56],
  [755, 365, 63], [538, 516, 51], [753, 438, 49], [1095, 556, 70],
  [1160, 616, 130], [1128, 677, 110], [1000, 718, 72], [555, 730, 68],
  [232, 742, 86], [152, 727, 118], [86, 702, 108], [35, 727, 110],
];

export const gardens: ReadonlyArray<readonly [number, number, number]> = [
  [91, 365, 44], [234, 207, 43], [433, 170, 51], [601, 273, 40],
  [722, 302, 44], [1095, 327, 50], [388, 388, 38], [784, 423, 42],
  [480, 474, 45], [765, 456, 42], [1043, 493, 45], [282, 555, 40],
  [400, 708, 44], [675, 681, 58], [1026, 695, 52], [1151, 695, 68],
];
