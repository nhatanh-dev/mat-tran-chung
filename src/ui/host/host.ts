import blockedTxt from '../../../config/blocked-names.txt?raw';
import { balance } from '../../engine/balance';
import { questionBank } from '../../engine/questions';
import { parseBlockedNames } from '../../engine/text';
import { connect, EMULATOR } from '../../net/firebase';
import { gameTime } from '../../engine/reducer';
import { HostLoop, restoreState } from '../../net/hostLoop';
import { RoomHost } from '../../net/roomHost';
import { t } from '../common/strings.vi';
import './host.css';

/*
 * Máy MC tối thiểu của M3: tạo / tiếp tục phòng (docs/05 mục 6), chạy vòng luật 20 Hz,
 * nút điều khiển cơ bản. Màn máy chiếu đầy đủ (LOBBY, HUD, RESULTS 4 bước…) làm ở M4.
 */

const STEP_MS = 50; // 20 Hz, docs/05 mục 5
// Chế độ thử (docs/03 mục 2): chốt luật không cần đủ minPlayersToStart người.
const DEV = new URLSearchParams(location.search).get('dev') === '1';
const ctx = { b: balance, bank: questionBank, blocked: parseBlockedNames(blockedTxt) };

declare global {
  interface Window {
    __host?: ReturnType<typeof testApi>;
  }
}

export async function startHost() {
  const main = document.querySelector('main')!;
  main.className = 'screen host';
  main.textContent = '';
  const button = (label: string, on: () => void) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.addEventListener('click', on);
    return b;
  };
  const title = document.createElement('h1');
  title.className = 'title';
  title.textContent = t('join.title');
  main.append(
    title,
    button(t('mc.create'), () => void open(null)),
  );
  // Chỉ kết nối Firebase khi có phòng cũ để hỏi, hoặc khi MC bấm nút.
  const resumable = await RoomHost.resumable(connect);
  if (resumable) main.append(button(t('mc.resumeRoom', { code: resumable }), () => void open(resumable)));

  async function open(code: string | null) {
    main.textContent = '';
    const fb = await connect();
    let room: RoomHost, loop: HostLoop;
    if (code) {
      const r = await RoomHost.resume(fb, code);
      room = r.room;
      loop = new HostLoop(room, ctx, code, r.snapshot ? restoreState(r.snapshot, r.log) : undefined);
      // E03: vắng mặt từ lần lưu snapshot cuối tới giờ = tạm dừng ngầm, dời mọi mốc.
      if (r.snapshot) loop.recoverFrom(r.snapshot.savedAt);
    } else {
      room = await RoomHost.create(fb);
      loop = new HostLoop(room, ctx, room.code);
    }
    // Mất kết nối → tạm dừng ngầm; nối lại → tiếp tục, dời mốc (E04). Lần báo đầu tiên có thể là false.
    let seen = false;
    room.start((on) => {
      if (on) {
        seen = true;
        loop.online();
      } else if (seen) loop.offline();
    });
    window.setInterval(() => loop.step(), STEP_MS);
    panel(main, room, loop, button);
    if (EMULATOR) window.__host = testApi(room, loop);
  }
}

function panel(
  main: HTMLElement,
  room: RoomHost,
  loop: HostLoop,
  button: (label: string, on: () => void) => HTMLButtonElement,
) {
  const s = loop.s,
    min = balance.roles.minPlayersToStart;
  main.innerHTML = `<div class="host-code"></div><div class="host-info"></div><div class="host-bar"></div>`;
  main.querySelector('.host-code')!.textContent = room.code;
  const info = main.querySelector<HTMLElement>('.host-info')!,
    bar = main.querySelector<HTMLElement>('.host-bar')!;
  const start = button(t('mc.start'), () => loop.command({ type: 'startRules', force: DEV })),
    pause = button(t('mc.pause'), () =>
      s.pausedAt === null ? loop.command({ type: 'pause', reason: 'mc' }) : loop.command({ type: 'resume' }),
    ),
    next = button(t('mc.next'), () => loop.command({ type: 'next' })),
    newRound = button(t('mc.newRound'), () => loop.command({ type: 'newRound' })),
    close = button(t('mc.close'), () => void room.close().then(() => location.reload()));
  bar.append(start, pause, next, newRound, close);
  window.setInterval(() => {
    const n = Object.values(s.players).filter((p) => p.active && p.role).length,
      time = Math.floor(gameTime(s, room.serverNow()));
    info.textContent = `${s.phase} · ${time} s · ${t('mc.players', { n })}`;
    start.hidden = s.phase !== 'LOBBY';
    start.disabled = n < min && !DEV;
    start.title = start.disabled ? t('mc.needPlayers', { n: min }) : '';
    pause.hidden = !['RULES', 'PLAY', 'RESULTS'].includes(s.phase);
    pause.textContent = t(s.pausedAt === null ? 'mc.pause' : 'mc.resume');
    next.hidden = s.phase !== 'RESULTS';
    newRound.hidden = s.phase !== 'DEBRIEF';
  }, 250);
}

/** Điều khiển cho E2E trên emulator (không có trên project thật). */
function testApi(room: RoomHost, loop: HostLoop) {
  return {
    code: room.code,
    phase: () => loop.s.phase,
    t: () => gameTime(loop.s, room.serverNow()),
    state: () => loop.s,
    startRules: () => loop.command({ type: 'startRules', force: true }),
    next: () => loop.command({ type: 'next' }),
    /** Tua mốc pha sec giây (đỡ phải chờ thật 210 s). */
    advance: (sec: number) => (loop.s.phaseStartAt -= sec * 1000),
    setOnline: (on: boolean) => room.setOnline(on),
  };
}
