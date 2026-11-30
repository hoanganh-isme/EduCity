import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

dotenv.config();

/**
 * Khởi tạo Firebase Admin SDK dùng cho script seed dữ liệu hoặc Admin API.
 * Ghi chú: Nếu tương lai chuyển sang MSSQL, có thể thêm `mssql` pool tại `src/config/mssql.ts`
 * mà không ảnh hưởng tới cấu trúc `frontend/`.
 */
export function getAdminFirestore() {
  const keyPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH || './serviceAccountKey.json';
  const resolved = path.resolve(process.cwd(), keyPath);

  if (!fs.existsSync(resolved)) {
    throw new Error(
      `Không tìm thấy file Service Account tại "${resolved}". Hãy tải từ Firebase Console và đặt tên serviceAccountKey.json.`
    );
  }

  const serviceAccount = JSON.parse(fs.readFileSync(resolved, 'utf8'));

  if (getApps().length === 0) {
    initializeApp({
      credential: cert(serviceAccount),
    });
  }

  return getFirestore();
}
