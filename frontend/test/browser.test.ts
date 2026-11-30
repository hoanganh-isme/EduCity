import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { firebaseAdmin } from '../server/firebaseAdmin';

test('mobile quiz keeps its deadline after reload and shows skipped questions after submission', { timeout: 75_000 }, async () => {
  assert.match(process.env.FIRESTORE_EMULATOR_HOST ?? '', /^(127\.0\.0\.1|localhost):\d+$/);
  assert.match(process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '', /^(127\.0\.0\.1|localhost):\d+$/);
  Object.assign(process.env, {
    FIREBASE_PROJECT_ID: 'demo-educity',
    VITE_USE_FIREBASE_EMULATORS: 'true',
    VITE_FIREBASE_PROJECT_ID: 'demo-educity',
    VITE_FIREBASE_API_KEY: 'demo-key',
    VITE_FIREBASE_APP_ID: 'demo-app',
  });
  const executablePath = process.env.EDUCITY_CHROME_PATH ??
    'C:/Program Files/Google/Chrome/Application/chrome.exe';
  assert(existsSync(executablePath), 'Set EDUCITY_CHROME_PATH to a Chromium browser executable.');
  const { auth, db } = firebaseAdmin();
  const now = Date.now();
  const username = `browser-${now}`;
  const password = 'browser-test-only';
  const { uid } = await auth.createUser({ email: `${username}@login.educity.app`, password });
  const zone = 'zone-lesson-6';
  const seed = db.batch();
  seed.set(db.doc(`users/${uid}`), { role: 'student', displayName: 'Học sinh E2E', username });
  seed.set(db.doc('game_settings/quiz_timing'), { defaultSeconds: 60, lessonSeconds: {}, examSeconds: {} });
  for (const id of ['browser-first', 'browser-second']) {
    seed.set(db.doc(`questions/${id}`), {
      zoneId: zone, zone: 'lesson', lessonTopic: 'Môi trường', difficulty: 'easy',
      prompt: `Câu hỏi giả lập ${id}`, options: ['Đúng', 'Sai', 'Phương án C', 'Phương án D'],
      correctIndex: 0, explanation: 'Lời giải giả lập.',
    });
  }
  await seed.commit();
  const vite = await createServer({ server: { host: '127.0.0.1', port: 0 } });
  try {
    await vite.listen();
    const base = vite.resolvedUrls?.local[0];
    assert(base);
    const browser = await chromium.launch({ executablePath, headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      await page.goto(base);
      await page.getByLabel(/Tên tài khoản/).fill(username);
      await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
      await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
      await page.getByRole('button', { name: /BÀI 6: KHO LƯƠNG/ }).click();
      await page.getByRole('button', { name: 'Bắt đầu hoặc tiếp tục' }).click();
      await page.getByRole('timer').waitFor();
      const pointer = db.doc(`quiz_active/${uid}`);
      const before = (await pointer.get()).get('deadlineAt');
      assert.equal(typeof before, 'number');
      await page.getByRole('button', { name: 'Bỏ qua' }).click();
      await page.getByText('Câu 2 / 2', { exact: true }).waitFor();
      await page.reload();
      await page.getByText('Câu 2 / 2', { exact: true }).waitFor();
      assert.equal((await pointer.get()).get('deadlineAt'), before);
      await page.getByRole('button', { name: 'B. Sai' }).click();
      await page.getByRole('button', { name: 'Xác nhận đáp án' }).click();
      await page.getByText('Chưa đúng. Bạn có thể bỏ qua câu này.').waitFor();
      assert.equal(await page.getByText('Lời giải giả lập.').count(), 0);
      await page.getByRole('button', { name: 'Bỏ qua' }).click();
      await page.getByRole('button', { name: 'Nộp bài', exact: true }).click();
      await page.getByRole('heading', { name: /Đã nộp bài · 0\/2/ }).waitFor();
      assert.equal(await page.getByText(/Câu [12] · Đã bỏ qua/).count(), 2);
      await page.getByRole('button', { name: 'Về bản đồ đảo' }).click();
      await db.doc('game_settings/quiz_timing').update({ defaultSeconds: 10 });
      await page.getByRole('button', { name: /BÀI 6: KHO LƯƠNG/ }).click();
      await page.getByRole('button', { name: 'Bắt đầu hoặc tiếp tục' }).click();
      await page.getByRole('timer').waitFor();
      const active = (await pointer.get()).get('sessionId');
      await page.getByRole('button', { name: 'Đóng bài làm' }).click();
      await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
      let timedOut = false;
      for (let i = 0; i < 35 && !timedOut; i += 1) {
        timedOut = (await db.doc(`quiz_attempts/${active}`).get()).get('completionReason') === 'timeout';
        if (!timedOut) await new Promise((resolve) => setTimeout(resolve, 450));
      }
      assert(timedOut, 'Quiz should auto-submit while its dialog is closed.');
    } finally {
      await browser.close();
    }
  } finally {
    await vite.close();
    await db.terminate();
  }
});
