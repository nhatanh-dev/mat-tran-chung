import * as THREE from 'three';
import { balance } from '../../engine/balance';
import { byRole, cap } from '../../engine/pillars';
import { questionBank } from '../../engine/questions';
import { rngFrom } from '../../engine/rng';
import { pickRole } from '../../engine/roles';
import { ROLES, type Role, type Vec } from '../../engine/types';
import { Crowd, NAME_Y, type Body, type Pose } from '../../render/character';
import { GuideArrow } from '../../render/effects';
import { NAMEPLATE_PX, Nameplates } from '../../render/nameplates';
import { MAX_AZIMUTH, Stage } from '../../render/scene';
import { World } from '../../render/world';
import type { StringKey } from '../common/strings.vi';
import { QuestionCard } from './card';
import { collide, Controls } from './controls';
import { Hud } from './hud';

/*
 * Xem thử M2a (index.html?dev=1): cảnh, nhân vật, điều khiển, HUD, thẻ câu hỏi; 29 bot đi lại để nhìn mật độ.
 * Chưa có luật hay mạng: bot ở đây chỉ là hình (M2b thay bằng loopback + bot chạy engine).
 * Tham số: view=play|overview|closeup, card=1 (câu dài nhất) hoặc q=<id>, hint=<khóa>, role=<vai>,
 * low=1 (ép chế độ nhẹ), bots=<số>.
 */

// Tên mẫu cho bot xem thử (dữ liệu người chơi giả, không phải chữ giao diện).
const BOT_NAMES =
  'Lan Minh Hùng Thảo Quân Mai Tuấn Hà Phúc Ngọc Khoa Linh Duy Trang Bảo Vy Nam Hương Long Yến Đạt My Sơn Châu Hiếu Nhi Toàn Uyên Khánh'.split(
    ' ',
  );
const PLAYER_NAME = 'Huỳnh Thị Phượng'; // tên dài nhất cần thử (docs/06 mục 10)
const DEMO_H: Record<Role, number> = { dan_toc: 62, dong_duong: 72, a_phi: 50, the_gioi: 34 };

type BotPhase = 'lamp' | 'answer' | 'carry' | 'ring' | 'hold' | 'wave';
type Bot = { body: Body; role: Role; phase: BotPhase; dest: Vec; until: number; face: Vec | null };

declare global {
  interface Window {
    __mtc?: {
      ready: boolean;
      fps: () => number;
      low: () => boolean;
      tris: number;
      setLow: (l: boolean) => void;
    };
  }
}

export function startDevPreview() {
  const qs = new URLSearchParams(location.search);
  const view = qs.get('view') ?? 'play';
  const role = (ROLES as readonly string[]).includes(qs.get('role') ?? '')
    ? (qs.get('role') as Role)
    : 'a_phi';
  const rand = rngFrom('dev-preview');
  document.querySelector('main')?.remove();

  const canvas = document.createElement('canvas');
  canvas.className = 'game-canvas';
  document.body.prepend(canvas);
  const stage = new Stage(canvas, qs.get('low') === null);
  const world = new World();
  const crowd = new Crowd(balance.roles.maxPlayers);
  const plates = new Nameplates();
  const arrow = new GuideArrow();
  stage.scene.add(world.group, crowd.group, plates.group, arrow.mesh);
  stage.onLowChange = (low) => world.setLow(low);
  if (qs.get('low') === '1') stage.setLow(true);

  const pillars = byRole((r) => ({ h: DEMO_H[r], pending: 0 }));
  const caps = byRole((r) => cap(pillars, r, balance));
  const lit = (pool: string) => pool === 'shared' || pool === role;

  // Người chơi.
  const spawn = (r: Role): Body => {
    const c = balance.map.pillars[r],
      a = rand() * Math.PI * 2,
      d = balance.map.spawnRadiusAroundOwnPillar;
    return {
      x: c.x + Math.cos(a) * d,
      z: c.z + Math.sin(a) * d,
      ry: a,
      moving: false,
      pose: 'none',
      visible: true,
    };
  };
  const me = spawn(role);
  crowd.add({ role, skin: 1, hair: 3, hairColor: 0 }, me);
  plates.add(PLAYER_NAME);
  let carrying = false;

  // Bot xem thử: phân vai bằng engine để tỉ lệ giống ván thật.
  const counts = byRole(() => 0);
  counts[role]++;
  const bots: Bot[] = [];
  const botCount = view === 'closeup' ? 3 : Number(qs.get('bots') ?? 29);
  for (let i = 0; i < botCount; i++) {
    const r = view === 'closeup' ? ROLES.filter((x) => x !== role)[i]! : pickRole(counts, balance);
    counts[r]++;
    const body = spawn(r);
    // Cận cảnh: 4 kiểu tóc, 4 tông da khác nhau để duyệt hình.
    const look =
      view === 'closeup'
        ? { role: r, skin: [0, 2, 3][i]!, hair: [0, 1, 2][i]!, hairColor: [1, 2, 3][i]! }
        : {
            role: r,
            skin: Math.floor(rand() * 4),
            hair: Math.floor(rand() * 4),
            hairColor: Math.floor(rand() * 4),
          };
    crowd.add(look, body);
    plates.add(BOT_NAMES[i % BOT_NAMES.length]!);
    bots.push({ body, role: r, phase: 'lamp', dest: { x: body.x, z: body.z }, until: 0, face: null });
  }

  function plan(b: Bot, time: number) {
    const m = balance.map;
    const around = (c: Vec, r: number): Vec => {
      const a = rand() * Math.PI * 2;
      return { x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r };
    };
    b.face = null;
    if (b.phase === 'lamp') {
      const lamps = m.lamps.filter((l) => l.pool === 'shared' || l.pool === b.role);
      b.dest = around(lamps[Math.floor(rand() * lamps.length)]!, rand() * m.lampRadius * 0.7);
    } else if (b.phase === 'carry') b.dest = around(m.pillars[b.role], m.deliverRadius * 0.85);
    else if (b.phase === 'ring') {
      const r = rand() < 0.5 ? b.role : ROLES[Math.floor(rand() * 4)]!;
      b.dest = around(m.pillars[r], (m.ringInner + m.ringOuter) / 2);
      b.face = m.pillars[r];
    } else b.until = time + (b.phase === 'answer' ? 3 + rand() * 4 : b.phase === 'hold' ? 5 + rand() * 4 : 2);
  }
  function stepBot(b: Bot, dt: number, time: number) {
    const moving = b.phase === 'lamp' || b.phase === 'carry' || b.phase === 'ring';
    b.body.moving = false;
    if (moving) {
      const dx = b.dest.x - b.body.x,
        dz = b.dest.z - b.body.z,
        d = Math.hypot(dx, dz),
        s = Math.min(d, balance.movement.speed * dt);
      if (d > 0.05) {
        b.body.x += (dx / d) * s;
        b.body.z += (dz / d) * s;
        b.body.ry = Math.atan2(dx, dz);
        b.body.moving = true;
        collide(b.body);
      } else {
        const face = b.face;
        b.phase =
          b.phase === 'lamp' ? 'answer' : b.phase === 'carry' ? (rand() < 0.35 ? 'ring' : 'lamp') : 'hold';
        plan(b, time);
        if (b.phase === 'hold' && face) b.body.ry = Math.atan2(face.x - b.body.x, face.z - b.body.z);
      }
    } else if (time >= b.until) {
      b.phase =
        b.phase === 'answer'
          ? rand() < 0.7
            ? 'carry'
            : 'lamp'
          : b.phase === 'hold' && rand() < 0.25
            ? 'wave'
            : 'lamp';
      plan(b, time);
    }
    const poses: Record<BotPhase, Pose> = {
      lamp: 'none',
      answer: 'answer',
      carry: 'carry',
      ring: 'none',
      hold: 'hold',
      wave: 'wave',
    };
    b.body.pose = poses[b.phase];
  }
  bots.forEach((b) => plan(b, 0));
  // Chạy trước 25 giây để bot tản ra như giữa ván.
  if (view !== 'closeup') for (let t = 0; t < 25; t += 0.1) bots.forEach((b) => stepBot(b, 0.1, t));

  if (view === 'closeup') {
    // 4 vai, 4 tư thế, đứng hàng ngang trước trụ Dân tộc.
    const poses: Pose[] = ['wave', 'answer', 'carry', 'hold'];
    [me, ...bots.map((b) => b.body)].forEach((b, i) => {
      Object.assign(b, { x: -2.4 + i * 1.6, z: 12, ry: 0, moving: false, pose: poses[i] });
    });
    bots.length = 0;
    stage.place({ x: 0, y: 2.1, z: 17.2 }, { x: 0, y: 1.0, z: 12 });
  } else if (view === 'overview') stage.place({ x: 0, y: 52, z: 40 }, { x: 0, y: 0, z: -1.5 });

  // HUD + thẻ câu hỏi.
  const hud = new Hud(role, PLAYER_NAME);
  const card = new QuestionCard();
  document.body.append(hud.root, card.root);
  hud.setPillars(DEMO_H, caps);
  if (view !== 'play') hud.root.hidden = true;
  const hint = qs.get('hint');
  if (hint) hud.showHint(hint as StringKey, { X: 'Đông Dương', s: 3 }, true);
  const longest = [...questionBank.questions].sort((a, b) => b.prompt.length - a.prompt.length)[0]!;
  const q = qs.get('q') ? questionBank.questions.find((x) => x.id === qs.get('q')) : longest;
  if ((qs.get('card') === '1' || qs.get('q')) && q) {
    hud.hideHint();
    card.show(q, 'dev');
  }
  card.onChoose = (question, choice) => {
    carrying = choice === question.answer;
    hud.setCarrying(carrying);
  };

  const ray = new THREE.Raycaster(),
    ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),
    hit = new THREE.Vector3(),
    ndc = new THREE.Vector2();
  const controls = new Controls(
    canvas,
    (cx, cy) => {
      ndc.set((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1);
      ray.setFromCamera(ndc, stage.camera);
      return ray.ray.intersectPlane(ground, hit) ? { x: hit.x, z: hit.z } : null;
    },
    MAX_AZIMUTH,
  );

  const start = performance.now();
  let last = start,
    lastMap = 0;
  if (view === 'play') stage.follow(me, 1);
  function frame(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000),
      time = now / 1000;
    last = now;
    if (view !== 'closeup') {
      controls.enabled = !card.open;
      me.moving = controls.step(me, dt);
      me.pose = card.open ? 'answer' : carrying ? 'carry' : 'none';
      for (const b of bots) stepBot(b, dt, time - start / 1000);
    }
    crowd.update(time);
    const scale = stage.spriteScale(NAMEPLATE_PX);
    crowd.bodies.forEach((b, i) => plates.update(i, b.x, NAME_Y, b.z, b.visible, scale));
    world.update(DEMO_H, caps, time);
    const nearestLamp = balance.map.lamps
      .filter((l) => lit(l.pool))
      .reduce((a, l) => (Math.hypot(l.x - me.x, l.z - me.z) < Math.hypot(a.x - me.x, a.z - me.z) ? l : a));
    arrow.update(me, view === 'play' ? (carrying ? balance.map.pillars[role] : nearestLamp) : null, time);
    if (view === 'play') {
      stage.azimuth = controls.azimuth;
      stage.follow(me, 1 - Math.exp(-dt * 8));
    }
    hud.setClock(balance.timing.playSec - (now - start) / 1000);
    if (now - lastMap > 100) {
      hud.drawMap(me, lit);
      lastMap = now;
    }
    stage.render(now);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.__mtc = {
    ready: true,
    fps: () => stage.fps,
    low: () => stage.low,
    tris: crowd.trianglesPerCharacter,
    setLow: (l) => stage.setLow(l),
  };
}
