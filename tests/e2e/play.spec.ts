import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

// M2 "Xong khi": chơi trọn ván trên index.html?dev=1 với 1 người thật + 29 bot, không lỗi console.
type Bal = {
  map: { pillars: Record<string, { x: number; z: number }>; lamps: { pool: string; x: number; z: number }[] };
};
const b = JSON.parse(readFileSync('config/balance.json', 'utf8')) as Bal;
const lamp = b.map.lamps.find((l) => l.pool === 'shared')!;

test('chơi trọn ván một máy: trả lời, giao chỉ, tạm dừng khóa thẻ (D10), tổng kết, debrief', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/?dev=1&auto=0');
  await page.waitForFunction(() => window.__mtc?.ready && window.__mtc.role());
  const role = (await page.evaluate(() => window.__mtc!.role()))!;
  await page.evaluate(() => (window.__mtc!.command('startRules'), window.__mtc!.command('startPlay'), window.__mtc!.skip(3.5)));
  await expect.poll(() => page.evaluate(() => window.__mtc!.phase())).toBe('PLAY');

  // Tới đèn chung: thẻ mở; trả lời tới khi cầm được sợi chỉ (sai thì đứng đợi hết khóa, thẻ tự mở lại).
  const card = page.locator('.card');
  await page.evaluate(([x, z]) => window.__mtc!.teleport(x!, z!), [lamp.x, lamp.z]);
  for (let i = 0; i < 6 && !(await page.evaluate(() => window.__mtc!.carrying())); i++) {
    await expect(card).toBeVisible({ timeout: 6000 });
    await page.keyboard.press('1');
    await expect(card).toBeHidden({ timeout: 4000 });
  }
  await expect.poll(() => page.evaluate(() => window.__mtc!.carrying())).toBe(true);
  await expect(page.locator('.hud-thread.on')).toBeVisible();

  // Mang về trụ mình: máy MC nhận, hết cầm chỉ.
  const p = b.map.pillars[role]!;
  await page.evaluate(([x, z]) => window.__mtc!.teleport(x!, z!), [p.x, p.z + 2]);
  await expect.poll(() => page.evaluate(() => window.__mtc!.carrying())).toBe(false);

  // D10: tạm dừng thì thẻ khóa, phím số không chọn được.
  await page.evaluate(() => window.__mtc!.openCard('S01'));
  await page.evaluate(() => window.__mtc!.pause());
  await expect(page.locator('.card.locked')).toBeVisible();
  await expect(page.locator('.hud-pause')).toBeVisible();
  await page.keyboard.press('1');
  await expect(page.locator('.card-opt.ok, .card-opt.bad')).toHaveCount(0);
  await page.evaluate(() => window.__mtc!.command('resume'));
  await expect(page.locator('.card.locked')).toHaveCount(0);
  await page.keyboard.press('Escape');

  // Tua tới hết giờ theo từng đoạn để khung hình chạy xen kẽ.
  for (let i = 0; i < 11 && (await page.evaluate(() => window.__mtc!.phase())) === 'PLAY'; i++) {
    await page.evaluate(() => window.__mtc!.skip(20));
    await page.waitForTimeout(200);
  }
  await expect.poll(() => page.evaluate(() => window.__mtc!.phase())).toBe('RESULTS');
  await expect(page.locator('.overlay .tiles')).toBeVisible();
  await expect(page.locator('.overlay .stars')).toBeVisible();

  // MC bấm "Tiếp" qua 4 bước tổng kết rồi sang DEBRIEF.
  await page.evaluate(() => [1, 2, 3, 4].forEach(() => window.__mtc!.command('next')));
  await expect(page.locator('.debrief-lines')).toBeVisible();
  expect(errors).toEqual([]);
});

// docs/08 mục 7: dự phòng không mạng = nút "Chế độ trình diễn" trên host.html (ván bot, không Firebase).
test('chế độ trình diễn chạy không cần mạng: LOBBY → PLAY → RESULTS → DEBRIEF', async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [],
    external: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.route(/^(?!http:\/\/localhost)/, (r) => (external.push(r.request().url()), r.abort()));
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/host.html?nogl=1');
  await page.getByRole('button', { name: 'Chế độ trình diễn (không mạng)' }).click();
  await page.waitForFunction(() => !!window.__host);
  await expect(page.locator('.p-count')).toHaveText('32 người');
  await page.getByRole('button', { name: 'Hiện luật' }).click();
  await page.getByRole('button', { name: 'Bắt đầu' }).click();
  await page.evaluate(() => window.__host!.skip!(3.5));
  await expect.poll(() => page.evaluate(() => window.__host!.phase())).toBe('PLAY');
  for (let i = 0; i < 11 && (await page.evaluate(() => window.__host!.phase())) === 'PLAY'; i++)
    await page.evaluate(() => window.__host!.skip!(20));
  await expect.poll(() => page.evaluate(() => window.__host!.phase())).toBe('RESULTS');
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Tiếp', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__host!.phase())).toBe('DEBRIEF');
  expect(external).toEqual([]);
  expect(errors).toEqual([]);
});
