import { addDoc, collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../lib/firebase';
import { QuizAttempt } from '../types/game';

const ATTEMPTS_COLLECTION = 'quiz_attempts';
const LOCAL_ATTEMPTS_KEY = 'educity_quiz_attempts_v1';

const DEMO_SEED_ATTEMPTS: QuizAttempt[] = [
  {
    id: 'demo-att-1',
    studentId: 'peer-1',
    studentName: 'Minh Anh',
    className: '5A1',
    zoneId: 'zone-lesson-1',
    zoneTitle: 'Bài 1: Phân số & Tỉ lệ',
    zone: 'lesson',
    topic: 'Toán học',
    totalQuestions: 5,
    correctCount: 5,
    coinsEarned: 50,
    scoreEarned: 100,
    diceTurnsEarned: 2,
    completedAt: Date.now() - 3600 * 1000 * 5,
    answers: [
      {
        questionId: 'q-math-1',
        prompt: 'Một thành phố xanh trồng 15 hàng cây, mỗi hàng có 12 cây. Hỏi có tất cả bao nhiêu cây?',
        options: ['160 cây', '180 cây', '190 cây', '210 cây'],
        selectedIndex: 1,
        correctIndex: 1,
        isCorrect: true,
      },
      {
        questionId: 'q-math-4',
        prompt: 'Phân số nào sau đây bằng 3/4?',
        options: ['6/10', '9/12', '8/12', '12/15'],
        selectedIndex: 1,
        correctIndex: 1,
        isCorrect: true,
      },
    ],
  },
  {
    id: 'demo-att-2',
    studentId: 'peer-2',
    studentName: 'Gia Bảo',
    className: '5A2',
    zoneId: 'zone-lesson-3',
    zoneTitle: 'Bài 3: Điện học & Năng lượng',
    zone: 'lesson',
    topic: 'Khoa học',
    totalQuestions: 5,
    correctCount: 4,
    coinsEarned: 40,
    scoreEarned: 60,
    diceTurnsEarned: 2,
    completedAt: Date.now() - 3600 * 1000 * 3,
    answers: [
      {
        questionId: 'q-sci-1',
        prompt: 'Nguồn năng lượng nào sau đây là năng lượng tái tạo sạch?',
        options: ['Than đá', 'Dầu mỏ', 'Năng lượng mặt trời', 'Khí đốt tự nhiên'],
        selectedIndex: 2,
        correctIndex: 2,
        isCorrect: true,
      },
      {
        questionId: 'q-sci-3',
        prompt: 'Nước sôi ở nhiệt độ bao nhiêu độ C (ở áp suất khí quyển tiêu chuẩn)?',
        options: ['80°C', '90°C', '100°C', '120°C'],
        selectedIndex: 1,
        correctIndex: 2,
        isCorrect: false,
      },
    ],
  },
  {
    id: 'demo-att-3',
    studentId: 'peer-4',
    studentName: 'Hoàng Nam',
    className: '5A3',
    zoneId: 'zone-lesson-7',
    zoneTitle: 'Bài 7: La bàn Thi đấu nâng cao',
    zone: 'competition',
    totalQuestions: 5,
    correctCount: 2,
    coinsEarned: 20,
    scoreEarned: 30,
    diceTurnsEarned: 0,
    completedAt: Date.now() - 3600 * 1000 * 1,
    answers: [
      {
        questionId: 'q-comp-1',
        prompt: 'Một trạm điện mặt trời tạo ra 450 kWh mỗi ngày. Trong 1 tuần (7 ngày), trạm tạo ra bao nhiêu kWh nếu ngày thứ 7 trời mưa chỉ đạt 60% công suất?',
        options: ['2970 kWh', '3150 kWh', '2850 kWh', '3020 kWh'],
        selectedIndex: 1,
        correctIndex: 0,
        isCorrect: false,
      },
      {
        questionId: 'q-comp-3',
        prompt: 'Tìm số tiếp theo trong dãy quy luật: 2, 6, 12, 20, 30, ...',
        options: ['36', '40', '42', '44'],
        selectedIndex: 2,
        correctIndex: 2,
        isCorrect: true,
      },
    ],
  },
];

function getLocalAttempts(): QuizAttempt[] {
  try {
    const raw = localStorage.getItem(LOCAL_ATTEMPTS_KEY);
    if (!raw) {
      localStorage.setItem(LOCAL_ATTEMPTS_KEY, JSON.stringify(DEMO_SEED_ATTEMPTS));
      return DEMO_SEED_ATTEMPTS;
    }
    return JSON.parse(raw) as QuizAttempt[];
  } catch {
    return DEMO_SEED_ATTEMPTS;
  }
}

export async function recordQuizAttempt(
  attempt: Omit<QuizAttempt, 'id'>
): Promise<QuizAttempt> {
  const localItem: QuizAttempt = {
    id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ...attempt,
  };

  if (!isFirebaseConfigured || !db) {
    const current = getLocalAttempts();
    localStorage.setItem(LOCAL_ATTEMPTS_KEY, JSON.stringify([localItem, ...current].slice(0, 120)));
    return localItem;
  }

  const ref = await addDoc(collection(db, ATTEMPTS_COLLECTION), attempt);
  const saved: QuizAttempt = { id: ref.id, ...attempt };
  const current = getLocalAttempts();
  localStorage.setItem(LOCAL_ATTEMPTS_KEY, JSON.stringify([saved, ...current].slice(0, 120)));
  return saved;
}

export async function fetchQuizAttempts(): Promise<QuizAttempt[]> {
  if (!isFirebaseConfigured || !db) {
    return [...getLocalAttempts()].sort((a, b) => b.completedAt - a.completedAt);
  }

  try {
    const q = query(
      collection(db, ATTEMPTS_COLLECTION),
      orderBy('completedAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    if (snap.empty) return getLocalAttempts();
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<QuizAttempt, 'id'>),
    }));
  } catch {
    return getLocalAttempts();
  }
}
