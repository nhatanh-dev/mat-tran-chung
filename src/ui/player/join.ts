import { get, ref } from 'firebase/database';
import blockedTxt from '../../../config/blocked-names.txt?raw';
import { balance } from '../../engine/balance';
import { questionBank } from '../../engine/questions';
import { isBlockedName, normalizeName, parseBlockedNames } from '../../engine/text';
import { connect, EMULATOR, type Fb } from '../../net/firebase';
import { RoomClient } from '../../net/roomClient';
import type { PState } from '../../net/types';
import { t, type StringKey } from '../common/strings.vi';
import { PlayerApp } from './app';
import './player.css';

/*
 * Màn vào phòng (docs/06 mục 4.1, docs/03 mục 3). Nhớ mã + tên của lần vào gần nhất:
 * tải lại trang khi đã có trong roster thì tự vào lại (A11, E01), không phải gõ lại.
 */

const SAVED = 'mtc_player';
const ASSIGN_SLOW_MS = 5000; // docs/03 mục 3: quá 5 s hiện "Đang xếp vai…"
const RETRY_WAIT_MS = 3000;
const blocked = parseBlockedNames(blockedTxt);

declare global {
  interface Window {
    __player?: ReturnType<typeof testApi>;
  }
}

const { nameMaxGraphemes: G, nameMaxCodeUnits: U } = balance.roles;

export function startJoin() {
  const qs = new URLSearchParams(location.search);
  const saved = readSaved();
  const main = document.querySelector('main')!;
  main.className = 'screen join';
  main.innerHTML = `
    <h1 class="title"></h1>
    <form class="panel join-form" novalidate>
      <label><span></span><input name="code" inputmode="numeric" maxlength="4" autocomplete="off" /></label>
      <p class="join-err" data-for="code"></p>
      <label><span></span><input name="name" maxlength="${U}" autocomplete="off" /></label>
      <p class="join-err" data-for="name"></p>
      <button type="submit"></button>
      <p class="muted join-wait"></p>
    </form>`;
  const $ = <T extends Element>(s: string) => main.querySelector<T>(s)!;
  const [codeLabel, nameLabel] = main.querySelectorAll('label > span');
  $('h1').textContent = t('join.title');
  codeLabel!.textContent = t('join.code');
  nameLabel!.textContent = t('join.name');
  const form = $<HTMLFormElement>('form'),
    code = $<HTMLInputElement>('[name=code]'),
    name = $<HTMLInputElement>('[name=name]'),
    go = $<HTMLButtonElement>('button'),
    wait = $<HTMLElement>('.join-wait'),
    err = (f: 'code' | 'name', msg = '') => ($(`[data-for=${f}]`).textContent = msg);
  go.textContent = t('join.go');
  code.value = qs.get('room') ?? saved?.code ?? '';
  name.value = saved?.name ?? '';

  let busy = false;
  const update = () => {
    code.value = code.value.replace(/\D/g, '').slice(0, 4);
    // A04: tên rỗng hoặc chỉ khoảng trắng → nút mờ.
    go.disabled = busy || code.value.length !== 4 || !normalizeName(name.value, G, U);
  };
  code.addEventListener('input', () => (err('code'), update()));
  name.addEventListener('input', () => (err('name'), update()));
  update();

  let client: RoomClient | null = null,
    latest: PState | null = null,
    notify: (() => void) | null = null;
  const submit = async () => {
    busy = true;
    update();
    err('code');
    err('name');
    const fb = await connect();
    const room = code.value,
      nm = normalizeName(name.value, G, U);
    if (!(await RoomClient.exists(fb, room))) {
      err('code', t('join.err.room', { code: room }));
      busy = false;
      return update();
    }
    // Cùng danh sách tên cấm với máy MC: báo ngay, không cần gửi.
    if (isBlockedName(nm, blocked)) {
      err('name', t('join.err.name'));
      busy = false;
      return update();
    }
    if (client?.code !== room) {
      client = new RoomClient(fb, room);
      client.onPState((p) => {
        latest = p;
        notify?.();
      });
    }
    const resumePos = await client.lastPos();
    const slow = window.setTimeout(() => (wait.textContent = t('role.assigning')), ASSIGN_SLOW_MS);
    // Đã bị từ chối trước đó: pstate cũ không đổi nếu máy MC từ chối lại → chờ có hạn rồi dùng bản mới nhất.
    const stale = latest?.rejected ? latest : null;
    const changed = new Promise<void>((r) => (notify = r));
    client.join(nm);
    if (stale) await Promise.race([changed, new Promise((r) => window.setTimeout(r, RETRY_WAIT_MS))]);
    else while (!latest) await new Promise<void>((r) => (notify = r));
    notify = null;
    const p = latest!;
    window.clearTimeout(slow);
    wait.textContent = '';
    if (p.rejected) {
      err(p.rejected === 'full' ? 'code' : 'name', t(`join.err.${p.rejected}` as StringKey));
      busy = false;
      return update();
    }
    localStorage.setItem(SAVED, JSON.stringify({ code: room, name: nm }));
    main.remove();
    const app = new PlayerApp(client, balance, questionBank, room, p.name || nm, { gl: true, resumePos });
    if (EMULATOR) window.__player = testApi(app, client);
  };
  // Lỗi mạng (không kết nối được Firebase): mở lại nút để thử lại.
  const trySubmit = () =>
    submit().catch((e: unknown) => {
      console.error('[join]', e);
      busy = false;
      update();
    });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!go.disabled) void trySubmit();
  });

  // Tự vào lại khi đã có trong roster của phòng đã lưu (cùng uid ẩn danh trong trình duyệt).
  if (saved && (!qs.get('room') || qs.get('room') === saved.code))
    void connect().then(async (fb: Fb) => {
      const mine = await get(ref(fb.db, `rooms/${saved.code}/roster/${fb.uid}`)).catch(() => null);
      if (mine?.exists() && !busy) void trySubmit();
    });
}

/** Điều khiển cho E2E trên emulator (không có trên project thật). */
function testApi(app: PlayerApp, client: RoomClient) {
  return {
    uid: client.uid,
    role: () => app.ps?.role ?? null,
    carrying: () => app.carrying,
    pstate: () => app.ps,
    phase: () => app.st?.phase ?? null,
    /** Quan sát nhân vật đã nhận qua RoomClient.onPos (chỉ API emulator). */
    others: () =>
      [...app['others']].map(([uid, o]) => ({ uid, name: o.name, role: o.role, pos: o.samples.at(-1) })),
    t: () => app.t,
    /** Lớp phủ đang hiện (tab.other, host.waiting…): chữ trên màn. */
    text: () => document.body.innerText,
    /** Mở câu kế tiếp rồi chọn đúng / sai. */
    answer: (right: boolean) => {
      app.openCard();
      const q = app.card.q;
      if (!q) return null;
      app.card.choose(app.card.order.findIndex((o) => (o === q.answer) === right));
      return q.id;
    },
    /** Đứng tại (x, z): bước vào vòng giao của trụ thì tự giao sợi chỉ. */
    teleport: (x: number, z: number) => app.teleport(x, z),
    setOnline: (on: boolean) => client.setOnline(on),
  };
}

function readSaved(): { code: string; name: string } | null {
  try {
    const v = JSON.parse(localStorage.getItem(SAVED) ?? 'null') as { code?: unknown; name?: unknown } | null;
    return typeof v?.code === 'string' && typeof v.name === 'string' ? { code: v.code, name: v.name } : null;
  } catch {
    return null;
  }
}
