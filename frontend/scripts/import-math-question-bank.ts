import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { GAME_RULES } from '../src/constants/gameConfig.js';
import { MATH_CURRICULUM, MATH_REVIEW_LESSON, MATH_SOURCE_LESSONS } from '../src/types/mathBank.js';
import { readMathBank, type BankQuestion } from './math-docx.js';

type ImportRecord = { path: string; data: Record<string, unknown> };
type Backup = { projectId: string; emulator: string | null; records: ImportRecord[]; created: ImportRecord[] };
const root = fileURLToPath(new URL('../..', import.meta.url));
const out = join(root, 'data', 'question-bank', 'math');
const json = (data: unknown) => `${JSON.stringify(data, null, 2)}\n`;
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).sort(([left], [right]) => left.localeCompare(right))
      .map(([key, field]) => [key, canonical(field)]));
  }
  return value;
}
const same = (left: unknown, right: unknown) => json(canonical(left)) === json(canonical(right));

function examRecords(questions: BankQuestion[]) {
  const records: ImportRecord[] = [];
  const count = GAME_RULES.QUESTIONS_PER_SESSION;
  for (const lessonId of [...MATH_SOURCE_LESSONS, MATH_REVIEW_LESSON]) {
    const ids = questions.filter((q) => q.active && (lessonId === MATH_REVIEW_LESSON || q.lessonId === lessonId)).map((q) => q.id);
    for (let i = 0; i < ids.length; i += count) {
      const number = 1 + i / count;
      const start = Math.min(i, Math.max(0, ids.length - count));
      records.push({ path: `exams/${MATH_CURRICULUM}-${lessonId}-${number}`,
        data: { lessonId, title: `Đề ${number}`, isActive: true, curriculumVersion: MATH_CURRICULUM, questionIds: ids.slice(start, start + count) } });
    }
  }
  return records;
}

async function main() {
  const { values } = parseArgs({ options: {
    'dry-run': { type: 'boolean' }, apply: { type: 'boolean' }, rollback: { type: 'boolean' },
    'source-dir': { type: 'string' }, 'project-id': { type: 'string' }, 'approve-report': { type: 'string' },
    backup: { type: 'string' },
  } });
  if ([values['dry-run'], values.apply, values.rollback].filter(Boolean).length !== 1) {
    throw new Error('Chọn đúng một chế độ: --dry-run, --apply hoặc --rollback.');
  }
  const projectId = values['project-id'];
  const emulator = process.env.FIRESTORE_EMULATOR_HOST ?? null;
  let plan: ImportRecord[] = [];
  if (!values.rollback) {
    const { questions, assets, report } = await readMathBank(resolve(values['source-dir'] ?? join(homedir(), 'Downloads')));
    const exams = examRecords(questions);
    const reportJson = json({ ...report, fixedExams: exams.length, questionBankSha256: hash(json(questions)),
      examsSha256: hash(json(exams)) });
    const approval = hash(reportJson);
    if (values['dry-run']) {
      await mkdir(out, { recursive: true });
      const images = join(root, 'frontend', 'public', 'assets', 'question-bank', 'math');
      await mkdir(images, { recursive: true });
      await Promise.all([...assets].map(([file, image]) => writeFile(join(images, file), image)));
      await writeFile(join(out, 'questions.json'), json(questions));
      await writeFile(join(out, 'exams.json'), json(exams.map(({ path, data }) => ({ id: path.split('/')[1], ...data }))));
      await writeFile(join(out, 'report.json'), reportJson);
      console.log(`Dry-run: ${report.total} câu, ${report.active} hợp lệ, ${report.needsReview} cần xác minh, ${assets.size} ảnh, ${exams.length} đề. SHA‑256 báo cáo: ${approval}`);
      return;
    }
    if (!emulator && values['approve-report'] !== approval) throw new Error(`Cần xác nhận SHA‑256 báo cáo ${approval} trước khi ghi Firebase.`);
    plan = [...questions.map((data) => ({ path: `questions/${data.id}`, data })), ...exams];
  }

  if (!projectId || !/^[a-z][a-z0-9-]{4,29}$/.test(projectId)) throw new Error('Cần --project-id với Firebase Project ID chính xác.');
  if (emulator && (!/^(127\.0\.0\.1|localhost):\d+$/.test(emulator) || !projectId.startsWith('demo-'))) {
    throw new Error('Firestore Emulator phải ở máy local và dùng project demo-.');
  }
  if (!emulator && process.env.FIREBASE_PROJECT_ID !== projectId) throw new Error('FIREBASE_PROJECT_ID phải trùng --project-id.');
  const { applicationDefault, cert, initializeApp, deleteApp } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  let raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!emulator && !raw && process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    raw = await readFile(process.env.GOOGLE_APPLICATION_CREDENTIALS, 'utf8');
  }
  let serviceAccount;
  if (!emulator && raw) {
    try { serviceAccount = JSON.parse(raw); } catch { throw new Error('Tệp thông tin xác thực Firebase không phải JSON hợp lệ.'); }
    if (serviceAccount?.project_id !== projectId) throw new Error('Project ID của tài khoản dịch vụ không trùng dự án đích.');
  }
  const app = initializeApp(emulator ? { projectId } : { projectId, credential: serviceAccount ? cert(serviceAccount) : applicationDefault() });
  const db = getFirestore(app);
  try {
    if (values.rollback) {
      if (!values.backup) throw new Error('Cần --backup trỏ đến file sao lưu của lần apply.');
      const backup = JSON.parse(await readFile(values.backup, 'utf8')) as Backup;
      if (backup.projectId !== projectId || backup.emulator !== emulator || !Array.isArray(backup.created) ||
        backup.created.some(({ path }) => !/^(questions\/math-|exams\/math-bank-v1-zone-lesson-)/.test(path))) {
        throw new Error('File sao lưu không khớp dự án hoặc ngân hàng.');
      }
      if (!backup.created.length) { console.log('Lần import này không tạo dữ liệu mới.'); return; }
      const removed = await db.runTransaction(async (tx) => {
        const docs = await tx.getAll(...backup.created.map(({ path }) => db.doc(path)));
        let count = 0;
        for (const [index, doc] of docs.entries()) {
          if (same(doc.data(), backup.created[index].data)) { tx.delete(doc.ref); count++; }
        }
        return count;
      });
      console.log(`Rollback đã gỡ ${removed}/${backup.created.length} bản ghi nguyên vẹn của lần import.`);
      return;
    }

    const backupPath = resolve(values.backup ?? join(homedir(), `educity-math-backup-${Date.now()}.json`));
    const refs = plan.map(({ path }) => db.doc(path));
    const docs = await db.getAll(...refs);
    const originals: ImportRecord[] = [];
    const created: ImportRecord[] = [];
    const now = Date.now();
    for (const [index, row] of plan.entries()) {
      const previous = docs[index].data();
      if (previous) {
        if (previous.curriculumVersion !== MATH_CURRICULUM) throw new Error(`Trùng ID với dữ liệu chương trình khác: ${row.path}`);
        originals.push({ path: row.path, data: previous });
      } else {
        created.push({ path: row.path, data: { ...row.data, createdAt: now, updatedAt: now, createdBy: 'system' } });
      }
    }
    const backup: Backup = { projectId, emulator, records: originals, created };
    await mkdir(dirname(backupPath), { recursive: true });
    await writeFile(backupPath, json(backup), { flag: 'wx' });
    if (created.length) {
      const batch = db.batch();
      for (const row of created) batch.create(db.doc(row.path), row.data);
      await batch.commit();
    }
    const verify = await db.getAll(...refs);
    if (verify.some((doc) => !doc.exists || doc.get('curriculumVersion') !== MATH_CURRICULUM)) throw new Error('Thiếu bản ghi sau import.');
    const questionCount = (await db.collection('questions').where('curriculumVersion', '==', MATH_CURRICULUM).get()).size;
    console.log(`Đã kiểm tra ${verify.length} bản ghi trong kế hoạch và ${questionCount} câu của chương trình. Tạo ${created.length}, giữ ${originals.length}. Sao lưu: ${backupPath}`);
  } finally {
    await db.terminate();
    await deleteApp(app);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Import thất bại.');
  process.exitCode = 1;
});
