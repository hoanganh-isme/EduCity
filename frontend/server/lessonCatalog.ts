import { createHash } from 'node:crypto';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { ISLAND_ZONES, type IslandZoneMeta, type ZoneArtType } from '../src/constants/gameConfig.js';
import { lessonTopics, type CatalogLesson } from '../src/types/lessonCatalog.js';
import type { Actor } from './timedQuiz.js';
import { documentId, RequestError } from './quizRules.js';

const defaults = new Map(ISLAND_ZONES.map((lesson, order) => [lesson.id, { lesson, order }]));
const artKeys: readonly ZoneArtType[] = ['book', 'hydro', 'electric', 'coop', 'bio', 'granary', 'compass'];
const text = (value: unknown, size: number) => typeof value === 'string' ? value.trim().slice(0, size) : '';

function lessonFrom(id: string, raw?: FirebaseFirestore.DocumentData): Omit<CatalogLesson, 'editable'> | null {
  const fallback = defaults.get(id);
  const title = text(raw?.title, 100) || fallback?.lesson.title;
  if (!title) return null;
  const zone = raw?.zone === 'synthesis' || raw?.zone === 'competition' || raw?.zone === 'lesson'
    ? raw.zone : fallback?.lesson.zone ?? 'lesson';
  const topic = lessonTopics.find((value) => value === raw?.topic) ?? fallback?.lesson.topic;
  return {
    id, title, zone, ...(topic ? { topic } : {}),
    shortLabel: text(raw?.shortLabel, 42) || fallback?.lesson.shortLabel || title,
    subtitle: text(raw?.description, 300) || fallback?.lesson.subtitle || '',
    badge: topic ?? (zone === 'competition' ? 'Thi đấu' : zone === 'synthesis' ? 'Tổng hợp' : 'Bài học'),
    accentClass: fallback?.lesson.accentClass ?? 'from-emerald-500 to-teal-600',
    artType: artKeys.find((key) => key === raw?.artType) ?? fallback?.lesson.artType ?? 'book',
    mapX: fallback?.lesson.mapX ?? 50,
    mapY: fallback?.lesson.mapY ?? 50,
    active: raw?.isActive !== false,
    order: typeof raw?.order === 'number' && Number.isSafeInteger(raw.order) ? raw.order : fallback?.order ?? 100,
  };
}

export async function loadLessonCatalog(db: Firestore, actor: Pick<Actor, 'role' | 'managedLessonIds'>) {
  const records = await db.collection('lessons').get();
  const combined = new Map(ISLAND_ZONES.map(({ id }) => [id, lessonFrom(id)!]));
  for (const record of records.docs) {
    const lesson = lessonFrom(record.id, record.data());
    if (lesson) combined.set(record.id, lesson);
  }
  return [...combined.values()]
    .filter((lesson) => actor.role !== 'student' || lesson.active)
    .sort((left, right) => left.order - right.order || left.id.localeCompare(right.id))
    .map((lesson): CatalogLesson => ({
      ...lesson, editable: actor.role === 'admin' || (actor.role === 'teacher' && actor.managedLessonIds.includes(lesson.id)),
    }));
}

export function readCatalogLesson(id: string, data: FirebaseFirestore.DocumentData | undefined, allowHidden = false): IslandZoneMeta {
  const lesson = lessonFrom(id, data);
  if (!lesson || (!lesson.active && !allowHidden)) throw new RequestError(404, 'Không tìm thấy bài học đang mở.');
  return lesson;
}

export function isDefaultLesson(id: string) { return defaults.has(id); }

export async function saveCatalogLesson(db: Firestore, actor: Actor, input: Record<string, unknown>) {
  if (actor.role === 'student') throw new RequestError(403, 'Chỉ giáo viên được quản lý bài học.');
  const title = text(input.title, 100);
  if (!title || typeof input.active !== 'boolean' || typeof input.order !== 'number' ||
    !Number.isSafeInteger(input.order) || input.order < 0 || input.order > 10_000) {
    throw new RequestError(400, 'Hãy nhập tên, trạng thái và thứ tự bài học hợp lệ.');
  }
  const topic = lessonTopics.find((value) => value === input.topic);
  const artType = artKeys.find((key) => key === input.artType);
  const zone = input.zone;
  if (!artType || (zone !== 'lesson' && zone !== 'competition' && zone !== 'synthesis') ||
    (zone === 'lesson' && !topic)) throw new RequestError(400, 'Chủ đề hoặc công trình không hợp lệ.');
  const existingId = input.id ? documentId(input.id) : null;
  const id = existingId ?? createHash('sha256').update(JSON.stringify([actor.uid, documentId(input.requestId)])).digest('hex');
  const ref = db.doc(`lessons/${id}`);
  await db.runTransaction(async (tx) => {
    const current = await tx.get(ref);
    if (!existingId && current.exists) return;
    if (existingId && !current.exists && !defaults.has(ref.id)) throw new RequestError(404, 'Không tìm thấy bài học.');
    if (existingId && actor.role !== 'admin' && !actor.managedLessonIds.includes(ref.id)) {
      throw new RequestError(403, 'Bạn chưa được phân công bài học này.');
    }
    tx.set(ref, {
      title, shortLabel: text(input.shortLabel, 42) || title.slice(0, 42), description: text(input.description, 300),
      zone, topic: topic ?? null, artType, isActive: input.active, order: input.order, updatedAt: Date.now(),
    }, { merge: true });
    if (!existingId && actor.role === 'teacher') {
      tx.update(db.doc(`users/${actor.uid}`), { managedLessonIds: FieldValue.arrayUnion(ref.id) });
    }
  });
  return { id: ref.id };
}
