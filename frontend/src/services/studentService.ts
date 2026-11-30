import { collection, doc, getDoc, getDocs, limit, orderBy, query, setDoc, updateDoc } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../lib/firebase';
import { BUILDING_CATALOG, GAME_RULES } from '../constants/gameConfig';
import { BuiltStructure, QuizOutcome, StudentProfile } from '../types/game';

const STUDENTS_COLLECTION = 'students';
const LOCAL_STUDENT_KEY = 'educity_demo_student_v1';
const LOCAL_DEMO_POOL_KEY = 'educity_demo_leaderboard_v1';

const clamp = (val: number, min: number, max: number) => Math.max(min, Math.min(max, val));

/** Tạo hồ sơ học sinh mặc định */
export function buildDefaultStudent(id: string, name: string, className: string): StudentProfile {
  const now = Date.now();
  return {
    id,
    name: name.trim(),
    className: className.trim(),
    coins: GAME_RULES.INITIAL_COINS,
    diamonds: GAME_RULES.INITIAL_DIAMONDS,
    energy: GAME_RULES.MAX_ENERGY,
    maxEnergy: GAME_RULES.MAX_ENERGY,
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

  const ref = doc(db, STUDENTS_COLLECTION, uid);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    const existing = snap.data() as StudentProfile;
    saveLocalStudent(existing);
    return existing;
  }

  const created = buildDefaultStudent(uid, displayName, className);
  await setDoc(ref, created);
  saveLocalStudent(created);
  return created;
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

/**
 * Tính toán thưởng/phạt sau khi hoàn thành bộ câu hỏi:
 * - Đúng 1 câu = +10 xu
 * - Trả lời trên 50% (hoặc đúng hết) -> nhận 2 lượt xúc xắc; <= 50% -> 0 lượt
 * - Chỉ số môi trường xanh < 50 -> trừ xu bảo trì môi trường
 */
export function computeQuizOutcome(
  correctCount: number,
  totalQuestions: number,
  currentGreenIndex: number,
  currentEnergy: number
): QuizOutcome {
  const safeTotal = Math.max(1, totalQuestions);
  const ratio = correctCount / safeTotal;

  const coinsEarned = correctCount * GAME_RULES.COINS_PER_CORRECT;
  const diceTurnsEarned = ratio > 0.5 ? GAME_RULES.DICE_TURNS_ON_PASS : 0;
  const greenDelta = ratio >= 0.7 ? 3 : ratio < 0.5 ? -5 : 0;
  const projectedGreen = clamp(currentGreenIndex + greenDelta, 0, 100);
  const environmentPenaltyCoins =
    projectedGreen < GAME_RULES.GREEN_THRESHOLD ? GAME_RULES.POLLUTION_PENALTY_COINS : 0;
  const energySpent = Math.min(safeTotal, currentEnergy);
  const scoreEarned = correctCount * 15 + (correctCount === safeTotal ? 25 : 0);

  return {
    totalQuestions: safeTotal,
    correctCount,
    coinsEarned,
    environmentPenaltyCoins,
    diceTurnsEarned,
    energySpent,
    greenDelta,
    scoreEarned,
  };
}

/** Áp dụng kết quả làm bài vào hồ sơ học sinh */
export async function applyQuizOutcome(
  student: StudentProfile,
  correctCount: number,
  totalQuestions: number,
  zoneId?: string
): Promise<{ student: StudentProfile; outcome: QuizOutcome }> {
  const outcome = computeQuizOutcome(
    correctCount,
    totalQuestions,
    student.greenIndex,
    student.energy
  );

  const nextCoins = Math.max(
    0,
    student.coins + outcome.coinsEarned - outcome.environmentPenaltyCoins
  );
  const nextGreen = clamp(student.greenIndex + outcome.greenDelta, 0, 100);
  const nextEnergy = Math.max(0, student.energy - outcome.energySpent);

  const prevCompleted = student.completedZoneIds ?? [];
  const passed = totalQuestions > 0 && correctCount / totalQuestions > 0.5;
  const nextCompleted =
    zoneId && passed && !prevCompleted.includes(zoneId)
      ? [...prevCompleted, zoneId]
      : prevCompleted;

  const updated = await persistStudentPatch(student, {
    coins: nextCoins,
    greenIndex: nextGreen,
    energy: nextEnergy,
    diceTurns: student.diceTurns + outcome.diceTurnsEarned,
    competitionScore: student.competitionScore + outcome.scoreEarned,
    completedZoneIds: nextCompleted,
  });

  return { student: updated, outcome };
}

/** Xây dựng công trình mới trên một ô bản đồ */
export async function buildStructureOnPlot(
  student: StudentProfile,
  plotId: string,
  buildingType: string
): Promise<StudentProfile> {
  const blueprint = BUILDING_CATALOG.find((item) => item.type === buildingType);
  if (!blueprint) {
    throw new Error('Công trình không tồn tại.');
  }
  if (student.buildings.some((b) => b.plotId === plotId)) {
    throw new Error('Ô đất này đã có công trình.');
  }
  if (student.coins < blueprint.cost) {
    throw new Error(`Bạn cần ${blueprint.cost} xu để xây ${blueprint.name}.`);
  }

  const newBuilding: BuiltStructure = {
    plotId,
    buildingType: blueprint.type,
    name: blueprint.name,
    level: 1,
    builtAt: Date.now(),
  };

  return persistStudentPatch(student, {
    coins: student.coins - blueprint.cost,
    greenIndex: clamp(student.greenIndex + blueprint.greenBonus, 0, 100),
    competitionScore: student.competitionScore + blueprint.scoreBonus,
    buildings: [...student.buildings, newBuilding],
  });
}

/** Nâng cấp công trình đã xây trên đảo (Lv.1 -> Lv.3) bằng Xu hoặc Kim cương */
export async function upgradeStructureOnPlot(
  student: StudentProfile,
  plotId: string,
  useDiamonds = false
): Promise<StudentProfile> {
  const target = student.buildings.find((b) => b.plotId === plotId);
  if (!target) {
    throw new Error('Không tìm thấy công trình để nâng cấp.');
  }
  if (target.level >= GAME_RULES.MAX_BUILDING_LEVEL) {
    throw new Error(`Công trình đã đạt cấp tối đa Lv.${GAME_RULES.MAX_BUILDING_LEVEL}.`);
  }

  const nextBuildings = student.buildings.map((b) =>
    b.plotId === plotId ? { ...b, level: b.level + 1 } : b
  );

  if (useDiamonds) {
    const diamondCost = target.level + 1;
    const currentDiamonds = student.diamonds ?? GAME_RULES.INITIAL_DIAMONDS;
    if (currentDiamonds < diamondCost) {
      throw new Error(`Bạn cần ${diamondCost} Kim cương để nâng cấp nhanh lên Lv.${target.level + 1}.`);
    }
    return persistStudentPatch(student, {
      diamonds: currentDiamonds - diamondCost,
      greenIndex: clamp(student.greenIndex + 10, 0, 100),
      competitionScore: student.competitionScore + 35,
      buildings: nextBuildings,
    });
  }

  const upgradeCost = GAME_RULES.UPGRADE_BASE_COST * target.level;
  if (student.coins < upgradeCost) {
    throw new Error(`Bạn cần ${upgradeCost} xu để nâng cấp lên Lv.${target.level + 1}.`);
  }

  return persistStudentPatch(student, {
    coins: student.coins - upgradeCost,
    greenIndex: clamp(student.greenIndex + 10, 0, 100),
    competitionScore: student.competitionScore + 35,
    buildings: nextBuildings,
  });
}

/** Hồi năng lượng khi học sinh nghỉ ngơi (khi cạn 10/10 năng lượng) */
export async function restoreStudentEnergy(student: StudentProfile): Promise<StudentProfile> {
  return persistStudentPatch(student, {
    energy: student.maxEnergy,
  });
}

/** Trừ 1 lượt xúc xắc và áp dụng phần thưởng từ Board Game Săn Tài Nguyên */
export async function applyBoardGameReward(
  student: StudentProfile,
  reward: {
    coinsDelta?: number;
    diamondsDelta?: number;
    extraTurns?: number;
    greenDelta?: number;
  }
): Promise<StudentProfile> {
  if (student.diceTurns <= 0) {
    throw new Error('Bạn đã hết lượt tung xúc xắc.');
  }

  const nextTurns = Math.max(0, student.diceTurns - 1 + (reward.extraTurns ?? 0));
  const currentDiamonds = student.diamonds ?? GAME_RULES.INITIAL_DIAMONDS;

  return persistStudentPatch(student, {
    diceTurns: nextTurns,
    coins: Math.max(0, student.coins + (reward.coinsDelta ?? 0)),
    diamonds: Math.max(0, currentDiamonds + (reward.diamondsDelta ?? 0)),
    greenIndex: clamp(student.greenIndex + (reward.greenDelta ?? 0), 0, 100),
  });
}

/** Thả tim khi thăm thành phố của bạn học (+10 Xu, tối đa 3 lượt thả tim) */
export async function sendHeartToClassmate(
  student: StudentProfile,
  targetStudentId: string
): Promise<StudentProfile> {
  const liked = student.likedStudentIds ?? [];
  if (liked.includes(targetStudentId)) {
    throw new Error('Bạn đã thả tim thành phố này rồi!');
  }
  if (liked.length >= GAME_RULES.MAX_HEARTS_PER_DAY) {
    throw new Error(`Bạn đã dùng hết ${GAME_RULES.MAX_HEARTS_PER_DAY} lượt thả tim hôm nay!`);
  }

  return persistStudentPatch(student, {
    coins: student.coins + GAME_RULES.HEART_REWARD_COINS,
    likedStudentIds: [...liked, targetStudentId],
  });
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
