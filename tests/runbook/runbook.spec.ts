import { expect as baseExpect, test, type Browser, type Page } from '@playwright/test';
import { deleteApp, getApps } from 'firebase/app';
import { balance } from '../../src/engine/balance';
import { questionBank } from '../../src/engine/questions';
import type { GameEvent, Role } from '../../src/engine/types';
import { LocalBots } from '../../src/net/localBots';
import { RoomClient } from '../../src/net/roomClient';
import { botClient } from '../../tools/loadtest/clients';

/*
 * docs/10 M4 "Xong khi": chạy trọn kịch bản docs/09-mc-runbook.md trên Firebase Emulator với
 * 4 người chơi thật (trình duyệt) + BOTS bot (client Firebase thật trong Node), máy chiếu có 3D.
 * Giờ game được tua (advance) để không phải chờ đủ 7 phút 30 giây. Ảnh: tests/runbook/__screens__.
 */

const BOTS = 24;
const expect = baseExpect.configure({ timeout: 20_000 });
const PILLARS = balance.map.pillars as Record<Role, { x: number; z: number }>;
const shot = (p: Page, name: string) => p.screenshot({ path: `tests/runbook/__screens__/${name}.png` });

test.setTimeout(600_000);

test('Kịch bản MC (docs/09) với 4 người chơi + bot', async ({ browser }) => {
  const errors: string[] = [];
  const open = async (b: Browser, who: string, url: string, width: number, height: number) => {
    const page = await (await b.newContext({ viewport: { width, height } })).newPage();
    page.on('pageerror', (e) => errors.push(`${who}: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && errors.push(`${who}: ${m.text()}`));
    await page.goto(url);
    return page;
  };
  const host = await open(browser, 'MC', '/host.html?emu=1', 1920, 1080);
  const phase = () => host.evaluate(() => window.__host!.phase());
  const hostT = () => host.evaluate(() => window.__host!.t());
  const log = () => host.evaluate(() => window.__host!.state().log as GameEvent[]);
  /** Tua giờ game tới target theo bước nhỏ (đi qua từng mốc báo động). */
  const advanceTo = async (target: number) => {
    const ph = await phase();
    for (let t = await hostT(); t < target - 0.05 && (await phase()) === ph; t = await hostT()) {
      await host.evaluate((d) => window.__host!.advance(d), Math.min(5, target - t));
      await host.waitForTimeout(250);
    }
  };

  // Trước giờ: "Tạo phòng".
  await host.getByRole('button', { name: 'Tạo phòng' }).click();
  await host.waitForFunction(() => !!window.__host);
  const code = await host.evaluate(() => window.__host!.code);

  // LOBBY: 4 người thật vào bằng link + mã, cộng bot.
  const names = ['An', 'Bình', 'Chi', 'Dũng'];
  const players: Page[] = [];
  for (const n of names) {
    const p = await open(browser, n, `/?emu=1&room=${code}`, 1366, 768);
    await p.locator('input[name=name]').fill(n);
    await p.getByRole('button', { name: 'Vào chơi' }).click();
    await p.waitForFunction(() => !!window.__player?.role());
    players.push(p);
  }
  const fbs = await Promise.all(Array.from({ length: BOTS }, (_, i) => botClient(`bot${i}`, true)));
  const clients = fbs.map((fb) => new RoomClient(fb, code));
  let next = 0;
  const bots = new LocalBots(() => clients[next++]!, balance, questionBank, code, 0.75);
  bots.add(BOTS);
  const tick = setInterval(() => bots.step(0.05), 50);
  try {
    await expect(host.locator('.p-count')).toHaveText(`${names.length + BOTS} người`);

    // Đổi tên (A08): bấm vào tên Chi → "Đổi thành Người chơi 3"; máy Chi thấy tên mới.
    await host.locator('.p-names li', { hasText: /^Chi$/ }).click();
    await host.getByRole('button', { name: 'Đổi thành Người chơi 3' }).click();
    await expect(players[2]!.locator('.hud-me-name')).toHaveText('Người chơi 3');
    await expect(host.locator('.p-names li', { hasText: 'Người chơi 3' })).toBeVisible();
    // Ẩn tên rồi hiện lại.
    await host.getByRole('button', { name: 'Ẩn tên' }).click();
    await expect(host.locator('.p-names li', { hasText: 'An' })).toHaveCount(0);
    await host.getByRole('button', { name: 'Hiện tên' }).click();
    await expect(host.locator('.p-names li', { hasText: /^An$/ })).toBeVisible();
    await shot(host, '1-lobby');

    // RULES: "Hiện luật", không tự chuyển; "Bắt đầu" → đếm ngược 3-2-1 → PLAY.
    await host.getByRole('button', { name: 'Hiện luật' }).click();
    for (const p of players) await expect(p.locator('.rules-list')).toBeVisible();
    await shot(host, '2-rules');
    await host.getByRole('button', { name: 'Bắt đầu' }).click();
    await expect(host.locator('.p-countdown')).toBeVisible();
    await expect.poll(phase).toBe('PLAY');

    // PLAY: mỗi người thật trả lời đúng một câu và mang sợi chỉ về trụ mình.
    const roles = await Promise.all(players.map((p) => p.evaluate(() => window.__player!.role()!)));
    for (const [i, p] of players.entries()) {
      await p.waitForFunction(() => window.__player?.phase() === 'PLAY');
      const r = roles[i]!;
      await p.evaluate(([x, z]) => window.__player!.teleport(x!, z!), [PILLARS[r].x, PILLARS[r].z + 8]);
      await expect.poll(() => p.evaluate(() => window.__player!.answer(true))).not.toBeNull();
      await expect.poll(() => p.evaluate(() => window.__player!.pstate()?.carrying)).toBe(true);
      await p.evaluate(([x, z]) => window.__player!.teleport(x!, z!), [PILLARS[r].x, PILLARS[r].z + 2]);
      await expect.poll(() => p.evaluate(() => window.__player!.pstate()?.carrying)).toBe(false);
    }
    await host.waitForTimeout(1500);
    await shot(host, '3-play');

    // Tạm dừng / tiếp tục (chỉ khi có sự cố).
    await host.getByRole('button', { name: 'Tạm dừng' }).click();
    for (const p of players) await expect(p.locator('.hud-pause')).toBeVisible();
    await host.getByRole('button', { name: 'Tiếp tục' }).click();

    // Đợt 1 báo động: khung tím + bảng "Đang bảo vệ…".
    await advanceTo(balance.waves[0]!.warnAt + 4);
    await expect(host.locator('.p-wave')).toBeVisible();
    await shot(host, '4-alarm');
    await advanceTo(balance.waves[0]!.impactAt + 1);
    expect((await log()).some((e) => e.type === 'wave_impact')).toBe(true);

    // Trụ trống quá 15 s → "Chuyển 1 người sang trụ X": cho mọi người của trụ Chi (Người chơi 3) rời mạng.
    const empty = roles[2]!;
    const away = clients.filter((_, i) => bots.bots[i]!.ps?.role === empty);
    for (const c of away) c.setOnline(false);
    await players[2]!.evaluate(() => window.__player!.setOnline(false));
    await expect
      .poll(() =>
        host.evaluate(
          (r) => Object.values(window.__host!.state().players).filter((p) => p.role === r && p.active).length,
          empty,
        ),
      )
      .toBe(0);
    await host.evaluate((d) => window.__host!.advance(d), balance.timing.emptyPillarWarnSec + 1);
    const move = host.getByRole('button', { name: /^Chuyển 1 người sang trụ/ });
    await expect(move).toBeVisible();
    await shot(host, '5-empty-pillar');
    await move.click();
    await expect.poll(async () => (await log()).some((e) => e.type === 'move' && e.to === empty)).toBe(true);
    await expect(move).toBeHidden();
    for (const c of away) c.setOnline(true);
    await players[2]!.evaluate(() => window.__player!.setOnline(true));

    // Hết giờ → RESULTS 4 bước ("Tiếp", thử "Xem lại bước trước") → DEBRIEF.
    await advanceTo(balance.timing.playSec + 0.5);
    await expect.poll(phase).toBe('RESULTS');
    await host.waitForTimeout(4000); // nhân vật chạy về vòng tay
    await shot(host, '6-results-1');
    for (let step = 2; step <= 4; step++) {
      await host.getByRole('button', { name: 'Tiếp', exact: true }).click();
      await expect(host.getByText(`Bước ${step}/4`)).toBeVisible();
      await shot(host, `6-results-${step}`);
    }
    await host.getByRole('button', { name: 'Xem lại bước trước' }).click();
    await expect(host.getByText('Bước 3/4')).toBeVisible();
    await host.getByRole('button', { name: 'Tiếp', exact: true }).click();
    await host.getByRole('button', { name: 'Tiếp', exact: true }).click();
    await expect.poll(phase).toBe('DEBRIEF');
    for (const p of players) await expect(p.getByText('Nhìn lên máy chiếu')).toBeVisible();
    await shot(host, '7-debrief');

    // "Ván mới": cùng mã phòng, giữ tên (cả tên MC đã đổi), phân vai lại.
    await host.getByRole('button', { name: 'Ván mới' }).click();
    await expect.poll(phase).toBe('LOBBY');
    await expect(host.locator('.p-names li', { hasText: 'Người chơi 3' })).toBeVisible();

    // "Kết thúc phiên": phòng bị xóa.
    await host.getByRole('button', { name: 'Kết thúc phiên' }).click();
    await expect(host.getByRole('button', { name: 'Tạo phòng' })).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    clearInterval(tick);
    await Promise.all(getApps().map((a) => deleteApp(a)));
  }
});
