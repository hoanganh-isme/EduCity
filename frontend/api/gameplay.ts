import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { cityAction, cityHistory } from '../server/city.js';
import { BOARD_PATH, readBoard, saveBoard } from '../server/boardSettings.js';
import { HINT_PATH, readHintPolicy, saveHintPolicy } from '../server/hintSettings.js';
import { questionAnalytics } from '../server/questionAnalytics.js';
import { leaderboard, visitCity } from '../server/leaderboard.js';
import { CONSTRUCTION_PATH, ENERGY_PATH, ENVIRONMENT_PATH, SHOP_PATH, readConstruction, readEnergySettings, readEnvironment, readShop,
  saveConstruction, saveEnergySettings, saveEnvironment, saveShopItem } from '../server/citySettings.js';
import { firebaseAdmin, FirebaseAdminConfigurationError } from '../server/firebaseAdmin.js';
import { documentId, RequestError } from '../server/quizRules.js';
import { accessQuiz, finalizeExpiredQuizzes, listQuizExams, previewQuizQuestions, quizSettings, saveQuizSetting, startQuiz, type Actor } from '../server/timedQuiz.js';
import { loadLessonCatalog, saveCatalogLesson } from '../server/lessonCatalog.js';
import type { StudentQuizHistory, StudentQuizHistoryDetail } from '../src/types/lessonCatalog.js';

async function bodyFrom(req: IncomingMessage & { body?: unknown }): Promise<Record<string, unknown>> {
  if (Number(req.headers['content-length']) > 8192) throw new RequestError(413, 'Yêu cầu quá lớn.');
  let raw = req.body;
  if (raw === undefined) {
    let size = 0;
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      const buffer = Buffer.from(chunk);
      size += buffer.length;
      if (size > 8192) throw new RequestError(413, 'Yêu cầu quá lớn.');
      chunks.push(buffer);
    }
    raw = Buffer.concat(chunks).toString('utf8');
  }
  if (typeof raw === 'string') {
    if (Buffer.byteLength(raw) > 8192) throw new RequestError(413, 'Yêu cầu quá lớn.');
    try { raw = JSON.parse(raw); } catch { throw new RequestError(400, 'Dữ liệu yêu cầu không hợp lệ.'); }
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new RequestError(400, 'Dữ liệu yêu cầu không hợp lệ.');
  return raw as Record<string, unknown>;
}

function send(res: ServerResponse, status: number, value: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(value));
}

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  try {
    if (req.method === 'GET') {
      const secret = process.env.CRON_SECRET;
      const provided = Buffer.from(req.headers.authorization ?? '');
      const expected = Buffer.from(`Bearer ${secret ?? ''}`);
      if (!secret || provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
        throw new RequestError(401, 'Không có quyền chạy tác vụ.');
      }
      send(res, 200, await finalizeExpiredQuizzes(firebaseAdmin().db));
      return;
    }
    if (req.method !== 'POST') throw new RequestError(405, 'Phương thức không được hỗ trợ.');
    const token = req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) throw new RequestError(401, 'Hãy đăng nhập để tiếp tục.');
    const { auth, db } = firebaseAdmin();
    const decoded = await auth.verifyIdToken(token).catch((error: unknown) => {
      if (error instanceof Error && 'code' in error && error.code === 'auth/invalid-credential') throw error;
      throw new RequestError(401, 'Phiên đăng nhập không hợp lệ. Hãy đăng nhập lại.');
    });
    const user = (await db.doc(`users/${decoded.uid}`).get()).data();
    if (!user || !['student', 'teacher', 'admin'].includes(user.role)) {
      throw new RequestError(403, 'Tài khoản chưa được cấp quyền.');
    }
    const actor: Actor = {
      uid: decoded.uid, role: user.role,
      managedLessonIds: Array.isArray(user.managedLessonIds) ? user.managedLessonIds : [],
    };
    const input = await bodyFrom(req);
    if (input.action === 'lesson-catalog') return send(res, 200, await loadLessonCatalog(db, actor));
    if (input.action === 'save-lesson') return send(res, 200, await saveCatalogLesson(db, actor, input));
    if (input.action === 'leaderboard') return send(res, 200, await leaderboard(db, actor.uid, actor.role === 'student'));
    if (input.action === 'visit-city') return send(res, 200, await visitCity(db, input.targetId));
    if (input.action === 'question-report') {
      if (actor.role === 'student') throw new RequestError(403, 'Báo cáo chỉ dành cho giáo viên.');
      return send(res, 200, await questionAnalytics(db, input));
    }
    if (input.action === 'quiz-preview-questions') {
      if (actor.role === 'student') throw new RequestError(403, 'Bản làm thử dành cho giáo viên.');
      return send(res, 200, await previewQuizQuestions(db, input.lessonId));
    }
    if (input.action === 'hint-settings' || input.action === 'save-hints') {
      if (actor.role !== 'admin') throw new RequestError(403, 'Chỉ quản trị viên được quản lý gợi ý.');
      return send(res, 200, input.action === 'save-hints' ? await saveHintPolicy(db, input)
        : readHintPolicy((await db.doc(HINT_PATH).get()).data()));
    }
    if (input.action === 'board-preview' || input.action === 'save-board') {
      if (actor.role === 'student' || (input.action === 'save-board' && actor.role !== 'admin')) {
        throw new RequestError(403, 'Tài khoản chưa có quyền quản lý Board Game.');
      }
      return send(res, 200, input.action === 'save-board' ? await saveBoard(db, input) : readBoard((await db.doc(BOARD_PATH).get()).data()));
    }
    if (input.action === 'construction-settings') return send(res, 200, readConstruction((await db.doc(CONSTRUCTION_PATH).get()).data()));
    if (input.action === 'energy-settings' || input.action === 'save-energy-settings') {
      if (actor.role === 'student') throw new RequestError(403, 'Cấu hình năng lượng dành cho giáo viên và quản trị viên.');
      return send(res, 200, input.action === 'save-energy-settings' ? await saveEnergySettings(db, input)
        : readEnergySettings((await db.doc(ENERGY_PATH).get()).data()));
    }
    if (input.action === 'environment-settings' || input.action === 'save-environment' ||
      input.action === 'save-shop-item' || input.action === 'save-construction') {
      if (actor.role !== 'admin') throw new RequestError(403, 'Chỉ quản trị viên được quản lý cấu hình thành phố.');
      if (input.action === 'save-construction') return send(res, 200, await saveConstruction(db, input));
      if (input.action === 'save-environment') return send(res, 200, await saveEnvironment(db, input));
      if (input.action === 'save-shop-item') return send(res, 200, await saveShopItem(db, input));
      const [env, shop] = await db.getAll(db.doc(ENVIRONMENT_PATH), db.doc(SHOP_PATH));
      return send(res, 200, { environment: readEnvironment(env.data()), shop: readShop(shop.data()) });
    }
    if (input.action === 'settings') return send(res, 200, await quizSettings(db, actor));
    if (input.action === 'save-setting') return send(res, 200, await saveQuizSetting(db, actor, input));
    if (actor.role !== 'student') throw new RequestError(403, 'Thao tác chỉ dành cho học sinh.');
    switch (input.action) {
      case 'quiz-history': {
        const query = db.collection('quiz_attempts').where('studentId', '==', actor.uid)
          .select('zoneTitle', 'completedAt', 'correctCount', 'totalQuestions', 'coinsEarned', 'questionSource');
        const limit = 30;
        const docs = await query.orderBy('completedAt', 'desc').limit(limit).get()
          .then((snapshot) => snapshot.docs)
          .catch(async (error: unknown) => {
            if (!(error instanceof Error) || !('code' in error) || error.code !== 9 || !/\bindex\b/i.test(error.message)) throw error;
            // The single-field query still scopes reads to the signed-in student when the composite index is unavailable.
            const { docs } = await query.get();
            return docs.filter((doc) => Number.isFinite(doc.get('completedAt')))
              .sort((a, b) => b.get('completedAt') - a.get('completedAt') || Number(b.id > a.id) - Number(b.id < a.id))
              .slice(0, limit);
          });
        return send(res, 200, docs.map((doc) => ({ ...doc.data(), id: doc.id }) as StudentQuizHistory));
      }
      case 'quiz-history-detail': {
        const record = (await db.doc(`quiz_attempts/${documentId(input.attemptId)}`).get()).data();
        if (record?.studentId !== actor.uid) throw new RequestError(404, 'Không tìm thấy lượt làm.');
        return send(res, 200, { zoneTitle: record.zoneTitle ?? 'Bài học MATHZONE', answers: record.answers ?? [] } satisfies StudentQuizHistoryDetail);
      }
      case 'exams': return send(res, 200, await listQuizExams(db, input.lessonId));
      case 'start': return send(res, 200, await startQuiz(db, actor.uid, input));
      case 'resume':
      case 'answer':
      case 'advance':
      case 'defer':
      case 'hint':
      case 'submit':
      case 'timeout': return send(res, 200, await accessQuiz(db, actor.uid, input.action, input));
      case 'city': return send(res, 200, await cityAction(db, actor.uid, input));
      case 'city-history': return send(res, 200, await cityHistory(db, actor.uid));
      default: throw new RequestError(400, 'Thao tác không hợp lệ.');
    }
  } catch (error) {
    if (error instanceof FirebaseAdminConfigurationError) {
      return send(res, 503, { error: error.message });
    }
    if (!(error instanceof RequestError)) console.error('Gameplay request failed', error);
    if (error instanceof Error && (/could not load the default credentials/i.test(error.message) ||
      ('code' in error && (error.code === 'auth/invalid-credential' || error.code === 16)))) {
      return send(res, 503, { error: 'Máy chủ chưa có thông tin xác thực Firebase Admin hợp lệ.' });
    }
    send(res, error instanceof RequestError ? error.status : 500, {
      error: error instanceof RequestError ? error.message : 'Máy chủ tạm thời không xử lý được yêu cầu.',
    });
  }
}
