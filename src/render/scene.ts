import * as THREE from 'three';
import { balance } from '../engine/balance';
import type { Vec } from '../engine/types';

// Màu theo token docs/06 mục 3 (trùng biến CSS trong base.css).
export const ROLE_COLOR = {
  dan_toc: '#E5483B',
  dong_duong: '#2FAE66',
  a_phi: '#F08A24',
  the_gioi: '#2F7FD8',
} as const;
export const GOLD = '#FFC94D';
export const ENEMY = '#3B2D5C';

const FOV = 40;
// Camera nghiêng cố định (docs/06 mục 2); chuột phải xoay ±30° (mục 9).
const FOLLOW = { dist: 21, elev: (52 * Math.PI) / 180 };
export const MAX_AZIMUTH = Math.PI / 6;

/**
 * Renderer, camera, ánh sáng và chất lượng tự động.
 * Chế độ nhẹ: dpr = lowModeDpr và ẩn cây đá trang trí; tự bật khi fps < lowFpsThreshold suốt lowFpsWindowSec.
 */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 260);
  low = false;
  fps = 0;
  onLowChange: (low: boolean) => void = () => {};
  azimuth = 0;
  private winFrames = 0;
  private winStart = 0;
  private look = new THREE.Vector3();
  private camPos = new THREE.Vector3();

  constructor(
    readonly canvas: HTMLCanvasElement,
    private auto: boolean,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.scene.background = new THREE.Color('#BFDDE6');
    this.scene.fog = new THREE.Fog('#BFDDE6', 60, 130);
    this.scene.add(new THREE.HemisphereLight('#FFF6E2', '#B89466', 1.9));
    const sun = new THREE.DirectionalLight('#FFE9C7', 2.1);
    sun.position.set(18, 30, 14);
    this.scene.add(sun);
    addEventListener('resize', () => this.resize());
    this.resize();
  }

  get dpr() {
    const p = balance.performance;
    return this.low ? p.lowModeDpr : Math.min(devicePixelRatio, p.maxDpr);
  }

  resize() {
    const w = this.canvas.clientWidth,
      h = this.canvas.clientHeight;
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setLow(low: boolean) {
    if (low === this.low) return;
    this.low = low;
    this.resize();
    this.onLowChange(low);
  }

  /** Pixel → kích thước sprite không co theo khoảng cách (sizeAttenuation = false). */
  spriteScale(px: number) {
    return (px * 2 * Math.tan((FOV * Math.PI) / 360)) / Math.max(1, this.canvas.clientHeight);
  }

  /** Camera theo nhân vật; k = hệ số bám (1 = đặt ngay). Hướng nhìn giữ cố định, chỉ vị trí trễ theo. */
  follow(target: Vec, k: number) {
    const { dist, elev } = FOLLOW,
      flat = dist * Math.cos(elev);
    this.look.set(target.x, 0.8, target.z);
    this.camPos.set(
      target.x + Math.sin(this.azimuth) * flat,
      0.8 + dist * Math.sin(elev),
      target.z + Math.cos(this.azimuth) * flat,
    );
    this.look.sub(this.camPos);
    this.camera.position.lerp(this.camPos, k);
    this.camera.lookAt(this.camPos.copy(this.camera.position).add(this.look));
  }

  place(pos: THREE.Vector3Like, look: THREE.Vector3Like) {
    this.camera.position.copy(pos);
    this.camera.lookAt(look.x, look.y, look.z);
  }

  /** Toàn cảnh: 4 trụ chiếm phần lớn khung (người xem muộn, ảnh duyệt). */
  overview() {
    this.place({ x: 0, y: 44, z: 24 }, { x: 0, y: 0, z: -4.5 });
  }

  render(now: number) {
    if (!this.winStart) this.winStart = now;
    this.winFrames++;
    const win = balance.performance.lowFpsWindowSec * 1000;
    if (now - this.winStart >= win) {
      this.fps = (this.winFrames * 1000) / (now - this.winStart);
      if (this.auto && this.fps < balance.performance.lowFpsThreshold) this.setLow(true);
      this.winFrames = 0;
      this.winStart = now;
    }
    this.renderer.render(this.scene, this.camera);
  }
}
