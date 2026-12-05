import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rngFrom } from '../engine/rng';
import { ROLES, type Role } from '../engine/types';
import { BADGES } from '../ui/common/icons';
import { GOLD, ROLE_COLOR } from './scene';
import { badgeGeometry } from './world';

/** Tư thế tay: none = theo bước chạy/đứng. Chân luôn theo `moving`. */
export type Pose = 'none' | 'answer' | 'carry' | 'hold' | 'wave';
export type Look = { role: Role; skin: number; hair: number; hairColor: number };
export type Body = { x: number; z: number; ry: number; moving: boolean; pose: Pose; visible: boolean };

export const SKINS = ['#F6D3B3', '#E7B48F', '#C98E64', '#94603F'];
export const HAIR_COLORS = ['#2B1E1A', '#4A2F22', '#1C1C24', '#6B4630'];
const PANTS = '#3D3A4F';

// Tỉ lệ chibi đầu : thân ≈ 1 : 1,6 (docs/06 mục 2). Thân = chân 0,36 + mình 0,46.
const LEG = 0.36,
  TORSO = 0.46,
  HEAD_R = 0.27,
  HEAD_Y = TORSO + HEAD_R + 0.01;
export const NAME_Y = LEG + HEAD_Y + HEAD_R + 0.3;
/** Độ nâng bảng tên khi đang cầm sợi chỉ (sợi chỉ lơ lửng trên đầu). */
export const CARRY_LIFT = 0.95;

const flat = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);
const merge = (...gs: THREE.BufferGeometry[]) => {
  const out = mergeGeometries(gs.map((g) => flat(g).deleteAttribute('uv')))!;
  out.computeVertexNormals();
  return out;
};

function hairGeometries(): THREE.BufferGeometry[] {
  const cap = () =>
    new THREE.SphereGeometry(HEAD_R + 0.025, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.52).rotateX(-0.32);
  const fringe = () => new THREE.BoxGeometry(0.42, 0.08, 0.1).translate(0, 0.17, 0.2).rotateX(-0.25);
  const spikes = [-0.5, 0, 0.5, -0.25, 0.25].map((a, i) =>
    new THREE.ConeGeometry(0.075, 0.2, 4)
      .translate(0, 0.1, 0)
      .rotateZ(a)
      .rotateX(i > 2 ? -0.55 : -0.15)
      .translate(Math.sin(a) * 0.2, HEAD_R - 0.02, i > 2 ? -0.12 : 0.02),
  );
  return [
    merge(cap(), fringe()),
    merge(cap(), ...spikes),
    merge(cap(), fringe(), new THREE.SphereGeometry(0.115, 6, 4).translate(0, 0.2, -0.24)),
    merge(
      cap(),
      fringe(),
      new THREE.BoxGeometry(0.5, 0.42, 0.12).translate(0, -0.1, -0.2),
      new THREE.BoxGeometry(0.08, 0.32, 0.22).translate(0.25, -0.06, -0.06),
      new THREE.BoxGeometry(0.08, 0.32, 0.22).translate(-0.25, -0.06, -0.06),
    ),
  ];
}

/** Da / tóc cố định theo uid (mọi máy vẽ cùng một người giống nhau). */
export function lookFor(uid: string, role: Role): Look {
  const r = rngFrom('look:' + uid);
  return { role, skin: Math.floor(r() * 4), hair: Math.floor(r() * 4), hairColor: Math.floor(r() * 4) };
}

const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

/**
 * Đám đông nhân vật chibi: mỗi bộ phận là một InstancedMesh dùng chung cho mọi nhân vật
 * (docs/05 mục 8), màu theo instanceColor. Không tạo object mới trong vòng lặp khung hình.
 */
export class Crowd {
  readonly group = new THREE.Group();
  readonly looks: Look[] = [];
  readonly bodies: Body[] = [];
  private phase: number[] = [];
  private meshes: Record<string, THREE.InstancedMesh> = {};
  readonly trianglesPerCharacter: number;
  // Ma trận tạm, dùng lại mỗi khung hình.
  private root = new THREE.Matrix4();
  private torso = new THREE.Matrix4();
  private loc = new THREE.Matrix4();
  private out = new THREE.Matrix4();
  private euler = new THREE.Euler();

  constructor(readonly capacity: number) {
    const solid = new THREE.MeshLambertMaterial({ flatShading: true });
    const bright = new THREE.MeshBasicMaterial();
    // Quầng sáng và vệt sáng của sợi chỉ, màu theo instanceColor (màu vai). Trộn thường, không cộng
    // sáng: trên nền cát sáng, cộng sáng làm màu vai ngả trắng.
    const glowMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const shadow = new THREE.MeshBasicMaterial({
      color: '#000',
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    });
    const parts: [string, THREE.BufferGeometry, THREE.Material, number][] = [
      ['shadow', new THREE.CircleGeometry(0.42, 12).rotateX(-Math.PI / 2).translate(0, 0.025, 0), shadow, 1],
      ['leg', new THREE.BoxGeometry(0.15, LEG, 0.17).translate(0, -LEG / 2, 0), solid, 2],
      ['torso', new THREE.CylinderGeometry(0.2, 0.25, TORSO, 8).translate(0, TORSO / 2, 0), solid, 1],
      ['arm', new THREE.BoxGeometry(0.11, 0.3, 0.11).translate(0, -0.14, 0), solid, 2],
      ['hand', new THREE.BoxGeometry(0.12, 0.11, 0.12).translate(0, -0.33, 0), solid, 2],
      ['head', new THREE.IcosahedronGeometry(HEAD_R, 1).scale(1.06, 0.96, 1), solid, 1],
      [
        'eyes',
        merge(
          new THREE.BoxGeometry(0.06, 0.085, 0.03).translate(0.095, 0.0, HEAD_R - 0.015),
          new THREE.BoxGeometry(0.06, 0.085, 0.03).translate(-0.095, 0.0, HEAD_R - 0.015),
          // Miệng nhỏ.
          new THREE.BoxGeometry(0.08, 0.022, 0.03).translate(0, -0.11, HEAD_R - 0.035),
        ),
        solid,
        1,
      ],
      // Sợi chỉ đang cầm (docs/06 mục 4.7): to gấp đôi, lơ lửng trên đầu, quầng sáng, vệt khi chạy.
      ['thread', new THREE.TorusGeometry(0.4, 0.09, 6, 20, Math.PI * 1.5).rotateX(Math.PI / 2), bright, 1],
      ['threadGlow', new THREE.IcosahedronGeometry(0.62, 1), glowMat, 1],
      ['trail', new THREE.PlaneGeometry(0.42, 1.8).rotateX(-Math.PI / 2).translate(0, 0, -1.05), glowMat, 1],
    ];
    hairGeometries().forEach((g, i) => parts.push(['hair' + i, g, solid, 1]));
    for (const r of ROLES)
      parts.push([
        'badge_' + r,
        badgeGeometry(BADGES[r]).scale(0.085, 0.085, 1).rotateX(-0.11).translate(0, 0.3, 0.226),
        bright,
        1,
      ]);
    let tris = 0;
    for (const [name, geo, mat, per] of parts) {
      const mesh = new THREE.InstancedMesh(geo, mat, capacity * per);
      mesh.count = 0;
      mesh.frustumCulled = false;
      this.meshes[name] = mesh;
      this.group.add(mesh);
      const t = (geo.index ? geo.index.count : geo.attributes.position!.count) / 3;
      // Mỗi nhân vật dùng một kiểu tóc và một huy hiệu.
      if (!name.startsWith('hair') && !name.startsWith('badge_')) tris += t * per;
      else if (name === 'hair3' || name === 'badge_the_gioi') tris += t;
    }
    this.trianglesPerCharacter = tris;
  }

  add(look: Look, body: Body): number {
    const i = this.looks.length;
    this.looks.push(look);
    this.bodies.push(body);
    this.phase.push(i * 1.37);
    for (const mesh of Object.values(this.meshes))
      mesh.count = (this.looks.length * mesh.instanceMatrix.count) / this.capacity;
    this.setLook(i, look);
    return i;
  }

  /** Đổi vai/da/tóc (vd. phân vai lại ở ván mới). */
  setLook(i: number, look: Look) {
    this.looks[i] = look;
    const c = new THREE.Color(),
      m = this.meshes;
    m.torso!.setColorAt(i, c.set(ROLE_COLOR[look.role]));
    for (const k of [0, 1]) {
      m.arm!.setColorAt(i * 2 + k, c.set(ROLE_COLOR[look.role]));
      m.hand!.setColorAt(i * 2 + k, c.set(SKINS[look.skin]!));
      m.leg!.setColorAt(i * 2 + k, c.set(PANTS));
    }
    m.head!.setColorAt(i, c.set(SKINS[look.skin]!));
    m.eyes!.setColorAt(i, c.set('#2A2230'));
    m.thread!.setColorAt(i, c.set(ROLE_COLOR[look.role]).offsetHSL(0, 0.05, 0.12));
    m.threadGlow!.setColorAt(i, c.set(ROLE_COLOR[look.role]));
    m.trail!.setColorAt(i, c.set(ROLE_COLOR[look.role]));
    for (let h = 0; h < 4; h++) m['hair' + h]!.setColorAt(i, c.set(HAIR_COLORS[look.hairColor]!));
    for (const r of ROLES) m['badge_' + r]!.setColorAt(i, c.set(GOLD));
    for (const mesh of Object.values(m)) if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  private set(
    name: string,
    i: number,
    parent: THREE.Matrix4,
    x: number,
    y: number,
    z: number,
    rx = 0,
    rz = 0,
    ry = 0,
  ) {
    this.loc.makeRotationFromEuler(this.euler.set(rx, ry, rz)).setPosition(x, y, z);
    this.meshes[name]!.setMatrixAt(i, this.out.multiplyMatrices(parent, this.loc));
  }

  update(time: number) {
    for (let i = 0; i < this.looks.length; i++) {
      const b = this.bodies[i]!,
        look = this.looks[i]!,
        m = this.meshes;
      if (!b.visible) {
        for (const [name, mesh] of Object.entries(m)) {
          const per = mesh.instanceMatrix.count / this.capacity;
          for (let k = 0; k < per; k++) mesh.setMatrixAt(i * per + k, ZERO);
          void name;
        }
        continue;
      }
      const t = time + this.phase[i]!,
        run = b.moving ? Math.sin(t * 11) : 0;
      let bob = b.moving ? Math.abs(Math.cos(t * 11)) * 0.06 : Math.sin(t * 2.4) * 0.012;
      if (b.pose === 'wave') bob += Math.abs(Math.sin(t * 5)) * 0.1;
      this.root.makeRotationY(b.ry).setPosition(b.x, 0, b.z);
      this.set('shadow', i, this.root, 0, 0, 0);
      // Chân: vung khi chạy.
      this.set('leg', i * 2, this.root, -0.085, LEG + bob, 0, run * 0.75);
      this.set('leg', i * 2 + 1, this.root, 0.085, LEG + bob, 0, -run * 0.75);
      this.loc.makeRotationX(b.moving ? 0.12 : 0).setPosition(0, LEG + bob, 0);
      this.torso.multiplyMatrices(this.root, this.loc);
      this.set('torso', i, this.torso, 0, 0, 0);
      // Tay: x = xoay quanh trục X (âm = giơ ra trước/lên), z = dang ra ngoài (dương = ra ngoài).
      let lx = -run * 0.8,
        lz = 0.08,
        rx = run * 0.8,
        rz = 0.08,
        headX = 0,
        headZ = 0;
      if (!b.moving && b.pose === 'none') {
        lz += Math.sin(t * 2.4) * 0.04;
        rz += Math.sin(t * 2.4) * 0.04;
      }
      if (b.pose === 'answer') {
        rx = -2.1;
        rz = -0.42;
        headX = 0.12 + Math.sin(t * 3) * 0.05;
        headZ = 0.14;
        lx = -0.35;
        lz = 0.25;
      } else if (b.pose === 'carry') {
        // Hai tay giơ lên đỡ sợi chỉ trên đầu.
        lx = rx = -2.75;
        lz = rz = 0.05;
      } else if (b.pose === 'hold') {
        lx = rx = -0.25;
        lz = rz = 1.15;
      } else if (b.pose === 'wave') {
        const w = Math.sin(t * 9) * 0.35;
        lx = rx = 0;
        lz = 2.6 + w;
        rz = 2.6 - w;
      }
      for (const [k, side, ax, az] of [
        [0, -1, lx, lz],
        [1, 1, rx, rz],
      ] as const) {
        this.set('arm', i * 2 + k, this.torso, side * 0.27, TORSO - 0.06, 0, ax, side * az);
        this.set('hand', i * 2 + k, this.torso, side * 0.27, TORSO - 0.06, 0, ax, side * az);
      }
      this.set('head', i, this.torso, 0, HEAD_Y, 0, headX, headZ);
      this.set('eyes', i, this.torso, 0, HEAD_Y, 0, headX, headZ);
      for (let h = 0; h < 4; h++)
        if (h === look.hair) this.set('hair' + h, i, this.torso, 0, HEAD_Y, 0, headX, headZ);
        else m['hair' + h]!.setMatrixAt(i, ZERO);
      for (const r of ROLES)
        if (r === look.role) this.set('badge_' + r, i, this.torso, 0, 0, 0);
        else m['badge_' + r]!.setMatrixAt(i, ZERO);
      if (b.pose === 'carry') {
        const y = HEAD_Y + HEAD_R + 0.62 + Math.sin(t * 4) * 0.06;
        this.set('thread', i, this.torso, 0, y, 0, 0, 0, t * 2);
        this.set('threadGlow', i, this.torso, 0, y, 0);
        if (b.moving) this.set('trail', i, this.root, 0, LEG + y, 0);
        else m.trail!.setMatrixAt(i, ZERO);
      } else for (const k of ['thread', 'threadGlow', 'trail']) m[k]!.setMatrixAt(i, ZERO);
    }
    for (const mesh of Object.values(this.meshes)) mesh.instanceMatrix.needsUpdate = true;
  }
}
