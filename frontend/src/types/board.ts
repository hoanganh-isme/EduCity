export type BoardKind = 'start' | 'coins' | 'diamond' | 'challenge' | 'item' | 'chance' | 'energy' | 'pollution' | 'tree' | 'event';

export interface BoardEffect {
  coins: number;
  diamonds: number;
  greenDelta: number;
  itemId: string;
  itemCount?: number;
  greenMin?: number;
  energy?: number;
}

export interface BoardTile extends BoardEffect {
  index: number;
  title: string;
  description?: string;
  kind: BoardKind;
  challengeId?: string;
  gridRow: number;
  gridCol: number;
}

export interface BoardChallenge {
  id: string;
  prompt: string;
  situation: string;
  options: string[];
  kind?: 'challenge' | 'chance';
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
  layoutVersion?: number;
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
export const BOARD_LAYOUT_VERSION = 2;
export const CHANCE_WIN_COINS = 100;
export const CHANCE_LOSS_COINS = 50;
export const boardKinds = {
  start: '🚩 Xuất phát', coins: '🪙 Xu vàng', diamond: '💎 Kim cương', challenge: '❓ Thử thách',
  item: '🧹 Dụng cụ', chance: '🎴 Cơ hội', energy: '⚡ Năng lượng',
  pollution: '🗑️ Ô nhiễm', tree: '🌳 Cây xanh', event: '✨ Sự kiện',
} satisfies Record<BoardKind, string>;

// Follow the perimeter of a five-by-six grid clockwise from the top corner.
const path = [
  [1, 1], [1, 2], [1, 3], [1, 4], [1, 5], [1, 6],
  [2, 6], [3, 6], [4, 6], [5, 6], [5, 5], [5, 4],
  [5, 3], [5, 2], [5, 1], [4, 1], [3, 1], [2, 1],
];

const tiles: (Pick<BoardTile, 'title' | 'kind' | 'description' | 'challengeId'> & Partial<BoardEffect>)[] = [
  { kind: 'start', title: 'Xuất phát', description: 'Bắt đầu hành trình kiến tạo Thành Phố Xanh.' },
  { kind: 'coins', title: 'Thu gom giấy vụn', coins: 20,
    description: 'Bạn vừa bán số giấy báo cũ thu gom được trong khu phố.' },
  { kind: 'chance', title: 'Trạm tri thức xanh', description: 'Rút một thẻ câu hỏi về môi trường.' },
  { kind: 'diamond', title: 'Năng lượng mặt trời', diamonds: 5,
    description: 'Thành phố lắp đặt thành công hệ thống đèn đường năng lượng sạch.' },
  { kind: 'challenge', title: 'Khói bụi giờ cao điểm', challengeId: 'rush-hour-smog',
    description: 'Khí thải từ xe cộ ùn tắc gây ô nhiễm không khí. Vượt thử thách để phục hồi chỉ số Xanh.' },
  { kind: 'item', title: 'Chổi x2', itemId: 'broom', itemCount: 2, greenMin: 80,
    description: 'Nhận hai chổi và phục hồi chỉ số Xanh lên ít nhất 80%.' },
  { kind: 'coins', title: 'Đổi pin cũ lấy quà', coins: 50,
    description: 'Tham gia ngày hội tái chế rác thải điện tử tại công viên.' },
  { kind: 'energy', title: 'Nghỉ chân công viên xanh', energy: 2,
    description: 'Hít thở không khí trong lành dưới bóng cây để hồi phục thể lực.' },
  { kind: 'challenge', title: 'Dòng kênh rác nhựa', challengeId: 'plastic-canal',
    description: 'Rác thải nhựa bị xả xuống kênh rạch gây ô nhiễm nước. Vượt thử thách để phục hồi chỉ số Xanh.' },
  { kind: 'item', title: 'Cây xanh x2', itemId: 'tree', itemCount: 2, greenMin: 100,
    description: 'Nhận hai cây xanh và phục hồi chỉ số Xanh lên 100%.' },
  { kind: 'coins', title: 'Tiền thưởng sáng kiến', coins: 80,
    description: 'Ý tưởng phân loại rác tại nguồn của bạn được phường khen thưởng.' },
  { kind: 'chance', title: 'Rung chuông môi trường', description: 'Rút một thẻ câu hỏi về môi trường.' },
  { kind: 'diamond', title: 'Phủ xanh đô thị', diamonds: 10,
    description: 'Chiến dịch trồng 1.000 cây xanh đạt mục tiêu sớm hơn dự kiến.' },
  { kind: 'item', title: 'Chổi x1', itemId: 'broom', description: 'Nhận một chổi để dọn rác trong thành phố.' },
  { kind: 'challenge', title: 'Bãi rác quá tải', challengeId: 'landfill-overflow',
    description: 'Rác sinh hoạt chưa phân loại chất đống gây ô nhiễm đất. Vượt thử thách để phục hồi chỉ số Xanh.' },
  { kind: 'coins', title: 'Quỹ hỗ trợ cộng đồng', coins: 100,
    description: 'Nhận tài trợ từ dự án “Vì một đô thị không rác thải”.' },
  { kind: 'energy', title: 'Trạm điện gió đô thị', energy: 5,
    description: 'Nguồn điện từ tuabin gió tiếp thêm sức mạnh cho hành trình dọn dẹp.' },
  { kind: 'item', title: 'Cây xanh x1', itemId: 'tree', description: 'Nhận một cây để trồng trong thành phố.' },
];

export const defaultBoardTiles: BoardTile[] = tiles.map((tile, index) => ({
  ...noBoardEffect, ...tile, index, gridRow: path[index][0], gridCol: path[index][1],
}));
