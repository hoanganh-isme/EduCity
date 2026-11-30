import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../lib/firebase';
import { GAME_RULES } from '../constants/gameConfig';
import { LeaderboardEntry, StudentProfile } from '../types/game';

const STUDENTS_COLLECTION = 'students';
const LOCAL_DEMO_POOL_KEY = 'educity_demo_leaderboard_v1';

const DEMO_PEERS: LeaderboardEntry[] = [
  {
    id: 'peer-1',
    name: 'Minh Anh',
    className: '5A1',
    competitionScore: 1920,
    coins: 290,
    diamonds: 12,
    greenIndex: 92,
    buildingCount: 6,
  },
  {
    id: 'peer-2',
    name: 'Gia Bảo',
    className: '5A2',
    competitionScore: 1350,
    coins: 210,
    diamonds: 9,
    greenIndex: 80,
    buildingCount: 5,
  },
  {
    id: 'peer-3',
    name: 'Khánh Linh',
    className: '5A1',
    competitionScore: 760,
    coins: 165,
    diamonds: 7,
    greenIndex: 82,
    buildingCount: 4,
  },
  {
    id: 'peer-4',
    name: 'Hoàng Nam',
    className: '5A3',
    competitionScore: 315,
    coins: 95,
    diamonds: 4,
    greenIndex: 58,
    buildingCount: 3,
  },
];

function toLeaderboardEntry(student: StudentProfile): LeaderboardEntry {
  return {
    id: student.id,
    name: student.name,
    className: student.className,
    competitionScore: student.competitionScore,
    coins: student.coins,
    diamonds: student.diamonds ?? GAME_RULES.INITIAL_DIAMONDS,
    greenIndex: student.greenIndex,
    buildingCount: student.buildings.length,
  };
}

/** Fetch top học sinh theo điểm thi đua (chỉ lấy top N để tối ưu băng thông) */
export async function fetchTopLeaderboard(topN: number = 10): Promise<LeaderboardEntry[]> {
  if (!isFirebaseConfigured || !db) {
    let localStudents: LeaderboardEntry[] = [];
    try {
      const raw = localStorage.getItem(LOCAL_DEMO_POOL_KEY);
      if (raw) {
        localStudents = (JSON.parse(raw) as StudentProfile[]).map(toLeaderboardEntry);
      }
    } catch {
      localStudents = [];
    }

    const mergedMap = new Map<string, LeaderboardEntry>();
    for (const peer of DEMO_PEERS) mergedMap.set(peer.id, peer);
    for (const s of localStudents) mergedMap.set(s.id, s);

    return Array.from(mergedMap.values())
      .sort((a, b) => b.competitionScore - a.competitionScore)
      .slice(0, topN);
  }

  const q = query(
    collection(db, STUDENTS_COLLECTION),
    orderBy('competitionScore', 'desc'),
    limit(topN)
  );
  const snapshot = await getDocs(q);

  return snapshot.docs.map((d) => toLeaderboardEntry(d.data() as StudentProfile));
}
