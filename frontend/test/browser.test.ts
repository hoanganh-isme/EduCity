import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { firebaseAdmin } from '../server/firebaseAdmin';
import { MATH_CURRICULUM } from '../src/types/mathBank';
import { BOARD_LAYOUT_VERSION, defaultBoardTiles, noBoardEffect } from '../src/types/board';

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
  seed.set(db.doc('game_settings/quiz_timing'), { defaultSeconds: 120, lessonSeconds: {}, examSeconds: {} });
  seed.set(db.doc('game_settings/board'), {
    layoutVersion: BOARD_LAYOUT_VERSION,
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
      correctIndex: 0, explanation: 'Lời giải giả lập.', hintLevel1: 'Hãy đọc lại các điều kiện.', hintLevel2: 'Xét từng dữ kiện theo thứ tự.',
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
      const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
      await page.goto(new URL('?graphics=classic', base).href);
      assert.equal(await page.title(), 'MATHZONE — Thành phố Toán học');
      await page.getByRole('heading', { name: 'Đăng nhập MATHZONE' }).waitFor();
      await page.getByLabel(/Tên tài khoản/).fill(username);
      await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
      await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
      await page.locator('.edu25d-camera').waitFor();
      await page.getByRole('heading', { name: 'Thành phố của em' }).waitFor();
      await page.getByRole('navigation', { name: 'Điều khiển MATHZONE' }).waitFor();
      await page.getByRole('group', { name: 'Năng lượng 20/20' }).waitFor();
      assert.equal(await page.getByRole('progressbar', { name: 'Tiến độ học tập' }).count(), 0);
      await page.getByLabel('Tài khoản', { exact: true }).click();
      assert.equal(await page.getByRole('link', { name: 'Mở giao diện cũ' }).count(), 0);
      await page.getByLabel('Tài khoản', { exact: true }).click();
      await page.getByRole('button', { name: /TÌM THÀNH PHẦN/ }).click();
      await page.getByRole('button', { name: 'Bắt đầu hoặc tiếp tục' }).click();
      await page.getByRole('timer').waitFor();
      const pointer = db.doc(`quiz_active/${uid}`);
      const before = (await pointer.get()).get('deadlineAt');
      assert.equal(typeof before, 'number');
      await page.getByRole('button', { name: 'B. Sai' }).click();
      await page.getByRole('button', { name: 'Xác nhận đáp án' }).click();
      await page.getByText('Gợi ý: Hãy đọc lại các điều kiện.').waitFor();
      assert.equal(await page.getByRole('button', { name: /Bỏ qua|Làm lại sau|Mua gợi ý/ }).count(), 0);
      await page.reload();
      await page.getByText('Gợi ý: Hãy đọc lại các điều kiện.').waitFor();
      assert.equal((await db.doc(`students/${uid}`).get()).get('energy'), 10);
      assert.equal((await pointer.get()).get('deadlineAt'), before);
      await page.getByRole('button', { name: 'C. Phương án C' }).click();
      await page.getByRole('button', { name: 'Trả lời lại' }).click();
      await page.getByRole('button', { name: /Mua gợi ý/ }).waitFor();
      assert.equal(await page.getByText('Lời giải giả lập.').count(), 0);
      await page.getByRole('button', { name: 'Làm lại sau' }).click();
      await page.getByText('1 câu chờ làm lại').waitFor();
      await page.getByRole('button', { name: 'A. Đúng' }).click();
      await page.getByRole('button', { name: 'Xác nhận đáp án' }).click();
      await page.getByRole('button', { name: 'Làm lại câu đã lưu' }).click();
      await page.getByText('Làm lại cuối bài · Câu 1 / 2').waitFor();
      await page.getByRole('button', { name: 'A. Đúng' }).click();
      await page.getByRole('button', { name: 'Trả lời lại' }).click();
      await page.getByRole('button', { name: 'Tiếp tục đến nộp bài' }).click();
      await page.getByRole('button', { name: 'Nộp bài', exact: true }).click();
      await page.getByRole('heading', { name: /Đã nộp bài · 2\/2/ }).waitFor();
      await page.getByRole('button', { name: 'Về bản đồ thành phố' }).click();
      await page.getByRole('button', { name: /TÌM THÀNH PHẦN/ }).click();
      await page.getByRole('button', { name: 'Bắt đầu hoặc tiếp tục' }).click();
      await page.getByRole('button', { name: 'B. Sai' }).click();
      await page.getByRole('button', { name: 'Xác nhận đáp án' }).click();
      await page.getByText('Gợi ý: Hãy đọc lại các điều kiện.').waitFor();
      await page.getByRole('button', { name: 'C. Phương án C' }).click();
      await page.getByRole('button', { name: 'Trả lời lại' }).click();
      await page.getByRole('button', { name: /Mua gợi ý/ }).click();
      await page.getByText('Gợi ý: Xét từng dữ kiện theo thứ tự.').waitFor();
      await page.getByRole('button', { name: 'A. Đúng' }).click();
      await page.getByRole('button', { name: 'Trả lời lại' }).click();
      await page.getByRole('button', { name: 'Câu tiếp theo' }).click();
      await page.getByRole('button', { name: 'A. Đúng' }).click();
      await page.getByRole('button', { name: 'Xác nhận đáp án' }).click();
      await page.getByRole('button', { name: 'Tiếp tục đến nộp bài' }).click();
      await page.getByRole('button', { name: 'Nộp bài', exact: true }).click();
      await page.getByRole('heading', { name: /Đã nộp bài · 2\/2/ }).waitFor();
      await page.getByRole('button', { name: 'Về bản đồ thành phố' }).click();
      await db.doc('game_settings/quiz_timing').update({ defaultSeconds: 10 });
      await db.doc(`students/${uid}`).update({ energyUpdatedAt: Date.now() - 50 * 60_000 });
      await page.getByRole('button', { name: /TÌM THÀNH PHẦN/ }).click();
      await page.getByRole('group', { name: 'Năng lượng 10/20' }).waitFor();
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

      const answer = { prompt: 'Chọn số 7.', options: ['7', '8'], correctIndex: 0 };
      await db.doc('quiz_attempts/browser-review-mixed').set({
        studentId: uid, zoneTitle: 'Ôn tập đã lưu', completedAt: Date.now(), correctCount: 2, totalQuestions: 5, coinsEarned: 10,
        answers: [
          { ...answer, questionId: 'legacy-wrong', selectedIndex: 1, isCorrect: false },
          { ...answer, questionId: 'retry-correct', selectedIndex: 0, isCorrect: true, status: 'answered',
            firstSelectedIndex: 1, firstAnswerCorrect: false, finalSelectedIndex: 0, finalAnswerCorrect: true },
          { ...answer, questionId: 'timeout', status: 'unanswered', selectedIndex: null, isCorrect: false },
          { ...answer, questionId: 'legacy-correct', selectedIndex: 0, isCorrect: true },
          { ...answer, questionId: 'legacy-skipped', status: 'skipped', selectedIndex: null, isCorrect: false },
        ],
      });

      await page.getByRole('button', { name: 'Lịch sử làm bài' }).click();
      const history = page.getByRole('dialog', { name: 'Lịch sử làm bài' });
      const mixedAttempt = history.getByRole('listitem').filter({ hasText: 'Ôn tập đã lưu' });
      await mixedAttempt.waitFor();
      assert.equal(await mixedAttempt.getAttribute('data-incomplete'), 'true');
      await mixedAttempt.getByRole('button', { name: 'Ôn tập đã lưu' }).tap();
      const wrong = history.getByRole('region', { name: 'Câu 1 · Sai' });
      await wrong.getByText('Em đã chọn: 8', { exact: true }).waitFor();
      await wrong.getByText('Đáp án đúng: 7', { exact: true }).waitFor();
      assert.equal(await wrong.evaluate((element) => getComputedStyle(element).backgroundColor), 'rgb(255, 240, 239)');
      const recovered = history.getByRole('region', { name: 'Câu 2 · Đúng sau khi làm lại' });
      await recovered.getByText('Lần đầu em chọn: 8', { exact: true }).waitFor();
      await recovered.getByText('Em đã chọn: 7', { exact: true }).waitFor();
      await history.getByRole('region', { name: 'Câu 3 · Chưa hoàn thành' }).waitFor();
      await history.getByRole('region', { name: 'Câu 4 · Đúng' }).waitFor();
      await history.getByRole('region', { name: 'Câu 5 · Đã bỏ qua' }).waitFor();
      assert.equal(await history.locator('[data-result="wrong"]').count(), 1);
      await history.getByRole('button', { name: 'Về danh sách' }).tap();
      await history.getByRole('button', { name: /Tìm thành phần/ }).first().click();
      await history.getByText('Đáp án đúng: Đúng', { exact: true }).first().waitFor();
      await history.getByRole('button', { name: 'Đóng lịch sử' }).click();

      await db.doc(`students/${uid}`).update({ coins: 150, diamonds: 8, greenIndex: 40, diceTurns: 2, inventory: { tree: 1 }, litter: { [zone]: 2 } });
      await page.reload();
      await page.getByText('40%', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Cửa hàng', exact: true }).click();
      const shop = page.getByRole('dialog', { name: 'Vật phẩm môi trường' });
      assert.match(await shop.getByRole('article').filter({ hasText: 'Cây xanh' }).locator('img').getAttribute('src') ?? '', /tree\.webp$/);
      await shop.getByRole('article').filter({ hasText: 'Bộ dụng cụ nhặt rác' }).getByRole('button', { name: 'Mua 5 kim cương' }).click();
      await shop.getByRole('button', { name: 'Xác nhận mua' }).click();
      await shop.getByText('Vật phẩm đã vào túi đồ.').waitFor();
      await shop.getByRole('button', { name: 'Túi đồ' }).click();
      await shop.getByRole('button', { name: 'Dọn rác' }).click();
      await shop.waitFor({ state: 'hidden' });
      assert.equal((await db.doc(`students/${uid}`).get()).get(`litter.${zone}`), 0);
      await page.getByRole('button', { name: 'Trồng cây · Bãi cỏ đường Tây' }).tap();
      assert.equal(await shop.getByLabel('Ô trồng cây').inputValue(), 'tree-plot-4');
      await shop.getByRole('button', { name: 'Trồng cây', exact: true }).tap();
      await page.locator('[data-tree-plot="tree-plot-4"][data-planted="true"] img').waitFor();
      assert.equal((await db.doc(`students/${uid}`).get()).get('greenIndex'), 55);

      await page.getByRole('button', { name: 'Xây #1', exact: true }).click();
      await page.getByRole('button', { name: /30 xu · 1 phút/ }).click();
      await page.getByRole('heading', { name: 'Đang thi công lên Lv.1' }).waitFor();
      await page.getByRole('button', { name: /Hoàn thành sớm/ }).click();
      await page.locator('[data-plot="plot-1"][data-level="1"]').waitFor();
      assert.equal((await db.doc(`students/${uid}`).get()).get('buildings')[0].level, 1);

      await page.getByRole('button', { name: /Board Game/ }).click();
      await page.getByRole('button', { name: 'Tung xúc xắc' }).click();
      await page.getByRole('heading', { name: 'Thử thách môi trường' }).waitFor();
      await page.getByRole('button', { name: 'Chọn tái chế' }).click();
      await page.getByText('Đúng rồi! Đã nhận thưởng thử thách.').waitFor();

      const signup = await browser.newPage({ viewport: { width: 390, height: 844 } });
      const newUsername = `signup-${now}`;
      await signup.goto(base);
      await signup.getByRole('button', { name: 'Đăng ký', exact: true }).click();
      await signup.getByRole('heading', { name: 'Đăng ký tài khoản MATHZONE' }).waitFor();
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
