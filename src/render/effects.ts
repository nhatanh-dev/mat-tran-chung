import * as THREE from 'three';
import type { Vec } from '../engine/types';

/** Mũi tên chỉ hướng dưới chân nhân vật (docs/06 mục 4.3). */
export class GuideArrow {
  readonly mesh: THREE.Mesh;
  private mat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });

  constructor() {
    const s = new THREE.Shape();
    s.moveTo(0, 0.55);
    s.lineTo(0.42, 0.05);
    s.lineTo(0.16, 0.05);
    s.lineTo(0.16, -0.45);
    s.lineTo(-0.16, -0.45);
    s.lineTo(-0.16, 0.05);
    s.lineTo(-0.42, 0.05);
    s.closePath();
    // Hình nằm trên mặt đất, mũi nhọn hướng +z cục bộ.
    this.mesh = new THREE.Mesh(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2).rotateY(Math.PI), this.mat);
    this.mesh.renderOrder = 5;
  }

  setColor(color: THREE.ColorRepresentation) {
    this.mat.color.set(color);
  }

  update(from: Vec, to: Vec | null, time: number) {
    const dx = to ? to.x - from.x : 0,
      dz = to ? to.z - from.z : 0,
      d = Math.hypot(dx, dz);
    this.mesh.visible = !!to && d > 1.4;
    if (!this.mesh.visible) return;
    const k = 1.05 + Math.sin(time * 5) * 0.08;
    this.mesh.position.set(from.x + (dx / d) * k, 0.05, from.z + (dz / d) * k);
    this.mesh.rotation.y = Math.atan2(dx, dz);
  }
}

/** Vòng sáng dưới chân nhân vật của chính mình. */
export class SelfMarker {
  readonly mesh: THREE.Mesh;
  private mat: THREE.MeshBasicMaterial;

  constructor(color: THREE.ColorRepresentation) {
    this.mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false });
    this.mesh = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.68, 32).rotateX(-Math.PI / 2), this.mat);
    this.mesh.renderOrder = 4;
  }

  setColor(color: THREE.ColorRepresentation) {
    this.mat.color.set(color);
  }

  update(x: number, z: number, time: number) {
    this.mesh.position.set(x, 0.06, z);
    this.mesh.scale.setScalar(1 + 0.06 * Math.sin(time * 4));
    this.mat.opacity = 0.75 + 0.2 * Math.sin(time * 4);
  }
}

/** Vệt sáng tím trên mặt đất từ nhân vật tới vòng tay trụ bị nhắm (docs/06 mục 4.7). */
export class GroundTrail {
  readonly mesh: THREE.Mesh;
  private mat = new THREE.MeshBasicMaterial({
    color: '#9B7BE0',
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });

  constructor() {
    // Dải dài 1 m theo +z cục bộ, co giãn theo khoảng cách.
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5), this.mat);
    this.mesh.renderOrder = 3;
  }

  /** stop = khoảng cách tới tâm trụ mà vệt dừng (mép ngoài vòng tay). */
  update(from: Vec, to: Vec | null, stop: number, time: number) {
    const dx = to ? to.x - from.x : 0,
      dz = to ? to.z - from.z : 0,
      d = Math.hypot(dx, dz),
      len = d - stop - 1.2;
    this.mesh.visible = !!to && len > 0.5;
    if (!this.mesh.visible) return;
    this.mesh.position.set(from.x + (dx / d) * 1.2, 0.04, from.z + (dz / d) * 1.2);
    this.mesh.rotation.y = Math.atan2(dx, dz);
    this.mesh.scale.set(1, 1, len);
    this.mat.opacity = 0.35 + 0.2 * Math.sin(time * 5);
  }
}
