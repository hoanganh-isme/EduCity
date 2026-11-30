import { collection, doc, getDoc, getDocs, limit, orderBy, query, runTransaction, setDoc, updateDoc } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../lib/firebase';
import { GAME_RULES } from '../constants/gameConfig';
import { StudentProfile } from '../types/game';

const STUDENTS_COLLECTION = 'students';
const LOCAL_STUDENT_KEY = 'educity_demo_student_v1';
const LOCAL_DEMO_POOL_KEY = 'educity_demo_leaderboard_v1';

/** Tạo hồ sơ học sinh mặc định */
export function buildDefaultStudent(id: string, name: string, className: string): StudentProfile {
  const now = Date.now();
  return {
    id,
    name: name.trim(),
    className: className.trim(),
    coins: GAME_RULES.INITIAL_COINS,
    diamonds: GAME_RULES.INITIAL_DIAMONDS,
    greenIndex: GAME_RULES.INITIAL_GREEN_INDEX,
    diceTurns: 2,
    buildings: [],
    completedZoneIds: [],
    likedStudentIds: [],
    competitionScore: 0,
    createdAt: now,
    updatedAt: now,
  };
}

function syncDemoPool(student: StudentProfile): void {
  try {
    const raw = localStorage.getItem(LOCAL_DEMO_POOL_KEY);
    const list: StudentProfile[] = raw ? JSON.parse(raw) : [];
    const idx = list.findIndex((s) => s.id === student.id);
    if (idx >= 0) list[idx] = student;
    else list.push(student);
    localStorage.setItem(LOCAL_DEMO_POOL_KEY, JSON.stringify(list));
  } catch {
    // Bỏ qua lỗi quota localStorage
  }
}

function saveLocalStudent(student: StudentProfile): StudentProfile {
  localStorage.setItem(LOCAL_STUDENT_KEY, JSON.stringify(student));
  syncDemoPool(student);
  return student;
}

/** Lấy hồ sơ học sinh hiện tại (nếu có) */
export async function getStudentProfile(studentId: string): Promise<StudentProfile | null> {
  if (!isFirebaseConfigured || !db) {
    const raw = localStorage.getItem(LOCAL_STUDENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StudentProfile;
    return parsed.id === studentId ? parsed : parsed;
  }

  const snap = await getDoc(doc(db, STUDENTS_COLLECTION, studentId));
  return snap.exists() ? (snap.data() as StudentProfile) : null;
}

/** Đọc hồ sơ đang lưu ở trình duyệt (không gọi mạng nếu không cần) */
export function getCachedLocalStudent(): StudentProfile | null {
  try {
    const raw = localStorage.getItem(LOCAL_STUDENT_KEY);
    return raw ? (JSON.parse(raw) as StudentProfile) : null;
  } catch {
    return null;
  }
}

export function clearCachedLocalStudent(): void {
  localStorage.removeItem(LOCAL_STUDENT_KEY);
}

/** Cập nhật tên / lớp hiển thị của học sinh */
export async function updateStudentIdentity(
  student: StudentProfile,
  name: string,
  className: string
): Promise<StudentProfile> {
  return persistStudentPatch(student, {
    name: name.trim(),
    className: className.trim(),
  });
}

/** Lấy hoặc tạo duy nhất 1 hồ sơ học sinh theo Firebase UID */
export async function getOrCreateStudentByUid(
  uid: string,
  displayName: string,
  className: string = '5A1'
): Promise<StudentProfile> {
  if (!isFirebaseConfigured || !db) {
    const existing = getCachedLocalStudent();
    if (existing && existing.id === uid) return existing;
    return saveLocalStudent(buildDefaultStudent(uid, displayName, className));
  }

  const firestore = db;
  const ref = doc(firestore, STUDENTS_COLLECTION, uid);
  const student = await runTransaction(firestore, async (transaction) => {
    const snap = await transaction.get(ref);
    if (snap.exists()) return snap.data() as StudentProfile;
    const created = buildDefaultStudent(uid, displayName, className);
    transaction.set(ref, created);
    return created;
  });
  return saveLocalStudent(student);
}

/** Khởi tạo hoặc cập nhật tên/lớp học sinh */
export async function createOrInitStudent(name: string, className: string): Promise<StudentProfile> {
  const slug = `${name}-${className}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const id = slug || `student-${Date.now()}`;

  if (!isFirebaseConfigured || !db) {
    const existing = getCachedLocalStudent();
    if (existing && existing.id === id) return existing;
    return saveLocalStudent(buildDefaultStudent(id, name, className));
  }

  const ref = doc(db, STUDENTS_COLLECTION, id);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    const existing = snap.data() as StudentProfile;
    saveLocalStudent(existing);
    return existing;
  }

  const created = buildDefaultStudent(id, name, className);
  await setDoc(ref, created);
  saveLocalStudent(created);
  return created;
}

/** Cập nhật trường dữ liệu học sinh lên Firestore / LocalStorage */
export async function persistStudentPatch(
  student: StudentProfile,
  patch: Partial<StudentProfile>
): Promise<StudentProfile> {
  const updated: StudentProfile = {
    ...student,
    ...patch,
    updatedAt: Date.now(),
  };

  if (isFirebaseConfigured && db) {
    await updateDoc(doc(db, STUDENTS_COLLECTION, student.id), {
      ...patch,
      updatedAt: updated.updatedAt,
    });
  }

  return saveLocalStudent(updated);
}

const DEMO_PEER_PROFILES: StudentProfile[] = [
  {
    id: 'peer-1',
    name: 'Minh Anh',
    className: '5A1',
    coins: 290,
    diamonds: 12,
    energy: 8,
    maxEnergy: 10,
    greenIndex: 92,
    diceTurns: 2,
    buildings: [
      { plotId: 'plot-1', buildingType: 'eco-park', name: 'Công Viên Cây Xanh', level: 3, builtAt: Date.now() - 86400000 },
      { plotId: 'plot-2', buildingType: 'solar-plant', name: 'Trạm Năng Lượng Mặt Trời', level: 2, builtAt: Date.now() - 72000000 },
      { plotId: 'plot-3', buildingType: 'knowledge-library', name: 'Thư Viện Tri Thức', level: 2, builtAt: Date.now() - 36000000 },
      { plotId: 'plot-4', buildingType: 'recycling-hub', name: 'Trung Tâm Tái Chế', level: 2, builtAt: Date.now() - 18000000 },
      { plotId: 'plot-5', buildingType: 'eco-park', name: 'Công Viên Cây Xanh', level: 1, builtAt: Date.now() - 12000000 },
      { plotId: 'plot-7', buildingType: 'solar-plant', name: 'Trạm Năng Lượng Mặt Trời', level: 1, builtAt: Date.now() - 9000000 },
    ],
    completedZoneIds: ['zone-lesson-1', 'zone-lesson-2', 'zone-lesson-3', 'zone-lesson-4', 'zone-lesson-5', 'zone-lesson-6'],
    likedStudentIds: [],
    competitionScore: 1920,
    createdAt: Date.now() - 172800000,
    updatedAt: Date.now() - 3600000,
  },
  {
    id: 'peer-2',
    name: 'Gia Bảo',
    className: '5A2',
    coins: 210,
    diamonds: 9,
    energy: 6,
    maxEnergy: 10,
    greenIndex: 80,
    diceTurns: 1,
    buildings: [
      { plotId: 'plot-1', buildingType: 'solar-plant', name: 'Trạm Năng Lượng Mặt Trời', level: 2, builtAt: Date.now() - 80000000 },
      { plotId: 'plot-2', buildingType: 'eco-park', name: 'Công Viên Cây Xanh', level: 2, builtAt: Date.now() - 50000000 },
      { plotId: 'plot-3', buildingType: 'recycling-hub', name: 'Trung Tâm Tái Chế', level: 2, builtAt: Date.now() - 25000000 },
      { plotId: 'plot-6', buildingType: 'knowledge-library', name: 'Thư Viện Tri Thức', level: 1, builtAt: Date.now() - 15000000 },
      { plotId: 'plot-8', buildingType: 'eco-park', name: 'Công Viên Cây Xanh', level: 1, builtAt: Date.now() - 10000000 },
    ],
    completedZoneIds: ['zone-lesson-1', 'zone-lesson-3', 'zone-lesson-4', 'zone-lesson-5'],
    likedStudentIds: [],
    competitionScore: 1350,
    createdAt: Date.now() - 172800000,
    updatedAt: Date.now() - 7200000,
  },
  {
    id: 'peer-3',
    name: 'Khánh Linh',
    className: '5A1',
    coins: 165,
    diamonds: 7,
    energy: 9,
    maxEnergy: 10,
    greenIndex: 82,
    diceTurns: 2,
    buildings: [
      { plotId: 'plot-1', buildingType: 'knowledge-library', name: 'Thư Viện Tri Thức', level: 2, builtAt: Date.now() - 60000000 },
      { plotId: 'plot-2', buildingType: 'eco-park', name: 'Công Viên Cây Xanh', level: 1, builtAt: Date.now() - 40000000 },
      { plotId: 'plot-3', buildingType: 'solar-plant', name: 'Trạm Năng Lượng Mặt Trời', level: 1, builtAt: Date.now() - 20000000 },
      { plotId: 'plot-4', buildingType: 'recycling-hub', name: 'Trung Tâm Tái Chế', level: 1, builtAt: Date.now() - 10000000 },
    ],
    completedZoneIds: ['zone-lesson-1', 'zone-lesson-2', 'zone-lesson-6'],
    likedStudentIds: [],
    competitionScore: 760,
    createdAt: Date.now() - 172800000,
    updatedAt: Date.now() - 9000000,
  },
  {
    id: 'peer-4',
    name: 'Hoàng Nam',
    className: '5A3',
    coins: 95,
    diamonds: 4,
    energy: 4,
    maxEnergy: 10,
    greenIndex: 58,
    diceTurns: 0,
    buildings: [
      { plotId: 'plot-1', buildingType: 'eco-park', name: 'Công Viên Cây Xanh', level: 1, builtAt: Date.now() - 30000000 },
      { plotId: 'plot-2', buildingType: 'recycling-hub', name: 'Trung Tâm Tái Chế', level: 1, builtAt: Date.now() - 10000000 },
      { plotId: 'plot-4', buildingType: 'solar-plant', name: 'Trạm Năng Lượng Mặt Trời', level: 1, builtAt: Date.now() - 5000000 },
    ],
    completedZoneIds: ['zone-lesson-1'],
    likedStudentIds: [],
    competitionScore: 315,
    createdAt: Date.now() - 172800000,
    updatedAt: Date.now() - 14400000,
  },
];

/** Lấy hồ sơ đầy đủ của một bạn học (để ghé thăm đảo của bạn) */
export async function getStudentByIdOrDemo(studentId: string): Promise<StudentProfile | null> {
  if (isFirebaseConfigured && db) {
    const snap = await getDoc(doc(db, STUDENTS_COLLECTION, studentId));
    if (snap.exists()) return snap.data() as StudentProfile;
  }

  const all = await listAllStudents();
  return all.find((s) => s.id === studentId) ?? null;
}

/** Lấy danh sách tất cả học sinh phục vụ thống kê cho Giáo viên */
export async function listAllStudents(): Promise<StudentProfile[]> {
  if (!isFirebaseConfigured || !db) {
    let localPool: StudentProfile[] = [];
    try {
      const raw = localStorage.getItem(LOCAL_DEMO_POOL_KEY);
      if (raw) localPool = JSON.parse(raw) as StudentProfile[];
    } catch {
      localPool = [];
    }
    const merged = new Map<string, StudentProfile>();
    for (const peer of DEMO_PEER_PROFILES) merged.set(peer.id, peer);
    for (const s of localPool) merged.set(s.id, s);
    return Array.from(merged.values()).sort((a, b) => b.competitionScore - a.competitionScore);
  }

  const q = query(collection(db, STUDENTS_COLLECTION), orderBy('competitionScore', 'desc'), limit(100));
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data() as StudentProfile);
}
