import * as THREE from 'three';
import { createMats, applyPalette } from './pen';
import { buildVehicle } from './buildVehicle';
import { CargoFactory } from './buildCargo';
import type { CargoType, DrawStyle, VehicleConfig } from '../types';

// Every illustration comes from the same models: the vehicle-list thumbnails and the
// cargo icons are rendered here once per drawing style, on a transparent background.

let renderer: THREE.WebGLRenderer | null = null;
const getRenderer = () => (renderer ??= new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }));

function shoot(scene: THREE.Scene, box: THREE.Box3, dir: THREE.Vector3, w: number, h: number, mats: ReturnType<typeof createMats>, pad = 1.06) {
  const r = getRenderer(); r.setPixelRatio(2); r.setSize(w, h, false); r.setClearColor(0x000000, 0);
  for (const m of mats.lines) m.resolution.set(w, h);
  const center = box.getCenter(new THREE.Vector3());
  const cam = new THREE.OrthographicCamera(); cam.position.copy(center).addScaledVector(dir.normalize(), 60); cam.lookAt(center); cam.updateMatrixWorld();
  const inv = cam.matrixWorldInverse, v = new THREE.Vector3(); let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
    v.set(x, y, z).applyMatrix4(inv); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
  }
  const a = w / h, hh = Math.max((y1 - y0) / 2, (x1 - x0) / 2 / a) * pad, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  cam.left = cx - hh * a; cam.right = cx + hh * a; cam.top = cy + hh; cam.bottom = cy - hh; cam.near = 0.1; cam.far = 200; cam.updateProjectionMatrix();
  r.render(scene, cam);
  return r.domElement.toDataURL('image/png');
}

export function renderThumbs(fleet: VehicleConfig[], cargo: CargoType[], style: DrawStyle) {
  const vehicles: Record<string, string> = {}, items: Record<string, string> = {};
  try {
    const M = createMats(2, 1.25); applyPalette(M, style); M.shadow.opacity = 0;
    for (const v of fleet) {
      const scene = new THREE.Scene(), { group, refs } = buildVehicle(v, M);
      group.traverse(o => { if (o.userData.hiddenPass) o.visible = false; });
      scene.add(group);
      const b = refs.bounds.clone(); b.min.y = 0; b.max.y = Math.max(v.cargo.y0 + v.cargo.h, 3.98);
      vehicles[v.id] = shoot(scene, b, new THREE.Vector3(0.0001, 0.0001, 1), 280, 96, M, 1.02);
    }
    const f = new CargoFactory(M);
    for (const t of cargo) {
      const scene = new THREE.Scene(), obj = f.create(t, 0); scene.add(obj);
      const b = new THREE.Box3(new THREE.Vector3(-t.l / 2, 0, -t.w / 2), new THREE.Vector3(t.l / 2, t.h, t.w / 2));
      items[t.id] = shoot(scene, b, new THREE.Vector3(1, 0.9, 1.15), 112, 112, M, 1.12);
    }
  } catch (e) { console.warn('thumbnail render failed', e); }
  return { vehicles, items };
}
