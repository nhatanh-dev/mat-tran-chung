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
