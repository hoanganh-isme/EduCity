import type { Firestore } from 'firebase-admin/firestore';
import { defaultHintPolicy, type HintPolicy } from '../src/types/timedQuiz.js';
import { integer } from './citySettings.js';

export const HINT_PATH = 'game_settings/hints';

export function readHintPolicy(data?: Partial<HintPolicy>): HintPolicy {
  return { ...defaultHintPolicy, ...data };
}

export async function saveHintPolicy(db: Firestore, input: Record<string, unknown>) {
  const policy: HintPolicy = { freePerQuestion: integer(input.freePerQuestion, 0, 1) as 0 | 1,
    paidCost: integer(input.paidCost, 1, 1000), maxPaidQuestions: integer(input.maxPaidQuestions, 0, 2) };
  await db.doc(HINT_PATH).set(policy);
  return policy;
}
