import * as THREE from 'three';
import { balance } from '../engine/balance';
import { INTERNATIONAL, ROLES, type Role, type Vec } from '../engine/types';
import { BADGES } from '../ui/common/icons';
import { t } from '../ui/common/strings.vi';
import { GOLD, ROLE_COLOR } from './scene';
import { glow, halo } from './world';

/*
 * Hiệu ứng riêng từng đòn (docs/06 mục 4.8): mũi đâm, vòng nứt 4 màu (đợt 1), khói xám + sợi chỉ
 * giữa các cặp (đợt 2), trời đỏ + 4 mũi đâm cùng lúc (đợt 3), kết quả đòn (khiên dội / trụ nứt),
 * và sợi chỉ nối các trụ (xám ở đợt 2, rực đỏ ở cảnh kết). Chỉ hình ảnh, không số luật.
 */

export type WaveRule = 'divide' | 'pairs' | 'surge';
/** Màu nhận diện từng đòn (trùng --wave-* trong base.css). */
export const WAVE_COLOR: Record<WaveRule, string> = { divide: '#7B4FD0', pairs: '#3E4A5E', surge: '#C0263F' };

export type FxView = {
  rule: WaveRule | null;
  targets: readonly Role[];
  focus: Role | null;
  /** Giây game kể từ lúc báo động. */
  since: number;
  /** Đợt "Chia để trị": vai đã đủ người trong vòng (vai 0 người không có khóa). */
  roles: Partial<Record<Role, boolean>> | null;
  /** Đợt "Gieo thù hằn": các cặp khác vai đang được tính. */
  pairs: readonly (readonly [Vec, Vec])[];
  /** Cảnh kết: 0..1, null = không. */
  end: number | null;
};

const SPIKE_HOVER = 5; // mũi đâm lơ lửng trên đỉnh trụ (m)
const PLUNGE_SEC = 0.25;
const RESULT_SEC = 1.6;
const PAIR_POOL = 160;
const PAIR_Y = 1.6; // ngang vai nhân vật: nhìn từ trên xuống ít bị thân che
const SMOKE = 22;
const SPARKS = 48;
const CHUNKS = 40;
const GREY = new THREE.Color('#8C8894');
const RED = new THREE.Color('#E5483B');

type Strike = { at: number; dmg: number; rule: WaveRule; done: boolean; miss: Role[] };
type Particle = { p: THREE.Vector3; v: THREE.Vector3; at: number; life: number };

export class WaveFx {
  readonly group = new THREE.Group();
  private spikes = {} as Record<Role, THREE.Mesh>;
  private spikeMat = {} as Record<Role, THREE.MeshBasicMaterial>;
  private strikes: Partial<Record<Role, Strike>> = {};
  private arcs: THREE.Mesh[] = [];
  private focusRing: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private links: { thin: THREE.Mesh; glow: THREE.Mesh }[] = [];
  private linkMat = glow('#E5483B', 0.35);
  private linkGlow = new THREE.MeshBasicMaterial({
    color: '#FF6A4D',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  private pairMesh: THREE.InstancedMesh;
  private pairGlow: THREE.InstancedMesh;
  private smoke: { s: THREE.Sprite; a: number; r: number; y: number; o: number }[] = [];
  private dome: THREE.Mesh;
  private domeAt = -9;
  private sparks: THREE.InstancedMesh;
  private sparkData: Particle[] = [];
  private chunks: THREE.InstancedMesh;
  private chunkData: Particle[] = [];
  private labels: { s: THREE.Sprite; c: HTMLCanvasElement; tex: THREE.CanvasTexture; at: number; r: Role }[] =
    [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private v = new THREE.Vector3();
  private v2 = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0);
  private one = new THREE.Vector3(1, 1, 1);
  private tint = new THREE.Color();
  private time = 0;

  constructor(private top: (r: Role) => number) {
    const m = balance.map;
    // Một vòng dùng lại cho trụ bị dồn; chỉ đổi vị trí và độ mờ trong update.
    this.focusRing = new THREE.Mesh(
      new THREE.RingGeometry(m.ringOuter - 0.55, m.ringOuter, 64).rotateX(-Math.PI / 2),
      glow(RED, 0.9),
    );
    this.focusRing.visible = false;
    this.group.add(this.focusRing);
    // Mũi đâm: chóp nhọn chĩa xuống.
    const cone = new THREE.ConeGeometry(0.85, 4.2, 6).rotateX(Math.PI).translate(0, 2.1, 0);
    for (const r of ROLES) {
      this.spikeMat[r] = glow('#7B4FD0', 0.95);
      const s = new THREE.Mesh(cone, this.spikeMat[r]);
      s.visible = false;
      this.spikes[r] = s;
      this.group.add(s);
    }
    // Vòng nứt 4 mảnh màu vai (đợt 1).
    const gap = 0.12;
    ROLES.forEach((r, i) => {
      const a = new THREE.Mesh(
        new THREE.RingGeometry(
          m.ringOuter - 0.55,
          m.ringOuter,
          20,
          1,
          (i * Math.PI) / 2 + gap,
          Math.PI / 2 - 2 * gap,
        ).rotateX(-Math.PI / 2),
        glow(ROLE_COLOR[r], 0.9),
      );
      a.visible = false;
      a.position.y = 0.06;
      this.arcs.push(a);
      this.group.add(a);
    });
    // Sợi chỉ nối các trụ: Dân tộc với từng trụ quốc tế + vòng ngoài giữa các trụ quốc tế.
    const pairs: [Role, Role][] = [
      ...INTERNATIONAL.map((r) => ['dan_toc', r] as [Role, Role]),
      ['dong_duong', 'a_phi'],
      ['a_phi', 'the_gioi'],
      ['the_gioi', 'dong_duong'],
    ];
    for (const [a, c] of pairs) {
      const p = m.pillars[a],
        q = m.pillars[c];
      const A = new THREE.Vector3(p.x, 2.4, p.z),
        C = new THREE.Vector3(q.x, 2.4, q.z),
        mid = A.clone().add(C).multiplyScalar(0.5).setY(1.3);
      const curve = new THREE.QuadraticBezierCurve3(A, mid, C);
      const thin = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.07, 5), this.linkMat);
      const wide = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.3, 6), this.linkGlow);
      this.links.push({ thin, glow: wide });
      this.group.add(thin, wide);
    }
    // Sợi chỉ đỏ giữa từng cặp (đợt 2): trụ đơn vị dài 1 m theo trục y, lõi sáng + quầng cộng màu.
    this.pairMesh = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.13, 0.13, 1, 6).translate(0, 0.5, 0),
      glow('#FF6A55'),
      PAIR_POOL,
    );
    this.pairGlow = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.4, 0.4, 1, 8).translate(0, 0.5, 0),
      // Pha trộn thường (không cộng màu): nhiều cặp chồng nhau không cháy trắng.
      new THREE.MeshBasicMaterial({ color: '#FF4A3A', transparent: true, opacity: 0.3, depthWrite: false }),
      PAIR_POOL,
    );
    for (const p of [this.pairMesh, this.pairGlow]) {
      p.count = 0;
      p.frustumCulled = false;
      this.group.add(p);
    }
    // Khói xám (đợt 2).
    for (let i = 0; i < SMOKE; i++) {
      const s = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: halo(),
          color: '#6F6B78',
          transparent: true,
          depthWrite: false,
          opacity: 0,
        }),
      );
      s.visible = false;
      this.smoke.push({
        s,
        a: (i / SMOKE) * Math.PI * 2,
        r: m.ringInner + ((i * 7) % 5) * 0.7,
        y: 0.9 + (i % 3) * 0.5,
        o: 0,
      });
      this.group.add(s);
    }
    // Khiên dội (chặn được): vòm vàng; tia vàng; mảnh vỡ (bị trúng).
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(m.ringOuter, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: GOLD,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    this.dome.visible = false;
    this.group.add(this.dome);
    this.sparks = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.3), glow(GOLD), SPARKS);
    this.chunks = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.45, 0.35, 0.45),
      new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true }),
      CHUNKS,
    );
    for (const [mesh, data, n] of [
      [this.sparks, this.sparkData, SPARKS],
      [this.chunks, this.chunkData, CHUNKS],
    ] as const) {
      mesh.frustumCulled = false;
      for (let i = 0; i < n; i++) {
        data.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), at: -9, life: 1 });
        mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0));
        if (mesh === this.chunks) mesh.setColorAt(i, new THREE.Color('#ffffff'));
      }
      this.group.add(mesh);
    }
    // Nhãn "−{dmg}" nổi lên trên trụ bị trúng.
    for (let i = 0; i < 4; i++) {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 128;
      const tex = new THREE.CanvasTexture(c);
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
      s.scale.set(12, 3, 1);
      s.visible = false;
      s.renderOrder = 10;
      this.labels.push({ s, c, tex, at: -9, r: 'dan_toc' });
      this.group.add(s);
    }
  }

  /** Đòn đánh vừa tới: mũi đâm cắm xuống, rồi khiên dội (dmg ≈ 0) hoặc trụ nứt. miss = vai thiếu (đợt 1). */
  impact(rule: WaveRule, dmg: Partial<Record<Role, number>>, miss: Partial<Record<Role, Role[]>> = {}) {
    for (const r of ROLES) {
      const d = dmg[r];
      if (d === undefined) continue;
      this.strikes[r] = { at: this.time, dmg: d, rule, done: false, miss: miss[r] ?? [] };
    }
  }

  private result(r: Role, s: Strike) {
    const c = balance.map.pillars[r],
      h = this.top(r);
    if (s.dmg < 0.5) {
      this.dome.position.set(c.x, 0, c.z);
      this.domeAt = this.time;
      this.burst(this.sparks, this.sparkData, 16, c, h + 1, 7, 1.2);
    } else {
      this.burst(this.chunks, this.chunkData, 10, c, h, 4, 1.4, ROLE_COLOR[r]);
      const l = this.labels.reduce((a, x) => (x.at < a.at ? x : a));
      const g = l.c.getContext('2d')!;
      g.clearRect(0, 0, 512, 128);
      // "−{dmg}", trúng một phần vì thiếu vai thì thêm "· thiếu" + huy hiệu các vai thiếu.
      const text = `−${Math.round(s.dmg)}` + (s.miss.length ? ` · ${t('wave.missing')}` : ''),
        icon = 64,
        font = s.miss.length ? 64 : 92;
      g.font = `800 ${font}px "Be Vietnam Pro", sans-serif`;
      g.textBaseline = 'middle';
      g.lineWidth = 12;
      g.lineJoin = 'round';
      g.strokeStyle = '#2A1420';
      g.fillStyle = '#FF6A5A';
      const w = g.measureText(text).width + s.miss.length * (icon + 10);
      // Thiếu nhiều vai: thu nhỏ cả dòng cho vừa nhãn.
      g.save();
      g.translate(256, 64);
      g.scale(Math.min(1, 492 / w), Math.min(1, 492 / w));
      let x = -w / 2;
      g.strokeText(text, x, 2);
      g.fillText(text, x, 2);
      x += g.measureText(text).width + 10;
      for (const role of s.miss) {
        const path = new Path2D(),
          { outer, holes } = BADGES[role];
        for (const poly of [outer, ...holes]) {
          poly.forEach(([px, py], i) =>
            path[i ? 'lineTo' : 'moveTo'](x + icon / 2 + (px * icon) / 2, -(py * icon) / 2),
          );
          path.closePath();
        }
        g.stroke(path);
        g.fillStyle = ROLE_COLOR[role];
        g.fill(path, 'evenodd');
        x += icon + 10;
      }
      g.restore();
      l.tex.needsUpdate = true;
      l.at = this.time;
      l.r = r;
    }
  }

  private burst(
    mesh: THREE.InstancedMesh,
    data: Particle[],
    n: number,
    c: Vec,
    y: number,
    speed: number,
    life: number,
    color?: string,
  ) {
    const free = data
      .map((d, i) => [d, i] as const)
      .sort((a, b) => a[0].at - b[0].at)
      .slice(0, n);
    free.forEach(([d, i], k) => {
      const a = (k / n) * Math.PI * 2 + i;
      d.p.set(c.x + Math.cos(a) * 1.2, y, c.z + Math.sin(a) * 1.2);
      d.v.set(Math.cos(a) * speed * 0.6, speed * (0.6 + ((i * 37) % 10) / 20), Math.sin(a) * speed * 0.6);
      d.at = this.time;
      d.life = life;
      if (color) mesh.setColorAt(i, this.tint.set(color));
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  private particles(mesh: THREE.InstancedMesh, data: Particle[], dt: number, spin: number) {
    data.forEach((d, i) => {
      const k = (this.time - d.at) / d.life;
      if (k < 0 || k >= 1) return mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0));
      d.v.y -= 14 * dt;
      d.p.addScaledVector(d.v, dt);
      if (d.p.y < 0.2) {
        d.p.y = 0.2;
        d.v.set(0, 0, 0);
      }
      const s = 1 - k * k;
      this.q.setFromAxisAngle(this.up, this.time * spin + i);
      mesh.setMatrixAt(i, this.m.compose(d.p, this.q, this.v.set(s, s, s)));
    });
    mesh.instanceMatrix.needsUpdate = true;
  }

  update(v: FxView, time: number) {
    const dt = Math.min(0.1, Math.max(0, time - this.time)),
      m = balance.map,
      rule = v.rule;
    this.time = time;
    this.focusRing.visible = rule === 'surge' && v.focus !== null;
    if (this.focusRing.visible && v.focus) {
      const c = m.pillars[v.focus];
      this.focusRing.position.set(c.x, 0.06, c.z);
      this.focusRing.material.opacity = 0.25 + 0.65 * (0.5 + 0.5 * Math.sin(time * 8));
    }
    // Sợi chỉ nối các trụ: đỏ nhạt; đợt 2 xám; cảnh kết rực đỏ.
    const end = v.end;
    this.linkMat.color.copy(rule === 'pairs' ? GREY : RED);
    this.linkMat.opacity = end !== null ? 1 : rule === 'pairs' ? 0.55 : 0.35;
    this.linkGlow.opacity = end !== null ? Math.min(1, end * 4) * (0.45 + 0.2 * Math.sin(time * 4)) : 0;
    for (const l of this.links) l.glow.visible = end !== null;

    // Mũi đâm.
    for (const r of ROLES) {
      const s = this.spikes[r],
        st = this.strikes[r],
        c = m.pillars[r];
      const hover = this.top(r) + SPIKE_HOVER + Math.sin(time * 3 + c.x) * 0.25;
      let y = hover,
        show = !!rule && v.targets.includes(r);
      if (st) {
        const k = (time - st.at) / PLUNGE_SEC;
        if (k < 1) {
          show = true;
          y = hover - (hover - this.top(r) - 0.4) * k * k;
        } else if (k - 1 < RESULT_SEC / PLUNGE_SEC) {
          if (!st.done) {
            st.done = true;
            this.result(r, st);
          }
          // Chặn được: mũi đâm bật ngược lên rồi mờ; bị trúng: biến mất.
          const b = (time - st.at - PLUNGE_SEC) / 0.6;
          show = st.dmg < 0.5 && b < 1;
          y = this.top(r) + 0.4 + b * 9;
          this.spikeMat[r].opacity = 0.95 * (1 - b);
        } else {
          delete this.strikes[r];
          show = false;
        }
      } else {
        // Hạ từ trên trời xuống trong giây đầu báo động.
        y = hover + Math.max(0, 1 - v.since) * 24;
        this.spikeMat[r].opacity = 0.95;
      }
      s.visible = show;
      if (!show) continue;
      this.spikeMat[r].color.set(WAVE_COLOR[st?.rule ?? rule ?? 'divide']);
      const big = rule === 'surge' && v.focus === r && !st ? 1.45 + 0.1 * Math.sin(time * 8) : 1;
      s.scale.setScalar(big);
      s.position.set(c.x, y, c.z);
      s.rotation.y = time * 1.5;
    }

    // Đợt 1: vòng nứt 4 mảnh màu vai quanh trụ mục tiêu; vai đạt thì sáng và khép lại.
    const t0 = rule === 'divide' ? v.targets[0] : undefined;
    ROLES.forEach((r, i) => {
      const a = this.arcs[i]!;
      a.visible = !!t0 && !!v.roles && r in v.roles;
      if (!a.visible || !t0) return;
      const c = m.pillars[t0],
        ok = !!v.roles?.[r],
        mid = (i * Math.PI) / 2 + Math.PI / 4,
        off = ok ? 0 : 0.45 + 0.1 * Math.sin(time * 5);
      // RingGeometry xoay -90° quanh x: góc θ ứng với (cos θ, −sin θ) trên mặt đất.
      a.position.set(c.x + Math.cos(mid) * off, 0.06, c.z - Math.sin(mid) * off);
      (a.material as THREE.MeshBasicMaterial).opacity = ok ? 0.95 : 0.35;
    });

    // Đợt 2: khói quanh vòng trụ mục tiêu, tan quanh các cặp; sợi chỉ đỏ nối từng cặp.
    const t2 = rule === 'pairs' ? v.targets[0] : undefined;
    for (const p of this.smoke) {
      p.s.visible = !!t2;
      if (!t2) continue;
      const c = m.pillars[t2],
        a = p.a + time * 0.12;
      const x = c.x + Math.cos(a) * p.r,
        z = c.z + Math.sin(a) * p.r;
      const near = v.pairs.some(
        ([A, B]) => Math.hypot(A.x - x, A.z - z) < 1.8 || Math.hypot(B.x - x, B.z - z) < 1.8,
      );
      const want = (near ? 0.08 : 0.6) * Math.min(1, v.since);
      p.o += (want - p.o) * Math.min(1, dt * 4);
      p.s.position.set(x, p.y + Math.sin(time + p.a) * 0.2, z);
      p.s.scale.setScalar(3.2 + Math.sin(time * 0.7 + p.a) * 0.4);
      p.s.material.opacity = p.o;
    }
    const n = t2 ? Math.min(PAIR_POOL, v.pairs.length) : 0;
    for (let i = 0; i < n; i++) {
      const [A, B] = v.pairs[i]!;
      this.v.set(A.x, PAIR_Y, A.z);
      this.v2.set(B.x - A.x, 0, B.z - A.z);
      const len = this.v2.length();
      this.q.setFromUnitVectors(this.up, this.v2.normalize());
      this.m.compose(this.v, this.q, this.one.set(1, len, 1));
      this.pairMesh.setMatrixAt(i, this.m);
      this.pairGlow.setMatrixAt(i, this.m);
    }
    (this.pairGlow.material as THREE.MeshBasicMaterial).opacity = 0.3 + 0.1 * Math.sin(time * 5);
    for (const p of [this.pairMesh, this.pairGlow]) {
      p.count = n;
      p.instanceMatrix.needsUpdate = true;
    }

    // Kết quả đòn.
    const dk = (time - this.domeAt) / 1.2;
    this.dome.visible = dk >= 0 && dk < 1;
    if (this.dome.visible) {
      this.dome.scale.setScalar(0.7 + dk * 0.5);
      (this.dome.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - dk);
    }
    this.particles(this.sparks, this.sparkData, dt, 6);
    this.particles(this.chunks, this.chunkData, dt, 3);
    for (const l of this.labels) {
      const k = (time - l.at) / RESULT_SEC;
      l.s.visible = k >= 0 && k < 1;
      if (!l.s.visible) continue;
      const c = m.pillars[l.r];
      l.s.position.set(c.x, this.top(l.r) + 2 + k * 2.5, c.z);
      l.s.material.opacity = k < 0.7 ? 1 : (1 - k) / 0.3;
    }
  }
}
