import * as THREE from 'three';
import { FONT_FAMILY } from '../ui/common/fonts';

const FONT_PX = 14; // docs/06 mục 3: bảng tên 14 px trên laptop
const RES = 3; // vẽ canvas gấp 3 để chữ sắc khi dpr cao
const PAD_X = 8,
  H = 22;

const cache = new Map<string, { tex: THREE.CanvasTexture; aspect: number }>();

function texture(name: string) {
  let hit = cache.get(name);
  if (hit) return hit;
  const c = document.createElement('canvas'),
    ctx = c.getContext('2d')!;
  const font = `600 ${FONT_PX * RES}px "${FONT_FAMILY}"`;
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(name).width / RES) + PAD_X * 2;
  c.width = w * RES;
  c.height = H * RES;
  ctx.font = font;
  ctx.fillStyle = 'rgba(20,18,26,0.72)';
  ctx.beginPath();
  ctx.roundRect(0, 0, c.width, c.height, (H * RES) / 2);
  ctx.fill();
  ctx.fillStyle = '#F7F1E6';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, c.width / 2, c.height / 2 + RES);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  hit = { tex, aspect: w / H };
  cache.set(name, hit);
  return hit;
}

/** Bảng tên trên đầu: sprite cỡ cố định trên màn hình, texture canvas có cache theo tên. */
export class Nameplates {
  readonly group = new THREE.Group();
  private sprites: THREE.Sprite[] = [];

  add(name: string) {
    const { tex, aspect } = texture(name);
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex, sizeAttenuation: false, depthWrite: false, transparent: true }),
    );
    s.userData.aspect = aspect;
    s.renderOrder = 10;
    this.sprites.push(s);
    this.group.add(s);
  }

  /** scale = Stage.spriteScale(H) để bảng tên luôn cao H px. */
  update(i: number, x: number, y: number, z: number, visible: boolean, scale: number) {
    const s = this.sprites[i]!;
    s.visible = visible;
    s.position.set(x, y, z);
    s.scale.set(scale * (s.userData.aspect as number), scale, 1);
  }
}
export const NAMEPLATE_PX = H;
