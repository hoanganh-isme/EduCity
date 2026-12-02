import AdmZip from 'adm-zip';
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { extname, join, posix } from 'node:path';
import { DOMParser, type Element } from '@xmldom/xmldom';
import type { Question } from '../src/types/game.js';
import { MATH_CURRICULUM, type QuestionBlock } from '../src/types/mathBank.js';

const sources = [
  ['c1630c9443a1cd80b3c9c7fc306ba712c0e83934c959b77e5661d7b0dd3e94cb', 'BẢNG NHÂN 6', 40],
  ['be8f431322b842de8b0326883b9fdd6723d111a11f9ef43ba2edf16710b688a4', 'BẢNG NHÂN 7', 40],
  ['f2e89efa7767be1caac8290a07ea174f2cd44028b017c5419600341d58bbbabe', 'BẢNG NHÂN, CHIA 8', 19],
  ['65ac2863eb21ef652708ea222da67267c6cdbdcea90b032fc039ad371b47176d', 'BẢNG NHÂN, CHIA 9', 20],
  ['d803a32c89fab89d10465e35ef0451d28d03b59086e1ab6a6e6292bbc57f0f65', '10 câu hỏi', 12],
  ['96032f3d7ab0d9483c459fd33792b42ea22a0ad2ac03bb783f1728496c31fe42', 'Tìm thành phần trong phép nhân, phép chia', 29],
] as const;

// Independent calculations and visual checks for these exact source revisions.
const calculated: Record<string, readonly (number | string)[]> = {
  mul6: [36,30,24,42,48,54,18,60,36,60,3,28,12,2,39,18,72,53,18,36],
  div6: [6,7,4,8,9,10,5,3,2,6,3,36,12,2,39,30,72,53,18,36],
  mul7: [28,42,35,56,49,63,21,70,42,56,57,55,21,40,43,42,84,62,43,42],
  div7: [4,6,5,8,9,10,7,3,2,11,3,7,3,3,2,42,10,10,3,8],
  review8: [...'BCBACBCCCA' + 'CCCCCBBCB'],
  review9: [...'BCBCCCBBCA' + 'BCBCBBCBBC'],
  fraction: [...'CCBDDCCAADAC'],
  components: [...'BACBACBBBA' + 'BBACABBABB' + 'BCABCABCA'],
};

const explanations: Record<string, { finding: string; proposal: string }> = {
  'math-mul7-q11': { finding: '7 × 7 + 8 = 57. Không phương án nào có 57.', proposal: 'Thay một phương án bằng 57 chỗ.' },
  'math-fraction-q05': { finding: 'Hình 1 còn 5/6 chiếc bánh. Hình 4 còn 1/6. Gợi ý cũng mô tả 5/6 ở Hình 1.', proposal: 'Xác nhận D nếu hỏi phần còn lại bằng 1/6, rồi sửa gợi ý.' },
  'math-fraction-q06': { finding: 'Chỉ hình C và D có 3 phần bằng nhau, trong đó một phần được tô. Hình B chia không đều.', proposal: 'Xác nhận phương án C, Hình C và D.' },
};

type Draft = { number: number; topic: string; section: string; group: string; blocks: QuestionBlock[];
  options: string[]; hints: string[]; marked?: string };
export type BankQuestion = Omit<Question, 'createdAt' | 'createdBy'> & {
  curriculumVersion: string; status: 'active' | 'needsReview'; active: boolean; topic: string; section: string;
  questionNumber: number; sourceFile: string; sourceSha256: string; sourceQuestionNumber: number;
  blocks: QuestionBlock[]; sourceAnswer: string | null;
};

const letters = 'ABCD';
const children = (node: Element, name?: string) => Array.from(node.childNodes)
  .filter((child): child is Element => child.nodeType === 1 && (!name || (child as Element).localName === name));
const child = (node: Element, name: string) => children(node, name)[0];
const attr = (node: Element | undefined, name: string) => node?.getAttribute(name) ?? '';
const clean = (value: string) => value.replace(/[\u200b\ufeff]/g, '').replace(/\s+/g, ' ').trim().normalize('NFC');

function textOf(node: Element): string {
  if (node.localName === 't') return node.textContent ?? '';
  if (node.localName === 'tab' || node.localName === 'br') return '\t';
  if (node.localName === 'f') return `${textOf(child(node, 'num'))}/${textOf(child(node, 'den'))}`;
  return children(node).map(textOf).join('');
}

function xml(zip: AdmZip, file: string) {
  const bytes = zip.readFile(file);
  if (!bytes) throw new Error(`Thiếu ${file}`);
  return new DOMParser().parseFromString(bytes.toString('utf8'), 'application/xml');
}

function redText(node: Element) {
  return clean(Array.from(node.getElementsByTagName('w:r')).filter((run) =>
    attr(child(child(run, 'rPr') ?? run, 'color'), 'w:val').toLowerCase() === 'ff0000').map(textOf).join(' '));
}

function tableRows(table: Element, numbering: Map<string, string>) {
  const counts = new Map<string, number>();
  return children(table, 'tr').map((row) => ({ cells: children(row, 'tc').map((cell) =>
    children(cell, 'p').map((p) => {
      const value = clean(textOf(p));
      const numId = attr(child(child(child(p, 'pPr') ?? p, 'numPr') ?? p, 'numId'), 'w:val');
      const format = numbering.get(numId);
      if (!format) return value;
      const index = (counts.get(numId) ?? 0) + 1;
      counts.set(numId, index);
      return `${format === 'lowerLetter' ? String.fromCharCode(96 + index) : index}. ${value}`;
    }).join('\n').trim()) }));
}

function parseNumbering(zip: AdmZip) {
  const numbering = new Map<string, string>();
  if (!zip.getEntry('word/numbering.xml')) return numbering;
  const root = xml(zip, 'word/numbering.xml').documentElement!;
  const formats = new Map(children(root, 'abstractNum').map((entry) => [attr(entry, 'w:abstractNumId'),
    attr(child(child(entry, 'lvl') ?? entry, 'numFmt'), 'w:val')]));
  for (const entry of children(root, 'num')) {
    const format = formats.get(attr(child(entry, 'abstractNumId'), 'w:val'));
    if (format === 'decimal' || format === 'lowerLetter') numbering.set(attr(entry, 'w:numId'), format);
  }
  return numbering;
}

function parseDocument(bytes: Buffer, lesson: number, assets: Map<string, Buffer>) {
  const zip = new AdmZip(bytes);
  const body = Array.from(xml(zip, 'word/document.xml').getElementsByTagName('w:body'))[0];
  const nodes = children(body);
  const numbering = parseNumbering(zip);
  const title = clean(textOf(nodes[0]));
  const rels = Array.from(xml(zip, 'word/_rels/document.xml.rels').getElementsByTagName('Relationship'));
  const questionList: Draft[] = [];
  const answerTable = new Map<number, string>();
  let group = ['mul6', 'mul7', 'review8', 'review9', 'fraction', 'components'][lesson - 1];
  let topic = lesson === 5 ? 'Một phần mấy' : title.replace(/^(?:BÀI|BỘ)\s*\d+\.\s*|^Bài\s*\d+:\s*/iu, '');
  let section = topic;
  let current: Draft | undefined;
  let hint = -1;
  let answers = false;

  for (const node of nodes.slice(1)) {
    const raw = textOf(node);
    const value = clean(raw);
    if (node.localName === 'tbl') {
      const rows = tableRows(node, numbering);
      if (answers) {
        for (const { cells } of rows.slice(1)) {
          for (let i = 0; i + 1 < cells.length; i += 2) if (/^\d+$/.test(cells[i])) answerTable.set(Number(cells[i]), cells[i + 1]);
        }
      } else if (current) current.blocks.push({ kind: 'table', rows });
      continue;
    }
    if (node.localName !== 'p') continue;
    if (/^ĐÁP ÁN$/iu.test(value)) { answers = true; continue; }
    if (/^(?:BỘ.*BẢNG CHIA)\s+[67]$/iu.test(value)) {
      group = `div${lesson + 5}`;
      topic = `Bảng chia ${lesson + 5}`;
      current = undefined;
      continue;
    }
    if (/^Phần (?:[12]|I{1,3})\.|^IV\. Một số dạng toán khác/iu.test(value)) {
      section = value;
      current = undefined;
      continue;
    }
    const heading = /^(?:Câu\s+(\d+)\s*[.:]|(\d+)\.)(?:\s+|$)(.*)$/iu.exec(value);
    if (heading && (heading[1] || lesson === 5)) {
      current = { number: Number(heading[1] ?? heading[2]), topic, section, group, blocks: [], options: [], hints: [] };
      questionList.push(current);
      hint = -1;
      if (heading[3]) current.blocks.push({ kind: 'text', text: heading[3] });
      continue;
    }
    if (lesson === 5 && !current && value && !answers) {
      current = { number: 1, topic, section, group, blocks: [], options: [], hints: [] };
      questionList.push(current);
    }
    if (!current || answers) continue;

    const id = `math-${current.group}-q${String(current.number).padStart(2, '0')}`;
    for (const drawing of Array.from(node.getElementsByTagName('a:blip'))) {
      const rel = rels.find((entry) => attr(entry, 'Id') === attr(drawing, 'r:embed'));
      if (!rel || attr(rel, 'TargetMode') === 'External') throw new Error(`${id}: ảnh thiếu relationship nội bộ`);
      const path = posix.normalize(posix.join('word', attr(rel, 'Target')));
      const image = zip.readFile(path);
      if (!path.startsWith('word/media/') || !image || !/\.(png|jpe?g)$/i.test(path)) throw new Error(`${id}: ảnh không hợp lệ`);
      const filename = `${id}-${current.blocks.filter(({ kind }) => kind === 'image').length + 1}${extname(path)}`;
      assets.set(filename, image);
      current.blocks.push({ kind: 'image', src: `/assets/question-bank/math/${filename}`, alt: `Hình minh họa câu ${current.number}` });
    }
    if (!value || value === '.') continue;
    const direct = /^Đáp án\s+([A-D])$/iu.exec(value);
    if (direct) { current.marked = direct[1].toUpperCase(); continue; }
    const hintMatches = [...value.matchAll(/Gợi ý\s*([12])?\s*:/giu)];
    if (hintMatches[0]?.index === 0) {
      for (const [index, found] of hintMatches.entries()) {
        hint = found[1] ? Number(found[1]) - 1 : current.hints[0] ? 1 : 0;
        current.hints[hint] = clean(value.slice(found.index + found[0].length, hintMatches[index + 1]?.index));
      }
      continue;
    }
    const choices = [...raw.matchAll(/(?:^|\t+)\s*([A-D])[.)]\s*/g)];
    const unlabelled = lesson === 5 && [1, 2, 7].includes(current.number) && current.options.length < 4 &&
      current.blocks.some(({ kind }) => kind === 'image') || lesson === 6 && [10, 20, 25].includes(current.number) &&
      current.options.length < 3 && hint < 0;
    if (choices.length && choices[0].index === 0) {
      for (const [index, found] of choices.entries()) {
        if (found[1] !== letters[current.options.length]) throw new Error(`${id}: nhãn phương án không theo thứ tự`);
        current.options.push(clean(raw.slice(found.index + found[0].length, choices[index + 1]?.index)));
      }
      if (redText(node)) current.marked = choices[0][1];
    } else if (unlabelled && hint < 0) {
      if (redText(node)) current.marked = letters[current.options.length];
      current.options.push(value);
    } else if (hint >= 0) {
      current.hints[hint] = [current.hints[hint], value].filter(Boolean).join('\n');
    } else {
      current.blocks.push({ kind: 'text', text: value });
    }
  }
  for (const question of questionList) question.marked ??= answerTable.get(question.number);
  const answerCount = lesson === 6 ? answerTable.size : 0;
  if (lesson === 6 && answerCount !== 29) throw new Error('Bảng đáp án Bài 6 phải có đủ 29 câu.');
  return { title, questions: questionList, formulas: body.getElementsByTagName('m:oMath').length,
    tables: body.getElementsByTagName('w:tbl').length, answerCount };
}

export async function readMathBank(sourceDir: string) {
  const files = new Map<string, { name: string; bytes: Buffer }>();
  const assets = new Map<string, Buffer>();
  const manifest = [];
  const issues = [];
  const questions: BankQuestion[] = [];
  for (const name of await readdir(sourceDir)) {
    if (extname(name).toLowerCase() !== '.docx' || name.startsWith('~$') || !name.normalize('NFC').startsWith('NỘI DUNG')) continue;
    const bytes = await readFile(join(sourceDir, name));
    files.set(createHash('sha256').update(bytes).digest('hex'), { name, bytes });
  }
  for (const [index, [checksum, expectedTitle, expectedCount]] of sources.entries()) {
    const source = files.get(checksum);
    if (!source) throw new Error(`Thiếu tệp của Bài ${index + 1} có SHA‑256 ${checksum}. Kiểm tra cả tên tệp có khoảng trắng.`);
    const lessonId = `zone-lesson-${index + 1}`;
    const beforeAssets = assets.size;
    const parsed = parseDocument(source.bytes, index + 1, assets);
    if (!parsed.title.includes(expectedTitle) || parsed.questions.length !== expectedCount) {
      throw new Error(`${source.name}: tiêu đề hoặc số câu không khớp (${parsed.questions.length}/${expectedCount}).`);
    }
    for (const item of parsed.questions) {
      const id = `math-${item.group}-q${String(item.number).padStart(2, '0')}`;
      const prompt = item.blocks.flatMap((block) => block.kind === 'text' ? [block.text] : []).join('\n');
      if (id === 'math-fraction-q10') item.options = [...letters].map((label) => `Hình ${label}`);
      if (!prompt || ![3,4].includes(item.options.length) || item.options.some((option) => !option) ||
        item.hints.some((hint) => hint.length > 600) || questions.some((question) => question.id === id)) {
        throw new Error(`${id}: nội dung, phương án, gợi ý hoặc ID không hợp lệ (${JSON.stringify(item.options)}).`);
      }
      const answer = calculated[item.group]?.[item.number - 1];
      if (answer === undefined) throw new Error(`${id}: chưa đối chiếu đáp án.`);
      const matches = item.options.flatMap((option, optionIndex) => typeof answer === 'number'
        ? (Number(/^\d+/.exec(option)?.[0]) === answer ? [optionIndex] : [])
        : (letters[optionIndex] === answer ? [optionIndex] : []));
      const mismatch = item.marked && (matches.length !== 1 || item.marked !== letters[matches[0]]);
      const issue = explanations[id] ?? (matches.length !== 1 || mismatch ? {
        finding: matches.length === 0 ? `Không có phương án khớp với kết quả đã kiểm tra (${answer}).`
          : matches.length > 1 ? `Có nhiều phương án khớp với kết quả ${answer}.` : 'Đáp án đánh dấu khác với kết quả đã đối chiếu.',
        proposal: 'Giáo viên xác minh lại đề và đánh dấu phương án đúng trước khi bật câu hỏi.',
      } : undefined);
      if (issue) issues.push({ id, sourceFile: source.name, number: item.number, prompt, options: item.options,
        sourceAnswer: item.marked ?? null, calculated: answer, ...issue });
      questions.push({ id, lessonId, zoneId: lessonId, zone: 'lesson', lessonTopic: 'Toán học',
        difficulty: /Thử thách/iu.test(item.section) ? 'hard' : 'medium', curriculumVersion: MATH_CURRICULUM,
        status: issue ? 'needsReview' : 'active', active: !issue, topic: item.topic, section: item.section,
        questionNumber: item.number, sourceQuestionNumber: item.number, sourceFile: source.name, sourceSha256: checksum,
        sourceAnswer: item.marked ?? null, prompt, options: item.options, correctIndex: issue ? -1 : matches[0], blocks: item.blocks,
        ...(item.hints[0] ? { hintLevel1: item.hints[0] } : {}), ...(item.hints[1] ? { hintLevel2: item.hints[1] } : {}),
      });
    }
    manifest.push({ lessonId, file: source.name, title: parsed.title, sha256: checksum, count: parsed.questions.length,
      images: assets.size - beforeAssets, tables: parsed.tables, formulas: parsed.formulas, answerRows: parsed.answerCount });
  }
  if (questions.length !== 160 || assets.size !== 11 || manifest.reduce((sum, entry) => sum + entry.tables, 0) !== 4 ||
    manifest.reduce((sum, entry) => sum + entry.formulas, 0) !== 33) throw new Error('Số lượng câu, ảnh, bảng hoặc công thức không khớp bản nguồn.');
  return { questions, assets, report: { curriculumVersion: MATH_CURRICULUM, manifest, total: questions.length,
    active: questions.filter(({ active }) => active).length, needsReview: issues.length, issues } };
}
