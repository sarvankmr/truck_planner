import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { edgeGeo, segGeo, rect, type Mats } from './pen';
import type { CargoType } from '../types';

// One hairline model per cargo look. Accent parts carry the section's materials so a section
// can be dimmed or focused; pallets' wooden bases stay neutral.

interface Kit { fill: THREE.BufferGeometry; edges: ReturnType<typeof edgeGeo>; extra?: ReturnType<typeof segGeo>; base?: { fill: THREE.BufferGeometry; edges: ReturnType<typeof edgeGeo>; feet: ReturnType<typeof segGeo> }; y: number }

export class CargoFactory {
  private cache = new Map<string, Kit>();
  constructor(private M: Mats) {}

  private kit(t: CargoType): Kit {
    const hit = this.cache.get(t.id); if (hit) return hit;
    const { l, w, h } = t; let k: Kit;
    if (t.look === 'pallet') {
      const gh = h - 0.14, g = new THREE.BoxGeometry(l - 0.06, gh, w - 0.06), b = new THREE.BoxGeometry(l, 0.14, w);
      const top = [...rect(-(l - 0.06) / 2 + 0.07, (l - 0.06) / 2 - 0.07, -(w - 0.06) / 2 + 0.07, (w - 0.06) / 2 - 0.07, 0)].reduce((a: number[], _v, i, arr) => (i % 3 === 0 && a.push(arr[i], gh / 2 + 0.002, arr[i + 1]), a), []);
      const feet: number[] = []; for (const x of [-l / 2 + 0.08, 0, l / 2 - 0.08]) feet.push(x, -0.07, w / 2 + 0.001, x, 0.07, w / 2 + 0.001);
      k = { fill: g, edges: edgeGeo(g), extra: segGeo(top), base: { fill: b, edges: edgeGeo(b), feet: segGeo(feet) }, y: 0.14 + gh / 2 };
    } else if (t.look === 'container') {
      const g = new THREE.BoxGeometry(l, h, w), ex: number[] = [];
      for (let x = -l / 2 + 0.15; x < l / 2 - 0.1; x += 0.15) ex.push(x, -h / 2 + 0.08, w / 2 + 0.002, x, h / 2 - 0.08, w / 2 + 0.002);
      for (let z = -w / 2 + 0.15; z < w / 2 - 0.1; z += 0.15) ex.push(l / 2 + 0.002, -h / 2 + 0.08, z, l / 2 + 0.002, h / 2 - 0.08, z);
      ex.push(...[-l / 2 + 0.06, h / 2 + 0.002, -w / 2 + 0.06, l / 2 - 0.06, h / 2 + 0.002, -w / 2 + 0.06, l / 2 - 0.06, h / 2 + 0.002, -w / 2 + 0.06, l / 2 - 0.06, h / 2 + 0.002, w / 2 - 0.06, l / 2 - 0.06, h / 2 + 0.002, w / 2 - 0.06, -l / 2 + 0.06, h / 2 + 0.002, w / 2 - 0.06, -l / 2 + 0.06, h / 2 + 0.002, w / 2 - 0.06, -l / 2 + 0.06, h / 2 + 0.002, -w / 2 + 0.06]);
      k = { fill: g, edges: edgeGeo(g), extra: segGeo(ex), y: h / 2 };
    } else if (t.look === 'box') {
      const g = new THREE.BoxGeometry(l, h, w), y2 = h / 2 + 0.002, z2 = w / 2 + 0.002, x2 = l / 2 + 0.002;
      const ex = [-l / 2, y2, 0, l / 2, y2, 0, x2, y2, 0, x2, h / 2 - 0.18, 0, -x2, y2, 0, -x2, h / 2 - 0.18, 0];
      for (const x of [-0.12, 0.12]) ex.push(x, 0.05, z2, x, 0.25, z2, x, 0.25, z2, x - 0.05, 0.19, z2, x, 0.25, z2, x + 0.05, 0.19, z2);
      ex.push(...rect(-0.25, 0.25, -0.05, 0.02, z2));
      k = { fill: g, edges: edgeGeo(g), extra: segGeo(ex), y: h / 2 };
    } else {
      const g = new THREE.CylinderGeometry(0.66, 0.72, h - 0.1, 4, 1); g.rotateY(Math.PI / 4); g.scale(l / 1.02, 1, w / 1.02);
      const ex: number[] = [], top = (h - 0.1) / 2;
      for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const cx = x * (l / 2 - 0.12), cz = z * (w / 2 - 0.12);
        for (let i = 0; i < 8; i++) { const a0 = Math.PI * i / 8, a1 = Math.PI * (i + 1) / 8; ex.push(cx + Math.cos(a0) * 0.08 * x, top + Math.sin(a0) * 0.12, cz, cx + Math.cos(a1) * 0.08 * x, top + Math.sin(a1) * 0.12, cz); }
      }
      ex.push(-0.12, top + 0.001, -0.12, 0.12, top + 0.001, 0.12, -0.12, top + 0.001, 0.12, 0.12, top + 0.001, -0.12);
      const sz = w / 2 * 1.0 + 0.004;
      ex.push(-l / 2 + 0.04, top - 0.2, sz, l / 2 - 0.04, top - 0.2, sz);
      k = { fill: g, edges: edgeGeo(g, 30), extra: segGeo(ex), y: (h - 0.1) / 2 + 0.05 };
    }
    this.cache.set(t.id, k);
    return k;
  }

  create(t: CargoType, section: number) {
    const k = this.kit(t), M = this.M, grp = new THREE.Group();
    const goods = new THREE.Group(); goods.position.y = k.y;
    goods.add(new THREE.Mesh(k.fill, M.cargoFill[section]));
    goods.add(new LineSegments2(k.edges, M.cargoLine[section]));
    if (k.extra) goods.add(new LineSegments2(k.extra, M.cargoLine[section]));
    grp.add(goods);
    if (k.base) {
      const b = new THREE.Group(); b.position.y = 0.07;
      b.add(new THREE.Mesh(k.base.fill, M.fill)); b.add(new LineSegments2(k.base.edges, M.faint)); b.add(new LineSegments2(k.base.feet, M.faint));
      grp.add(b);
    }
    grp.userData.goods = goods;
    return grp;
  }

  setSection(obj: THREE.Object3D, section: number) {
    const goods = obj.userData.goods as THREE.Group;
    for (const c of goods.children) {
      if (c instanceof THREE.Mesh) c.material = this.M.cargoFill[section];
      else if (c instanceof LineSegments2) c.material = this.M.cargoLine[section];
    }
  }
}
