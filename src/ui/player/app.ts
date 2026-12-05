import * as THREE from 'three';
import { lastImpactAt, type Balance } from '../../engine/balance';
import { lampCheck, spawnPoint } from '../../engine/client';
import {
  createQueue,
  nextQuestion,
  onAnswered,
  onClosed,
  queueSeed,
  type Question,
  type QuestionBank,
  type Queue,
} from '../../engine/questions';
import { byRole } from '../../engine/pillars';
import { ROLES, type Role, type Vec } from '../../engine/types';
import { distance, ringOf } from '../../engine/waves';
import { stateTime } from '../../net/hostLoop';
import type { ClientTransport, PosMsg, PState, PublicState, Results } from '../../net/types';
import { CARRY_LIFT, Crowd, lookFor, NAME_Y, type Body } from '../../render/character';
import { GroundTrail, GuideArrow, SelfMarker } from '../../render/effects';
import { segmentHitsPillar } from '../../render/labels';
import { Nameplates, NAMEPLATE_PX, type PlateItem } from '../../render/nameplates';
import { ENEMY, MAX_AZIMUTH, ROLE_COLOR, Stage } from '../../render/scene';
import { WaveFx } from '../../render/waveFx';
import { World, type LampState } from '../../render/world';
import * as sound from '../common/audio';
import { capReached, forecastTarget } from '../common/notices';
import { t, type StringKey } from '../common/strings.vi';
import { waveView } from '../common/waveView';
import { QuestionCard } from './card';
import { Controls } from './controls';
import { Hud, type Important } from './hud';
import { debrief, noGl, Overlay, roleCard, rulesScreen, summary } from './overlays';

// Thẻ vai 4 s, vào muộn 2 s (docs/03 mục 3); bảng tên cùng vai trong bán kính này được ưu tiên.
const SENDING_HINT_MS = 2000; // docs/05 mục 7: quá 2 s chưa xác nhận → "Đang gửi…"
const ROLE_CARD_MS = 4000;
const ROLE_CARD_LATE_MS = 2000;
const NEAR_TEAM = 10;

type Other = { idx: number; name: string; role: Role | null; samples: PosMsg[]; seen: number };
const roleName = (r: Role) => t(`role.${r}` as StringKey);
/** Tên khác của t() cho chỗ mà `t` là giờ game. */
const tr = t;

/**
 * Máy người chơi (docs/03 mục 3): chỉ hiển thị và gửi ý định; điểm, trụ, lá chắn do máy MC quyết.
 * Không phụ thuộc kiểu mạng (loopback ở M2, Firebase ở M3). gl = false → chế độ thẻ (E12).
 */
export class PlayerApp {
  readonly stage: Stage | null = null;
  readonly me: Body = { x: 0, z: 0, ry: 0, moving: false, pose: 'none', visible: true };
  readonly card = new QuestionCard();
  st: PublicState | null = null;
  /** Giữ camera toàn cảnh (xem thử, ảnh duyệt). */
  overviewCam = false;
  ps: PState | null = null;
  private results: Results | null = null;
  private heights = byRole(() => 0);
  private caps = byRole(() => 100);
  private world: World | null = null;
  private fx: WaveFx | null = null;
  /** Số trụ chặn được ở đòn cuối (cảnh kết). */
  private lastBlocked = 0;
  private crowd: Crowd | null = null;
  private plates: Nameplates | null = null;
  private arrow: GuideArrow | null = null;
  private trail: GroundTrail | null = null;
  private marker: SelfMarker | null = null;
  private controls: Controls | null = null;
  private hud: Hud | null = null;
  private main = new Overlay('overlay-main');
  private roleOverlay = new Overlay('overlay-role');
  private others = new Map<string, Other>();
  private plateItems: PlateItem[] = [];
  private role: Role | null = null;
  private roleCardUntil = 0;
  private queue: Queue | null = null;
  private queueKey = '';
  private reviewShown = false;
  private spawned = '';
  private seq = 0;
  /** Lúc có hành động đầu tiên chưa được xác nhận (performance.now), 0 = không có. */
  private pendingSince = 0;
  private pendingSeq = 0;
  private optimistic = false;
  private localLock = 0;
  private lampIn: string | null = null;
  private lampResult = '';
  private pillarIn: Role | null = null;
  private toastSeen = -1;
  private impactSeen = -1;
  // Âm thanh / thông báo khẩn theo thay đổi trạng thái (docs/06 mục 4.7, 8).
  private phaseSeen = '';
  private cdSeen = 0;
  private waveSeen = -1;
  private tickSeen = 0;
  private streak = 0;
  private sent = { x: NaN, z: 0, a: -1, at: -Infinity };
  private resumePos: { x: number; z: number; ry: number } | null;
  /** docs/05 mục 7: seq lưu localStorage, vào lại thì tiếp từ max(local, pstate.lastSeq). */
  private seqKey: string;
  private stopped = false;
  private last = 0;
  private lastMap = 0;
  private tmp = new THREE.Vector3();

  constructor(
    readonly net: ClientTransport,
    private b: Balance,
    private bank: QuestionBank,
    private room: string,
    private name: string,
    opts: { gl: boolean; resumePos?: { x: number; z: number; ry: number } | null },
  ) {
    this.resumePos = opts.resumePos ?? null;
    this.seqKey = `mtc_seq_${room}_${net.uid}`;
    this.seq = Number(localStorage.getItem(this.seqKey)) || 0;
    if (opts.gl) {
      try {
        const canvas = document.createElement('canvas');
        canvas.className = 'game-canvas';
        document.body.prepend(canvas);
        this.stage = new Stage(canvas, true);
      } catch {
        document.querySelector('.game-canvas')?.remove();
        this.stage = null;
      }
    }
    const stage = this.stage;
    if (stage) {
      this.world = new World();
      this.fx = new WaveFx((r) => this.world!.pillarTop(r));
      this.crowd = new Crowd(b.roles.maxPlayers);
      this.plates = new Nameplates();
      this.arrow = new GuideArrow();
      this.trail = new GroundTrail();
      this.marker = new SelfMarker('#ffffff');
      stage.scene.add(
        this.world.group,
        this.fx.group,
        this.crowd.group,
        this.plates.group,
        this.arrow.mesh,
        this.trail.mesh,
        this.marker.mesh,
      );
      stage.onLowChange = (low) => this.world!.setLow(low);
      this.crowd.add(lookFor(net.uid, 'dan_toc'), this.me);
      this.plates.add(name, '#ffffff');
      this.plateItems.push({ x: 0, y: 0, z: 0, prio: 4, alive: true });
      const ray = new THREE.Raycaster(),
        ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),
        hit = new THREE.Vector3(),
        ndc = new THREE.Vector2();
      this.controls = new Controls(
        stage.canvas,
        (cx, cy) => {
          ndc.set((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1);
          ray.setFromCamera(ndc, stage.camera);
          return ray.ray.intersectPlane(ground, hit) ? { x: hit.x, z: hit.z } : null;
        },
        MAX_AZIMUTH,
      );
      stage.overview();
    }
    document.body.append(this.card.root);
    // M: bật/tắt âm (docs/06 mục 9).
    addEventListener('keydown', (e) => {
      if ((e.key === 'm' || e.key === 'M') && !(e.target instanceof HTMLInputElement)) this.hud?.toggleMute();
    });
    this.card.onChoose = (q, pick) => this.answer(q, pick);
    this.card.onClose = (q, answered) => {
      // Đã trả lời: đứng lại trong đèn thì hết khóa sẽ tự mở câu mới. Bấm Esc: phải bước ra rồi vào lại.
      if (answered) this.lampResult = 'locked';
      if (!answered && this.queue) onClosed(this.queue, q.id);
      if (!answered) this.act({ type: 'close_card', round: this.st?.round ?? 0 });
    };
    net.onState((s) => {
      this.st = s;
      this.heights = byRole((r) => s.pillars[r].h);
      this.caps = byRole((r) => s.pillars[r].cap);
    });
    net.onPState((p) => this.onPState(p));
    net.onResults((r) => (this.results = r));
    net.onPos((uid, pos, nm) => this.onPos(uid, pos, nm));
    net.onTabTaken?.(() => (this.stopped = true));
    requestAnimationFrame((n) => this.frame(n));
  }

  /** Thời gian game (giây) theo giờ máy chủ. */
  get t() {
    return this.st ? stateTime(this.st, this.net.serverNow()) : 0;
  }
  get carrying() {
    return this.ps ? (this.pendingSeq > this.ps.lastSeq ? this.optimistic : this.ps.carrying) : false;
  }
  private get lock() {
    return Math.max(this.ps?.lockUntil ?? 0, this.localLock);
  }
  private get playing() {
    return this.st?.phase === 'PLAY' && !this.frozen && !this.hostAway && !!this.role;
  }
  /** MC tạm dừng (D10): nhân vật đứng yên, thẻ khóa. */
  private get frozen() {
    return this.st?.pausedAt != null && this.st.pauseReason === 'mc';
  }
  /** Máy MC vắng (E03/E04, docs/05 mục 6.4): vẫn đi lại được, đèn không phát câu mới. */
  private get hostAway() {
    const st = this.st;
    return (
      !!st &&
      (st.pauseReason === 'host_offline' ||
        this.net.serverNow() - st.hostBeat > this.b.network.hostStaleSec * 1000)
    );
  }

  private onPState(p: PState) {
    const first = !this.ps;
    this.ps = p;
    this.seq = Math.max(this.seq, p.lastSeq);
    if (first) this.toastSeen = p.toast?.n ?? 0;
    else if (p.toast && p.toast.n !== this.toastSeen) {
      this.toastSeen = p.toast.n;
      this.hud?.showHint(p.toast.key);
    }
    if (p.role && p.role !== this.role) this.setRole(p.role, p.name);
    else if (this.role && p.name && p.name !== this.name) {
      // A08: MC đổi tên mình.
      this.name = p.name;
      this.hud?.setName(p.name);
      this.plates?.rename(0, p.name, ROLE_COLOR[this.role]);
    }
  }

  private setRole(role: Role, name: string) {
    this.role = role;
    this.name = name;
    this.hud?.root.remove();
    this.hud = new Hud(role, name);
    this.hud.setMapVisible(!!this.stage);
    document.body.append(this.hud.root);
    this.crowd?.setLook(0, lookFor(this.net.uid, role));
    this.plates?.rename(0, name, ROLE_COLOR[role]);
    this.marker?.setColor(ROLE_COLOR[role]);
    const late = this.st?.phase === 'PLAY';
    this.roleCardUntil = performance.now() + (late ? ROLE_CARD_LATE_MS : ROLE_CARD_MS);
    this.roleOverlay.root.classList.remove('leaving');
    this.roleOverlay.show('role:' + role, (panel) => {
      panel.classList.add('role-card');
      roleCard(panel, role);
    });
  }

  private onPos(uid: string, pos: PosMsg, name: string) {
    let o = this.others.get(uid);
    if (!o) {
      if (!this.crowd || this.crowd.looks.length >= this.crowd.capacity) return;
      const body: Body = { x: pos.x, z: pos.z, ry: pos.ry, moving: false, pose: 'none', visible: true };
      o = {
        idx: this.crowd.add(lookFor(uid, pos.r ?? 'dan_toc'), body),
        name,
        role: pos.r ?? null,
        samples: [],
        seen: 0,
      };
      this.plates!.add(name);
      this.plateItems.push({ x: 0, y: 0, z: 0, prio: 1, alive: true });
      this.others.set(uid, o);
    }
    // Tên đổi (nhánh names) có thể tới kèm gói pos đã có: đổi tên trước khi lọc bản cũ.
    if (name && name !== o.name) {
      o.name = name;
      this.plates!.rename(o.idx, name);
    }
    const last = o.samples[o.samples.length - 1];
    if (last && pos.ts <= last.ts) return; // E10: bỏ bản cũ
    o.samples.push(pos);
    if (o.samples.length > 8) o.samples.shift();
    o.seen = performance.now();
    if (pos.r && pos.r !== o.role) {
      o.role = pos.r;
      this.crowd!.setLook(o.idx, lookFor(uid, pos.r));
    }
  }

  private act(a: Parameters<ClientTransport['sendAction']>[1]) {
    this.net.sendAction(++this.seq, a);
    localStorage.setItem(this.seqKey, String(this.seq));
    return this.seq;
  }

  private answer(q: Question, pick: number) {
    const st = this.st;
    if (!st || !this.queue) return;
    const correct = pick === q.answer;
    this.sendPos(true);
    this.pendingSeq = this.act({ type: 'answer', round: st.round, qid: q.id, choice: pick });
    this.optimistic = correct;
    if (correct) sound.correct();
    else {
      sound.wrong();
      this.streak = 0;
      this.localLock = this.t + this.b.answers.wrongLockMs / 1000;
    }
    onAnswered(this.queue, q.id, correct);
  }

  /** Mở câu kế tiếp (chung cho đèn và chế độ thẻ). */
  openCard(force?: Question) {
    const st = this.st;
    if (!st) return;
    this.sync(st);
    if (!this.queue) return;
    const pref = st.wave && this.b.answers.warningTopicPreference ? this.b.waves[st.wave.index]!.topic : null;
    const q = force ?? nextQuestion(this.queue, this.bank, pref);
    if (!q) return;
    if (this.queue.review && !this.reviewShown) {
      this.reviewShown = true;
      this.hud?.showHint('hint.review');
    }
    this.hud?.hideHint();
    this.card.show(q, queueSeed(this.room, st.round, this.net.uid));
  }

  private deliver(pillar: Role) {
    const st = this.st;
    if (!st) return;
    this.sendPos(true); // máy MC kiểm khoảng cách theo vị trí mới nhất
    this.pendingSeq = this.act({ type: 'deliver', round: st.round, pillar });
    this.optimistic = false;
    sound.deliver(this.streak++);
    this.world?.fly(this.me, pillar);
  }

  visiblePeople() {
    return this.crowd?.bodies.filter((b) => b.visible).length ?? 0;
  }

  teleport(x: number, z: number) {
    Object.assign(this.me, { x, z });
    this.sendPos(true);
  }

  private sendPos(force = false) {
    const n = this.b.network,
      now = this.net.serverNow(),
      a: PosMsg['a'] = this.card.open ? 2 : this.carrying ? 3 : this.me.moving ? 1 : 0;
    const moved = Math.hypot(this.me.x - this.sent.x, this.me.z - this.sent.z);
    const due = now - this.sent.at >= 1000 / n.posHz && (moved >= n.posMinMove || a !== this.sent.a);
    if (!force && !due && now - this.sent.at < n.heartbeatSec * 1000) return;
    const q = (v: number) => Math.round(v / n.posQuantize) * n.posQuantize;
    this.net.sendPos({
      x: q(this.me.x),
      z: q(this.me.z),
      ry: this.me.ry,
      a,
      ts: now,
      ...(this.role ? { r: this.role } : {}),
    });
    this.sent = { x: this.me.x, z: this.me.z, a, at: now };
  }

  private lampState(pool: string, t: number): LampState {
    const role = this.role;
    if (!this.playing || !role || !this.queue?.order.length) return 'off';
    if (pool !== 'shared' && pool !== role) return 'other';
    return this.carrying || this.lock > t ? 'locked' : 'open';
  }

  /** Sinh lại vị trí ở đầu LOBBY/PLAY mỗi ván và dựng hàng đợi câu hỏi theo (ván, vai). */
  private sync(st: PublicState) {
    const role = this.role,
      ps = this.ps;
    // docs/03 mục 2
    const key = `${st.round}:${st.phase === 'LOBBY' ? 'L' : 'P'}`;
    if (role && this.spawned !== key && (st.phase === 'LOBBY' || st.phase === 'PLAY')) {
      this.spawned = key;
      // Tải lại trang giữa chừng (E01): đứng lại ở vị trí đã gửi gần nhất.
      Object.assign(this.me, this.resumePos ?? spawnPoint(role, this.net.uid, st.round, this.b));
      this.resumePos = null;
      this.card.close(false);
      this.lampIn = null;
      this.pillarIn = null;
      this.stage?.follow(this.me, 1);
    }
    const qkey = `${st.round}:${role}`;
    if (role && ps && this.queueKey !== qkey) {
      // Đổi vai giữa ván (MC "Chuyển 1 người"): câu của vai cũ máy MC sẽ bỏ, đóng thẻ trước.
      if (this.card.open) this.card.close(false);
      this.queueKey = qkey;
      this.queue = createQueue(this.bank, role, queueSeed(this.room, st.round, this.net.uid), ps.answered);
      this.reviewShown = false;
      this.localLock = 0;
    }
  }

  private frame(now: number) {
    if (this.stopped) return this.main.show('tab', (p) => message(p, 'tab.other'));
    requestAnimationFrame((n) => this.frame(n));
    const dt = Math.min(0.05, (now - (this.last || now)) / 1000);
    this.last = now;
    const st = this.st,
      role = this.role,
      b = this.b;
    if (!st) return;
    const t = this.t,
      frozen = this.frozen,
      phase = st.phase;

    this.sync(st);
    if (phase !== 'PLAY' && this.card.open) this.card.close(false);
    this.card.setLocked(frozen);

    // Di chuyển.
    const canMove = !!role && !frozen && !this.card.open && (phase === 'LOBBY' || phase === 'PLAY');
    if (this.controls) {
      this.controls.enabled = canMove;
      this.me.moving = canMove && this.controls.step(this.me, dt);
    }
    if (role) this.sendPos();

    // Đèn: kích hoạt khi bước vào; đang đứng trong đèn mà hết khóa thì mở luôn câu mới.
    const carrying = this.carrying;
    if (this.stage && this.playing && this.queue) {
      const lamp = b.map.lamps.find((l) => distance(this.me, l) <= b.map.lampRadius) ?? null;
      if (!lamp) this.lampIn = null;
      else if (!this.card.open) {
        const res = lampCheck(
          { role, carrying, lockUntil: this.lock, allDone: !this.queue.order.length },
          lamp,
          t,
        );
        const entered = this.lampIn !== lamp.id;
        if (entered || (res === 'open' && this.lampResult === 'locked')) {
          this.lampIn = lamp.id;
          this.lampResult = res;
          if (res === 'open') this.openCard();
          else if (res === 'otherLamp')
            this.hud?.showHint('hint.otherLamp', { X: roleName(lamp.pool as Role) });
          else if (res === 'locked') this.hud?.showHint('hint.locked', { s: Math.ceil(this.lock - t) });
          else this.hud?.showHint(res === 'carryFirst' ? 'hint.carryFirst' : 'hint.allDone');
        }
      }
      // Giao sợi chỉ: khi bước vào vùng giao của một trụ.
      const near = ROLES.find((r) => distance(this.me, b.map.pillars[r]) <= b.map.deliverRadius) ?? null;
      if (near !== this.pillarIn) {
        this.pillarIn = near;
        if (near && carrying) this.deliver(near);
      }
    }

    // Báo động.
    const wave = st.wave,
      myRing = wave && role ? ringOf(this.me, b) : null,
      defending = !!myRing && !!wave?.targets.includes(myRing);
    let focus: NonNullable<PublicState['wave']>['status'][number] | null = null;
    if (wave)
      for (const s of wave.status)
        if (
          !focus ||
          distance(this.me, b.map.pillars[s.target]) < distance(this.me, b.map.pillars[focus.target])
        )
          focus = s;
    // Đợt 3 đã dồn đòn: người chưa đứng vòng nào được dẫn tới trụ bị dồn.
    const surge = wave?.focus ? (wave.status.find((s) => s.target === wave.focus) ?? null) : null;
    if (surge && !defending) focus = surge;
    this.cues(st, t);
    if (st.lastImpact && st.lastImpact.wave !== this.impactSeen) {
      // Chỉ báo đòn vừa xảy ra (vào lại / tải lại trang giữa chừng thì không báo đòn cũ).
      if (phase === 'PLAY' && t - st.lastImpact.t < 2) {
        const hits = Object.entries(st.lastImpact.dmg).sort((x, y) => (y[1] ?? 0) - (x[1] ?? 0));
        const [r, d] = hits[0] ?? ['', 0];
        const cfg = b.waves.find((w) => w.id === st.lastImpact!.wave)!;
        this.fx?.impact(cfg.rule, st.lastImpact.dmg, st.lastImpact.miss);
        this.lastBlocked = hits.filter(([, x]) => (x ?? 0) < 0.5).length;
        if (cfg.rule === 'surge' || (d ?? 0) >= 0.5) this.stage?.shake(cfg.rule === 'surge' ? 0.7 : 0.4, 0.6);
        // Kết quả đòn = thông báo Khẩn (docs/06 mục 4.7).
        if (!d || d < 0.5) {
          this.hud?.urgent(tr('wave.blockedName', { name: cfg.name }), 'good');
          sound.blocked();
        } else {
          this.hud?.urgent(tr('wave.hit', { X: roleName(r as Role), d: Math.round(d) }), 'bad');
          sound.hit();
        }
      }
      this.impactSeen = st.lastImpact.wave;
    }

    // HUD.
    const hud = this.hud;
    if (hud) {
      hud.setCarrying(carrying);
      // Đồng hồ đếm tới đòn cuối; sau đó là cảnh kết.
      hud.setClock(phase === 'PLAY' ? lastImpactAt(b) - t : lastImpactAt(b));
      hud.setEnd(phase === 'PLAY' && t >= lastImpactAt(b));
      hud.setPillars(this.heights, this.caps);
      hud.setWave(
        wave && focus && phase === 'PLAY'
          ? {
              n: wave.index + 1,
              name: b.waves[wave.index]!.name,
              targets: wave.targets,
              left: b.waves[wave.index]!.impactAt - t,
              rule: b.waves[wave.index]!.rule,
              focus,
              surge: !!surge && focus === surge,
              defending,
            }
          : null,
      );
      hud.setPause(frozen ? 'pause.title' : this.hostAway ? 'host.waiting' : null);
      hud.setImportant(phase === 'PLAY' ? this.important(st, t, role) : null);
      if (this.stage && now - this.lastMap > 100) {
        hud.drawMap(
          this.me,
          (pool) => this.lampState(pool, t) === 'open',
          phase === 'PLAY' && wave && !defending ? wave.targets : [],
          now / 1000,
        );
        this.lastMap = now;
      }
    }
    this.overlays(now, phase, t);

    // Cảnh 3D.
    const stage = this.stage;
    if (!stage || !this.world || !this.crowd || !this.plates) return;
    const time = now / 1000,
      celebrate = phase === 'RESULTS' || phase === 'DEBRIEF';
    this.me.visible = !!role;
    this.me.pose = this.card.open
      ? 'answer'
      : carrying
        ? 'carry'
        : celebrate
          ? 'wave'
          : defending && !this.me.moving
            ? 'hold'
            : 'none';
    this.interpolate(now, celebrate);
    this.crowd.update(time);
    this.marker!.mesh.visible = !!role;
    this.marker!.update(this.me.x, this.me.z, time);

    const lamp0 = b.map.lamps
      .filter((l) => this.lampState(l.pool, t) === 'open')
      .reduce<Vec | null>((a, l) => (!a || distance(this.me, l) < distance(this.me, a) ? l : a), null);
    const arrowTo =
      !this.playing || this.card.open
        ? null
        : wave && focus && !defending
          ? b.map.pillars[focus.target]
          : carrying && role
            ? b.map.pillars[role]
            : lamp0;
    this.arrow!.setColor(
      wave && focus && !defending ? ENEMY : carrying && role ? ROLE_COLOR[role] : '#ffffff',
    );
    this.arrow!.update(this.me, arrowTo, time);
    // Dẫn đường khi báo động: vệt trên đất + mũi tên mép màn hình; đứng trong vòng thì tắt hết.
    const guide = this.playing && wave && focus && !defending ? b.map.pillars[focus.target] : null;
    this.trail!.update(this.me, guide, b.map.ringOuter, time);
    this.hud?.setEdge(guide ? this.edgeOf(stage, guide) : null);

    const view = waveView(
      b,
      wave,
      phase,
      t,
      // Vị trí mọi người chỉ cần ở đợt "Gieo thù hằn" (vẽ sợi chỉ giữa các cặp).
      wave && b.waves[wave.index]!.rule === 'pairs'
        ? [
            { x: this.me.x, z: this.me.z, role, visible: true },
            ...[...this.others.values()].map((o) => {
              const p = this.crowd!.bodies[o.idx]!;
              return { x: p.x, z: p.z, role: o.role, visible: p.visible };
            }),
          ]
        : [],
      this.lastBlocked,
    );
    if (view.end !== null) {
      // Cảnh kết: camera kéo lên cao nhìn toàn mặt trận.
      stage.glide({ x: 0, y: 58, z: 40 }, { x: 0, y: 0, z: -3 }, 1 - Math.exp(-dt * 1.6));
    } else if (role && !this.overviewCam) {
      stage.azimuth = this.controls!.azimuth;
      stage.follow(this.me, 1 - Math.exp(-dt * 8));
    } else stage.overview();
    stage.setMood(view.red, view.dark);
    this.fx!.update(view, time);

    this.world.update({
      heights: this.heights,
      caps: this.caps,
      time,
      camera: stage.camera,
      alarm: Object.fromEntries(
        (phase === 'PLAY' && wave?.status ? wave.status : []).map((s) => [s.target, { closed: s.closed }]),
      ),
      lamp: (pool) => this.lampState(pool, t),
      lockLeft: Math.min(1, Math.max(0, (this.lock - t) / (b.answers.wrongLockMs / 1000))),
      beams: !defending,
    });
    this.layoutPlates(stage);
    stage.render(now);
  }

  /** Âm thanh + thông báo khẩn theo diễn biến: đếm ngược, bắt đầu PLAY, báo động, tích tắc 5 s cuối. */
  private cues(st: PublicState, gt: number) {
    const b = this.b,
      phase = st.phase;
    if (this.phaseSeen && phase !== this.phaseSeen && phase === 'PLAY') sound.countdown(true);
    this.phaseSeen = phase;
    const cd =
      phase === 'RULES' && st.countdownT !== null
        ? Math.max(1, Math.ceil(st.countdownT + b.timing.countdownSec - gt))
        : 0;
    if (cd && cd !== this.cdSeen) sound.countdown(false);
    this.cdSeen = cd;
    const w = phase === 'PLAY' ? st.wave : null;
    if (phase !== 'PLAY') this.waveSeen = -1;
    if (w && w.index !== this.waveSeen) {
      const cfg = b.waves[w.index]!;
      // Vào giữa cửa sổ (tải lại trang) thì không báo lại. Thẻ đòn rồi thu về banner (docs/06 mục 4.8).
      if (gt - cfg.warnAt < 2) {
        sound.waveAlarm(cfg.rule, false);
        this.hud?.showWaveCard(cfg.rule, w.index + 1, cfg.name, b.timing.waveCardLaptopSec);
      }
      this.waveSeen = w.index;
    }
    const left = w ? Math.ceil(b.waves[w.index]!.impactAt - gt) : 0;
    if (left >= 1 && left <= 5 && left !== this.tickSeen && st.pausedAt === null) sound.tick(left, false);
    this.tickSeen = left;
  }

  /** Thông báo Quan trọng (docs/06 mục 4.7): trụ mình bị nhắm > dự báo > Dân tộc cần lên. */
  private important(st: PublicState, gt: number, role: Role | null): Important {
    if (!role) return null;
    if (st.wave?.focus) return { kind: 'surge', text: t('wave.surge', { X: roleName(st.wave.focus) }) };
    if (st.wave?.targets.includes(role)) return { kind: 'mine', text: t('wave.mine') };
    const f = st.wave ? null : forecastTarget(gt, st.pillars, this.b);
    if (f) return { kind: 'forecast', text: t('forecast.lowest', { X: roleName(f) }) };
    if (role === 'dan_toc' && capReached(this.heights, this.caps))
      return { kind: 'cap', text: t('cap.needDanToc') };
    return null;
  }

  /** Mũi tên mép màn hình khi trụ mục tiêu nằm ngoài khung nhìn (null = đang thấy trụ). */
  private edgeOf(stage: Stage, to: Vec) {
    const p = this.tmp.set(to.x, 3, to.z).project(stage.camera),
      behind = p.z > 1;
    if (!behind && Math.abs(p.x) < 0.92 && Math.abs(p.y) < 0.92) return null;
    const w = innerWidth,
      h = innerHeight,
      m = 56;
    let dx = behind ? -p.x : p.x,
      dy = behind ? p.y : -p.y;
    if (Math.hypot(dx, dy) < 1e-3) dy = 1;
    const k = Math.min(
      (w / 2 - m) / Math.max(1e-3, Math.abs(dx) * (w / 2)),
      (h / 2 - m) / Math.max(1e-3, Math.abs(dy) * (h / 2)),
    );
    dx *= k * (w / 2);
    dy *= k * (h / 2);
    return { x: w / 2 + dx, y: h / 2 + dy, angle: Math.atan2(dy, dx), d: distance(this.me, to) };
  }

  /** Vị trí người khác: nội suy giữa hai gói quanh thời điểm (giờ máy chủ − interpolationDelayMs). */
  private interpolate(now: number, celebrate: boolean) {
    const rt = this.net.serverNow() - this.b.network.interpolationDelayMs,
      stale = this.b.network.playerStaleSec * 1000,
      st = this.st!;
    for (const o of this.others.values()) {
      const body = this.crowd!.bodies[o.idx]!,
        s = o.samples;
      body.visible = !!o.role && now - o.seen < stale;
      if (!s.length) continue;
      let i = s.length - 1;
      while (i > 0 && s[i]!.ts > rt) i--;
      const a = s[i]!,
        n = s[i + 1];
      const k = n ? Math.min(1, Math.max(0, (rt - a.ts) / (n.ts - a.ts || 1))) : 1;
      const to = n ?? a;
      const x = a.x + (to.x - a.x) * k,
        z = a.z + (to.z - a.z) * k;
      body.moving = Math.hypot(x - body.x, z - body.z) > 1e-3 || to.a === 1;
      body.x = x;
      body.z = z;
      let dr = to.ry - a.ry;
      dr = Math.atan2(Math.sin(dr), Math.cos(dr));
      body.ry = a.ry + dr * k;
      const ring = st.wave ? ringOf(body, this.b) : null;
      body.pose =
        to.a === 2
          ? 'answer'
          : to.a === 3
            ? 'carry'
            : celebrate
              ? 'wave'
              : ring && st.wave?.targets.includes(ring) && !body.moving
                ? 'hold'
                : 'none';
    }
  }

  /** Bảng tên: mình > cùng vai ở gần > đang cầm chỉ > còn lại; bảng bị trụ che thì ẩn. */
  private layoutPlates(stage: Stage) {
    const items = this.plateItems,
      bodies = this.crowd!.bodies,
      m = this.b.map,
      world = this.world!;
    const hide = !!this.st?.hideNames;
    // Đang cầm sợi chỉ: bảng tên nâng lên trên sợi chỉ lơ lửng.
    items[0] = {
      x: this.me.x,
      y: NAME_Y + (this.me.pose === 'carry' ? CARRY_LIFT : 0),
      z: this.me.z,
      prio: 4,
      alive: !!this.role && !hide,
    };
    for (const o of this.others.values()) {
      const body = bodies[o.idx]!,
        it = items[o.idx]!;
      it.x = body.x;
      it.y = NAME_Y + (body.pose === 'carry' ? CARRY_LIFT : 0);
      it.z = body.z;
      it.alive = body.visible && !hide;
      it.prio =
        o.role && o.role === this.role && distance(body, this.me) < NEAR_TEAM
          ? 3
          : body.pose === 'carry'
            ? 2
            : 1;
    }
    const cam = stage.camera.position;
    this.plates!.layout(
      stage.camera,
      stage.canvas.clientWidth,
      stage.canvas.clientHeight,
      stage.spriteScale(NAMEPLATE_PX),
      items,
      (p) =>
        ROLES.some((r) =>
          segmentHitsPillar(cam, this.tmp.copy(p), m.pillars[r], m.pillarBodyRadius, world.pillarTop(r)),
        ),
    );
  }

  private overlays(now: number, phase: PublicState['phase'], t: number) {
    const b = this.b,
      role = this.role;
    const waiting = this.seq > (this.ps?.lastSeq ?? this.seq);
    if (!waiting) this.pendingSince = 0;
    else if (!this.pendingSince) this.pendingSince = now;
    this.hud?.setSending(!!this.pendingSince && now - this.pendingSince > SENDING_HINT_MS);
    // Thẻ vai: hiện rồi thu về góc (huy hiệu HUD).
    if (this.roleCardUntil && now > this.roleCardUntil) {
      this.roleCardUntil = 0;
      this.roleOverlay.root.classList.add('leaving');
      window.setTimeout(() => {
        if (!this.roleCardUntil) this.roleOverlay.hide();
      }, 600);
    }
    if ((phase === 'RESULTS' || phase === 'DEBRIEF') && this.roleCardUntil) this.roleCardUntil = now;

    if (phase === 'RESULTS' && this.results) {
      const r = this.results;
      this.main.show('results:' + this.st!.round, (p) => {
        p.classList.add('summary');
        summary(p, r, this.net.uid);
      });
    } else if (phase === 'DEBRIEF') this.main.show('debrief', (p) => debrief(p));
    else if (phase === 'RULES') {
      const c = this.st!.countdownT,
        cd = c === null ? null : Math.max(1, Math.ceil(c + b.timing.countdownSec - t));
      this.main.show('rules:' + cd, (p) => rulesScreen(p, cd));
    } else if (!role && phase === 'PLAY') this.main.show('late', (p) => message(p, 'late.watch'));
    else if (!this.stage && role && phase === 'PLAY') this.noGlPanel(t);
    else this.main.hide();
    this.main.root.classList.toggle('watch', !role && phase === 'PLAY');
    this.main.root.classList.toggle('plain', !this.stage && phase === 'PLAY');
    if (this.hud) this.hud.root.hidden = phase === 'RESULTS' || phase === 'DEBRIEF';
  }

  /** Chế độ thẻ (E12): đèn thành nút, giao sợi chỉ bằng nút (vị trí ảo đặt cạnh trụ). */
  private noGlPanel(t: number) {
    const role = this.role!,
      st = this.st!,
      carrying = this.carrying,
      frozen = this.frozen,
      lampOk =
        !frozen &&
        !this.hostAway &&
        !carrying &&
        !this.card.open &&
        this.lock <= t &&
        !!this.queue?.order.length;
    const targets = [role, ...(st.wave?.targets.filter((r) => r !== role) ?? [])];
    const key = `nogl:${lampOk}:${carrying && !frozen}:${targets.join()}`;
    this.main.show(key, (p) =>
      noGl(p, [
        { key: 'nogl.lamp', enabled: lampOk, run: () => this.openCard() },
        ...targets.map((r) => ({
          key: 'nogl.deliver' as StringKey,
          params: { X: roleName(r) },
          enabled: carrying && !frozen,
          run: () => {
            const c = this.b.map.pillars[r];
            Object.assign(this.me, { x: c.x, z: c.z + this.b.map.deliverRadius / 2 });
            this.deliver(r);
          },
        })),
      ]),
    );
  }
}

function message(panel: HTMLElement, key: StringKey) {
  const p = document.createElement('p');
  p.textContent = t(key);
  panel.append(p);
}
