import * as THREE from 'three';
import type { Balance } from '../../engine/balance';
import { byRole, cap } from '../../engine/pillars';
import type { GameState } from '../../engine/reducer';
import { ROLES, type Role, type Vec } from '../../engine/types';
import { ringOf } from '../../engine/waves';
import type { PosMsg, PublicState } from '../../net/types';
import { CARRY_LIFT, Crowd, lookFor, NAME_Y, type Body } from '../../render/character';
import { segmentHitsPillar } from '../../render/labels';
import { Nameplates, NAMEPLATE_PX, type PlateItem } from '../../render/nameplates';
import { Stage } from '../../render/scene';
import { WaveFx, type WaveRule } from '../../render/waveFx';
import { World } from '../../render/world';
import { waveView } from '../common/waveView';

type Person = { idx: number; name: string; role: Role | null };
/** Thẻ đòn: dời camera và điểm nhìn về phía người xem (m) để trụ mục tiêu lên nửa trên khung. */
const CARD_SHIFT = 9;

/**
 * Cảnh 3D máy chiếu (docs/06 mục 5): toàn bản đồ, mọi nhân vật theo vị trí máy MC nhận được.
 * Tổng kết bước 1 và DEBRIEF: mọi người chạy về đứng vòng tay quanh trụ của mình (docs/06 mục 6).
 */
export class ProjectorScene {
  readonly stage: Stage;
  private world = new World();
  private fx = new WaveFx((r) => this.world.pillarTop(r));
  /** Thẻ đòn: camera lướt tới trụ mục tiêu tới lúc này (performance.now). */
  private cardUntil = 0;
  private cardTarget: Role | null = null;
  /** Camera đang rời khung chuẩn (thẻ đòn / cảnh kết): lướt về rồi mới đặt cứng lại. */
  private away = false;
  private crowd: Crowd;
  private plates = new Nameplates();
  private items: PlateItem[] = [];
  private people = new Map<string, Person>();
  /** Chỗ (idx) của người đã rời phòng, dùng lại cho người mới. */
  private free: number[] = [];
  private slots = new Map<string, { x: number; z: number; ry: number }>();
  private tmp = new THREE.Vector3();
  private last = 0;

  constructor(
    canvas: HTMLCanvasElement,
    private b: Balance,
  ) {
    this.stage = new Stage(canvas, true);
    this.crowd = new Crowd(b.roles.maxPlayers);
    this.stage.scene.add(this.world.group, this.fx.group, this.crowd.group, this.plates.group);
    this.stage.onLowChange = (low) => this.world.setLow(low);
  }

  /**
   * Khung nhìn: wide = toàn bản đồ (boundsRadius), không thì gần hơn (khung 3D nhỏ ở LOBBY).
   * Thẻ đòn: lướt tới trụ mục tiêu, lệch khung để trụ nằm nửa trên (thẻ ở dải dưới); đợt "Gieo
   * thù hằn": zoom sát vòng mục tiêu suốt báo động (thấy rõ cặp); cảnh kết: kéo lên cao (docs/06 mục 4.8).
   */
  private camera(wide: boolean, end: boolean, zoom: Role | null, now: number, dt: number) {
    const st = this.stage,
      k = 1 - Math.exp(-dt * 2.2),
      c = this.cardTarget && now < this.cardUntil ? this.b.map.pillars[this.cardTarget] : null;
    if (c) {
      this.away = true;
      return st.glide(
        { x: c.x * 0.6, y: 30, z: c.z * 0.6 + 24 + CARD_SHIFT },
        { x: c.x, y: 2, z: c.z + CARD_SHIFT },
        k,
      );
    }
    const z = zoom && !end ? this.b.map.pillars[zoom] : null;
    if (z) {
      this.away = true;
      return st.glide({ x: z.x, y: 27, z: z.z + 21 }, { x: z.x, y: 0, z: z.z + 2 }, k);
    }
    if (end) {
      this.away = true;
      return st.glide({ x: 0, y: 66, z: 48 }, { x: 0, y: 0, z: -3 }, 1 - Math.exp(-dt * 1.4));
    }
    const pos = wide ? { x: 0, y: 50, z: 37 } : { x: 0, y: 40, z: 33 },
      look = wide ? { x: 0, y: 0, z: -1.5 } : { x: 0, y: 0, z: -2 };
    if (this.away) {
      st.glide(pos, look, k);
      if (st.camera.position.distanceTo(this.tmp.set(pos.x, pos.y, pos.z)) > 0.05) return;
      this.away = false;
    }
    st.place(pos, look);
  }

  /** Thẻ đòn trên máy chiếu: camera lướt tới trụ mục tiêu trong sec giây. */
  focusOn(target: Role, sec: number) {
    this.cardTarget = target;
    this.cardUntil = performance.now() + sec * 1000;
  }

  /** Đòn đánh vừa tới (từ log máy MC): mũi đâm, khiên dội / trụ nứt, rung màn. */
  impact(rule: WaveRule, dmg: Partial<Record<Role, number>>, miss: Partial<Record<Role, Role[]>> = {}) {
    this.fx.impact(rule, dmg, miss);
    const hit = Object.values(dmg).some((d) => (d ?? 0) >= 0.5);
    if (rule === 'surge' || hit) this.stage.shake(rule === 'surge' ? 0.7 : 0.4, 0.9);
  }

  frame(
    now: number,
    s: GameState,
    seen: ReadonlyMap<string, PosMsg>,
    wide: boolean,
    wave: PublicState['wave'],
    blocked: number,
    /** Giờ game (giây). */
    t: number,
  ) {
    const b = this.b,
      dt = Math.min(0.1, this.last ? (now - this.last) / 1000 : 0),
      time = now / 1000;
    this.last = now;
    const gather = (s.phase === 'RESULTS' && s.step === 0) || s.phase === 'DEBRIEF';
    if (gather) this.assignSlots(s);
    const k = 1 - Math.exp(-dt * 10);
    // Người bị xóa khỏi phòng (bóng ma LOBBY, Ván mới): ẩn và trả chỗ.
    for (const [uid, o] of this.people)
      if (!(uid in s.players)) {
        this.crowd.bodies[o.idx]!.visible = false;
        this.free.push(o.idx);
        this.people.delete(uid);
      }
    for (const uid in s.players) {
      const p = s.players[uid]!;
      let o = this.people.get(uid);
      if (!o) {
        const at = seen.get(uid) ?? p.pos ?? b.map.pillars[p.role ?? 'dan_toc'],
          look = lookFor(uid, p.role ?? 'dan_toc'),
          reuse = this.free.pop();
        if (reuse !== undefined) {
          Object.assign(this.crowd.bodies[reuse]!, { x: at.x, z: at.z, ry: 0, moving: false, pose: 'none' });
          this.crowd.setLook(reuse, look);
          this.plates.rename(reuse, p.name);
          o = { idx: reuse, name: p.name, role: p.role };
        } else {
          if (this.crowd.looks.length >= this.crowd.capacity) continue;
          const body: Body = { x: at.x, z: at.z, ry: 0, moving: false, pose: 'none', visible: false };
          o = { idx: this.crowd.add(look, body), name: p.name, role: p.role };
          this.plates.add(p.name);
          this.items.push({ x: 0, y: 0, z: 0, prio: 1, alive: false, dim: false });
        }
        this.people.set(uid, o);
      }
      if (p.role && p.role !== o.role) {
        o.role = p.role;
        this.crowd.setLook(o.idx, lookFor(uid, p.role));
      }
      if (p.name !== o.name) {
        o.name = p.name;
        this.plates.rename(o.idx, p.name);
      }
      const body = this.crowd.bodies[o.idx]!,
        msg = seen.get(uid);
      body.visible = !!p.role && p.active;
      const slot = gather ? this.slots.get(uid) : undefined;
      if (slot) {
        // Chạy về chỗ trong vòng tay với tốc độ chạy thật.
        const dx = slot.x - body.x,
          dz = slot.z - body.z,
          d = Math.hypot(dx, dz),
          step = b.movement.speed * dt;
        body.moving = d > 0.05;
        if (body.moving) {
          const f = Math.min(1, step / d);
          body.x += dx * f;
          body.z += dz * f;
          body.ry = Math.atan2(dx, dz);
        } else body.ry = slot.ry;
        body.pose = body.moving ? 'none' : 'hold';
        continue;
      }
      const to = msg ?? p.pos;
      if (!to) continue;
      const dx = to.x - body.x,
        dz = to.z - body.z;
      body.moving = Math.hypot(dx, dz) > 0.02 || msg?.a === 1;
      body.x += dx * k;
      body.z += dz * k;
      if (msg) {
        const dr = Math.atan2(Math.sin(msg.ry - body.ry), Math.cos(msg.ry - body.ry));
        body.ry += dr * k;
      }
      const ring = s.wave ? ringOf(body, b) : null;
      body.pose =
        msg?.a === 2
          ? 'answer'
          : msg?.a === 3
            ? 'carry'
            : s.phase === 'RESULTS'
              ? 'wave'
              : ring && s.wave?.targets.includes(ring) && !body.moving
                ? 'hold'
                : 'none';
    }
    this.crowd.update(time);
    const play = s.phase === 'PLAY';
    const view = waveView(
      b,
      wave,
      s.phase,
      t,
      wave && b.waves[wave.index]!.rule === 'pairs'
        ? [...this.people.values()].map((o) => {
            const p = this.crowd.bodies[o.idx]!;
            return { x: p.x, z: p.z, role: o.role, visible: p.visible };
          })
        : [],
      blocked,
    );
    this.camera(
      wide,
      view.end !== null,
      view.rule === 'pairs' ? (wave?.targets[0] ?? null) : null,
      performance.now(),
      dt,
    );
    this.stage.setMood(view.red, view.dark);
    this.fx.update(view, time);
    this.world.update({
      heights: byRole((r) => s.pillars[r].h),
      caps: byRole((r) => cap(s.pillars, r, b)),
      time,
      camera: this.stage.camera,
      alarm: Object.fromEntries(
        (play && wave ? wave.status : []).map((r) => [r.target, { closed: r.closed }]),
      ),
      lamp: () => (play && s.pausedAt === null ? 'open' : 'off'),
      lockLeft: 0,
    });
    this.layoutPlates(s.hideNames, play ? (wave?.targets ?? []) : []);
    this.stage.render(now);
  }

  /**
   * Vị trí trên màn (px trong canvas) của điểm ngay trên đỉnh trụ r, hoặc (below) ngay dưới chân
   * trụ phía người xem; null = sau camera.
   */
  screen(r: Role, below = false) {
    const c = this.b.map.pillars[r],
      v = (
        below
          ? this.tmp.set(c.x, 0, c.z + this.b.map.pillarBodyRadius + 0.6)
          : this.tmp.set(c.x, this.world.pillarTop(r) + 3.2, c.z)
      ).project(this.stage.camera);
    if (v.z > 1) return null;
    const el = this.stage.canvas;
    return { x: ((v.x + 1) / 2) * el.clientWidth, y: ((1 - v.y) / 2) * el.clientHeight };
  }

  fly(from: Vec, to: Role) {
    this.world.fly(from, to);
  }

  /** Vị trí vòng tay quanh trụ mình, chia đều theo thứ tự vào phòng (cố định trong một lần tụ). */
  private assignSlots(s: GameState) {
    const r0 = (this.b.map.ringInner + this.b.map.ringOuter) / 2;
    const groups = byRole<{ uid: string; order: number }[]>(() => []);
    for (const uid in s.players) {
      const p = s.players[uid]!;
      if (p.role && p.active) groups[p.role].push({ uid, order: p.joinOrder });
    }
    this.slots.clear();
    for (const r of ROLES) {
      const list = groups[r].sort((a, c) => a.order - c.order),
        c = this.b.map.pillars[r];
      list.forEach(({ uid }, i) => {
        const a = (i / list.length) * Math.PI * 2;
        const x = c.x + Math.sin(a) * r0,
          z = c.z + Math.cos(a) * r0;
        // Quay mặt ra ngoài (về phía lớp), tay dang ra nối với người bên cạnh.
        this.slots.set(uid, { x, z, ry: a });
      });
    }
  }

  /** dim = trụ đang bị nhắm: tên người đứng trong vòng mờ đi để thấy rõ vòng (máy chiếu). */
  private layoutPlates(hide: boolean, dim: readonly Role[]) {
    const stage = this.stage,
      bodies = this.crowd.bodies,
      m = this.b.map,
      cam = stage.camera.position;
    for (const i of this.free) this.items[i]!.alive = false;
    for (const o of this.people.values()) {
      const body = bodies[o.idx]!,
        it = this.items[o.idx]!;
      it.x = body.x;
      it.y = NAME_Y + (body.pose === 'carry' ? CARRY_LIFT : 0);
      it.z = body.z;
      it.alive = body.visible && !hide;
      it.prio = body.pose === 'carry' ? 2 : 1;
      const ring = dim.length ? ringOf(body, this.b) : null;
      it.dim = !!ring && dim.includes(ring);
    }
    this.plates.layout(
      stage.camera,
      stage.canvas.clientWidth,
      stage.canvas.clientHeight,
      stage.spriteScale(NAMEPLATE_PX),
      this.items,
      (p) =>
        ROLES.some((r) =>
          segmentHitsPillar(cam, this.tmp.copy(p), m.pillars[r], m.pillarBodyRadius, this.world.pillarTop(r)),
        ),
    );
  }
}
