import { expect as baseExpect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import balance from '../../config/balance.json' with { type: 'json' };
import type { GameEvent, Role } from '../../src/engine/types';

/*
 * docs/08 mục 4: E2E-01..07 trên Firebase Emulator (?emu=1, project demo-mtc; chạy bằng
 * `npm run test:e2e`). Mỗi người chơi một browser context riêng = một uid ẩn danh riêng.
 */

// 5–6 trang WebGL (SwiftShader) cùng lúc: khung hình chậm, cho chờ lâu hơn mặc định 5 s.
const expect = baseExpect.configure({ timeout: 15_000 });

const PILLARS = balance.map.pillars as Record<Role, { x: number; z: number }>;
const WAVE1 = balance.waves[0]!;

// Đóng mọi context sau mỗi test: trang WebGL bỏ lại sẽ chạy tiếp và làm chậm test sau.
const contexts: BrowserContext[] = [];
const newContext = async (browser: Browser) => {
  const c = await browser.newContext();
  contexts.push(c);
  return c;
};
test.afterEach(async () => {
  await Promise.all(contexts.splice(0).map((c) => c.close()));
});

type Errors = string[];
function watchErrors(page: Page, errors: Errors, who: string) {
  page.on('pageerror', (e) => errors.push(`${who}: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`${who}: ${m.text()}`);
  });
}

async function openHost(browser: Browser, errors: Errors) {
  const page = await (await newContext(browser)).newPage();
  watchErrors(page, errors, 'host');
  await page.goto('/host.html?emu=1');
  await page.getByRole('button', { name: 'Tạo phòng' }).click();
  await page.waitForFunction(() => !!window.__host);
  const code = await page.evaluate(() => window.__host!.code);
  return { page, code };
}

async function joinPlayer(browser: Browser, code: string, name: string, errors: Errors) {
  const page = await (await newContext(browser)).newPage();
  watchErrors(page, errors, name);
  await page.goto(`/?emu=1&room=${code}`);
  await page.locator('input[name=name]').fill(name);
  await page.getByRole('button', { name: 'Vào chơi' }).click();
  await page.waitForFunction(() => !!window.__player);
  return page;
}

const hostT = (host: Page) => host.evaluate(() => window.__host!.t());
const hostPhase = (host: Page) => host.evaluate(() => window.__host!.phase());
const hostLog = (host: Page) => host.evaluate(() => window.__host!.state().log as GameEvent[]);
const role = (p: Page) => p.evaluate(() => window.__player!.role());

/** Chốt luật (ép, bỏ điều kiện số người) rồi tua hết RULES. */
async function toPlay(host: Page) {
  await host.evaluate(() => window.__host!.startRules());
  await expect.poll(() => hostPhase(host)).toBe('RULES');
  await host.evaluate((s) => window.__host!.advance(s), balance.timing.rulesSec);
  await expect.poll(() => hostPhase(host)).toBe('PLAY');
}

/** Tua giờ game tới `target` giây theo từng bước nhỏ để máy MC đi qua từng mốc báo động. */
async function advanceTo(host: Page, target: number) {
  const phase = await hostPhase(host);
  for (
    let t = await hostT(host);
    t < target - 0.05 && (await hostPhase(host)) === phase;
    t = await hostT(host)
  ) {
    await host.evaluate((d) => window.__host!.advance(d), Math.min(5, target - t));
    await host.waitForTimeout(150);
  }
}

/** Trả lời đúng một câu, chờ máy MC xác nhận đang cầm sợi chỉ. */
async function earnThread(p: Page) {
  await expect.poll(() => p.evaluate(() => window.__player!.answer(true))).not.toBeNull();
  await expect.poll(() => p.evaluate(() => window.__player!.pstate()?.carrying)).toBe(true);
}

/** Đứng cách tâm trụ dz theo trục z (2.2 < deliverRadius: trong vùng giao), chờ vài khung hình. */
async function standAt(p: Page, r: Role, dz = 2.2) {
  await p.evaluate(([x, z]) => window.__player!.teleport(x, z), [PILLARS[r].x, PILLARS[r].z + dz] as const);
  await p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
}

/** Đã vào chơi: có vai và đã nhận state PLAY (vị trí đã đặt xong, dịch chuyển không bị đè). */
const inPlay = (p: Page) =>
  p.waitForFunction(() => window.__player?.phase() === 'PLAY' && !!window.__player.role());

const delivers = (log: GameEvent[], uid: string) =>
  log.filter((e) => e.type === 'deliver' && e.uid === uid).length;

test.setTimeout(120_000);

test('E2E-01 1 host + 4 player chơi trọn LOBBY → DEBRIEF', async ({ browser }) => {
  const errors: Errors = [];
  const { page: host, code } = await openHost(browser, errors);
  const players = await Promise.all(
    ['An', 'Bình', 'Chi', 'Dũng'].map((n) => joinPlayer(browser, code, n, errors)),
  );
  const roles = await Promise.all(
    players.map((p) =>
      expect
        .poll(() => role(p))
        .not.toBeNull()
        .then(() => role(p)),
    ),
  );
  expect(new Set(roles).size).toBe(4); // 4 người đầu chia đủ 4 vai
  await expect(host.getByRole('button', { name: 'Chốt luật' })).toBeEnabled();
  await host.getByRole('button', { name: 'Chốt luật' }).click();
  await expect.poll(() => hostPhase(host)).toBe('RULES');
  await host.evaluate((s) => window.__host!.advance(s), balance.timing.rulesSec);
  await expect.poll(() => hostPhase(host)).toBe('PLAY');

  // Người Dân tộc xây một sợi chỉ.
  const dt = players[roles.indexOf('dan_toc')]!;
  await inPlay(dt);
  await earnThread(dt);
  await standAt(dt, 'dan_toc');
  await expect.poll(() => dt.evaluate(() => window.__player!.pstate()?.carrying)).toBe(false);

  await advanceTo(host, balance.timing.playSec + 0.5);
  await expect.poll(() => hostPhase(host)).toBe('RESULTS');
  for (const p of players) await expect(p.getByText('Sợi chỉ xây')).toBeVisible();
  await host.getByRole('button', { name: 'Tiếp', exact: true }).click();
  await expect.poll(() => hostPhase(host)).toBe('DEBRIEF');
  for (const p of players) await expect(p.getByText('Nhìn lên máy chiếu')).toBeVisible();
  await host.getByRole('button', { name: 'Ván mới' }).click();
  await expect.poll(() => hostPhase(host)).toBe('LOBBY');
  expect(errors).toEqual([]);
});

test('E2E-02 tải lại trang lúc đang cầm sợi chỉ: đúng vai, vẫn cầm, giao được, không cộng trùng', async ({
  browser,
}) => {
  const errors: Errors = [];
  const { page: host, code } = await openHost(browser, errors);
  const p = await joinPlayer(browser, code, 'Lan', errors);
  await expect.poll(() => role(p)).not.toBeNull();
  const r = (await role(p))!;
  const uid = await p.evaluate(() => window.__player!.uid);
  await toPlay(host);
  await inPlay(p);
  await earnThread(p);

  await p.reload(); // tự vào lại (đã có trong roster), không gõ lại tên
  await inPlay(p);
  expect(await role(p)).toBe(r);
  expect(await p.evaluate(() => window.__player!.uid)).toBe(uid);
  expect(await p.evaluate(() => window.__player!.carrying())).toBe(true);

  await standAt(p, r);
  await p.waitForTimeout(3000);
  await expect.poll(() => p.evaluate(() => window.__player!.pstate()?.carrying)).toBe(false);
  // seq tiếp tục sau tải lại: câu mới vẫn được nhận (không bị coi là trùng).
  await earnThread(p);
  await standAt(p, r, 8); // ra khỏi rồi vào lại vùng giao
  await standAt(p, r, 2.2);
  await expect.poll(() => p.evaluate(() => window.__player!.pstate()?.carrying)).toBe(false);
  await host.waitForTimeout(500);
  expect(delivers(await hostLog(host), uid)).toBe(2);
  expect(errors).toEqual([]);
});

test('E2E-03 người chơi offline 10 s: hành động gửi bù đúng 1 lần', async ({ browser }) => {
  const errors: Errors = [];
  const { page: host, code } = await openHost(browser, errors);
  const p = await joinPlayer(browser, code, 'Minh', errors);
  await expect.poll(() => role(p)).not.toBeNull();
  const uid = await p.evaluate(() => window.__player!.uid);
  await toPlay(host);
  await inPlay(p);

  await p.evaluate(() => window.__player!.setOnline(false));
  const qid = await p.evaluate(() => window.__player!.answer(true));
  expect(qid).not.toBeNull();
  await p.waitForTimeout(10_000);
  const before = (await hostLog(host)).filter((e) => e.type === 'answer' && e.uid === uid).length;
  expect(before).toBe(0); // máy MC chưa nhận gì trong lúc mất mạng
  await p.evaluate(() => window.__player!.setOnline(true));
  await expect.poll(() => p.evaluate(() => window.__player!.pstate()?.carrying)).toBe(true);
  await host.waitForTimeout(1000);
  const answers = (await hostLog(host)).filter((e) => e.type === 'answer' && e.uid === uid);
  expect(answers).toHaveLength(1);
  expect(errors).toEqual([]);
});

/** Chuẩn bị cửa sổ báo động đợt 1: 2 người cùng đứng trong vòng trụ mục tiêu (lá chắn 2 ≥ required). */
async function alarmSetup(browser: Browser, errors: Errors) {
  const { page: host, code } = await openHost(browser, errors);
  const a = await joinPlayer(browser, code, 'Hoa', errors);
  const b = await joinPlayer(browser, code, 'Quân', errors);
  await expect.poll(() => role(a)).not.toBeNull();
  await expect.poll(() => role(b)).not.toBeNull();
  await toPlay(host);
  await advanceTo(host, WAVE1.warnAt + 1);
  const target = await host.evaluate(() => window.__host!.state().wave!.targets[0]!);
  // Đứng giữa ringInner và ringOuter.
  const mid = (balance.map.ringInner + balance.map.ringOuter) / 2;
  await inPlay(a);
  await inPlay(b);
  await standAt(a, target, mid);
  await standAt(b, target, -mid);
  await expect
    .poll(() =>
      host.evaluate(
        () => Object.values(window.__host!.state().players).filter((p) => p.ring !== null).length,
      ),
    )
    .toBe(2);
  return { host, a, b, target };
}

/** Sau khi máy MC trở lại: game tiếp tục, giờ không nhảy, đòn đánh tính đúng lá chắn. */
async function expectRecovered(host: Page, tBefore: number, target: Role) {
  await expect.poll(() => hostPhase(host)).toBe('PLAY');
  const tAfter = await hostT(host);
  expect(Math.abs(tAfter - tBefore)).toBeLessThan(2.5); // mốc đã dời đúng thời gian vắng
  expect(await host.evaluate(() => window.__host!.state().pausedAt)).toBeNull();
  await expect
    .poll(() =>
      host.evaluate(
        () => Object.values(window.__host!.state().players).filter((p) => p.ring !== null).length,
      ),
    )
    .toBe(2);
  await advanceTo(host, WAVE1.impactAt + 0.5);
  const impact = (await hostLog(host)).find((e) => e.type === 'wave_impact');
  expect(impact?.type === 'wave_impact' && impact.hits[target]).toMatchObject({ shield: 2, dmg: 0 });
}

test('E2E-04 máy MC tải lại trang giữa cửa sổ báo động', async ({ browser }) => {
  const errors: Errors = [];
  const { host, target } = await alarmSetup(browser, errors);
  // advance() tua cả chục giây game trong chưa tới 1 s thật: đợi snapshot kế tiếp (snapshotEverySec).
  await host.waitForTimeout(balance.network.snapshotEverySec * 1000 + 500);
  const tBefore = await hostT(host);
  await host.reload();
  await host.getByRole('button', { name: /^Tiếp tục phòng/ }).click();
  await host.waitForFunction(() => !!window.__host);
  await expectRecovered(host, tBefore, target);
  expect(errors).toEqual([]);
});

test('E2E-05 máy MC offline 20 s, không tải lại', async ({ browser }) => {
  const errors: Errors = [];
  const { host, a, b, target } = await alarmSetup(browser, errors);
  const tBefore = await hostT(host);
  await host.evaluate(() => window.__host!.setOnline(false));
  await expect
    .poll(() => b.evaluate(() => window.__player!.text()), { timeout: 10_000 })
    .toContain('Đang chờ máy MC kết nối lại…');
  // Hành động trong lúc máy MC vắng: được xử lý khi máy MC trở lại.
  await b.evaluate(() => window.__player!.answer(true));
  await host.waitForTimeout(20_000);
  await host.evaluate(() => window.__host!.setOnline(true));
  await expect.poll(() => b.evaluate(() => window.__player!.pstate()?.carrying)).toBe(true);
  await expect.poll(() => a.evaluate(() => window.__player!.text())).not.toContain('Đang chờ máy MC');
  await expectRecovered(host, tBefore, target);
  expect(errors).toEqual([]);
});

test('E2E-06 hai tab cùng người chơi: tab cũ dừng, hiện thông báo', async ({ browser }) => {
  const errors: Errors = [];
  const { code } = await openHost(browser, errors);
  const old = await joinPlayer(browser, code, 'Thảo', errors);
  await expect.poll(() => role(old)).not.toBeNull();
  const fresh = await old.context().newPage();
  watchErrors(fresh, errors, 'tab2');
  await fresh.goto(`/?emu=1&room=${code}`); // cùng trình duyệt: tự vào lại
  await fresh.waitForFunction(() => !!window.__player?.pstate());
  await expect(old.getByText('Game đang mở ở tab khác')).toBeVisible();
  await expect(fresh.getByText('Game đang mở ở tab khác')).toHaveCount(0);
  expect(await role(fresh)).toBe(await role(old));
  expect(errors).toEqual([]);
});

test('E2E-07 vào muộn trước và sau lateJoinCutoffSec', async ({ browser }) => {
  const errors: Errors = [];
  const { page: host, code } = await openHost(browser, errors);
  const first = await joinPlayer(browser, code, 'Đầu', errors);
  await expect.poll(() => role(first)).not.toBeNull();
  await toPlay(host);
  await advanceTo(host, 30);
  const early = await joinPlayer(browser, code, 'Sớm', errors); // A15: có vai, chơi ngay
  await expect.poll(() => role(early)).not.toBeNull();
  await advanceTo(host, balance.timing.lateJoinCutoffSec + 1);
  const late = await joinPlayer(browser, code, 'Muộn', errors); // A16: chế độ xem
  await expect(late.getByText('Ván sắp kết thúc, bạn xem cùng lớp nhé')).toBeVisible();
  expect(await role(late)).toBeNull();
  expect(errors).toEqual([]);
});
