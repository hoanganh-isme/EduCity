import type { Firestore } from 'firebase-admin/firestore';
import { BOARD_LAYOUT_VERSION, boardKinds, defaultBoardTiles, noBoardEffect, type BoardEffect, type BoardKind, type BoardSettings } from '../src/types/board.js';
import { integer, SHOP_PATH, readShop } from './citySettings.js';
import { documentId, RequestError } from './quizRules.js';

export const BOARD_PATH = 'game_settings/board';
const defaultSettings: BoardSettings = {
  layoutVersion: BOARD_LAYOUT_VERSION,
  tiles: defaultBoardTiles,
  challenges: [
    { id: 'rush-hour-smog', kind: 'challenge', situation: 'Giờ cao điểm, xe cộ ùn tắc và thải nhiều khói bụi.',
      prompt: 'Cách nào giúp giảm khí thải khi nhiều bạn cùng đi học?',
      options: ['Mỗi bạn đi một xe riêng', 'Đi chung xe hoặc dùng xe buýt', 'Để xe nổ máy khi chờ', 'Đốt rác bên đường'],
      correctIndex: 1, reward: { ...noBoardEffect, greenDelta: 10 }, active: true },
    { id: 'plastic-canal', kind: 'challenge', situation: 'Chai và túi nhựa trôi đầy kênh, làm nước bị ô nhiễm.',
      prompt: 'Cách nào giúp giảm rác nhựa trôi xuống kênh?',
      options: ['Đẩy rác sang bờ đối diện', 'Xả chai nhựa khi trời mưa', 'Thu gom, phân loại và bỏ vào nơi tiếp nhận', 'Chôn túi nhựa cạnh mép nước'],
      correctIndex: 2, reward: { ...noBoardEffect, greenDelta: 10 }, active: true },
    { id: 'landfill-overflow', kind: 'challenge', situation: 'Bãi rác quá tải vì thức ăn thừa, giấy và chai lọ bị bỏ chung.',
      prompt: 'Gia đình em có thể giảm lượng rác đưa tới bãi chôn lấp bằng cách nào?',
      options: ['Phân loại rác và gửi vật liệu tái chế tới nơi thu gom', 'Trộn tất cả vào một túi', 'Đốt tất cả rác ở sân', 'Vứt rác vào bãi đất trống'],
      correctIndex: 0, reward: { ...noBoardEffect, greenDelta: 10 }, active: true },
    { id: 'chance-used-batteries', kind: 'chance', situation: 'Em tìm thấy vài viên pin cũ trong ngăn bàn.',
      prompt: 'Em nên làm gì với pin đã qua sử dụng?',
      options: ['Mở vỏ pin để xem bên trong', 'Bỏ xuống cống', 'Bỏ vào thùng đựng thức ăn thừa', 'Nhờ người lớn mang tới điểm thu gom pin'],
      correctIndex: 3, reward: noBoardEffect, active: true },
    { id: 'chance-saving-water', kind: 'chance', situation: 'Cả lớp cùng thực hành tiết kiệm nước ở trường.',
      prompt: 'Việc nào giúp tiết kiệm nước mỗi ngày?',
      options: ['Để vòi chảy trong lúc xoa xà phòng', 'Khóa vòi khi không dùng', 'Bật vòi khi rời nhà vệ sinh', 'Dội nước liên tục để chơi'],
      correctIndex: 1, reward: noBoardEffect, active: true },
    { id: 'chance-reusable-bottle', kind: 'chance', situation: 'Em chuẩn bị nước uống cho một buổi ngoại khóa.',
      prompt: 'Lựa chọn nào giúp giảm chai nhựa dùng một lần?',
      options: ['Mang bình cá nhân có thể dùng lại', 'Mua nhiều chai nhỏ', 'Đổi chai mới sau mỗi lần uống', 'Bọc thêm túi nhựa quanh chai'],
      correctIndex: 0, reward: noBoardEffect, active: true },
  ],
  events: [],
};

export function readBoard(data?: Partial<BoardSettings>): BoardSettings {
  const currentLayout = data?.layoutVersion === BOARD_LAYOUT_VERSION;
  const savedChallenges = data?.challenges ?? [];
  return {
    layoutVersion: BOARD_LAYOUT_VERSION,
    tiles: currentLayout && data.tiles?.length === defaultBoardTiles.length ? data.tiles : defaultBoardTiles,
    challenges: currentLayout && data.challenges ? savedChallenges : [
      ...savedChallenges, ...defaultSettings.challenges.filter((row) => !savedChallenges.some(({ id }) => id === row.id)),
    ],
    events: data?.events ?? defaultSettings.events,
  };
}

function label(value: unknown, max: number) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) {
    throw new RequestError(400, 'Nội dung không hợp lệ.');
  }
  return value.trim();
}

function effect(value: Record<string, unknown>, itemIds: string[]): BoardEffect {
  const itemId = value.itemId === '' || value.itemId === undefined ? '' : documentId(value.itemId);
  if (itemId && !itemIds.includes(itemId)) throw new RequestError(404, 'Không tìm thấy vật phẩm cấu hình.');
  return { itemId, coins: integer(value.coins, 0, 10_000), diamonds: integer(value.diamonds, 0, 500),
    greenDelta: integer(value.greenDelta, -100, 100), greenMin: integer(value.greenMin ?? 0, 0, 100),
    energy: integer(value.energy ?? 0, 0, 100), itemCount: itemId ? integer(value.itemCount ?? 1, 1, 20) : 0 };
}

function record(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new RequestError(400, 'Cấu hình không hợp lệ.');
  return value as Record<string, unknown>;
}

function replaceRow<T extends { id: string }>(rows: T[], row: T, creating: boolean) {
  const exists = rows.some(({ id }) => id === row.id);
  if (creating && exists) throw new RequestError(409, 'Mã này đã được sử dụng.');
  if (!exists && rows.length >= 40) throw new RequestError(400, 'Đã đạt giới hạn cấu hình.');
  return exists ? rows.map((item) => item.id === row.id ? row : item) : [...rows, row];
}

export async function saveBoard(db: Firestore, input: Record<string, unknown>) {
  const ref = db.doc(BOARD_PATH);
  const value = record(input.value);
  return db.runTransaction(async (tx) => {
    const [config, shop] = await tx.getAll(ref, db.doc(SHOP_PATH));
    const settings = readBoard(config.data());
    const itemIds = readShop(shop.data()).map(({ id }) => id);
    switch (input.scope) {
      case 'tile': {
        const index = integer(value.index, 0, defaultBoardTiles.length - 1);
        if (typeof value.kind !== 'string' || !Object.hasOwn(boardKinds, value.kind)) throw new RequestError(400, 'Loại ô không hợp lệ.');
        const kind = value.kind as BoardKind;
        const pair = effect(value, itemIds);
        if (kind === 'item' && !pair.itemId) throw new RequestError(400, 'Ô vật phẩm phải chọn phần thưởng.');
        const description = value.description === undefined ? undefined : value.description === '' ? '' : label(value.description, 600);
        settings.tiles = settings.tiles.map((tile) => tile.index === index
          ? { ...tile, ...pair, kind, title: label(value.title, 80), ...(description === undefined ? {} : { description }) } : tile);
        break;
      }
      case 'challenge': {
        if (typeof value.active !== 'boolean' || !Array.isArray(value.options) || value.options.length !== 4) {
          throw new RequestError(400, 'Thử thách phải có 4 lựa chọn.');
        }
        settings.challenges = replaceRow(settings.challenges, {
          id: documentId(value.id), active: value.active, situation: label(value.situation, 600),
          prompt: label(value.prompt, 500), options: value.options.map((option) => label(option, 240)),
          kind: value.kind === 'chance' ? 'chance' : 'challenge',
          correctIndex: integer(value.correctIndex, 0, 3), reward: effect(record(value.reward), itemIds),
        }, input.create === true);
        break;
      }
      case 'event': {
        if (typeof value.active !== 'boolean') throw new RequestError(400, 'Trạng thái sự kiện không hợp lệ.');
        settings.events = replaceRow(settings.events, {
          id: documentId(value.id), title: label(value.title, 100), active: value.active, ...effect(value, itemIds),
        }, input.create === true);
        break;
      }
      default: throw new RequestError(400, 'Phạm vi cấu hình không hợp lệ.');
    }
    tx.set(ref, settings);
    return settings;
  });
}
