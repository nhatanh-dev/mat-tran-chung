import * as THREE from 'three';
import { FONT_FAMILY } from '../ui/common/fonts';
import { placeLabels, type Label } from './labels';

const FONT_PX = 14; // docs/06 mục 3: bảng tên 14 px trên laptop
const RES = 3; // vẽ canvas gấp 3 để chữ sắc khi dpr cao
const PAD_X = 8;
export const NAMEPLATE_PX = 22;

const cache = new Map<string, { tex: THREE.CanvasTexture; aspect: number }>();

function texture(name: string, border: string | null) {
  const key = name + '|' + border;
  let hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas'),
    ctx = c.getContext('2d')!;
  const font = `600 ${FONT_PX * RES}px "${FONT_FAMILY}"`,
    H = NAMEPLATE_PX;
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(name).width / RES) + PAD_X * 2;
  c.width = w * RES;
  c.height = H * RES;
  ctx.font = font;
  const bw = border ? 2 * RES : 0;
  ctx.beginPath();
  ctx.roundRect(bw / 2, bw / 2, c.width - bw, c.height - bw, (H * RES) / 2);
  ctx.fillStyle = border ? 'rgba(20,18,26,0.92)' : 'rgba(20,18,26,0.72)';
  ctx.fill();
  if (border) {
    ctx.lineWidth = bw;
    ctx.strokeStyle = border;
    ctx.stroke();
  }
  ctx.fillStyle = '#F7F1E6';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, c.width / 2, c.height / 2 + RES);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  hit = { tex, aspect: w / H };
  cache.set(key, hit);
  return hit;
}

/** dim = vẽ mờ (người đứng trong vòng bị nhắm, máy chiếu). */
export type PlateItem = { x: number; y: number; z: number; prio: number; alive: boolean; dim?: boolean };

/**
 * Bảng tên trên đầu: sprite cỡ cố định trên màn hình, texture canvas có cache.
 * Mỗi khung hình xếp lại để không chồng nhau (ưu tiên cao trước), bảng bị trụ che thì ẩn.
 */
export class Nameplates {
  readonly group = new THREE.Group();
  private sprites: THREE.Sprite[] = [];
  private v = new THREE.Vector3();
  private labels: Label[] = [];

  /** border = màu viền (bảng của chính mình, luôn vẽ trên cùng). */
  add(name: string, border: string | null = null) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ sizeAttenuation: false, depthWrite: false }));
    s.renderOrder = border ? 30 : 10;
    s.material.depthTest = !border;
    this.sprites.push(s);
    this.group.add(s);
    this.rename(this.sprites.length - 1, name, border);
  }

  rename(i: number, name: string, border: string | null = null) {
    const s = this.sprites[i]!,
      { tex, aspect } = texture(name, border);
    s.material.map = tex;
    s.material.needsUpdate = true;
    s.userData.aspect = aspect;
  }

  layout(
    camera: THREE.Camera,
    width: number,
    height: number,
    scale: number,
    items: readonly PlateItem[],
    occluded: (p: THREE.Vector3) => boolean,
  ) {
    this.labels.length = 0;
    items.forEach((it, id) => {
      const s = this.sprites[id]!;
      s.visible = false;
      if (!it.alive) return;
      s.position.set(it.x, it.y, it.z);
      s.scale.set(scale * (s.userData.aspect as number), scale, 1);
      s.material.opacity = it.dim ? 0.3 : 1;
      const p = this.v.copy(s.position).project(camera);
      if (p.z > 1 || Math.abs(p.x) > 1.2 || Math.abs(p.y) > 1.2) return;
      if (it.prio < 4 && occluded(s.position)) return;
      this.labels.push({
        id,
        x: ((p.x + 1) / 2) * width,
        y: ((1 - p.y) / 2) * height,
        w: NAMEPLATE_PX * (s.userData.aspect as number),
        h: NAMEPLATE_PX,
        prio: it.prio,
        depth: s.position.distanceTo(camera.position),
      });
    });
    for (const id of placeLabels(this.labels)) this.sprites[id]!.visible = true;
  }
}
