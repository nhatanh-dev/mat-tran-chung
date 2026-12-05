import * as THREE from 'three';
import { balance } from '../engine/balance';
import { rngFrom } from '../engine/rng';
import { INTERNATIONAL, type Role } from '../engine/types';
import { BADGES, type BadgeShape } from '../ui/common/icons';
import { GOLD, ROLE_COLOR } from './scene';

// Kích thước hình ảnh (không phải số luật): trụ 100% cao 7 m, mỗi vòng sợi chỉ = 5%.
export const PILLAR_HEIGHT = 7;
const RING_PCT = 5;
const RINGS = 100 / RING_PCT;
const RING_H = PILLAR_HEIGHT / RINGS;
const PEDESTAL_H = 0.35;

const lambert = (color: THREE.ColorRepresentation) =>
  new THREE.MeshLambertMaterial({ color, flatShading: true });
const glow = (color: THREE.ColorRepresentation, opacity = 1) =>
  new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1 });

export function badgeGeometry(shape: BadgeShape): THREE.ShapeGeometry {
  const s = new THREE.Shape(shape.outer.map(([x, y]) => new THREE.Vector2(x, y)));
  s.holes = shape.holes.map((h) => new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))));
  return new THREE.ShapeGeometry(s);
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
  h: number;
  capH: number;
};

export class World {
  readonly group = new THREE.Group();
  private decor = new THREE.Group();
  private pillars = {} as Record<Role, PillarView>;
  private lampOrbs: THREE.Mesh[] = [];
  private tmp = new THREE.Matrix4();

  constructor() {
    const m = balance.map;
    // Nền cát ấm + vữa dưới quảng trường + lối đi tới 3 trụ quốc tế.
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(150, 48).rotateX(-Math.PI / 2),
      lambert('#E4C892'),
    );
    const grout = new THREE.Mesh(
      new THREE.CircleGeometry(m.plazaRadius + 0.25, 48).rotateX(-Math.PI / 2),
      lambert('#B99A6E'),
    );
    grout.position.y = 0.01;
    const plaza = new THREE.Mesh(
      plazaGeometry(m.plazaRadius),
      new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
    );
    plaza.position.y = 0.02;
    this.group.add(ground, grout, plaza);
    const roadMat = lambert('#EAD4A8');
    for (const r of INTERNATIONAL) {
      const c = m.pillars[r],
        d = Math.hypot(c.x, c.z),
        len = d - m.plazaRadius;
      const road = new THREE.Mesh(new THREE.PlaneGeometry(3.2, len).rotateX(-Math.PI / 2), roadMat);
      road.position.set((c.x / d) * (m.plazaRadius + len / 2), 0.015, (c.z / d) * (m.plazaRadius + len / 2));
      road.rotation.y = Math.atan2(c.x, c.z);
      this.group.add(road);
    }
    for (const r of balance.roles.order) this.buildPillar(r);
    this.buildLamps();
    this.buildDecor();
    this.group.add(this.decor);
  }

  private buildPillar(role: Role) {
    const m = balance.map,
      c = m.pillars[role],
      R = m.pillarBodyRadius,
      color = new THREE.Color(ROLE_COLOR[role]);
    const base = new THREE.Group();
    base.position.set(c.x, 0, c.z);
    // Vùng vòng tay trên mặt đất (ringInner..ringOuter).
    const zone = new THREE.Mesh(
      new THREE.RingGeometry(m.ringInner, m.ringOuter, 48).rotateX(-Math.PI / 2),
      glow(color, 0.13),
    );
    zone.position.y = 0.03;
    const edge = new THREE.Mesh(
      new THREE.RingGeometry(m.ringOuter - 0.09, m.ringOuter, 64).rotateX(-Math.PI / 2),
      glow(color, 0.4),
    );
    edge.position.y = 0.035;
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(R + 0.35, R + 0.55, PEDESTAL_H, 14),
      lambert('#A89A88'),
    );
    pedestal.position.y = PEDESTAL_H / 2;
    // Thân trụ: các vòng sợi chỉ xếp chồng, sắc xen kẽ.
    const rings = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(R, R, RING_H * 0.84, 14).translate(0, (RING_H * 0.84) / 2, 0),
      lambert('#ffffff'),
      RINGS,
    );
    const light = color.clone().lerp(new THREE.Color('#ffffff'), 0.22);
    for (let i = 0; i < RINGS; i++) rings.setColorAt(i, i % 2 ? light : color);
    // Huy hiệu vai trên đỉnh, phát sáng nhẹ.
    const top = new THREE.Group();
    const halo = new THREE.Mesh(new THREE.CircleGeometry(1.05, 20), glow(color, 0.85));
    const badge = new THREE.Mesh(badgeGeometry(BADGES[role]).scale(0.78, 0.78, 1), glow('#FFF6DD'));
    badge.position.z = 0.02;
    const back = badge.clone();
    back.rotation.y = Math.PI;
    back.position.z = -0.02;
    halo.material.side = THREE.DoubleSide;
    top.add(halo, badge, back);
    base.add(zone, edge, pedestal, rings, top);
    const view: PillarView = { rings, top, h: -1, capH: -1 };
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

  private buildLamps() {
    const pole = new THREE.CylinderGeometry(0.07, 0.1, 1.5, 6).translate(0, 0.75, 0),
      orb = new THREE.IcosahedronGeometry(0.3, 0),
      pad = new THREE.RingGeometry(balance.map.lampRadius - 0.07, balance.map.lampRadius, 32).rotateX(
        -Math.PI / 2,
      );
    const poleMat = lambert('#6B5442'),
      mats = new Map<string, THREE.Material>();
    const matFor = (pool: string, opacity = 1) => {
      const key = pool + opacity;
      if (!mats.has(key))
        mats.set(key, glow(pool === 'shared' ? '#FFE7A3' : ROLE_COLOR[pool as Role], opacity));
      return mats.get(key)!;
    };
    for (const l of balance.map.lamps) {
      const g = new THREE.Group();
      g.position.set(l.x, 0, l.z);
      const o = new THREE.Mesh(orb, matFor(l.pool));
      o.position.y = 1.75;
      const p = new THREE.Mesh(pad, matFor(l.pool, 0.55));
      p.position.y = 0.04;
      g.add(new THREE.Mesh(pole, poleMat), o, p);
      this.lampOrbs.push(o);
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
    const put = (mesh: THREE.InstancedMesh, i: number, r0: number, r1: number, s: number) => {
      const a = rand() * Math.PI * 2,
        r = r0 + rand() * (r1 - r0),
        k = s * (0.75 + rand() * 0.6);
      m.compose(
        new THREE.Vector3(r * Math.cos(a), 0, r * Math.sin(a)),
        q.setFromEuler(e.set(0, rand() * 6.28, 0)),
        new THREE.Vector3(k, k * (0.85 + rand() * 0.4), k),
      );
      mesh.setMatrixAt(i, m);
    };
    for (let i = 0; i < 70; i++) {
      put(trunks, i, edge + 2, edge + 16, 1);
      const mm = new THREE.Matrix4();
      trunks.getMatrixAt(i, mm);
      crowns.setMatrixAt(i, mm);
      crowns.setColorAt(i, greens[i % greens.length]!);
    }
    for (let i = 0; i < 36; i++) {
      put(rocks, i, edge + 1, edge + 12, 1);
      rocks.setColorAt(i, greys[i % greys.length]!);
    }
    this.decor.add(trunks, crowns, rocks);
  }

  setLow(low: boolean) {
    this.decor.visible = !low;
  }

  /** Cập nhật độ cao trụ (%), trần cap (%) và hiệu ứng nhẹ theo thời gian (giây). */
  update(heights: Record<Role, number>, caps: Record<Role, number>, time: number) {
    for (const r of balance.roles.order) {
      const v = this.pillars[r],
        h = heights[r];
      if (h !== v.h) {
        v.h = h;
        const n = h / RING_PCT,
          full = Math.floor(n),
          frac = n - full;
        for (let i = 0; i < RINGS; i++) {
          const k = i < full ? 1 : i === full ? frac : 0;
          this.tmp.makeScale(1, k, 1).setPosition(0, PEDESTAL_H + i * RING_H, 0);
          v.rings.setMatrixAt(i, this.tmp);
        }
        v.rings.count = Math.min(RINGS, Math.ceil(n));
        v.rings.instanceMatrix.needsUpdate = true;
      }
      v.top.position.y = PEDESTAL_H + (h / 100) * PILLAR_HEIGHT + 1.1 + Math.sin(time * 1.6) * 0.08;
      v.top.rotation.y = time * 0.6;
      if (v.cap) {
        const capH = caps[r],
          atCap = h >= capH - 1e-6 && capH < 100;
        v.cap.position.y = PEDESTAL_H + (capH / 100) * PILLAR_HEIGHT;
        const mat = v.cap.material as THREE.MeshBasicMaterial;
        mat.opacity = atCap ? 0.85 + 0.15 * Math.sin(time * 6) : 0.55;
        v.cap.scale.setScalar(atCap ? 1 + 0.03 * Math.sin(time * 14) : 1);
        v.cap.visible = capH < 100;
      }
    }
    for (const [i, o] of this.lampOrbs.entries()) {
      o.position.y = 1.75 + Math.sin(time * 2 + i) * 0.06;
      o.rotation.y = time * 0.8 + i;
    }
  }
}
