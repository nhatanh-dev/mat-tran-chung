// Smoke test trên project Firebase THẬT (không phải emulator): 1 MC (?dev=1, bỏ điều kiện số người)
// + 2 người chơi (2 context = 2 uid ẩn danh): Hiện luật → Bắt đầu → PLAY → Kết thúc sớm → 4 bước
// tổng kết → DEBRIEF → "Kết thúc phiên" để xóa phòng.
// Cần `npm run dev` đang chạy ở cổng 5173. Dùng: npx tsx tools/smoke/real.ts
import { chromium, type Page } from '@playwright/test';
import balance from '../../config/balance.json' with { type: 'json' };

const BASE = 'http://localhost:5173';
const errors: string[] = [];
const steps: [string, boolean, string?][] = [];
const watch = (p: Page, who: string) => {
  p.on('pageerror', (e) => errors.push(`${who}: ${e.message}`));
  p.on('console', (m) => m.type() === 'error' && errors.push(`${who}: ${m.text()}`));
};
async function step(name: string, f: () => Promise<string | void>) {
  try {
    steps.push([name, true, (await f()) ?? '']);
  } catch (e) {
    steps.push([name, false, String(e).split('\n')[0]]);
    throw e;
  }
}

const browser = await chromium.launch();
const open = async (who: string, url: string) => {
  const page = await (await browser.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
  watch(page, who);
  await page.goto(BASE + url);
  return page;
};
/** Nút "Kết thúc phiên" chỉ có ở LOBBY / DEBRIEF: đi tới DEBRIEF bằng nút MC. */
async function toDebrief(H: Page) {
  const click = (name: string) => H.getByRole('button', { name, exact: true }).click({ timeout: 3000 });
  if (await H.getByRole('button', { name: 'Kết thúc sớm' }).isVisible()) {
    await click('Kết thúc sớm');
    await click('Bấm lần nữa để kết thúc');
    await H.getByRole('button', { name: 'Tiếp', exact: true }).waitFor({ timeout: 5000 });
  }
  for (
    let i = 0;
    i < 4 &&
    (await H.getByRole('button', { name: 'Tiếp', exact: true })
      .isVisible()
      .catch(() => false));
    i++
  ) {
    await click('Tiếp');
    await H.waitForTimeout(300);
  }
  await H.getByRole('button', { name: 'Ván mới' }).waitFor({ timeout: 5000 });
}
let code = '';
let host: Page | null = null;
let closed = false;
try {
  const H = (host = await open('MC', '/host.html?dev=1'));
  await step('MC tạo phòng', async () => {
    await H.getByRole('button', { name: 'Tạo phòng' }).click();
    await H.locator('.p-code').waitFor({ timeout: 20_000 });
    code = (await H.locator('.p-code').textContent())!;
    return `mã ${code}`;
  });
  const players: Page[] = [];
  for (const name of ['Smoke Một', 'Smoke Hai'])
    await step(`${name} vào phòng`, async () => {
      const p = await open(name, `/?room=${code}`);
      await p.locator('input[name=name]').fill(name);
      await p.getByRole('button', { name: 'Vào chơi' }).click();
      await p.locator('.hud').waitFor({ timeout: 20_000 });
      players.push(p);
      return (await p.locator('.hud').innerText()).split('\n')[0];
    });
  await step('MC thấy 2 người', async () => {
    await H.locator('.p-count', { hasText: '2 người' }).waitFor({ timeout: 10_000 });
    return H.locator('.p-count').innerText();
  });
  await step('Hiện luật → RULES trên cả 2 máy', async () => {
    await H.getByRole('button', { name: 'Hiện luật' }).click();
    for (const p of players) await p.getByText('nhận sợi chỉ').waitFor({ timeout: 10_000 });
  });
  await step('Bắt đầu → đếm ngược → PLAY (đồng hồ chạy, không có lớp phủ chờ MC)', async () => {
    await H.getByRole('button', { name: 'Bắt đầu' }).click();
    await H.locator('.p-clock').waitFor({ timeout: (balance.timing.countdownSec + 10) * 1000 });
    await players[0]!.waitForTimeout(3000);
    for (const p of players) {
      const txt = await p.locator('body').innerText();
      if (txt.includes('Đang chờ máy MC')) throw new Error('người chơi thấy "Đang chờ máy MC"');
      if (!/3:2\d|3:1\d/.test(txt)) throw new Error('không thấy đồng hồ PLAY: ' + txt.slice(0, 80));
    }
    return 'đồng hồ máy chiếu ' + (await H.locator('.p-clock').innerText());
  });
  await step('Kết thúc sớm (2 bước) → tổng kết 4 bước → DEBRIEF', async () => {
    await toDebrief(H);
    for (const p of players) await p.getByText('Nhìn lên máy chiếu').waitFor({ timeout: 10_000 });
  });
  await step('Kết thúc phiên → phòng bị xóa', async () => {
    await H.getByRole('button', { name: 'Kết thúc phiên' }).click();
    await H.getByRole('button', { name: 'Tạo phòng' }).waitFor({ timeout: 10_000 });
    closed = true;
    const p = await open('kiểm', `/?room=${code}`);
    await p.locator('input[name=name]').fill('Kiểm');
    await p.getByRole('button', { name: 'Vào chơi' }).click();
    await p.getByText(`Không tìm thấy phòng ${code}`).waitFor({ timeout: 10_000 });
    return 'người mới vào: "Không tìm thấy phòng"';
  });
} catch {
  // Dọn phòng dù có bước lỗi: không để rác trên project thật.
  if (host && code && !closed) {
    await toDebrief(host).catch(() => {});
    await host
      .getByRole('button', { name: 'Kết thúc phiên' })
      .click({ timeout: 5000 })
      .catch(() => {});
  }
} finally {
  await browser.close();
}
for (const [name, ok, note] of steps)
  console.log(`${ok ? 'ĐẠT ' : 'LỖI '} ${name}${note ? ' · ' + note : ''}`);
console.log(errors.length ? `Lỗi console:\n${errors.join('\n')}` : 'Không có lỗi console');
process.exit(steps.every((s) => s[1]) && !errors.length ? 0 : 1);
