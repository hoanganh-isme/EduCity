import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { firebaseAdmin } from '../server/firebaseAdmin';
import { MATH_CURRICULUM } from '../src/types/mathBank';
import { defaultBoardTiles, noBoardEffect } from '../src/types/board';

test('mobile account and gameplay flows work with Firebase Auth and Firestore', { timeout: 100_000 }, async () => {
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
  seed.set(db.doc('game_settings/board'), {
    tiles: defaultBoardTiles.map((tile) => ({ ...tile, kind: 'challenge' })),
    challenges: [{ id: 'browser-board', prompt: 'Hãy phân loại rác.', situation: 'Rác xuất hiện trong thành phố.',
      options: ['Chọn tái chế', 'Trộn rác', 'Đốt rác', 'Bỏ ra đường'], correctIndex: 0,
      reward: { ...noBoardEffect, coins: 25 }, active: true }],
    events: [],
  });
  for (const id of ['browser-first', 'browser-second']) {
    seed.set(db.doc(`questions/${id}`), {
      zoneId: zone, lessonId: zone, zone: 'lesson', lessonTopic: 'Toán học', difficulty: 'easy', curriculumVersion: MATH_CURRICULUM,
      prompt: `Câu hỏi giả lập ${id}`, options: ['Đúng', 'Sai', 'Phương án C', 'Phương án D'],
      correctIndex: 0, explanation: 'Lời giải giả lập.', hintLevel1: 'Hãy đọc lại các điều kiện.',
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
      await page.goto(new URL('?graphics=classic', base).href);
      await page.getByLabel(/Tên tài khoản/).fill(username);
      await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
      await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
      await page.getByRole('button', { name: /TÌM THÀNH PHẦN/ }).click();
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
      await page.getByRole('button', { name: /TÌM THÀNH PHẦN/ }).click();
      await page.getByRole('button', { name: 'Bắt đầu hoặc tiếp tục' }).click();
      await page.getByRole('button', { name: 'B. Sai' }).click();
      await page.getByRole('button', { name: 'Xác nhận đáp án' }).click();
      await page.getByRole('button', { name: 'Gợi ý miễn phí' }).click();
      await page.getByText('Gợi ý: Hãy đọc lại các điều kiện.').waitFor();
      await page.reload();
      await page.getByText('Gợi ý: Hãy đọc lại các điều kiện.').waitFor();
      await page.getByRole('button', { name: 'A. Đúng' }).click();
      await page.getByRole('button', { name: 'Trả lời lại' }).click();
      await page.getByRole('button', { name: 'Câu tiếp theo' }).click();
      await page.getByRole('button', { name: 'Bỏ qua' }).click();
      await page.getByRole('button', { name: 'Nộp bài', exact: true }).click();
      await page.getByRole('heading', { name: /Đã nộp bài · 1\/2/ }).waitFor();
      await page.getByRole('button', { name: 'Về bản đồ đảo' }).click();
      await db.doc('game_settings/quiz_timing').update({ defaultSeconds: 10 });
      await page.getByRole('button', { name: /TÌM THÀNH PHẦN/ }).click();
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

      await db.doc(`students/${uid}`).update({ coins: 150, diamonds: 8, greenIndex: 40, diceTurns: 2, litter: { [zone]: 2 } });
      await page.getByRole('button', { name: 'Làm mới', exact: true }).click();
      await page.getByText('40% Xanh', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Cửa hàng & Túi đồ' }).click();
      const shop = page.getByRole('dialog', { name: 'Vật phẩm môi trường' });
      await shop.getByRole('article').filter({ hasText: 'Bộ dụng cụ nhặt rác' }).getByRole('button', { name: 'Mua 5 💎' }).click();
      await shop.getByText('Vật phẩm đã vào túi đồ.').waitFor();
      await shop.getByRole('button', { name: 'Túi đồ' }).click();
      await shop.getByRole('button', { name: 'Dọn rác' }).click();
      await shop.getByText('Đã sử dụng vật phẩm.').waitFor();
      await shop.getByRole('button', { name: 'Đóng' }).click();
      assert.equal((await db.doc(`students/${uid}`).get()).get(`litter.${zone}`), 0);

      await page.getByRole('button', { name: 'Xây #1', exact: true }).click();
      await page.getByRole('button', { name: /30 xu · 1 phút/ }).click();
      await page.getByRole('heading', { name: 'Đang thi công lên Lv.1' }).waitFor();
      await page.getByRole('button', { name: /Hoàn thành sớm/ }).click();
      await page.getByText('Đã hoàn thành công trình!', { exact: true }).waitFor();
      assert.equal((await db.doc(`students/${uid}`).get()).get('buildings')[0].level, 1);
      await page.getByRole('button', { name: 'Đóng quản lý công trình' }).click();

      await page.getByRole('button', { name: /Board Game/ }).click();
      await page.getByRole('button', { name: 'TUNG XÚC XẮC' }).click();
      await page.getByRole('heading', { name: 'Thử thách môi trường' }).waitFor();
      await page.getByRole('button', { name: 'Chọn tái chế' }).click();
      await page.getByText('Đúng rồi! Đã nhận thưởng thử thách.').waitFor();

      const signup = await browser.newPage({ viewport: { width: 390, height: 844 } });
      const newUsername = `signup-${now}`;
      await signup.goto(base);
      await signup.getByRole('button', { name: 'Đăng ký', exact: true }).click();
      await signup.getByLabel(/Tên tài khoản/).fill(newUsername);
      await signup.getByLabel('Tên người dùng').fill('Thành phố mới');
      await signup.getByLabel('Số điện thoại').fill('0900000000');
      await signup.getByLabel('Mật khẩu', { exact: true }).fill(password);
      await signup.getByLabel('Nhập lại mật khẩu').fill(password);
      await signup.getByRole('button', { name: 'Đăng ký', exact: true }).click();
      await signup.locator('[data-lesson-site="zone-lesson-6"]').waitFor();
      const account = await auth.getUserByEmail(`${newUsername}@login.educity.app`);
      const [newUser, newCity] = await db.getAll(db.doc(`users/${account.uid}`), db.doc(`students/${account.uid}`));
      assert.equal(newUser.get('role'), 'student');
      assert.equal(newCity.get('name'), 'Thành phố mới');

      const oldAdmin = await auth.createUser({ email: 'admin@login.educity.app', password });
      await db.doc(`users/${oldAdmin.uid}`).set({ role: 'admin', username: 'admin' });
      await auth.deleteUser(oldAdmin.uid);
      const newAdmin = await auth.createUser({ email: 'admin@login.educity.app', password });
      const staff = await browser.newPage({ viewport: { width: 390, height: 844 } });
      await staff.goto(base);
      await staff.getByRole('button', { name: 'Chuyển sang trang đăng nhập Giáo viên' }).click();
      await staff.getByLabel(/Tên tài khoản/).fill('admin');
      await staff.getByLabel('Mật khẩu', { exact: true }).fill(password);
      const staffLogin = staff.getByRole('button', { name: 'Đăng nhập trang Giáo viên' });
      await staffLogin.click();
      await staff.getByText('Tài khoản này chưa được cấp quyền Giáo viên hoặc Quản trị viên.').waitFor();
      await db.doc(`users/${newAdmin.uid}`).set({ role: 'admin', username: 'admin' });
      await staffLogin.click();
      await staff.getByRole('button', { name: /Ngân hàng câu hỏi/ }).waitFor();
    } finally {
      await browser.close();
    }
  } finally {
    await vite.close();
    await db.terminate();
  }
});
