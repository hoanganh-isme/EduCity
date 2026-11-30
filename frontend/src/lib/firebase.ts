import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import { Auth, browserLocalPersistence, connectAuthEmulator, getAuth, setPersistence } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore, Firestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

/** Kiểm tra đã cấu hình đủ biến môi trường Firebase hay chưa */
export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId &&
  (__EDUCITY_VERCEL_ENV__ !== 'preview' ||
    firebaseConfig.projectId === import.meta.env.VITE_EDUCITY_PREVIEW_FIREBASE_PROJECT_ID)
);

let app: FirebaseApp | null = null;
let db: Firestore | null = null;
let auth: Auth | null = null;

if (isFirebaseConfigured) {
  app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  db = getFirestore(app);
  auth = getAuth(app);
  if (import.meta.env.DEV && import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true') {
    if (!firebaseConfig.projectId?.startsWith('demo-')) throw new Error('Dùng project demo-* khi kết nối Firebase Emulator.');
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
  setPersistence(auth, browserLocalPersistence).catch((err) => {
    console.warn('Không thể thiết lập browserLocalPersistence:', err);
  });
}

export { app, db, auth };
