import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { doc, getDoc, runTransaction, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '../lib/firebase';
import { UserProfile, UserRole } from '../types/game';
import { buildDefaultStudent, clearCachedLocalStudent } from './studentService';

const USERS_COLLECTION = 'users';
const USERNAMES_COLLECTION = 'usernames';
const STUDENTS_COLLECTION = 'students';
const INTERNAL_EMAIL_DOMAIN = 'login.educity.app';
const ADMIN_USERNAME = 'admin';
const ADMIN_FIREBASE_PASSWORD = 'admin@educity';

/** Chuẩn hóa username về chữ thường, loại bỏ khoảng trắng đầu và cuối */
export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

/** Chuyển đổi username thành email nội bộ cho Firebase Authentication */
export function usernameToInternalEmail(username: string): string {
  return `${normalizeUsername(username)}@${INTERNAL_EMAIL_DOMAIN}`;
}

/** Kiểm tra tính hợp lệ của username */
export function validateUsername(rawUsername: string): string | null {
  const normalized = normalizeUsername(rawUsername);
  if (!normalized) {
    return 'Vui lòng nhập tên tài khoản (Username).';
  }
  if (normalized.length < 3 || normalized.length > 32) {
    return 'Tên tài khoản phải có từ 3 đến 32 ký tự.';
  }
  if (!/^[a-z0-9._-]+$/.test(normalized)) {
    return 'Tên tài khoản chỉ được gồm chữ cái không dấu, số, dấu chấm (.), gạch dưới (_) và gạch ngang (-).';
  }
  if (normalized.startsWith('.') || normalized.endsWith('.') || normalized.includes('..')) {
    return 'Tên tài khoản không được bắt đầu/kết thúc bằng dấu chấm hoặc chứa hai dấu chấm liên tiếp.';
  }
  return null;
}

/** Kiểm tra tính hợp lệ của số điện thoại */
export function validatePhone(rawPhone: string): string | null {
  const cleaned = rawPhone.replace(/[\s.-]/g, '');
  if (!cleaned) {
    return 'Vui lòng nhập số điện thoại.';
  }
  if (!/^(0|\+84)[0-9]{8,10}$/.test(cleaned) && !/^[0-9]{9,11}$/.test(cleaned)) {
    return 'Số điện thoại chưa đúng định dạng (gồm 9–11 chữ số).';
  }
  return null;
}

function mapFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  if (code === 'permission-denied' || code === 'firestore/permission-denied') {
    return 'Chưa có quyền truy cập Firestore (Missing or insufficient permissions). Vui lòng cập nhật và Publish nội dung file backend/firestore.rules lên Firebase Console -> Firestore Database -> Rules.';
  }

  switch (code) {
    case 'auth/email-already-in-use':
      return 'Tên tài khoản này đã được sử dụng. Vui lòng chọn tên khác.';
    case 'auth/configuration-not-found':
      return 'Firebase Authentication chưa được bật trên Firebase Console. Vui lòng vào Authentication -> Get started và bật Email/Password.';
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'Tên tài khoản hoặc mật khẩu không chính xác.';
    case 'auth/weak-password':
      return 'Mật khẩu quá yếu. Vui lòng nhập ít nhất 6 ký tự.';
    case 'auth/too-many-requests':
      return 'Bạn đã thử quá nhiều lần. Vui lòng đợi một lát rồi thử lại.';
    case 'auth/network-request-failed':
      return 'Lỗi kết nối mạng. Vui lòng kiểm tra Internet và thử lại.';
    default:
      if (error instanceof Error && error.message) {
        if (error.message.includes('Missing or insufficient permissions')) {
          return 'Chưa có quyền truy cập Firestore. Vui lòng cập nhật và Publish nội dung file backend/firestore.rules lên Firebase Console -> Firestore Database -> Rules.';
        }
        return error.message;
      }
      return 'Đã xảy ra lỗi xác thực. Vui lòng thử lại.';
  }
}

function requireFirebaseAuth() {
  if (!isFirebaseConfigured || !auth || !db) {
    throw new Error(
      'Firebase chưa được cấu hình. Vui lòng kiểm tra file .env.local trước khi đăng nhập/đăng ký.'
    );
  }
  return { auth, db };
}

function normalizeRole(role: unknown): UserRole {
  if (role === 'teacher' || role === 'admin') return role;
  return 'student';
}

async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const { db: firestore } = requireFirebaseAuth();
  const snap = await getDoc(doc(firestore, USERS_COLLECTION, uid));
  if (!snap.exists()) return null;

  const data = snap.data() as Partial<UserProfile>;
  return {
    uid,
    username: data.username ?? '',
    displayName: data.displayName ?? 'Người dùng EduCity',
    phone: data.phone ?? '',
    role: normalizeRole(data.role),
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

/**
 * Đăng ký tài khoản mới bằng Username + Password + Phone + Display Name.
 * Đảm bảo username duy nhất bằng Firestore transaction và rollback Auth nếu lưu Firestore thất bại.
 */
export async function register(
  username: string,
  password: string,
  phone: string,
  displayName: string
): Promise<UserProfile> {
  const { auth: firebaseAuth, db: firestore } = requireFirebaseAuth();

  const normalizedUsername = normalizeUsername(username);
  const usernameErr = validateUsername(normalizedUsername);
  if (usernameErr) throw new Error(usernameErr);

  if (normalizedUsername === ADMIN_USERNAME) {
    throw new Error('Tên tài khoản "admin" được dành riêng cho Quản trị viên/Giáo viên.');
  }

  if (password.length < 6) {
    throw new Error('Mật khẩu phải có ít nhất 6 ký tự.');
  }

  const phoneErr = validatePhone(phone);
  if (phoneErr) throw new Error(phoneErr);

  const trimmedDisplayName = displayName.trim();
  if (!trimmedDisplayName || trimmedDisplayName.length < 2) {
    throw new Error('Tên người dùng phải có ít nhất 2 ký tự.');
  }

  const trimmedPhone = phone.trim();
  const usernameRef = doc(firestore, USERNAMES_COLLECTION, normalizedUsername);

  // Kiểm tra nhanh trước khi tạo tài khoản Firebase Auth
  const existingUsernameSnap = await getDoc(usernameRef);
  if (existingUsernameSnap.exists()) {
    throw new Error('Tên tài khoản này đã được sử dụng. Vui lòng chọn tên khác.');
  }

  const internalEmail = usernameToInternalEmail(normalizedUsername);
  let createdAuthUser: User | null = null;

  try {
    const credential = await createUserWithEmailAndPassword(firebaseAuth, internalEmail, password);
    createdAuthUser = credential.user;

    await updateProfile(createdAuthUser, { displayName: trimmedDisplayName }).catch(() => {
      // Không chặn đăng ký nếu cập nhật displayName trên Auth lỗi nhẹ
    });

    const uid = createdAuthUser.uid;
    const userRef = doc(firestore, USERS_COLLECTION, uid);
    const studentRef = doc(firestore, STUDENTS_COLLECTION, uid);
    const defaultStudent = buildDefaultStudent(uid, trimmedDisplayName, '5A1');

    await runTransaction(firestore, async (transaction) => {
      const usernameDoc = await transaction.get(usernameRef);
      if (usernameDoc.exists()) {
        throw new Error('Tên tài khoản này đã được sử dụng. Vui lòng chọn tên khác.');
      }

      transaction.set(usernameRef, {
        uid,
        createdAt: serverTimestamp(),
      });

      transaction.set(userRef, {
        username: normalizedUsername,
        displayName: trimmedDisplayName,
        phone: trimmedPhone,
        role: 'student',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      transaction.set(studentRef, defaultStudent);
    });

    return {
      uid,
      username: normalizedUsername,
      displayName: trimmedDisplayName,
      phone: trimmedPhone,
      role: 'student',
    };
  } catch (error) {
    if (createdAuthUser) {
      await deleteUser(createdAuthUser).catch((rollbackErr) => {
        console.error('Không thể rollback tài khoản Authentication sau khi lỗi Firestore:', rollbackErr);
      });
    }
    throw new Error(mapFirebaseAuthError(error));
  }
}

/** Đăng nhập bằng Username và Password */
export async function login(username: string, password: string): Promise<UserProfile> {
  const { auth: firebaseAuth, db: firestore } = requireFirebaseAuth();

  const normalizedUsername = normalizeUsername(username);
  const usernameErr = validateUsername(normalizedUsername);
  if (usernameErr) throw new Error(usernameErr);

  if (normalizedUsername === ADMIN_USERNAME) {
    throw new Error('Tên tài khoản "admin" được dành riêng cho Quản trị viên/Giáo viên.');
  }

  if (!password) {
    throw new Error('Vui lòng nhập mật khẩu.');
  }

  const internalEmail = usernameToInternalEmail(normalizedUsername);

  try {
    const credential = await signInWithEmailAndPassword(firebaseAuth, internalEmail, password);
    const uid = credential.user.uid;
    let profile = await fetchUserProfile(uid);

    if (!profile) {
      const fallbackDisplayName = credential.user.displayName?.trim() || normalizedUsername;
      await setDoc(doc(firestore, USERS_COLLECTION, uid), {
        username: normalizedUsername,
        displayName: fallbackDisplayName,
        phone: '',
        role: 'student',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      profile = {
        uid,
        username: normalizedUsername,
        displayName: fallbackDisplayName,
        phone: '',
        role: 'student',
      };
    }

    return profile;
  } catch (error) {
    throw new Error(mapFirebaseAuthError(error));
  }
}

/**
 * Đăng nhập dành cho Giáo viên / Quản trị viên.
 * Hỗ trợ tài khoản mặc định `admin` / `admin` (tự khởi tạo trên Firebase Auth & Firestore ở lần đầu).
 */
export async function loginTeacher(username: string, password: string): Promise<UserProfile> {
  const { auth: firebaseAuth, db: firestore } = requireFirebaseAuth();

  const normalizedUsername = normalizeUsername(username);
  const usernameErr = validateUsername(normalizedUsername);
  if (usernameErr) throw new Error(usernameErr);

  if (!password) {
    throw new Error('Vui lòng nhập mật khẩu.');
  }

  const isDefaultAdminLogin =
    normalizedUsername === ADMIN_USERNAME && password === 'admin';
  const internalEmail = usernameToInternalEmail(normalizedUsername);
  const authPassword = isDefaultAdminLogin ? ADMIN_FIREBASE_PASSWORD : password;

  try {
    let credential;
    try {
      credential = await signInWithEmailAndPassword(firebaseAuth, internalEmail, authPassword);
    } catch (signInErr) {
      const code =
        typeof signInErr === 'object' && signInErr !== null && 'code' in signInErr
          ? String((signInErr as { code?: unknown }).code)
          : '';

      if (
        isDefaultAdminLogin &&
        (code === 'auth/user-not-found' || code === 'auth/invalid-credential')
      ) {
        credential = await createUserWithEmailAndPassword(
          firebaseAuth,
          internalEmail,
          ADMIN_FIREBASE_PASSWORD
        );
        await updateProfile(credential.user, { displayName: 'Quản trị viên' }).catch(() => {});
      } else {
        throw signInErr;
      }
    }

    const uid = credential.user.uid;
    let profile = await fetchUserProfile(uid);

    if (!profile && isDefaultAdminLogin) {
      const usernameRef = doc(firestore, USERNAMES_COLLECTION, ADMIN_USERNAME);
      const userRef = doc(firestore, USERS_COLLECTION, uid);

      await runTransaction(firestore, async (transaction) => {
        const usernameDoc = await transaction.get(usernameRef);
        if (!usernameDoc.exists()) {
          transaction.set(usernameRef, {
            uid,
            createdAt: serverTimestamp(),
          });
        }

        transaction.set(userRef, {
          username: ADMIN_USERNAME,
          displayName: 'Quản trị viên',
          phone: '',
          role: 'admin',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      profile = {
        uid,
        username: ADMIN_USERNAME,
        displayName: 'Quản trị viên',
        phone: '',
        role: 'admin',
      };
    }

    if (!profile || (profile.role !== 'teacher' && profile.role !== 'admin')) {
      await signOut(firebaseAuth);
      throw new Error(
        'Tài khoản này không có quyền Giáo viên/Quản trị viên. Vui lòng đăng nhập ở trang Học sinh.'
      );
    }

    return profile;
  } catch (error) {
    throw new Error(mapFirebaseAuthError(error));
  }
}

/** Đăng xuất Firebase Authentication và dọn cache cục bộ */
export async function logout(): Promise<void> {
  clearCachedLocalStudent();
  if (!isFirebaseConfigured || !auth) return;
  await signOut(auth);
}

/** Lấy hồ sơ người dùng hiện tại đang đăng nhập */
export async function getCurrentUser(): Promise<UserProfile | null> {
  if (!isFirebaseConfigured || !auth) return null;
  const current = auth.currentUser;
  if (!current) return null;
  return fetchUserProfile(current.uid);
}

/** Lắng nghe thay đổi trạng thái đăng nhập từ Firebase Authentication */
export function subscribeAuthState(
  callback: (firebaseUser: User | null, profile: UserProfile | null) => void
): () => void {
  if (!isFirebaseConfigured || !auth) {
    callback(null, null);
    return () => {};
  }

  return onAuthStateChanged(auth, async (firebaseUser) => {
    if (!firebaseUser) {
      callback(null, null);
      return;
    }

    try {
      const profile = await fetchUserProfile(firebaseUser.uid);
      if (profile) {
        callback(firebaseUser, profile);
        return;
      }

      const fallbackUsername = firebaseUser.email?.split('@')[0] || 'user';
      callback(firebaseUser, {
        uid: firebaseUser.uid,
        username: fallbackUsername,
        displayName: firebaseUser.displayName?.trim() || fallbackUsername,
        phone: '',
        role: 'student',
      });
    } catch (err) {
      console.error('Lỗi tải hồ sơ người dùng:', err);
      callback(firebaseUser, null);
    }
  });
}
