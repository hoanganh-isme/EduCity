import { FieldPath, type Firestore } from 'firebase-admin/firestore';
import type { LeaderboardEntry, StudentProfile, VisitCity } from '../src/types/game.js';
import { visibleLitter } from '../src/types/environment.js';
import { documentId, RequestError } from './quizRules.js';

function publicIdentity(id: string, student: Partial<StudentProfile>) {
  return {
    id, name: student.name ?? 'Học sinh MATHZONE', className: student.className ?? '',
    competitionScore: student.competitionScore ?? 0, greenIndex: student.greenIndex ?? 0,
  };
}

export async function leaderboard(db: Firestore, uid: string, includeRank: boolean) {
  const students = db.collection('students');
  const [top, self] = await Promise.all([
    students.orderBy('competitionScore', 'desc').orderBy(FieldPath.documentId(), 'desc')
      .select('name', 'className', 'competitionScore', 'greenIndex', 'buildings').limit(10).get(),
    includeRank ? students.doc(uid).get() : null,
  ]);
  const entries: LeaderboardEntry[] = top.docs.map((doc) => {
    const student = doc.data();
    return { ...publicIdentity(doc.id, student), buildingCount: Array.isArray(student.buildings) ? student.buildings.length : 0 };
  });
  if (!self?.exists) return { entries, rank: null };
  const position = entries.findIndex(({ id }) => id === uid);
  if (position >= 0) return { entries, rank: position + 1 };
  const score = self.get('competitionScore');
  if (typeof score !== 'number') return { entries, rank: null };
  const [higher, aheadOnTie] = await Promise.all([
    students.where('competitionScore', '>', score).count().get(),
    students.where('competitionScore', '==', score).where(FieldPath.documentId(), '>', uid).count().get(),
  ]);
  return { entries, rank: higher.data().count + aheadOnTie.data().count + 1 };
}

export async function visitCity(db: Firestore, target: unknown): Promise<VisitCity> {
  const id = documentId(target);
  const student = (await db.doc(`students/${id}`).get()).data() as StudentProfile | undefined;
  if (!student) throw new RequestError(404, 'Không tìm thấy thành phố bạn học.');
  return {
    ...publicIdentity(id, student),
    buildings: student.buildings ?? [],
    completedZoneIds: student.completedZoneIds ?? [],
    litter: visibleLitter(student),
    plantedTrees: student.plantedTrees ?? {},
  };
}
