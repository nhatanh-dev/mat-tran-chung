import * as THREE from 'three';
import { balance } from '../engine/balance';
import { rngFrom } from '../engine/rng';
import { INTERNATIONAL, type Role, type Vec } from '../engine/types';
import { BADGES, type BadgeShape } from '../ui/common/icons';
import { ENEMY, GOLD, ROLE_COLOR } from './scene';

// Kích thước hình ảnh (không phải số luật): trụ 100% cao 7 m, mỗi vòng sợi chỉ = 5%.
export const PILLAR_HEIGHT = 7;
const RING_PCT = 5;
const RINGS = 100 / RING_PCT;
const RING_H = PILLAR_HEIGHT / RINGS;
const PEDESTAL_H = 0.35;
const SHARED_LAMP = '#FFF1BF';
// Thân đèn lồng: kem/vàng ấm tự phát sáng, pha nhẹ màu vai (m6-polish mục 1).
const LAMP_BODY = '#FFE9B0';
const FLY_SEC = 0.7; // sợi chỉ bay xoắn vào trụ khi giao (docs/06 mục 4.7)
const FLY_POOL = 8;

const lambert = (color: THREE.ColorRepresentation) =>
  new THREE.MeshLambertMaterial({ color, flatShading: true });
export const glow = (color: THREE.ColorRepresentation, opacity = 1) =>
  new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1 });
const additive = (color: THREE.ColorRepresentation, opacity: number) =>
  new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
const flatRing = (r0: number, r1: number, seg = 64) =>
  new THREE.RingGeometry(r0, r1, seg).rotateX(-Math.PI / 2);

export function badgeGeometry(shape: BadgeShape): THREE.ShapeGeometry {
  const s = new THREE.Shape(shape.outer.map(([x, y]) => new THREE.Vector2(x, y)));
  s.holes = shape.holes.map((h) => new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))));
  return new THREE.ShapeGeometry(s);
}

/** Texture quầng sáng tròn mờ dần (vẽ một lần). */
let haloTex: THREE.CanvasTexture | null = null;
export function halo() {
  if (haloTex) return haloTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!,
    grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  haloTex = new THREE.CanvasTexture(c);
  return haloTex;
}

/** Lớp gạch tròn của quảng trường: các vòng gạch đồng tâm, hai sắc xen kẽ. */
function plazaGeometry(radius: number) {
  const pos: number[] = [],
    col: number[] = [];
  const a = new THREE.Color('#E2C597'),
    b = new THREE.Color('#D3B080'),
    rings = 5,
    gap = 0.07;
  for (let k = 0; k < rings; k++) {
    const r0 = (radius * k) / rings + (k ? gap : 0),
      r1 = (radius * (k + 1)) / rings - gap,
      n = k ? 8 * k + 6 : 1;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2 + (k ? gap / r1 : 0),
        a1 = ((i + 1) / n) * Math.PI * 2 - (k ? gap / r1 : 0),
        c = (i + k) % 2 ? a : b,
        steps = k ? 2 : 16;
      for (let s = 0; s < steps; s++) {
        const t0 = a0 + ((a1 - a0) * s) / steps,
          t1 = a0 + ((a1 - a0) * (s + 1)) / steps;
        const p = (r: number, t: number) => [r * Math.cos(t), 0, -r * Math.sin(t)];
        pos.push(...p(r0, t0), ...p(r1, t0), ...p(r1, t1), ...p(r0, t0), ...p(r1, t1), ...p(r0, t1));
        for (let v = 0; v < 6; v++) col.push(c.r, c.g, c.b);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

type PillarView = {
  rings: THREE.InstancedMesh;
  top: THREE.Group;
  cap?: THREE.Mesh;
  alarm: THREE.Mesh;
  alarmEdge: THREE.Mesh;
  beam: THREE.Mesh;
  closed: THREE.Mesh;
  flash: THREE.Sprite;
  h: number;
  /** Thời điểm (giây) trụ vừa cao lên: trụ nảy + chớp sáng. */
  bumpAt: number;
};
type Fly = { mesh: THREE.Mesh; from: Vec; to: Role; at: number };

/** dùng được · khóa (đếm ngược) · đèn vai khác · tắt (LOBBY, hết câu). */
export type LampState = 'open' | 'locked' | 'other' | 'off';
type LampView = {
  pool: string;
  body: THREE.MeshBasicMaterial;
  color: THREE.Color;
  halo: THREE.Sprite;
  beam: THREE.Mesh;
  timer: THREE.Mesh;
  pad: THREE.MeshBasicMaterial;
  phase: number;
};

export type WorldView = {
  heights: Record<Role, number>;
  caps: Record<Role, number>;
  time: number;
  camera: THREE.Camera;
  /** Trụ đang bị nhắm và đã khép kín (shield ≥ required) hay chưa. */
  alarm: Partial<Record<Role, { closed: boolean }>>;
  lamp: (pool: string) => LampState;
  /** Phần thời gian khóa còn lại (0..1). */
  lockLeft: number;
  /** Cột sáng tím ở trụ mục tiêu (tắt khi người chơi đã đứng trong vòng). Mặc định bật. */
  beams?: boolean;
};

export class World {
  readonly group = new THREE.Group();
  private decor = new THREE.Group();
  private pillars = {} as Record<Role, PillarView>;
  private lamps: LampView[] = [];
  private tmp = new THREE.Matrix4();
  private dim = new THREE.Color('#3A3440');
  private flies: Fly[] = [];
  private time = 0;

  constructor() {
    const m = balance.map;
    // Nền cát ấm, vài mảng đất/cỏ khô khác màu, vữa dưới quảng trường, lối đi tương phản.
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(150, 48).rotateX(-Math.PI / 2),
      lambert('#DFC08A'),
    );
    this.group.add(ground, this.patches());
    const grout = new THREE.Mesh(
      new THREE.CircleGeometry(m.plazaRadius + 0.3, 48).rotateX(-Math.PI / 2),
      lambert('#A98A5E'),
    );
    grout.position.y = 0.02;
    const plaza = new THREE.Mesh(
      plazaGeometry(m.plazaRadius),
      new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
    );
    plaza.position.y = 0.03;
    this.group.add(grout, plaza);
    const edgeMat = lambert('#A98A5E'),
      roadMat = lambert('#F4E6C6');
    for (const r of INTERNATIONAL) {
      const c = m.pillars[r],
        d = Math.hypot(c.x, c.z),
        len = d - m.plazaRadius;
      for (const [w, mat, y] of [
        [3.7, edgeMat, 0.015],
        [3.1, roadMat, 0.022],
      ] as const) {
        const road = new THREE.Mesh(new THREE.PlaneGeometry(w, len).rotateX(-Math.PI / 2), mat);
        road.position.set((c.x / d) * (m.plazaRadius + len / 2), y, (c.z / d) * (m.plazaRadius + len / 2));
        road.rotation.y = Math.atan2(c.x, c.z);
        this.group.add(road);
      }
    }
    for (const r of balance.roles.order) this.buildPillar(r);
    this.buildFlies();
    this.buildLamps();
    this.buildDecor();
    this.group.add(this.decor);
  }

  /** Mảng nền đa giác thấp, tránh lối đi và vùng vòng tay. */
  private patches() {
    const rand = rngFrom('patches'),
      m = balance.map,
      pos: number[] = [],
      col: number[] = [];
    const colors = ['#D2AF74', '#CDBE7C', '#C7B276', '#D8B983'].map((c) => new THREE.Color(c));
    let placed = 0;
    for (let tries = 0; placed < 14 && tries < 400; tries++) {
      const a = rand() * Math.PI * 2,
        r = m.plazaRadius + 3 + rand() * (m.boundsRadius - m.plazaRadius - 2),
        x = Math.cos(a) * r,
        z = Math.sin(a) * r,
        size = 2.2 + rand() * 2.8;
      const nearPillar = Object.values(m.pillars).some(
        (p) => Math.hypot(p.x - x, p.z - z) < m.ringOuter + size,
      );
      const nearRoad = INTERNATIONAL.some((k) => {
        const p = m.pillars[k],
          d = Math.hypot(p.x, p.z),
          along = (x * p.x + z * p.z) / d;
        return along > 0 && along < d && Math.abs((x * p.z - z * p.x) / d) < size + 2;
      });
      if (nearPillar || nearRoad) continue;
      placed++;
      const n = 7,
        c = colors[placed % colors.length]!;
      const pts = Array.from({ length: n }, (_, i) => {
        const t = (i / n) * Math.PI * 2,
          k = size * (0.65 + rand() * 0.45);
        return [x + Math.cos(t) * k, z + Math.sin(t) * k];
      });
      for (let i = 0; i < n; i++) {
        const [x1, z1] = pts[i]!,
          [x2, z2] = pts[(i + 1) % n]!;
        pos.push(x, 0, z, x2!, 0, z2!, x1!, 0, z1!);
        for (let v = 0; v < 3; v++) col.push(c.r, c.g, c.b);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    mesh.position.y = 0.008;
    return mesh;
  }

  private buildPillar(role: Role) {
    const m = balance.map,
      c = m.pillars[role],
      R = m.pillarBodyRadius,
      color = new THREE.Color(ROLE_COLOR[role]);
    const base = new THREE.Group();
    base.position.set(c.x, 0, c.z);
    // Vòng bảo vệ: bình thường chỉ viền mảnh; báo động tô vành khuyên tím than nhấp nháy;
    // đủ lá chắn thì vàng.
    const edge = new THREE.Mesh(flatRing(m.ringOuter - 0.08, m.ringOuter), glow(color, 0.6));
    edge.position.y = 0.04;
    // Vùng báo động: phần tô trong suốt, viền ngoài dày nhấp nháy (m6-polish mục 5).
    const alarm = new THREE.Mesh(flatRing(m.ringInner, m.ringOuter), glow(ENEMY, 0.18));
    alarm.position.y = 0.035;
    alarm.visible = false;
    const alarmEdge = new THREE.Mesh(flatRing(m.ringOuter - 0.4, m.ringOuter + 0.1), glow('#9B7BE0', 0.9));
    alarmEdge.position.y = 0.05;
    alarmEdge.visible = false;
    // Cột sáng tím cao ở trụ mục tiêu, thấy từ mọi nơi (docs/06 mục 4.7).
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.5, 20, 16, 1, true).translate(0, 10, 0),
      glow('#8A6AD8', 0.2),
    );
    beam.visible = false;
    const flash = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: halo(),
        color,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    flash.visible = false;
    const closed = new THREE.Mesh(flatRing(m.ringOuter - 0.35, m.ringOuter + 0.05), glow(GOLD, 0.9));
    closed.position.y = 0.045;
    closed.visible = false;
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(R + 0.35, R + 0.55, PEDESTAL_H, 14),
      lambert('#A89A88'),
    );
    pedestal.position.y = PEDESTAL_H / 2;
    // Thân trụ: các vòng sợi chỉ xếp chồng, sắc xen kẽ.
    // Tự phát sáng nhẹ màu vai: ánh sáng ấm kéo màu xanh Thế giới về xám (m6-polish mục 4),
    // nên trụ đó bù nhiều hơn để 4 trụ cân nhau.
    const ringMat = lambert('#ffffff');
    ringMat.emissive.set(color).multiplyScalar(role === 'the_gioi' ? 0.42 : 0.12);
    const rings = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(R, R, RING_H * 0.84, 14).translate(0, (RING_H * 0.84) / 2, 0),
      ringMat,
      RINGS,
    );
    const light = color.clone().lerp(new THREE.Color('#ffffff'), 0.22);
    for (let i = 0; i < RINGS; i++) rings.setColorAt(i, i % 2 ? light : color);
    // Huy hiệu vai lơ lửng trên đỉnh, luôn quay về camera.
    const top = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.0, 24), glow(color));
    const rim = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.12, 24), glow('#FFF6DD'));
    const badge = new THREE.Mesh(badgeGeometry(BADGES[role]).scale(0.72, 0.72, 1), glow('#FFF6DD'));
    badge.position.z = 0.02;
    top.add(disc, rim, badge);
    top.renderOrder = 2;
    base.add(edge, alarm, alarmEdge, beam, closed, pedestal, rings, top, flash);
    const view: PillarView = { rings, top, alarm, alarmEdge, beam, closed, flash, h: -1, bumpAt: -9 };
    if (role !== 'dan_toc') {
      // Vạch trần nội lực: vòng vàng mờ ở độ cao cap.
      view.cap = new THREE.Mesh(
        new THREE.TorusGeometry(R + 0.42, 0.085, 6, 32).rotateX(Math.PI / 2),
        glow(GOLD, 0.55),
      );
      base.add(view.cap);
    }
    this.pillars[role] = view;
    this.group.add(base);
  }

  /** Đèn lồng câu hỏi: thân phát sáng, quầng sáng, cột sáng mờ, vòng đếm ngược khi khóa. */
  private buildLamps() {
    const r = balance.map.lampRadius;
    const post = new THREE.CylinderGeometry(0.06, 0.09, 1.25, 6).translate(0, 0.625, 0),
      body = new THREE.CylinderGeometry(0.34, 0.38, 0.62, 6).translate(0, 1.6, 0),
      // Mái nhỏ hơn thân: nhìn từ trên xuống vẫn thấy thân đèn sáng (không giống cái búa).
      roof = new THREE.ConeGeometry(0.26, 0.22, 6).translate(0, 2.02, 0),
      foot = new THREE.CylinderGeometry(0.34, 0.34, 0.06, 6).translate(0, 1.28, 0),
      beam = new THREE.CylinderGeometry(0.28, 0.5, 3.4, 12, 1, true).translate(0, 3.6, 0),
      pad = flatRing(r - 0.08, r),
      timer = flatRing(r + 0.08, r + 0.3, 48);
    const wood = lambert('#5E4636'),
      cap = lambert('#3E3038');
    for (const [i, l] of balance.map.lamps.entries()) {
      const shared = l.pool === 'shared',
        color = new THREE.Color(shared ? SHARED_LAMP : ROLE_COLOR[l.pool as Role]),
        bodyColor = new THREE.Color(LAMP_BODY).lerp(color, shared ? 0 : 0.3);
      const g = new THREE.Group();
      g.position.set(l.x, 0, l.z);
      const bodyMat = glow(bodyColor);
      const haloSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: halo(),
          color,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      haloSprite.position.y = 1.55;
      haloSprite.scale.setScalar(shared ? 2.6 : 2);
      const beamMesh = new THREE.Mesh(beam, additive(color, 0.12));
      const padMat = glow(color, 0.6);
      const timerMesh = new THREE.Mesh(timer, glow('#FFFFFF', 0.85));
      timerMesh.position.y = 0.05;
      timerMesh.visible = false;
      const p = new THREE.Mesh(pad, padMat);
      p.position.y = 0.045;
      g.add(
        new THREE.Mesh(post, wood),
        new THREE.Mesh(foot, cap),
        new THREE.Mesh(body, bodyMat),
        new THREE.Mesh(roof, cap),
        haloSprite,
        beamMesh,
        p,
        timerMesh,
      );
      this.lamps.push({
        pool: l.pool,
        body: bodyMat,
        color: bodyColor,
        halo: haloSprite,
        beam: beamMesh,
        timer: timerMesh,
        pad: padMat,
        phase: i * 0.7,
      });
      this.group.add(g);
    }
  }

  /** Cây và đá low-poly rải ngoài biên bản đồ: chỉ trang trí. */
  private buildDecor() {
    const rand = rngFrom('decor'),
      edge = balance.map.boundsRadius;
    const trunks = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.16, 0.24, 1.2, 5).translate(0, 0.6, 0),
      lambert('#7A5A3E'),
      70,
    );
    const crowns = new THREE.InstancedMesh(
      new THREE.ConeGeometry(1.25, 2.6, 6).translate(0, 2.3, 0),
      lambert('#ffffff'),
      70,
    );
    const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.75, 0), lambert('#ffffff'), 36);
    const greens = ['#5E9F4E', '#6FAE55', '#4E8B47', '#88B85C'].map((c) => new THREE.Color(c));
    const greys = ['#A9A196', '#968E84', '#B8AE9F'].map((c) => new THREE.Color(c));
    const m = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      e = new THREE.Euler();
    const put = (mesh: THREE.InstancedMesh, i: number, r0: number, r1: number) => {
      const a = rand() * Math.PI * 2,
        r = r0 + rand() * (r1 - r0),
        k = 0.75 + rand() * 0.6;
      m.compose(
        new THREE.Vector3(r * Math.cos(a), 0, r * Math.sin(a)),
        q.setFromEuler(e.set(0, rand() * 6.28, 0)),
        new THREE.Vector3(k, k * (0.85 + rand() * 0.4), k),
      );
      mesh.setMatrixAt(i, m);
    };
    for (let i = 0; i < 70; i++) {
      put(trunks, i, edge + 2, edge + 16);
      const mm = new THREE.Matrix4();
      trunks.getMatrixAt(i, mm);
      crowns.setMatrixAt(i, mm);
      crowns.setColorAt(i, greens[i % greens.length]!);
    }
    for (let i = 0; i < 36; i++) {
      put(rocks, i, edge + 1, edge + 12);
      rocks.setColorAt(i, greys[i % greys.length]!);
    }
    this.decor.add(trunks, crowns, rocks);
  }

  setLow(low: boolean) {
    this.decor.visible = !low;
  }

  /** Tâm và bán kính thân trụ hiện tại (để ẩn bảng tên bị trụ che). */
  pillarTop(r: Role) {
    return PEDESTAL_H + (Math.max(0, this.pillars[r].h) / 100) * PILLAR_HEIGHT;
  }

  /** Sợi chỉ bay xoắn từ vị trí giao vào đỉnh trụ (dùng lại một trong FLY_POOL mesh). */
  fly(from: Vec, to: Role) {
    const f = this.flies.reduce((a, c) => (c.at < a.at ? c : a));
    f.from = { x: from.x, z: from.z };
    f.to = to;
    f.at = this.time;
    (f.mesh.material as THREE.MeshBasicMaterial).color.set(ROLE_COLOR[to]);
  }

  private buildFlies() {
    const geo = new THREE.TorusGeometry(0.4, 0.09, 6, 18, Math.PI * 1.5);
    for (let i = 0; i < FLY_POOL; i++) {
      const mesh = new THREE.Mesh(geo, glow('#ffffff'));
      mesh.visible = false;
      this.group.add(mesh);
      this.flies.push({ mesh, from: { x: 0, z: 0 }, to: 'dan_toc', at: -9 });
    }
  }

  update(v: WorldView) {
    const { time } = v;
    this.time = time;
    for (const f of this.flies) {
      const k = (time - f.at) / FLY_SEC;
      f.mesh.visible = k >= 0 && k < 1;
      if (!f.mesh.visible) continue;
      const c = balance.map.pillars[f.to],
        e = k * k * (3 - 2 * k),
        a = k * Math.PI * 3,
        r = (1 - e) * 1.6;
      f.mesh.position.set(
        f.from.x + (c.x - f.from.x) * e + Math.cos(a) * r,
        1.6 + (this.pillarTop(f.to) + 0.6 - 1.6) * e + Math.sin(k * Math.PI) * 1.5,
        f.from.z + (c.z - f.from.z) * e + Math.sin(a) * r,
      );
      f.mesh.rotation.set(time * 6, time * 4, 0);
    }
    for (const r of balance.roles.order) {
      const p = this.pillars[r],
        h = v.heights[r];
      if (h !== p.h) {
        if (p.h >= 0 && h > p.h) p.bumpAt = time;
        p.h = h;
        const n = h / RING_PCT,
          full = Math.floor(n),
          frac = n - full;
        for (let i = 0; i < RINGS; i++) {
          const k = i < full ? 1 : i === full ? frac : 0;
          this.tmp.makeScale(1, k, 1).setPosition(0, PEDESTAL_H + i * RING_H, 0);
          p.rings.setMatrixAt(i, this.tmp);
        }
        p.rings.count = Math.min(RINGS, Math.ceil(n));
        p.rings.instanceMatrix.needsUpdate = true;
      }
      // Trụ nảy nhẹ + chớp sáng khi vừa cao lên.
      const bump = time - p.bumpAt;
      p.rings.scale.set(1, 1 + (bump < 0.4 ? Math.sin((bump / 0.4) * Math.PI) * 0.06 : 0), 1);
      p.flash.visible = bump < 0.5;
      if (p.flash.visible) {
        p.flash.position.y = this.pillarTop(r);
        p.flash.scale.setScalar(3 + bump * 8);
        p.flash.material.opacity = 1 - bump / 0.5;
      }
      p.top.position.y = this.pillarTop(r) + 1.4 + Math.sin(time * 1.6) * 0.1;
      p.top.quaternion.copy(v.camera.quaternion);
      if (p.cap) {
        const capH = v.caps[r],
          atCap = h >= capH - 1e-6 && capH < 100;
        p.cap.position.y = PEDESTAL_H + (capH / 100) * PILLAR_HEIGHT;
        const mat = p.cap.material as THREE.MeshBasicMaterial;
        mat.opacity = atCap ? 0.85 + 0.15 * Math.sin(time * 6) : 0.55;
        p.cap.scale.setScalar(atCap ? 1 + 0.03 * Math.sin(time * 14) : 1);
        p.cap.visible = capH < 100;
      }
      const a = v.alarm[r];
      p.alarm.visible = p.alarmEdge.visible = !!a && !a.closed;
      p.beam.visible = p.alarm.visible && v.beams !== false;
      p.closed.visible = !!a?.closed;
      const pulse = 0.5 + 0.5 * Math.sin(time * 6);
      (p.alarmEdge.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.65 * pulse;
      (p.beam.material as THREE.MeshBasicMaterial).opacity = 0.16 + 0.12 * pulse;
    }
    for (const l of this.lamps) {
      const s = v.lamp(l.pool),
        blink = 0.5 + 0.5 * Math.sin(time * 3 + l.phase);
      const k = s === 'open' ? 0 : s === 'locked' ? 0.35 : s === 'other' ? 0.55 : 0.6;
      l.body.color.copy(l.color).lerp(this.dim, k);
      l.halo.material.opacity = s === 'open' ? 0.55 + 0.35 * blink : s === 'locked' ? 0.15 : 0;
      l.halo.visible = s === 'open' || s === 'locked';
      l.beam.visible = s === 'open';
      (l.beam.material as THREE.MeshBasicMaterial).opacity = 0.05 + 0.04 * blink;
      // Vòng sáng dưới chân nhấp nháy khi đèn mở.
      l.pad.opacity = s === 'open' ? 0.5 + 0.45 * blink : s === 'locked' ? 0.4 : 0.15;
      l.timer.visible = s === 'locked' && v.lockLeft > 0;
      if (l.timer.visible) l.timer.geometry.setDrawRange(0, Math.ceil(v.lockLeft * 48) * 6);
    }
  }
}
