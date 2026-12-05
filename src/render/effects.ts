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
