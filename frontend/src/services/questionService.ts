import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  updateDoc,
  where,
  QueryConstraint,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../lib/firebase';
import { GAME_RULES } from '../constants/gameConfig';
import { validHint } from '../../server/quizRules';
import { SAMPLE_QUESTIONS } from '../constants/sampleQuestions';
import { CreateQuestionInput, LessonTopic, Question, QuestionZone } from '../types/game';
import { MATH_CURRICULUM } from '../types/mathBank';

const QUESTIONS_COLLECTION = 'questions';
const LOCAL_CUSTOM_QUESTIONS_KEY = 'educity_custom_questions_v1';
const LOCAL_HIDDEN_QUESTIONS_KEY = 'educity_hidden_questions_v1';

function getLocalCustomQuestions(): Question[] {
  try {
    const raw = localStorage.getItem(LOCAL_CUSTOM_QUESTIONS_KEY);
    return raw ? (JSON.parse(raw) as Question[]) : [];
  } catch {
    return [];
  }
}

function saveLocalCustomQuestions(items: Question[]): void {
  localStorage.setItem(LOCAL_CUSTOM_QUESTIONS_KEY, JSON.stringify(items));
}

function getLocalHiddenIds(): string[] {
  try {
    const raw = localStorage.getItem(LOCAL_HIDDEN_QUESTIONS_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function saveLocalHiddenIds(ids: string[]): void {
  localStorage.setItem(LOCAL_HIDDEN_QUESTIONS_KEY, JSON.stringify(ids));
}

function getMergedLocalBank(): Question[] {
  const custom = getLocalCustomQuestions();
  const hiddenSet = new Set(getLocalHiddenIds());
  const customMap = new Map(custom.map((q) => [q.id, q]));

  const base = (import.meta.env.DEV ? SAMPLE_QUESTIONS : [])
    .filter((q) => !hiddenSet.has(q.id) && !customMap.has(q.id));
  return [...custom.filter((q) => !hiddenSet.has(q.id)), ...base];
}

/** Trộn ngẫu nhiên mảng (Fisher-Yates) để mỗi lượt chơi đa dạng câu hỏi */
function shuffleItems<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function filterPool(
  source: Question[],
  zone: QuestionZone,
  topic?: LessonTopic,
  zoneId?: string
): Question[] {
  const exactZoneMatches = zoneId ? source.filter((q) => q.zoneId === zoneId) : [];
  const generalMatches = source.filter((q) => {
    if (q.zoneId && zoneId && q.zoneId !== zoneId) return false;
    if (q.zone !== zone) return false;
    if (zone === 'lesson' && topic && q.lessonTopic !== topic) return false;
    return true;
  });

  const combinedMap = new Map<string, Question>();
  for (const item of exactZoneMatches) combinedMap.set(item.id, item);
  for (const item of generalMatches) combinedMap.set(item.id, item);
  return Array.from(combinedMap.values());
}

/**
 * Fetch câu hỏi theo đúng khu vực/chế độ (on-demand), không tải toàn bộ database.
 * Giới hạn tối đa `maxCount` (mặc định 10 câu/lượt).
 */
export async function fetchQuestionsByZone(
  zone: QuestionZone,
  topic?: LessonTopic,
  maxCount: number = GAME_RULES.QUESTIONS_PER_SESSION,
  zoneId?: string
): Promise<Question[]> {
  if (!isFirebaseConfigured || !db) {
    const pool = filterPool(getMergedLocalBank(), zone, topic, zoneId);
    return shuffleItems(pool).slice(0, maxCount);
  }

  const constraints: QueryConstraint[] = [where('zone', '==', zone)];
  if (zone === 'lesson' && topic) {
    constraints.push(where('lessonTopic', '==', topic));
  }
  constraints.push(limit(30));

  const q = query(collection(db, QUESTIONS_COLLECTION), ...constraints);
  const snapshot = await getDocs(q);

  const fetched = snapshot.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<Question, 'id'>),
  }));

  return shuffleItems(filterPool(fetched, zone, topic, zoneId)).slice(0, maxCount);
}

/** Lấy toàn bộ ngân hàng câu hỏi cho màn hình Giáo viên */
export async function fetchAllQuestions(): Promise<Question[]> {
  if (!isFirebaseConfigured || !db) {
    return getMergedLocalBank().sort((a, b) => b.createdAt - a.createdAt);
  }

  const q = query(collection(db, QUESTIONS_COLLECTION), orderBy('createdAt', 'desc'), limit(200));
  const [snapshot, math] = await Promise.all([getDocs(q), getDocs(query(collection(db, QUESTIONS_COLLECTION),
    where('curriculumVersion', '==', MATH_CURRICULUM)))]);
  const questions = new Map([...snapshot.docs, ...math.docs].map((doc) => [doc.id, { ...doc.data(), id: doc.id } as Question]));
  return [...questions.values()].sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id));
}

function questionValues(input: CreateQuestionInput): Omit<Question, 'id' | 'createdAt' | 'createdBy'> {
  const options = input.options.map((option) => option.trim());
  const hintLevel1 = input.sourceSha256 ? input.hintLevel1?.trim() : validHint(input.hintLevel1, options);
  const hintLevel2 = input.sourceSha256 ? input.hintLevel2?.trim() : validHint(input.hintLevel2, options);
  if ((input.hintLevel1?.trim() && !hintLevel1) || (input.hintLevel2?.trim() && !hintLevel2)) {
    throw new Error('Gợi ý phải hướng dẫn suy nghĩ và tránh nêu trực tiếp đáp án.');
  }
  const lessonTopic = input.zone === 'lesson' ? input.lessonTopic ?? 'Toán học'
    : input.zone === 'synthesis' ? 'Tổng hợp' : undefined;
  return {
    zone: input.zone,
    ...(input.zoneId ? { zoneId: input.zoneId, lessonId: input.zoneId } : {}),
    ...(lessonTopic ? { lessonTopic } : {}),
    difficulty: input.difficulty, prompt: input.prompt.trim(), options, correctIndex: input.correctIndex,
    ...(input.curriculumVersion ? { curriculumVersion: input.curriculumVersion } : {}),
    ...(input.status ? { status: input.status, active: input.status === 'active' } : {}),
    ...(input.blocks ? { blocks: input.blocks } : {}),
    ...(input.explanation?.trim() ? { explanation: input.explanation.trim() } : {}),
    ...(hintLevel1 ? { hintLevel1 } : {}),
    ...(hintLevel2 ? { hintLevel2 } : {}),
  };
}

/** Giáo viên / Admin thêm câu hỏi mới phân loại theo khu vực */
export async function createQuestion(input: CreateQuestionInput): Promise<Question> {
  const payload: Omit<Question, 'id'> = { ...questionValues(input), createdBy: input.createdBy ?? 'teacher', createdAt: Date.now() };
  if (!isFirebaseConfigured || !db) {
    const created: Question = { id: `local-q-${Date.now()}`, ...payload };
    saveLocalCustomQuestions([created, ...getLocalCustomQuestions()]);
    return created;
  }
  const docRef = await addDoc(collection(db, QUESTIONS_COLLECTION), payload);
  return { id: docRef.id, ...payload };
}

export async function updateQuestion(questionId: string, input: CreateQuestionInput): Promise<void> {
  const values = questionValues(input);
  if (!isFirebaseConfigured || !db) {
    const current = getLocalCustomQuestions();
    const prior = getMergedLocalBank().find((item) => item.id === questionId);
    const updated = { id: questionId, ...values, createdBy: prior?.createdBy ?? input.createdBy ?? 'teacher', createdAt: prior?.createdAt ?? Date.now() };
    saveLocalCustomQuestions([updated, ...current.filter((item) => item.id !== questionId)]);
    return;
  }
  await updateDoc(doc(db, QUESTIONS_COLLECTION, questionId), {
    ...values, updatedAt: Date.now(),
    zoneId: values.zoneId ?? deleteField(), lessonId: values.lessonId ?? deleteField(),
    lessonTopic: values.lessonTopic ?? deleteField(), explanation: values.explanation ?? deleteField(),
    hintLevel1: values.hintLevel1 ?? deleteField(), hintLevel2: values.hintLevel2 ?? deleteField(),
  });
}

/** Giáo viên xóa câu hỏi */
export async function deleteQuestion(questionId: string): Promise<void> {
  if (!isFirebaseConfigured || !db) {
    const current = getLocalCustomQuestions().filter((q) => q.id !== questionId);
    saveLocalCustomQuestions(current);
    const hidden = getLocalHiddenIds();
    if (!hidden.includes(questionId)) {
      saveLocalHiddenIds([...hidden, questionId]);
    }
    return;
  }

  await deleteDoc(doc(db, QUESTIONS_COLLECTION, questionId));
}
