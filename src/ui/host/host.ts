import blockedTxt from '../../../config/blocked-names.txt?raw';
import { balance } from '../../engine/balance';
import { questionBank } from '../../engine/questions';
import { gameTime, type GameState } from '../../engine/reducer';
import { parseBlockedNames } from '../../engine/text';
import { connect, EMULATOR } from '../../net/firebase';
import { HostLoop, restoreState } from '../../net/hostLoop';
import { HostBots, onlineBotCount } from '../../net/hostBots';
import { LocalBots } from '../../net/localBots';
import { Loopback } from '../../net/loopback';
import { RoomHost } from '../../net/roomHost';
import { t } from '../common/strings.vi';
import { Projector } from './projector';
import './host.css';

/*
 * Máy MC: tạo / tiếp tục phòng (docs/05 mục 6), chạy vòng luật 20 Hz, màn máy chiếu (projector.ts).
 * ?dev=1: chế độ thử (docs/03 mục 2), "Hiện luật" không cần đủ người.
 * ?nogl=1: không dựng cảnh 3D (E2E).
 * ?local=1&bots=N: xem thử không cần Firebase (máy MC + N bot trên mạng giả), để chụp ảnh duyệt.
 * Nút "Chế độ trình diễn (không mạng)" mở đúng chế độ đó với SHOWCASE_BOTS bot, ngay trong trang
 * (không tải lại: Wi-Fi hỏng vẫn chạy được), dự phòng thay chế độ một máy (docs/10 M5-6).
 */

const STEP_MS = 50; // 20 Hz, docs/05 mục 5
const SHOWCASE_BOTS = 32;
const qs = new URLSearchParams(location.search);
const DEV = qs.get('dev') === '1';
const GL = qs.get('nogl') !== '1';
const ctx = { b: balance, bank: questionBank, blocked: parseBlockedNames(blockedTxt) };

declare global {
  interface Window {
    __host?: ReturnType<typeof testApi>;
  }
}

export async function startHost() {
  if (qs.get('local') === '1') return startLocal();
  const main = document.querySelector('main')!;
  main.className = 'screen host';
  main.textContent = '';
  const button = (label: string, on: () => void) => {
    const b = document.createElement('button');
    b.className = 'p-btn';
    b.textContent = label;
    b.addEventListener('click', on);
    return b;
  };
  const title = document.createElement('h1');
  title.className = 'title';
  title.textContent = t('join.title');
  const showcase = button(t('mc.showcase'), () => startLocal(SHOWCASE_BOTS));
  showcase.classList.add('ghost');
  main.append(
    title,
    button(t('mc.create'), () => void open(null)),
    showcase,
  );
  // Chỉ kết nối Firebase khi có phòng cũ để hỏi, hoặc khi MC bấm nút.
  // Mất mạng thì bỏ qua: nút trình diễn vẫn dùng được.
  const resumable = await RoomHost.resumable(connect).catch(() => null);
  if (resumable)
    main.insertBefore(
      button(t('mc.resumeRoom', { code: resumable }), () => void open(resumable)),
      showcase,
    );

  async function open(code: string | null) {
    const fb = await connect();
    let room: RoomHost,
      restored: GameState | undefined,
      savedAt: number | null = null;
    if (code) {
      const r = await RoomHost.resume(fb, code);
      room = r.room;
      restored = r.snapshot ? restoreState(r.snapshot, r.log) : undefined;
      savedAt = r.snapshot?.savedAt ?? null;
    } else {
      room = await RoomHost.create(fb);
    }
    const transport = new HostBots(room);
    const loop = new HostLoop(transport, ctx, room.code, restored);
    const bots = new LocalBots(
      (uid) => transport.client(uid),
      balance,
      questionBank,
      room.code,
      undefined,
      (i) => t('mc.botName', { n: i + 1 }),
    );
    bots.add(onlineBotCount(qs.get('bots'), balance.roles.maxPlayers));
    main.remove();
    const now = () => room.serverNow();
    // Dựng màn máy chiếu (WebGL, có thể mất ~1 s) trước khi cho đồng hồ game chạy lại.
    new Projector({
      loop,
      now,
      code: room.code,
      dev: DEV,
      gl: GL,
      close: () => void room.close().then(() => location.reload()),
    });
    // E03: vắng mặt từ lần lưu snapshot cuối tới giờ = tạm dừng ngầm, dời mọi mốc.
    if (savedAt !== null) loop.recoverFrom(savedAt);
    // Mất kết nối → tạm dừng ngầm; nối lại → tiếp tục, dời mốc (E04). Lần báo đầu tiên có thể là false.
    let seen = false;
    room.start((on) => {
      if (on) {
        seen = true;
        loop.online();
      } else if (seen) loop.offline();
    });
    window.setInterval(() => {
      loop.step();
      bots.step(STEP_MS / 1000);
    }, STEP_MS);
    if (EMULATOR)
      window.__host = testApi(loop, now, {
        setOnline: (on) => room.setOnline(on),
        /** Giờ game trong snapshot đã được máy chủ xác nhận. */
        ackedT: () =>
          room.acked ? gameTime(JSON.parse(room.acked.json) as GameState, room.acked.savedAt) : null,
      });
  }
}

/** Xem thử máy chiếu không cần mạng: bot chơi qua mạng giả (ảnh duyệt, kiểm giao diện). */
function startLocal(n = Number(qs.get('bots') ?? 30)) {
  document.querySelector('main')?.remove();
  const net = new Loopback(),
    loop = new HostLoop(net.host, ctx, '1234'),
    bots = new LocalBots(
      (uid) => net.client(uid),
      balance,
      questionBank,
      '1234',
      Number(qs.get('acc') ?? 0.75),
    );
  bots.add(n);
  const run = () => {
    loop.step();
    bots.step(STEP_MS / 1000);
  };
  window.setInterval(run, STEP_MS);
  new Projector({
    loop,
    now: net.serverNow,
    code: '1234',
    dev: true,
    gl: GL,
    close: () => location.reload(),
  });
  window.__host = testApi(loop, net.serverNow, {
    /** Tua giờ máy chủ sec giây, chạy máy MC + bot từng bước. */
    skip: (sec: number) => {
      for (let i = 0; i < (sec * 1000) / STEP_MS; i++) {
        net.skip(STEP_MS);
        run();
      }
    },
  });
}

/** Điều khiển cho E2E / ảnh duyệt (emulator hoặc ?local=1; không có trên project thật). */
function testApi(
  loop: HostLoop,
  now: () => number,
  extra: { setOnline?: (on: boolean) => void; skip?: (sec: number) => void; ackedT?: () => number | null },
) {
  return {
    ...extra,
    code: loop.s.roomCode,
    phase: () => loop.s.phase,
    step: () => loop.s.step,
    t: () => gameTime(loop.s, now()),
    state: () => loop.s,
    startRules: () => loop.command({ type: 'startRules', force: true }),
    startPlay: () => loop.command({ type: 'startPlay' }),
    next: () => loop.command({ type: 'next' }),
    /** Tua mốc pha sec giây (đỡ phải chờ thật cả playSec). */
    advance: (sec: number) => (loop.s.phaseStartAt -= sec * 1000),
  };
}
