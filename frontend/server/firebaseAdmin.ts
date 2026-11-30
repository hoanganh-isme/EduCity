import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

export function firebaseAdmin() {
  const emulator = process.env.FIRESTORE_EMULATOR_HOST;
  const projectId = process.env.FIREBASE_PROJECT_ID ?? process.env.GCLOUD_PROJECT;
  const credentials = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (process.env.VERCEL_ENV === 'preview' &&
    (!projectId || projectId !== process.env.VITE_EDUCITY_PREVIEW_FIREBASE_PROJECT_ID)) {
    throw new Error('Preview requires a dedicated Firebase project ID.');
  }
  if (emulator && (!process.env.FIREBASE_AUTH_EMULATOR_HOST || !projectId?.startsWith('demo-'))) {
    throw new Error('Emulator requires Auth Emulator and a demo Firebase project ID.');
  }
  if (!emulator && process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    throw new Error('Auth Emulator cannot run against live Firestore.');
  }
  let app = getApps()[0];
  if (!app) {
    try {
      app = initializeApp(emulator
        ? { projectId }
        : { projectId, credential: credentials ? cert(JSON.parse(credentials)) : applicationDefault() });
    } catch {
      throw new Error('Invalid Firebase Admin configuration.');
    }
  }
  return { auth: getAuth(app), db: getFirestore(app) };
}
