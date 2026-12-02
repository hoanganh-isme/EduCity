import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium, type Locator, type Page } from 'playwright-core';
import { createServer } from 'vite';
import { firebaseAdmin } from '../server/firebaseAdmin';
import { defaultBoardTiles, noBoardEffect, type BoardRoll } from '../src/types/board';

async function readFrames(page: Page) {
  return page.evaluate(async () => {
    const deltas: number[] = [];
    let last = await new Promise<number>((resolve) => requestAnimationFrame(resolve));
    for (let i = 0; i < 120; i += 1) {
      const now = await new Promise<number>((resolve) => requestAnimationFrame(resolve));
      deltas.push(now - last);
      last = now;
    }
    const ms = deltas.reduce((sum, t) => sum + t, 0);
    const p95 = deltas.sort((a, b) => a - b)[113];
    return { callbacksPerSecond: +(120_000 / ms).toFixed(1), p95Ms: +p95.toFixed(1), durationMs: +ms.toFixed(1) };
  });
}

test('2.5D uses the saved lesson, quiz, city and board state with a classic rollback', { timeout: 130_000 }, async () => {
  assert.match(process.env.FIRESTORE_EMULATOR_HOST ?? '', /^(127\.0\.0\.1|localhost):\d+$/);
  assert.match(process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '', /^(127\.0\.0\.1|localhost):\d+$/);
  Object.assign(process.env, {
    FIREBASE_PROJECT_ID: 'demo-educity', VITE_USE_FIREBASE_EMULATORS: 'true',
    VITE_FIREBASE_PROJECT_ID: 'demo-educity', VITE_FIREBASE_API_KEY: 'demo-key', VITE_FIREBASE_APP_ID: 'demo-app',
  });
  const executablePath = process.env.EDUCITY_CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  assert(existsSync(executablePath), 'Set EDUCITY_CHROME_PATH to a Chromium browser executable.');
  const output = process.env.EDUCITY_GRAPHICS_SCREENSHOTS;
  if (output) mkdirSync(output, { recursive: true });
  const { auth, db } = firebaseAdmin();
  const now = Date.now();
  const username = `graphics-${now}`;
  const password = 'graphics-test-only';
  const name = 'Minh Anh';
  const { uid } = await auth.createUser({ email: `${username}@login.educity.app`, password });
  const teacherName = `math-teacher-${now}`;
  const teacher = await auth.createUser({ email: `${teacherName}@login.educity.app`, password });
  const city = db.doc(`students/${uid}`);
  const board = db.doc('game_settings/board');
  const previousBoard = await board.get();
  const seed = db.batch();
  seed.set(db.doc(`users/${uid}`), { role: 'student', username, displayName: name });
  seed.set(db.doc(`users/${teacher.uid}`), { role: 'teacher', username: teacherName, displayName: 'Giáo viên kiểm thử' });
  seed.set(city, {
    id: uid, name, className: '5A1', coins: 240, diamonds: 8, greenIndex: 27, diceTurns: 3,
    competitionScore: 20, buildings: [{ plotId: 'plot-1', buildingType: 'eco-park', name: 'Công Viên Cây Xanh', level: 1, builtAt: now }],
    likedStudentIds: [], completedZoneIds: ['zone-lesson-1'], litter: { 'zone-lesson-1': 1, 'zone-lesson-2': 3 },
    inventory: { broom: 1, 'cleanup-kit': 1, tree: 1 },
    createdAt: now, updatedAt: now,
  });
  seed.set(board, {
    tiles: defaultBoardTiles.map((tile) => ({ ...tile, kind: 'coins', coins: 17, diamonds: 0, greenDelta: 0, itemId: '' })),
    events: [], challenges: [],
  });
  seed.set(db.doc('lessons/zone-lesson-5'), {
    title: 'Khảo sát hồ nước', shortLabel: 'Khảo sát hồ nước', zone: 'lesson', topic: 'Khoa học',
    artType: 'bio', isActive: false, order: 50,
  });
  await seed.commit();
  const vite = await createServer({ server: { host: '127.0.0.1', port: 0 } });

  async function signIn(page: Page, url: string) {
    await page.goto(url);
    await page.getByLabel(/Tên tài khoản/).fill(username);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await page.getByRole('heading', { name: 'Đảo của em', exact: true }).waitFor();
  }

  async function screenshot(page: Page, file: string) {
    if (output) {
      await page.locator('.edu25d-sprite:visible').evaluateAll(async (nodes) => {
        await Promise.all(nodes.map((node) => (node as HTMLImageElement).decode()));
      });
      await page.screenshot({ path: join(output, file), animations: 'disabled' });
    }
  }

  async function requestRoll(page: Page, button: Locator) {
    const outcome = page.waitForResponse((response) => {
      const request = response.request();
      if (!response.url().endsWith('/api/gameplay') || request.method() !== 'POST') return false;
      return request.postDataJSON()?.kind === 'roll';
    }, { timeout: 12_000 });
    const [response] = await Promise.all([outcome, button.click()]);
    const body = await response.json() as { roll?: BoardRoll };
    assert(response.ok(), JSON.stringify(body));
    assert(body.roll);
    return body.roll;
  }

  try {
    await vite.listen();
    const base = vite.resolvedUrls?.local[0];
    assert(base);
    const browser = await chromium.launch({ executablePath, headless: true });
    try {
      const url = base;
      const desktop = await browser.newPage({ viewport: { width: 1440, height: 1050 } });
      await desktop.addInitScript(() => localStorage.setItem('educity-island-motion-paused', 'true'));
      const errors: string[] = [];
      desktop.on('pageerror', (error) => errors.push(error.message));
      await signIn(desktop, url);
      const world = desktop.locator('.edu25d-camera-world');
      const park = desktop.locator('[data-plot="plot-1"]');
      assert.equal(await desktop.getByRole('button', { name: /^(Học tập|Thành phố)$/ }).count(), 0);
      assert.equal(await desktop.getByRole('button', { name: /chuyển động trên đảo/i }).count(), 0);
      const flock = desktop.locator('.edu25d-flock');
      assert(await flock.evaluate(async (element) => {
        const before = element.getBoundingClientRect().x;
        await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        return element.getBoundingClientRect().x !== before;
      }));
      const inspectMap = desktop.locator('[data-lesson-site="zone-lesson-1"]');
      await inspectMap.locator('img').evaluate((image) => (image as HTMLImageElement).decode());
      await screenshot(desktop, 'moi-truong-2-5d.png');
      const desktopFrames = output ? await readFrames(desktop) : null;
      assert.equal(await desktop.getByRole('button', { name: 'Khu tiếp theo' }).count(), 0);
      assert.equal(await flock.evaluate((element) => getComputedStyle(element).animationPlayState), 'running');
      await park.waitFor({ state: 'visible' });
      assert.equal(await inspectMap.getAttribute('aria-label'), 'BẢNG NHÂN, CHIA 6 · Mở bài học');
      await desktop.locator('[data-lesson-site="zone-lesson-5"]').click();
      await desktop.getByRole('heading', { name: 'Một phần mấy' }).waitFor();
      await desktop.getByRole('combobox').selectOption('math-bank-v1-zone-lesson-5-1');
      await desktop.getByRole('button', { name: 'Bắt đầu hoặc tiếp tục' }).click();
      await desktop.getByText('Điền số thích hợp vào chỗ trống', { exact: true }).waitFor();
      await desktop.getByRole('img', { name: 'Hình minh họa câu 1' }).evaluate((img) => (img as HTMLImageElement).decode());
      await desktop.getByRole('link', { name: /Phóng to ảnh/ }).waitFor();
      await desktop.getByRole('progressbar', { name: 'Tiến độ bài làm' }).waitFor();
      await screenshot(desktop, 'cau-hoi-mot-phan-may.png');
      for (let i = 0; i < 10; i++) await desktop.getByRole('button', { name: 'Bỏ qua', exact: true }).click();
      await desktop.getByRole('button', { name: 'Nộp bài', exact: true }).click();
      await desktop.getByRole('heading', { name: /Đã nộp bài/ }).waitFor();
      await desktop.getByRole('button', { name: 'Về bản đồ đảo' }).click();
      await desktop.getByRole('button', { name: 'Lịch sử làm bài' }).click();
      const history = desktop.getByRole('dialog', { name: 'Lịch sử làm bài' });
      await history.getByRole('button', { name: 'Một phần mấy' }).click();
      await history.getByRole('img', { name: 'Hình minh họa câu 1', exact: true }).waitFor();
      await desktop.getByRole('button', { name: 'Đóng lịch sử' }).click();
      await desktop.locator('[data-lesson-site="zone-lesson-6"]').click();
      await desktop.getByRole('heading', { name: 'Tìm thành phần trong phép nhân, phép chia' }).waitFor();
      await desktop.getByRole('combobox').selectOption('math-bank-v1-zone-lesson-6-3');
      await desktop.getByRole('button', { name: 'Bắt đầu hoặc tiếp tục' }).click();
      for (let i = 0; i < 5; i++) await desktop.getByRole('button', { name: 'Bỏ qua', exact: true }).click();
      const table = desktop.getByRole('table', { name: 'Bảng dữ liệu câu hỏi' });
      await table.waitFor();
      assert.equal(await table.getByRole('row').count(), 3);
      assert.equal(await table.getByRole('cell').count(), 12);
      await desktop.getByRole('button', { name: 'C. 6, 8, 72', exact: true }).waitFor();
      await screenshot(desktop, 'cau-hoi-bang-so.png');
      for (let i = 5; i < 10; i++) await desktop.getByRole('button', { name: 'Bỏ qua', exact: true }).click();
      await desktop.getByRole('button', { name: 'Nộp bài', exact: true }).click();
      await desktop.getByRole('button', { name: 'Về bản đồ đảo' }).click();
      for (const [id, title] of [['zone-lesson-1', /Bảng nhân, chia 6/], ['zone-lesson-2', /Bảng nhân, chia 7/],
        ['zone-lesson-3', /Bảng nhân, chia 8/], ['zone-lesson-4', /Bảng nhân, chia 9/], ['zone-lesson-7', /Ôn tập tổng hợp/]] as const) {
        await desktop.locator(`[data-lesson-site="${id}"]`).click();
        await desktop.getByRole('heading', { name: title }).waitFor();
        await desktop.getByRole('button', { name: 'Đóng bài làm' }).click();
      }
      await desktop.getByRole('button', { name: 'Phóng to' }).click();
      await desktop.getByRole('button', { name: 'Phóng to' }).click();
      const zoomed = await world.evaluate((element) => (element as HTMLElement).style.transform);
      const marker = await inspectMap.boundingBox();
      assert(marker);
      await desktop.mouse.move(marker.x + marker.width / 2, marker.y + marker.height / 2);
      await desktop.mouse.down();
      await desktop.mouse.move(marker.x + marker.width / 2 + 90, marker.y + marker.height / 2 + 40, { steps: 8 });
      await desktop.mouse.up();
      assert.notEqual(await world.evaluate((element) => (element as HTMLElement).style.transform), zoomed);
      assert.equal(await desktop.getByRole('dialog').count(), 0);
      await desktop.getByRole('button', { name: 'Đặt lại bản đồ' }).click();
      assert.equal(await world.getAttribute('data-zoom'), '1.00');

      await park.click();
      await desktop.getByRole('button', { name: /Nâng cấp · 45 xu/ }).click();
      await desktop.getByRole('heading', { name: 'Đang thi công lên Lv.2' }).waitFor();
      assert.equal((await city.get()).get('buildings')[0].level, 1);
      assert.equal((await city.get()).get('buildingJobs')[0].targetLevel, 2);
      await desktop.getByRole('button', { name: 'Đóng quản lý công trình' }).click();
      await park.getByRole('progressbar', { name: 'Tiến độ thi công' }).waitFor();
      await screenshot(desktop, 'thi-cong-2-5d.png');
      await park.click();
      await desktop.getByRole('button', { name: /Hoàn thành sớm/ }).click();
      await desktop.locator('[data-scene-effect="upgrade"]').waitFor();
      assert.equal(await park.getAttribute('data-level'), '2');
      assert.match(await park.locator('img').first().getAttribute('src') ?? '', /park-upgraded\.webp$/);

      await desktop.getByRole('button', { name: 'Cửa hàng', exact: true }).click();
      const market = desktop.getByRole('dialog', { name: 'Vật phẩm môi trường' });
      await market.waitFor();
      await screenshot(desktop, 'cua-hang-2-5d-desktop.png');
      await market.getByRole('article').filter({ hasText: 'Chổi quét rác' }).getByRole('button', { name: 'Mua 2 kim cương' }).click();
      await market.getByRole('button', { name: 'Xác nhận mua' }).click();
      await market.getByText('Vật phẩm đã vào túi đồ.', { exact: true }).waitFor();
      assert.equal((await city.get()).get('inventory.broom'), 2);
      await market.getByRole('button', { name: 'Đóng', exact: true }).click();

      const pile = desktop.getByRole('button', { name: /Dọn rác cấp 3 tại BẢNG NHÂN, CHIA 7/ });
      await pile.click();
      assert.equal(await market.getByLabel('Khu vực sử dụng').inputValue(), 'zone-lesson-2');
      assert(await market.getByRole('article').filter({ hasText: 'Chổi quét rác' }).getByRole('button', { name: 'Dọn rác' }).isDisabled());
      await screenshot(desktop, 'dung-cu-don-rac-cap-3.png');
      await market.getByRole('article').filter({ hasText: 'Bộ dụng cụ nhặt rác' }).getByRole('button', { name: 'Dọn rác' }).click();
      await desktop.locator('[data-scene-effect="clean"]').waitFor();
      assert.equal(await pile.count(), 0);
      await desktop.getByRole('button', { name: 'Cửa hàng', exact: true }).click();
      await market.getByRole('button', { name: 'Túi đồ' }).click();
      await market.getByLabel('Khu vực sử dụng').selectOption('zone-lesson-2');
      await market.getByRole('button', { name: 'Trồng cây' }).click();
      await desktop.locator('[data-scene-effect="plant"]').waitFor();
      assert.equal(await market.count(), 0);
      const ready = await city.get();
      assert.equal(ready.get('litter.zone-lesson-2'), 0);
      assert.equal(ready.get('plantedTrees.zone-lesson-2'), 1);
      await desktop.locator('[data-scene-effect="plant"]').waitFor({ state: 'detached' });
      await screenshot(desktop, 'ban-do-2-5d-desktop.png');
      const beforeCoins = ready.get('coins');
      await desktop.getByRole('button', { name: /Board Game/ }).click();
      let dialog = desktop.getByRole('dialog', { name: 'Board Game' });
      const boardStage = desktop.locator('[data-board-stage]');
      const rolled = await requestRoll(desktop, dialog.getByRole('button', { name: 'Tung xúc xắc' }));
      const drop = boardStage.locator('.edu25d-dice-drop');
      await desktop.locator('[data-board-stage="rolling"] .edu25d-dice-cube').waitFor();
      assert.equal(await drop.locator('.edu25d-dice-bounce').evaluate((element) => getComputedStyle(element).animationName), 'edu25d-dice-bounce');
      await desktop.locator('[data-board-stage="settled"]').getByText(`${rolled.roll} điểm`, { exact: true }).waitFor();
      assert.equal(await drop.locator('.edu25d-dice-cube').evaluate((cube) => {
        const orientation = new DOMMatrixReadOnly(getComputedStyle(cube).transform);
        const depths = [...cube.children].map((face) => {
          const rotation = new DOMMatrixReadOnly(getComputedStyle(face).transform);
          return orientation.multiply(rotation).transformPoint(new DOMPoint(0, 0, 1, 0)).z;
        });
        return depths.indexOf(Math.max(...depths)) + 1;
      }), rolled.roll);
      assert.equal(await boardStage.locator('.edu25d-pawn').getAttribute('data-board-position'), String(rolled.start));
      await screenshot(desktop, 'xuc-xac-giua-ban-co.png');
      await desktop.locator('[data-board-stage="moving"]').waitFor();
      await desktop.locator('[data-board-stage="completed"]').waitFor();
      await dialog.locator('.edu25d-board-reward').getByText('+17 xu').waitFor();
      assert.equal((await city.get()).get('coins'), beforeCoins + 17);

      await requestRoll(desktop, dialog.getByRole('button', { name: 'Tung xúc xắc' }));
      await desktop.locator('[data-board-stage="moving"]').waitFor({ state: 'attached', timeout: 4000 });
      await desktop.reload();
      await desktop.getByRole('button', { name: /Board Game/ }).click();
      dialog = desktop.getByRole('dialog', { name: 'Board Game' });
      await dialog.waitFor();
      const resumed = await city.get();
      assert.equal(resumed.get('boardVersion'), 2);
      assert.equal(resumed.get('diceTurns'), 1);
      assert.equal(resumed.get('coins'), beforeCoins + 34);
      assert.equal(await boardStage.locator('.edu25d-pawn').getAttribute('data-board-position'), String(resumed.get('boardPosition')));

      await board.set({
        tiles: defaultBoardTiles.map((tile) => ({ ...tile, kind: 'challenge' })),
        challenges: [{
          id: 'graphics-challenge', prompt: 'Em sẽ phân loại rác thế nào?', situation: 'Trên đảo có rác.',
          options: ['Tách rác tái chế', 'Trộn tất cả', 'Vứt xuống hồ', 'Đốt rác'],
          correctIndex: 0, active: true, reward: { ...noBoardEffect, diamonds: 1 },
        }], events: [],
      });
      await desktop.reload();
      await desktop.getByRole('button', { name: /Board Game/ }).click();
      await requestRoll(desktop, dialog.getByRole('button', { name: 'Tung xúc xắc' }));
      await dialog.getByRole('heading', { name: 'Thử thách môi trường' }).waitFor();
      await desktop.reload();
      await desktop.getByRole('button', { name: /Board Game/ }).click();
      await dialog.getByRole('button', { name: 'Tách rác tái chế' }).click();
      await dialog.getByText('Đúng rồi! Đã nhận thưởng thử thách.').waitFor();
      await dialog.locator('.edu25d-board-reward').getByText('+1 kim cương').waitFor();
      assert.equal((await city.get()).get('boardChallenge'), null);

      await board.set({ tiles: defaultBoardTiles, events: [], challenges: [] });
      await city.update({ diceTurns: 2 });
      await desktop.reload();
      await desktop.getByRole('button', { name: /Board Game/ }).click();
      await dialog.waitFor();
      await screenshot(desktop, 'board-game-2-5d-desktop.png');
      const boardFrames = output ? await readFrames(desktop) : null;
      assert.deepEqual(errors, []);

      const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
      await signIn(mobile, url);
      assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth), 390);
      assert.equal(await mobile.locator('.edu25d-cloud').first().evaluate((element) => getComputedStyle(element).animationName), 'none');
      assert.equal(await mobile.getByRole('button', { name: 'Tạm dừng chuyển động trên đảo' }).count(), 0);
      const storeButton = mobile.getByRole('button', { name: 'Cửa hàng', exact: true });
      const storePosition = await storeButton.boundingBox();
      assert(storePosition && storePosition.x >= 0 && storePosition.x + storePosition.width <= 390);
      await mobile.getByRole('button', { name: 'Phóng to' }).tap();
      assert.equal(await mobile.locator('.edu25d-camera-world').getAttribute('data-zoom'), '1.25');
      await mobile.getByRole('button', { name: 'Đặt lại bản đồ' }).tap();
      await screenshot(mobile, 'ban-do-2-5d-mobile.png');
      const mobileFrames = output ? await readFrames(mobile) : null;
      await mobile.getByRole('button', { name: /Board Game/ }).tap();
      await mobile.getByRole('dialog', { name: 'Board Game' }).waitFor();
      await screenshot(mobile, 'board-game-2-5d-mobile.png');
      assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth), 390);
      await mobile.goto(new URL('?graphics=classic', base).href);
      await mobile.getByRole('button', { name: /TÌM THÀNH PHẦN/ }).waitFor();
      assert.equal(await mobile.locator('.edu25d-camera').count(), 0);
      const staff = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      await staff.goto(base);
      await staff.getByRole('button', { name: 'Chuyển sang trang đăng nhập Giáo viên' }).click();
      await staff.getByLabel(/Tên tài khoản/).fill(teacherName);
      await staff.getByLabel('Mật khẩu', { exact: true }).fill(password);
      await staff.getByRole('button', { name: 'Đăng nhập trang Giáo viên' }).click();
      await staff.getByRole('button', { name: /Ngân hàng câu hỏi \(160\)/ }).click();
      await staff.getByLabel('Chương trình câu hỏi').selectOption('review');
      await staff.getByRole('img', { name: 'Hình minh họa câu 5' }).waitFor();
      assert.equal(await staff.getByRole('button', { name: 'Chỉnh sửa câu hỏi' }).count(), 3);
      if (output) writeFileSync(join(output, 'phases-2-6-metrics.json'), JSON.stringify({
        chromium: browser.version(), desktopMap: desktopFrames, desktopBoard: boardFrames, mobileMapReducedMotion: mobileFrames,
      }, null, 2));
    } finally {
      await browser.close();
    }
  } finally {
    await vite.close();
    if (previousBoard.exists) await board.set(previousBoard.data()!);
    else await board.delete();
    await db.terminate();
  }
});
