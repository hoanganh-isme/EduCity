import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

export class FirebaseAdminConfigurationError extends Error {}

export function firebaseAdmin() {
  const emulator = process.env.FIRESTORE_EMULATOR_HOST;
  const projectId = (process.env.FIREBASE_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || process.env.GCLOUD_PROJECT)?.trim();
  const credentials = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!projectId) throw new FirebaseAdminConfigurationError('Máy chủ chưa cấu hình FIREBASE_PROJECT_ID.');
  if (process.env.VERCEL_ENV === 'preview' &&
    projectId !== process.env.VITE_EDUCITY_PREVIEW_FIREBASE_PROJECT_ID) {
    throw new FirebaseAdminConfigurationError('Vercel Preview cần một Firebase project thử nghiệm riêng.');
  }
  if (process.env.VITE_FIREBASE_PROJECT_ID && projectId !== process.env.VITE_FIREBASE_PROJECT_ID.trim()) {
    throw new FirebaseAdminConfigurationError('Project ID của frontend và Firebase Admin phải trùng nhau.');
  }
  if (Boolean(emulator) !== Boolean(process.env.FIREBASE_AUTH_EMULATOR_HOST) || (emulator && !projectId.startsWith('demo-'))) {
    throw new FirebaseAdminConfigurationError('Hãy dùng cùng project demo cho cả Auth và Firestore Emulator.');
  }
  let app = getApps()[0];
  if (!app) {
    try {
      app = initializeApp(emulator
        ? { projectId }
        : { projectId, credential: credentials ? cert(JSON.parse(credentials)) : applicationDefault() });
    } catch {
      throw new FirebaseAdminConfigurationError('Hãy kiểm tra thông tin xác thực Firebase Admin phía máy chủ.');
    }
  } else if (app.options.projectId !== projectId) {
    throw new FirebaseAdminConfigurationError('Hãy khởi động lại máy chủ sau khi đổi Firebase project.');
  }
  return { auth: getAuth(app), db: getFirestore(app) };
}
