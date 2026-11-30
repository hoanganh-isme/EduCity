import { getAdminFirestore } from '../config/firebase';
import { SEED_QUESTIONS } from '../data/seedQuestions';

async function runSeed() {
  const db = getAdminFirestore();
  const batch = db.batch();

  for (const question of SEED_QUESTIONS) {
    const ref = db.collection('questions').doc(question.id);
    const { id: _id, ...payload } = question;
    batch.set(ref, payload, { merge: true });
  }

  await batch.commit();
  console.log(`Đã seed thành công ${SEED_QUESTIONS.length} câu hỏi vào Firestore!`);
}

runSeed().catch((err) => {
  console.error('Seed thất bại:', err.message);
  process.exit(1);
});
