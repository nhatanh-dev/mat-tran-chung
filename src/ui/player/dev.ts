import blockedTxt from '../../../config/blocked-names.txt?raw';
import { balance } from '../../engine/balance';
import { questionBank } from '../../engine/questions';
import { parseBlockedNames } from '../../engine/text';
import { HostLoop } from '../../net/hostLoop';
import { LocalBots } from '../../net/localBots';
import { Loopback } from '../../net/loopback';
import { PlayerApp } from './app';

/*
 * Bản chơi một máy (index.html?dev=1): máy MC + bot chạy cục bộ qua mạng giả, 1 người thật.
 * Tham số: bots=<số> (mặc định 29), acc=<0..1> độ chính xác bot, auto=0 (không tự bắt đầu),
 * nogl=1 (ép chế độ thẻ), low=1 (ép chế độ nhẹ), name=<tên>.
 */

const ROOM = '0000';
const STEP_MS = 50; // nhịp vòng máy MC, khớp 20 Hz của docs/05 mục 5
const AUTO_START_MS = 4500; // sau thẻ vai

declare global {
  interface Window {
    __mtc?: ReturnType<typeof devApi>;
  }
}

export function startDev() {
  const qs = new URLSearchParams(location.search);
  document.querySelector('main')?.remove();
  const net = new Loopback();
  const host = new HostLoop(
    net.host,
    { b: balance, bank: questionBank, blocked: parseBlockedNames(blockedTxt) },
    ROOM,
  );
  const bots = new LocalBots(
    (uid) => net.client(uid),
    balance,
    questionBank,
    ROOM,
    Number(qs.get('acc') ?? 0.7),
  );
  bots.add(Number(qs.get('bots') ?? 29));
  const name = qs.get('name') ?? 'Huỳnh Thị Phượng'; // tên dài nhất cần thử (docs/06 mục 10)
  const me = net.client('me');
  me.join(name);
  const app = new PlayerApp(me, balance, questionBank, ROOM, name, { gl: qs.get('nogl') !== '1' });
  if (qs.get('low') === '1') app.stage?.setLow(true);
  window.setInterval(() => {
    host.step();
    bots.step(STEP_MS / 1000);
  }, STEP_MS);
  if (qs.get('auto') !== '0')
    window.setTimeout(() => {
      if (host.s.phase !== 'LOBBY') return;
      host.command({ type: 'startRules', force: true });
      host.command({ type: 'startPlay' });
    }, AUTO_START_MS);

  window.__mtc = devApi(net, host, bots, app);
}

/** Điều khiển cho test và ảnh duyệt. */
function devApi(net: Loopback, host: HostLoop, bots: LocalBots, app: PlayerApp) {
  const run = () => {
    host.step();
    bots.step(STEP_MS / 1000);
  };
  return {
    ready: true,
    fps: () => app.stage?.fps ?? 0,
    /** Draw call và tam giác của khung hình gần nhất. */
    info: () => ({ ...app.stage?.renderer.info.render }),
    low: () => app.stage?.low ?? false,
    setLow: (l: boolean) => app.stage?.setLow(l),
    phase: () => host.s.phase,
    t: () => app.t,
    role: () => app.ps?.role ?? null,
    carrying: () => app.carrying,
    state: () => app.st,
    command: (type: 'startRules' | 'startPlay' | 'endEarly' | 'next' | 'prev' | 'newRound' | 'resume') => {
      if (type === 'startRules') host.command({ type, force: true });
      else host.command({ type });
    },
    pause: () => host.command({ type: 'pause', reason: 'mc' }),
    /** Tua giờ máy chủ sec giây, chạy bot theo từng bước để trạng thái liền mạch. */
    skip: (sec: number) => {
      for (let i = 0; i < (sec * 1000) / STEP_MS; i++) {
        net.skip(STEP_MS);
        run();
      }
    },
    openCard: (qid: string) => {
      const q = questionBank.questions.find((x) => x.id === qid);
      if (q) app.openCard(q);
    },
    /** Mở câu qid rồi chọn đúng hoặc sai (cho ảnh tổng kết, test). */
    answer: (qid: string, right: boolean) => {
      const q = questionBank.questions.find((x) => x.id === qid);
      if (!q) return;
      app.openCard(q);
      const i = app.card.order.findIndex((o) => (o === q.answer) === right);
      app.card.choose(i);
    },
    teleport: (x: number, z: number) => app.teleport(x, z),
    /** Số nhân vật đang hiện (kiểm mật độ). */
    people: () => app.visiblePeople(),
    overview: (on: boolean) => (app.overviewCam = on),
  };
}
