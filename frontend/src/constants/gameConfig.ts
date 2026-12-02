import type { BuildingCatalogItem, LessonTopic, QuestionZone } from '../types/game.js';

/** Hằng số luật chơi cốt lõi của MATHZONE */
export const GAME_RULES = {
  QUESTIONS_PER_SESSION: 10,
  QUIZ_COMPLETION_GREEN_BONUS: 2,
  COINS_PER_CORRECT: 10, // Đúng 1 câu = +10 xu
  GREEN_THRESHOLD: 50, // Chỉ số môi trường < 50 bị trừ xu
  MIN_GREEN_TO_BUILD: 30,
  POLLUTION_PENALTY_COINS: 15, // Số xu bị trừ khi môi trường xanh < 50
  DICE_TURNS_ON_PASS: 2, // Đạt > 50% hoặc đúng hết nhận 2 lượt xúc xắc
  INITIAL_COINS: 50,
  INITIAL_DIAMONDS: 5,
  INITIAL_GREEN_INDEX: 65,
  UPGRADE_BASE_COST: 45,
  MAX_HEARTS_PER_DAY: 3,
  HEART_REWARD_COINS: 10,
  TEACHER_PIN: '1234',
} as const;

export const BUILD_GREEN_REQUIREMENT = `Cần đạt ít nhất ${GAME_RULES.MIN_GREEN_TO_BUILD}% Xanh để xây mới hoặc nâng cấp.`;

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
  artType: ZoneArtType;
}

/** 7 khu vực bài học & thử thách trên bản đồ thành phố MATHZONE */
export const ISLAND_ZONES: IslandZoneMeta[] = [
  {
    id: 'zone-lesson-1',
    zone: 'lesson',
    topic: 'Toán học',
    shortLabel: 'BẢNG NHÂN, CHIA 6',
    title: 'Bảng nhân, chia 6',
    subtitle: 'Luyện bảng nhân 6 và bảng chia 6',
    badge: 'Toán học',
    artType: 'book',
  },
  {
    id: 'zone-lesson-2',
    zone: 'lesson',
    topic: 'Toán học',
    shortLabel: 'BẢNG NHÂN, CHIA 7',
    title: 'Bảng nhân, chia 7',
    subtitle: 'Luyện bảng nhân 7 và bảng chia 7',
    badge: 'Toán học',
    artType: 'hydro',
  },
  {
    id: 'zone-lesson-3',
    zone: 'lesson',
    topic: 'Toán học',
    shortLabel: 'BẢNG NHÂN, CHIA 8',
    title: 'Bảng nhân, chia 8',
    subtitle: 'Ôn phép tính và bài toán vận dụng bảng 8',
    badge: 'Toán học',
    artType: 'electric',
  },
  {
    id: 'zone-lesson-4',
    zone: 'lesson',
    topic: 'Toán học',
    shortLabel: 'BẢNG NHÂN, CHIA 9',
    title: 'Bảng nhân, chia 9',
    subtitle: 'Ôn phép tính và bài toán vận dụng bảng 9',
    badge: 'Toán học',
    artType: 'coop',
  },
  {
    id: 'zone-lesson-5',
    zone: 'lesson',
    topic: 'Toán học',
    shortLabel: 'MỘT PHẦN MẤY',
    title: 'Một phần mấy',
    subtitle: 'Đọc phân số và nhận biết các phần bằng nhau qua hình vẽ',
    badge: 'Toán học',
    artType: 'bio',
  },
  {
    id: 'zone-lesson-6',
    zone: 'lesson',
    topic: 'Toán học',
    shortLabel: 'TÌM THÀNH PHẦN',
    title: 'Tìm thành phần trong phép nhân, phép chia',
    subtitle: 'Tìm thừa số, số bị chia và số chia chưa biết',
    badge: 'Toán học',
    artType: 'granary',
  },
  {
    id: 'zone-lesson-7',
    zone: 'synthesis',
    topic: 'Tổng hợp',
    shortLabel: 'ÔN TẬP TỔNG HỢP',
    title: 'Ôn tập tổng hợp',
    subtitle: 'Luyện các bài toán đã học ở sáu khu vực',
    badge: 'Tổng hợp',
    artType: 'compass',
  },
];

export interface IslandPlotMeta {
  id: string;
  shortLabel: string;
  label: string;
}

/** 8 ô đất quy hoạch trên bản đồ thành phố 2.5D */
export const ISLAND_PLOTS: IslandPlotMeta[] = [
  { id: 'plot-1', shortLabel: 'Xây #1', label: 'Ô Đất Trung Tâm' },
  { id: 'plot-2', shortLabel: 'Xây #2', label: 'Ô Đất Đồi Gió' },
  { id: 'plot-3', shortLabel: 'Xây #3', label: 'Ô Đất Bờ Biển' },
  { id: 'plot-4', shortLabel: 'Xây #4', label: 'Ô Đất Phía Nam' },
  { id: 'plot-5', shortLabel: 'Xây #5', label: 'Ô Đất Thung Lũng' },
  { id: 'plot-6', shortLabel: 'Xây #6', label: 'Ô Đất Vịnh Ngọc' },
  { id: 'plot-7', shortLabel: 'Xây #7', label: 'Ô Đất Đông Xanh' },
  { id: 'plot-8', shortLabel: 'Xây #8', label: 'Ô Đất Phía Bắc' },
];

export const TREE_PLOTS = [
  { id: 'tree-plot-1', name: 'Bãi cỏ Tây Bắc', x: 240, y: 187 },
  { id: 'tree-plot-2', name: 'Bãi cỏ phía Bắc', x: 504, y: 160 },
  { id: 'tree-plot-3', name: 'Bãi cỏ Đông Bắc', x: 1068, y: 229 },
  { id: 'tree-plot-4', name: 'Bãi cỏ đường Tây', x: 338, y: 466 },
  { id: 'tree-plot-5', name: 'Bãi cỏ cạnh quảng trường', x: 538, y: 516 },
  { id: 'tree-plot-6', name: 'Bãi cỏ đường Đông', x: 755, y: 365 },
  { id: 'tree-plot-7', name: 'Bãi cỏ phía Đông', x: 1069, y: 530 },
] as const;

/** Danh mục công trình xây dựng giúp tăng Môi trường xanh & Điểm thi đua */
export const BUILDING_CATALOG: BuildingCatalogItem[] = [
  {
    type: 'solar-plant',
    name: 'Trạm Năng Lượng Mặt Trời',
    icon: '☀️',
    cost: 40,
    greenBonus: 12,
    scoreBonus: 30,
    description: 'Cung cấp điện sạch cho toàn thành phố, tăng mạnh chỉ số xanh.',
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
    description: 'Giảm rác thải trong thành phố, bảo vệ nguồn nước và hệ sinh thái.',
  },
];

/** Tính danh hiệu Thị trưởng theo Điểm Đồ Sộ giống Bảng Xếp Hạng mẫu */
export function getMayorTitle(score: number): string {
  if (score >= 1800) return 'Kiến Trúc Sư Trưởng';
  if (score >= 1000) return 'Thị Trưởng Tài Ba';
  if (score >= 500) return 'Nhà Quy Hoạch Xanh';
  if (score >= 250) return 'Thị Trưởng Tập Sự';
  return 'Nhà Kiến Tạo Trẻ';
}
