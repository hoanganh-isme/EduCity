import { createHash, randomInt } from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import { heartPatch, settleDailyHearts } from '../src/services/cityActions.js';
import { answerBoard, rollBoard } from '../src/services/boardPlay.js';
import { accelerateConstruction, orderConstruction, settleConstruction } from '../src/services/construction.js';
import { buyShopItem, settleEnvironment, useShopItem, walletChanges } from '../src/services/environment.js';
import { settleEnergy } from '../src/services/energy.js';
import type { StudentProfile } from '../src/types/game.js';
import type { CityHistoryEntry } from '../src/types/environment.js';
import type { BoardRoll, ChallengeSetting } from '../src/types/board.js';
import { BOARD_PATH, readBoard } from './boardSettings.js';
import { CONSTRUCTION_PATH, ENERGY_PATH, ENVIRONMENT_PATH, SHOP_PATH, readConstruction, readEnergySettings, readEnvironment, readShop } from './citySettings.js';
import { documentId, RequestError } from './quizRules.js';
import { isDefaultLesson, readCatalogLesson } from './lessonCatalog.js';

export async function cityAction(db: Firestore, uid: string, input: Record<string, unknown>) {
  const { kind } = input;
  if (kind !== 'build' && kind !== 'upgrade' && kind !== 'heart' && kind !== 'roll' && kind !== 'progress' &&
    kind !== 'accelerate' && kind !== 'buy' && kind !== 'use-item' && kind !== 'board-answer') {
    throw new RequestError(400, 'Thao tác không hợp lệ.');
  }
  const requestId = kind === 'progress' ? '' : documentId(input.requestId);
  const receiptId = createHash('sha256').update(JSON.stringify([uid, requestId])).digest('hex');
  const receiptRef = db.doc(`city_action_receipts/${receiptId}`);
  const fingerprint = createHash('sha256').update(JSON.stringify(Object.entries(input).sort(([a], [b]) => a.localeCompare(b)))).digest('hex');
  const studentRef = db.doc(`students/${uid}`);
  const pendingRef = db.doc(`board_pending/${uid}`);
  return db.runTransaction(async (tx) => {
    const [receipt, current, config, environmentConfig, shopConfig, boardConfig, energyConfig, pendingSnapshot] = await tx.getAll(
      receiptRef, studentRef, db.doc(CONSTRUCTION_PATH), db.doc(ENVIRONMENT_PATH), db.doc(SHOP_PATH), db.doc(BOARD_PATH), db.doc(ENERGY_PATH),
      ...(kind === 'board-answer' ? [pendingRef] : []),
    );
    const student = current.data() as StudentProfile | undefined;
    if (!student) throw new RequestError(404, 'Không tìm thấy thành phố.');
    const now = Date.now();
    const construction = readConstruction(config.data());
    const environment = readEnvironment(environmentConfig.data());
    const shop = readShop(shopConfig.data());
    const board = readBoard(boardConfig.data());
    const energySettings = readEnergySettings(energyConfig.data());
    const cityConfig = { construction, environment, shop, energySettings, boardTiles: board.tiles, serverNow: now };
    const progressed = settleConstruction(settleEnvironment(student, environment, now), now);
    const settled = settleEnergy(settleDailyHearts(progressed, now), now, energySettings);
    const versionAt = Math.max(now, (student.updatedAt ?? 0) + 1);
    const snapshot = settled === student ? student : { ...settled, updatedAt: versionAt };
    if (kind === 'progress') {
      if (settled !== student) tx.update(studentRef, { ...snapshot });
      return { student: snapshot, ...cityConfig, queued: false, roll: null, boardAnswer: null };
    }
    if (receipt.exists) {
      if (receipt.get('kind') !== kind || (receipt.get('fingerprint') && receipt.get('fingerprint') !== fingerprint)) {
        throw new RequestError(409, 'Mã thao tác đã được sử dụng.');
      }
      if (settled !== student) tx.update(studentRef, { ...snapshot });
      return { student: snapshot, ...cityConfig, queued: receipt.get('queued') === true,
        roll: (receipt.get('roll') as BoardRoll | undefined) ?? null,
        boardAnswer: (receipt.get('boardAnswer') as { correct: boolean; answer: string } | undefined) ?? null };
    }
    let targetId: string | undefined;
    if (kind === 'heart') {
      targetId = documentId(input.targetId);
      if (targetId === uid || !(await tx.get(db.doc(`students/${targetId}`))).exists) {
        throw new RequestError(404, 'Không tìm thấy thành phố bạn học.');
      }
    }
    let patch: Partial<StudentProfile>;
    let roll: BoardRoll | null = null;
    let queued = false;
    let historyLabel: string = kind;
    let freshChallenge: ChallengeSetting | null = null;
    let boardAnswer: { correct: boolean; answer: string } | null = null;
    try {
      switch (kind) {
        case 'build':
        case 'upgrade': {
          const plotId = documentId(input.plotId);
          const building = settled.buildings.find((item) => item.plotId === plotId);
          const currency = input.currency ?? (input.useDiamonds === true ? 'diamonds' : 'coins');
          if (currency !== 'coins' && currency !== 'diamonds') {
            throw new RequestError(400, 'Loại thanh toán không hợp lệ.');
          }
          const result = orderConstruction(settled, construction, {
            id: receiptId, plotId,
            buildingType: kind === 'build' ? documentId(input.buildingType) : building?.buildingType ?? '',
            expectedLevel: kind === 'build' ? 0 : Number(input.expectedLevel),
            currency,
          }, now);
          patch = result.student;
          queued = result.queued;
          historyLabel = queued ? 'Đặt thi công bằng xu' : 'Hoàn thành bằng kim cương';
          break;
        }
        case 'accelerate':
          patch = accelerateConstruction(settled, construction, documentId(input.jobId), now);
          historyLabel = 'Hoàn thành sớm';
          break;
        case 'buy':
        case 'use-item': {
          const item = shop.find(({ id }) => id === input.itemId);
          if (!item) throw new RequestError(404, 'Không tìm thấy vật phẩm.');
          if (kind === 'buy') {
            if (input.currency !== 'coins' && input.currency !== 'diamonds') throw new RequestError(400, 'Loại thanh toán không hợp lệ.');
            patch = buyShopItem(settled, item, input.currency);
            historyLabel = `Mua ${item.name}`;
          } else {
            const zoneId = documentId(input.zoneId);
            if (item.kind === 'cleanup' && !isDefaultLesson(zoneId)) {
              readCatalogLesson(zoneId, (await tx.get(db.doc(`lessons/${zoneId}`))).data());
            }
            patch = useShopItem(settled, item, zoneId, shop, now, true);
            historyLabel = `Sử dụng ${item.name}`;
          }
          break;
        }
        case 'heart':
          patch = heartPatch(settled, targetId!, now);
          historyLabel = 'Thả tim';
          break;
        case 'roll': {
          if ((settled.boardVersion ?? 0) !== input.expectedBoardVersion) throw new RequestError(409, 'Bàn chơi đã thay đổi. Hãy tải lại thành phố.');
          const next = rollBoard(settled, board, environment, receiptId, (size) => randomInt(size), now, energySettings);
          patch = next.student;
          roll = next.result;
          freshChallenge = next.challenge;
          historyLabel = roll.message;
          break;
        }
        case 'board-answer': {
          const id = documentId(input.challengeId);
          if (settled.boardChallenge?.id !== id) throw new RequestError(409, 'Thử thách này đã kết thúc.');
          const pending = pendingSnapshot?.data() as { challenge?: ChallengeSetting; completed?: boolean } | undefined;
          if (pending?.challenge?.id !== id || pending.completed) throw new RequestError(409, 'Không tìm thấy thử thách đang làm.');
          const result = answerBoard(settled, pending.challenge, input.choice, environment, now, energySettings);
          patch = result.student;
          boardAnswer = { correct: result.correct, answer: result.answer };
          const activity = pending.challenge.kind === 'chance' ? 'Thẻ Cơ hội' : 'Thử thách môi trường';
          historyLabel = `${activity} · ${result.correct ? 'Trả lời đúng' : input.choice === null ? 'Bỏ qua' : 'Trả lời sai'}`;
          break;
        }
      }
    } catch (error) {
      if (error instanceof RequestError) throw error;
      throw new RequestError(409, error instanceof Error ? error.message : 'Không thể cập nhật thành phố.');
    }
    const updated = { ...settled, ...patch, updatedAt: versionAt };
    tx.update(studentRef, updated);
    tx.create(receiptRef, { kind, fingerprint, roll, queued, boardAnswer, createdAt: now });
    if (freshChallenge) tx.set(pendingRef, { challenge: freshChallenge, createdAt: now, completed: false });
    if (boardAnswer) tx.update(pendingRef, { completed: true, completedAt: now });
    const history: CityHistoryEntry = {
      id: receiptId, kind, label: historyLabel, createdAt: now, ...walletChanges(settled, updated),
    };
    tx.create(studentRef.collection('city_history').doc(receiptId), history);
    return { student: updated, ...cityConfig, roll, queued, boardAnswer };
  });
}

export async function cityHistory(db: Firestore, uid: string) {
  const docs = await db.collection(`students/${uid}/city_history`).orderBy('createdAt', 'desc').limit(50).get();
  return docs.docs.map((doc) => doc.data() as CityHistoryEntry);
}
