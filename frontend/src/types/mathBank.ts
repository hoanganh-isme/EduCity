export const MATH_CURRICULUM = 'math-bank-v1';
export const MATH_REVIEW_LESSON = 'zone-lesson-7';
export const MATH_SOURCE_LESSONS = Array.from({ length: 6 }, (_, index) => `zone-lesson-${index + 1}`);

export type QuestionBlock =
  | { kind: 'text'; text: string }
  | { kind: 'image'; src: string; alt: string }
  | { kind: 'table'; rows: { cells: string[] }[] };

export function completionKey(lessonId: string, curriculum?: string) {
  return curriculum ? `${curriculum}:${lessonId}` : lessonId;
}

export function mathCompletions(values: string[] = []) {
  const prefix = `${MATH_CURRICULUM}:`;
  return values.filter((id) => id.startsWith(prefix)).map((id) => id.slice(prefix.length));
}
