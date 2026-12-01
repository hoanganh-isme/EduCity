import type { Firestore } from 'firebase-admin/firestore';
import { boardKinds, defaultBoardTiles, noBoardEffect, type BoardEffect, type BoardKind, type BoardSettings } from '../src/types/board.js';
import { integer, SHOP_PATH, readShop } from './citySettings.js';
import { documentId, RequestError } from './quizRules.js';

export const BOARD_PATH = 'game_settings/board';
const defaultSettings: BoardSettings = {
  tiles: defaultBoardTiles,
  challenges: [
    { id: 'recycle', situation: 'Khu dân cư đang có nhiều rác tái chế lẫn trong rác sinh hoạt.',
      prompt: 'Bạn nên làm gì với chai nhựa sạch trước khi bỏ rác?',
      options: ['Bỏ ra đường', 'Phân loại vào thùng tái chế', 'Đốt cùng giấy', 'Bỏ xuống kênh'],
      correctIndex: 1, reward: { ...noBoardEffect, itemId: 'cleanup-kit' }, active: true },
    { id: 'tree-heat', situation: 'Sân trường ít bóng mát và nóng vào buổi trưa.',
      prompt: 'Cách nào giúp giảm nóng lâu dài?',
      options: ['Thêm bê tông', 'Chặt cây hiện có', 'Trồng thêm cây cho bóng mát', 'Đốt lá khô'],
      correctIndex: 2, reward: { ...noBoardEffect, itemId: 'tree', coins: 30 }, active: true },
  ],
  events: [
    { id: 'green-week', title: 'Tuần lễ xanh', ...noBoardEffect, coins: 80, greenDelta: 4, active: true },
    { id: 'fund', title: 'Quỹ vệ sinh tặng dụng cụ', ...noBoardEffect, itemId: 'broom', active: true },
    { id: 'dust', title: 'Gió mang bụi và rác vào thành phố', ...noBoardEffect, greenDelta: -3, active: true },
  ],
};

export function readBoard(data?: Partial<BoardSettings>): BoardSettings {
  return { tiles: data?.tiles ?? defaultSettings.tiles,
    challenges: data?.challenges ?? defaultSettings.challenges, events: data?.events ?? defaultSettings.events };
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
    greenDelta: integer(value.greenDelta, -100, 100) };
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
        settings.tiles = settings.tiles.map((tile) => tile.index === index
          ? { ...tile, ...pair, kind, title: label(value.title, 80) } : tile);
        break;
      }
      case 'challenge': {
        if (typeof value.active !== 'boolean' || !Array.isArray(value.options) || value.options.length !== 4) {
          throw new RequestError(400, 'Thử thách phải có 4 lựa chọn.');
        }
        settings.challenges = replaceRow(settings.challenges, {
          id: documentId(value.id), active: value.active, situation: label(value.situation, 600),
          prompt: label(value.prompt, 500), options: value.options.map((option) => label(option, 240)),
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
