import { BuildingCatalogItem, LessonTopic, QuestionZone } from '../types/game';

/** Hằng số luật chơi cốt lõi của EduCity MVP */
export const GAME_RULES = {
  MAX_ENERGY: 10, // Tối đa 10 câu / lượt trải nghiệm
  QUESTIONS_PER_SESSION: 10,
  COINS_PER_CORRECT: 10, // Đúng 1 câu = +10 xu
  GREEN_THRESHOLD: 50, // Chỉ số môi trường < 50 bị trừ xu
  POLLUTION_PENALTY_COINS: 15, // Số xu bị trừ khi môi trường xanh < 50
  DICE_TURNS_ON_PASS: 2, // Đạt > 50% hoặc đúng hết nhận 2 lượt xúc xắc
  INITIAL_COINS: 50,
  INITIAL_DIAMONDS: 5,
  INITIAL_GREEN_INDEX: 65,
  UPGRADE_BASE_COST: 45,
  MAX_BUILDING_LEVEL: 3,
  MAX_HEARTS_PER_DAY: 3,
  HEART_REWARD_COINS: 10,
  TEACHER_PIN: '1234',
} as const;

export type ZoneArtType =
  | 'book'
  | 'hydro'
  | 'electric'
  | 'coop'
  | 'bio'
  | 'granary'
  | 'compass';

export interface IslandZoneMeta {
  id: string;
  zone: QuestionZone;
  topic?: LessonTopic;
  shortLabel: string;
  title: string;
  subtitle: string;
  badge: string;
  accentClass: string;
  artType: ZoneArtType;
  /** Tọa độ % trên bản đồ đảo 2.5D */
  mapX: number;
  mapY: number;
}

/** 7 khu vực bài học & thử thách trên bản đồ đảo EduCity */
export const ISLAND_ZONES: IslandZoneMeta[] = [
  {
    id: 'zone-lesson-1',
    zone: 'lesson',
    topic: 'Toán học',
    shortLabel: 'BÀI 1: PHÂN SỐ',
    title: 'Bài 1: Phân số & Tỉ lệ',
    subtitle: 'Rèn tư duy tính toán nhanh với phân số và tỉ số xanh',
    badge: 'Toán học',
    accentClass: 'from-sky-500 to-blue-600',
    artType: 'book',
    mapX: 24,
    mapY: 31,
  },
  {
    id: 'zone-lesson-2',
    zone: 'lesson',
    topic: 'Toán học',
    shortLabel: 'BÀI 2: HÌNH HỌC',
    title: 'Bài 2: Hình học Đô thị',
    subtitle: 'Tính chu vi, diện tích để quy hoạch đảo thông minh',
    badge: 'Toán học',
    accentClass: 'from-cyan-500 to-teal-600',
    artType: 'hydro',
    mapX: 16,
    mapY: 56,
  },
  {
    id: 'zone-lesson-3',
    zone: 'lesson',
    topic: 'Khoa học',
    shortLabel: 'BÀI 3: ĐIỆN HỌC',
    title: 'Bài 3: Điện học & Năng lượng',
    subtitle: 'Khám phá nguồn năng lượng tái tạo & tiết kiệm điện',
    badge: 'Khoa học',
    accentClass: 'from-slate-600 to-sky-700',
    artType: 'electric',
    mapX: 30,
    mapY: 74,
  },
  {
    id: 'zone-lesson-4',
    zone: 'synthesis',
    topic: 'Tổng hợp',
    shortLabel: 'BÀI 4: HỢP TÁC',
    title: 'Bài 4: Hợp tác Cộng đồng',
    subtitle: 'Ôn tập liên môn — bảo vệ môi trường xanh 3R',
    badge: 'Tổng hợp',
    accentClass: 'from-amber-500 to-orange-600',
    artType: 'coop',
    mapX: 42,
    mapY: 28,
  },
  {
    id: 'zone-lesson-5',
    zone: 'lesson',
    topic: 'Khoa học',
    shortLabel: 'BÀI 5: SINH VẬT',
    title: 'Bài 5: Sinh vật & Hệ sinh thái',
    subtitle: 'Tìm hiểu quang hợp, thực vật và đa dạng sinh học',
    badge: 'Khoa học',
    accentClass: 'from-emerald-500 to-green-600',
    artType: 'bio',
    mapX: 57,
    mapY: 29,
  },
  {
    id: 'zone-lesson-6',
    zone: 'lesson',
    topic: 'Môi trường',
    shortLabel: 'BÀI 6: KHO LƯƠNG',
    title: 'Bài 6: Kho lương & Tài nguyên',
    subtitle: 'Quản lý tài nguyên nước, rừng và phân loại rác thải',
    badge: 'Môi trường',
    accentClass: 'from-lime-600 to-emerald-700',
    artType: 'granary',
    mapX: 73,
    mapY: 40,
  },
  {
    id: 'zone-lesson-7',
    zone: 'competition',
    shortLabel: 'BÀI 7: LA BÀN',
    title: 'Bài 7: La bàn Thi đấu nâng cao',
    subtitle: 'Thử thách tổng hợp tốc độ & tư duy đỉnh cao',
    badge: 'Thi đấu',
    accentClass: 'from-violet-600 to-fuchsia-600',
    artType: 'compass',
    mapX: 64,
    mapY: 67,
  },
];

export interface IslandPlotMeta {
  id: string;
  shortLabel: string;
  label: string;
  mapX: number;
  mapY: number;
}

/** 8 ô đất quy hoạch trên bản đồ đảo 2.5D */
export const ISLAND_PLOTS: IslandPlotMeta[] = [
  { id: 'plot-1', shortLabel: 'Xây #1', label: 'Ô Đất Trung Tâm', mapX: 35, mapY: 44 },
  { id: 'plot-2', shortLabel: 'Xây #2', label: 'Ô Đất Đồi Gió', mapX: 25, mapY: 55 },
  { id: 'plot-3', shortLabel: 'Xây #3', label: 'Ô Đất Bờ Biển', mapX: 20, mapY: 71 },
  { id: 'plot-4', shortLabel: 'Xây #4', label: 'Ô Đất Nam Đảo', mapX: 41, mapY: 74 },
  { id: 'plot-5', shortLabel: 'Xây #5', label: 'Ô Đất Thung Lũng', mapX: 53, mapY: 72 },
  { id: 'plot-6', shortLabel: 'Xây #6', label: 'Ô Đất Vịnh Ngọc', mapX: 75, mapY: 63 },
  { id: 'plot-7', shortLabel: 'Xây #7', label: 'Ô Đất Đông Xanh', mapX: 61, mapY: 50 },
  { id: 'plot-8', shortLabel: 'Xây #8', label: 'Ô Đất Phía Bắc', mapX: 49, mapY: 39 },
];

/** Danh mục công trình xây dựng giúp tăng Môi trường xanh & Điểm thi đua */
export const BUILDING_CATALOG: BuildingCatalogItem[] = [
  {
    type: 'solar-plant',
    name: 'Trạm Năng Lượng Mặt Trời',
    icon: '☀️',
    cost: 40,
    greenBonus: 12,
    scoreBonus: 30,
    description: 'Cung cấp điện sạch cho toàn đảo, tăng mạnh chỉ số xanh.',
  },
  {
    type: 'eco-park',
    name: 'Công Viên Cây Xanh',
    icon: '🌳',
    cost: 30,
    greenBonus: 15,
    scoreBonus: 20,
    description: 'Lọc không khí và giữ chỉ số môi trường luôn trên 50%.',
  },
  {
    type: 'knowledge-library',
    name: 'Thư Viện Tri Thức',
    icon: '🏛️',
    cost: 60,
    greenBonus: 6,
    scoreBonus: 55,
    description: 'Biểu tượng học tập giúp tăng vượt bậc điểm thi đua.',
  },
  {
    type: 'recycling-hub',
    name: 'Trung Tâm Tái Chế',
    icon: '♻️',
    cost: 45,
    greenBonus: 18,
    scoreBonus: 25,
    description: 'Giảm rác thải đảo, bảo vệ nguồn nước và hệ sinh thái.',
  },
];

export type DiceTileKind = 'start' | 'coins' | 'chance' | 'diamond' | 'challenge' | 'treasure';

export interface DiceTile {
  index: number;
  gridRow: number;
  gridCol: number;
  title: string;
  rewardLabel: string;
  kind: DiceTileKind;
  coinsDelta?: number;
  diamondsDelta?: number;
}

/** 16 ô vòng quanh 5x5 của Board Game Săn Tài Nguyên (theo chiều kim đồng hồ) */
export const DICE_BOARD_TILES: DiceTile[] = [
  { index: 0, gridRow: 1, gridCol: 1, title: 'Xuất Phát', rewardLabel: '+60', kind: 'start', coinsDelta: 60 },
  { index: 1, gridRow: 1, gridCol: 2, title: 'Xu Vàng', rewardLabel: '+80', kind: 'coins', coinsDelta: 80 },
  { index: 2, gridRow: 1, gridCol: 3, title: 'Cơ Hội', rewardLabel: 'Bất ngờ', kind: 'chance' },
  { index: 3, gridRow: 1, gridCol: 4, title: 'Kim Cương', rewardLabel: '+2', kind: 'diamond', diamondsDelta: 2 },
  { index: 4, gridRow: 1, gridCol: 5, title: 'Thử Thách', rewardLabel: 'x2 Thưởng', kind: 'challenge' },
  { index: 5, gridRow: 2, gridCol: 5, title: 'Túi Xu', rewardLabel: '+120', kind: 'coins', coinsDelta: 120 },
  { index: 6, gridRow: 3, gridCol: 5, title: 'Cơ Hội', rewardLabel: 'Bất ngờ', kind: 'chance' },
  { index: 7, gridRow: 4, gridCol: 5, title: 'Mỏ Đá Quý', rewardLabel: '+3', kind: 'diamond', diamondsDelta: 3 },
  { index: 8, gridRow: 5, gridCol: 5, title: 'Kho Báu', rewardLabel: '+180 +4', kind: 'treasure', coinsDelta: 180, diamondsDelta: 4 },
  { index: 9, gridRow: 5, gridCol: 4, title: 'Xu Vàng', rewardLabel: '+100', kind: 'coins', coinsDelta: 100 },
  { index: 10, gridRow: 5, gridCol: 3, title: 'Thử Thách', rewardLabel: 'x2 Thưởng', kind: 'challenge' },
  { index: 11, gridRow: 5, gridCol: 2, title: 'Xu Vàng', rewardLabel: '+90', kind: 'coins', coinsDelta: 90 },
  { index: 12, gridRow: 5, gridCol: 1, title: 'Kim Cương', rewardLabel: '+2', kind: 'diamond', diamondsDelta: 2 },
  { index: 13, gridRow: 4, gridCol: 1, title: 'Cơ Hội', rewardLabel: 'Bất ngờ', kind: 'chance' },
  { index: 14, gridRow: 3, gridCol: 1, title: 'Kho Xu Lớn', rewardLabel: '+150', kind: 'coins', coinsDelta: 150 },
  { index: 15, gridRow: 2, gridCol: 1, title: 'Ngọc Xanh', rewardLabel: '+1', kind: 'diamond', diamondsDelta: 1 },
];

export interface ChanceCardOutcome {
  message: string;
  coinsDelta?: number;
  diamondsDelta?: number;
  extraTurns?: number;
  greenDelta?: number;
}

export const CHANCE_CARDS: ChanceCardOutcome[] = [
  { message: 'Thẻ Cơ Hội: Cư dân tặng vé may mắn! +1 Lượt tung xúc xắc 🎲', extraTurns: 1 },
  { message: 'Thẻ Cơ Hội: Quỹ Thành Phố Xanh thưởng +100 Xu & +5% Xanh 🌿', coinsDelta: 100, greenDelta: 5 },
  { message: 'Thẻ Cơ Hội: Khai thác mỏ sạch thành công! +2 Kim cương 💎', diamondsDelta: 2 },
  { message: 'Thẻ Cơ Hội: Dự án tái chế được khen thưởng! +120 Xu 🪙', coinsDelta: 120 },
];

/** Tính danh hiệu Thị trưởng theo Điểm Đồ Sộ giống Bảng Xếp Hạng mẫu */
export function getMayorTitle(score: number): string {
  if (score >= 1800) return 'Kiến Trúc Sư Trưởng';
  if (score >= 1000) return 'Thị Trưởng Tài Ba';
  if (score >= 500) return 'Nhà Quy Hoạch Xanh';
  if (score >= 250) return 'Thị Trưởng Tập Sự';
  return 'Nhà Kiến Tạo Trẻ';
}
