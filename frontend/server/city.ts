import { createHash, randomInt } from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import { CHANCE_CARDS } from '../src/constants/gameConfig';
import { buildPatch, heartPatch, rollPatch, upgradePatch, type BoardRoll } from '../src/services/cityActions';
import type { StudentProfile } from '../src/types/game';
import { documentId, RequestError } from './quizRules';

export async function cityAction(db: Firestore, uid: string, input: Record<string, unknown>) {
  const { kind } = input;
  if (kind !== 'build' && kind !== 'upgrade' && kind !== 'heart' && kind !== 'roll') {
    throw new RequestError(400, 'Thao tác không hợp lệ.');
  }
  const requestId = documentId(input.requestId);
  const receiptId = createHash('sha256').update(JSON.stringify([uid, requestId])).digest('hex');
  const receiptRef = db.doc(`city_action_receipts/${receiptId}`);
  const studentRef = db.doc(`students/${uid}`);
  return db.runTransaction(async (tx) => {
    const [receipt, current] = await tx.getAll(receiptRef, studentRef);
    const student = current.data() as StudentProfile | undefined;
    if (!student) throw new RequestError(404, 'Không tìm thấy thành phố.');
    if (receipt.exists) {
      if (receipt.get('kind') !== kind) throw new RequestError(409, 'Mã thao tác đã được sử dụng.');
      return { student, roll: (receipt.get('roll') as BoardRoll | undefined) ?? null };
    }
    let targetId: string | undefined;
    if (kind === 'heart') {
      targetId = documentId(input.targetId);
      if (targetId === uid || !(await tx.get(db.doc(`students/${targetId}`))).exists) {
        throw new RequestError(404, 'Không tìm thấy thành phố bạn học.');
      }
    }
    const now = Date.now();
    let patch: Partial<StudentProfile>;
    let roll: BoardRoll | null = null;
    try {
      switch (kind) {
        case 'build':
          patch = buildPatch(student, documentId(input.plotId), documentId(input.buildingType), now);
          break;
        case 'upgrade': {
          const plotId = documentId(input.plotId);
          if (student.buildings.find((building) => building.plotId === plotId)?.level !== input.expectedLevel) {
            throw new RequestError(409, 'Cấp công trình đã thay đổi. Hãy thử lại.');
          }
          patch = upgradePatch(student, plotId, input.useDiamonds === true);
          break;
        }
        case 'heart':
          patch = heartPatch(student, targetId!);
          break;
        case 'roll': {
          const next = rollPatch(student, randomInt(1, 7), randomInt(CHANCE_CARDS.length));
          patch = next.patch;
          roll = next.result;
          break;
        }
      }
    } catch (error) {
      if (error instanceof RequestError) throw error;
      throw new RequestError(409, error instanceof Error ? error.message : 'Không thể cập nhật thành phố.');
    }
    tx.update(studentRef, { ...patch, updatedAt: now });
    tx.create(receiptRef, { kind, roll, createdAt: now });
    return { student: { ...student, ...patch, updatedAt: now }, roll };
  });
}
