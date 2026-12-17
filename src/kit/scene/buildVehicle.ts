import * as THREE from 'three';
import { Pen, ring, rect, type Mats } from './pen';
import type { SubsystemId, VehicleConfig } from '../types';

export const WHEEL_R = 0.52;

export interface VehicleRefs {
  wheels: Record<string, THREE.Object3D[]>;   // by axle group id
  highlight: Partial<Record<SubsystemId, THREE.Object3D[]>>;
  bounds: THREE.Box3;
  frontX: number;
}

/** Cab back x: the steer axle sits 1.55 m ahead of it. */
export const cabBack = (v: VehicleConfig) => v.axles.find(a => a.id === 'steer')!.x - 1.55;
export const axlePositions = (g: VehicleConfig['axles'][number]) =>
  Array.from({ length: g.count }, (_, i) => g.x + (i - (g.count - 1) / 2) * g.spacing);

export function buildVehicle(v: VehicleConfig, M: Mats): { group: THREE.Group; refs: VehicleRefs } {
  const group = new THREE.Group();
  const P = new Pen(M, group);
  const C = v.cargo, R = WHEEL_R, X0 = cabBack(v);
  const refs: VehicleRefs = { wheels: {}, highlight: {}, bounds: new THREE.Box3(), frontX: X0 + 2.7 };
  const tag = (k: SubsystemId, o: THREE.Object3D) => ((refs.highlight[k] ??= []).push(o), o);
  const yTop = C.y0 + C.h;

  /* ---------- wheels and axles ---------- */
  for (const g of v.axles) {
    refs.wheels[g.id] = [];
    for (const x of axlePositions(g)) {
      for (const s of [1, -1]) {
        const set = g.dual ? [[1.06, 0.3], [0.73, 0.3]] : [[1.05, 0.32]];
        for (const [zc, w] of set) {
          const geo = new THREE.CylinderGeometry(R, R, w, 40, 1); geo.rotateX(Math.PI / 2);
          const wg = P.part(geo, x, R, s * zc);
          const face = s * (w / 2 + 0.002), lugs: number[] = [];
          for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; lugs.push(...ring(Math.cos(a) * 0.2, Math.sin(a) * 0.2, face, 0.022, 10)); }
          P.segs([...ring(0, 0, face, 0.34), ...ring(0, 0, face, 0.3), ...ring(0, 0, face, 0.11, 24), ...lugs], M.detail, wg);
          P.segs(ring(0, 0, face, 0.45, 48), M.faint, wg);
          refs.wheels[g.id].push(wg);
          tag('axleLoad', wg); tag('wheelArches', wg);
        }
      }
      tag('axleLoad', P.segs([x, R, -0.9, x, R, 0.9], M.faint));
    }
  }

  /* ---------- cab: modern cab-over with high aero roof and wheel-arch cut-out ---------- */
  {
    const BV = 0.09, steer = v.axles.find(a => a.id === 'steer')!;
    const ac = steer.x - X0, AR = 0.64, AY = 0.8, adx = Math.sqrt(AR * AR - (AY - R) ** 2);
    const a0 = Math.atan2(AY - R, -adx), a1 = Math.atan2(AY - R, adx);
    const arch: [number, number][] = []; for (let i = 0; i <= 12; i++) { const t = a0 + (a1 - a0) * i / 12; arch.push([ac + Math.cos(t) * AR, R + Math.sin(t) * AR]); }
    const prof: [number, number][] = [[0, AY], ...arch, [2.46, AY], [2.5, 0.9], [2.5, 1.25], [2.44, 1.3], [2.46, 2.25], [2.28, 3.3], [2.12, 3.55], [1.85, 3.85], [1.4, 3.98], [0.1, 3.98], [0, 3.9]];
    const s = new THREE.Shape(); s.moveTo(...prof[0]); for (const q of prof.slice(1)) s.lineTo(...q); s.lineTo(...prof[0]);
    const depth = 2.45 - BV * 2;
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: BV, bevelThickness: BV, bevelSegments: 1 });
    g.translate(X0, 0, -depth / 2);
    P.part(g, 0, 0, 0);
    const zs = 1.229;
    const fx = (y: number) => X0 + BV + 0.006 + (y <= 1.25 ? 2.5 : y <= 2.25 ? 2.44 + 0.02 * (y - 1.3) / 0.95 : 2.46 - 0.18 * (y - 2.25) / 1.05);
    const p = (y: number, z: number) => [fx(y), y, z];
    const quad = (a: number[], b: number[], c: number[], d: number[]) => [...a, ...b, ...b, ...c, ...c, ...d, ...d, ...a];
    P.segs(quad(p(2.32, -1.02), p(2.32, 1.02), p(3.22, 0.98), p(3.22, -0.98)), M.ink);
    const glassQuad = (pts: number[]) => { const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); ge.setIndex([0, 1, 2, 0, 2, 3]); group.add(new THREE.Mesh(ge, M.glass)); };
    glassQuad([...p(2.32, -1.02), ...p(2.32, 1.02), ...p(3.22, 0.98), ...p(3.22, -0.98)]);
    P.segs([...p(2.55, 0.55), ...p(2.95, 0.15), ...p(2.5, 0.35), ...p(2.7, 0.15), ...p(2.42, -0.2), ...p(2.6, -0.65)], M.faint);
    P.segs(quad(p(1.52, -0.9), p(1.52, 0.9), p(2.16, 0.9), p(2.16, -0.9)), M.detail);
    const sl: number[] = []; for (let y = 1.6; y < 2.12; y += 0.08) sl.push(...p(y, -0.84), ...p(y, 0.84));
    P.segs(sl, M.faint);
    const hl: number[] = [], drl: number[] = [];
    for (const sg of [1, -1]) { hl.push(...quad(p(1.3, sg * 0.7), p(1.3, sg * 1.08), p(1.46, sg * 1.1), p(1.42, sg * 0.7))); drl.push(...p(1.37, sg * 0.76), ...p(1.37, sg * 1.03)); }
    P.segs(hl, M.detail); P.segs(drl, M.faint);
    const bm = [...p(1.27, -1.12), ...p(1.27, 1.12), ...p(0.98, -0.62), ...p(0.98, 0.62), ...p(1.08, -0.62), ...p(1.08, 0.62)];
    for (const sg of [1, -1]) bm.push(...quad(p(0.95, sg * 0.86), p(0.95, sg * 1.06), p(1.08, sg * 1.06), p(1.08, sg * 0.86)));
    P.segs(bm, M.detail);
    const dx = (x: number) => X0 + x;   // side details relative to the cab back
    P.segs([dx(1.0), 1.25, zs, dx(1.0), 3.5, zs, dx(1.0), 3.5, zs, dx(2.19), 3.36, zs, dx(1.0), 1.25, zs, dx(2.4), 1.25, zs], M.detail);
    const win: [number, number][] = [[dx(1.15), 2.45], [dx(2.0), 2.45], [dx(2.25), 2.22], [dx(2.17), 3.28], [dx(1.15), 3.38]];
    const wl: number[] = []; win.forEach((q, i) => { const r = win[(i + 1) % win.length]; wl.push(q[0], q[1], zs, r[0], r[1], zs); });
    P.segs(wl, M.ink);
    { const sh = new THREE.Shape(); sh.moveTo(...win[0]); win.slice(1).forEach(q => sh.lineTo(...q)); const ge = new THREE.ShapeGeometry(sh); ge.translate(0, 0, zs); group.add(new THREE.Mesh(ge, M.glass)); }
    P.segs([dx(1.17), 2.18, zs, dx(1.39), 2.18, zs, ...rect(dx(0.23), dx(0.75), 2.95, 3.28, zs), dx(0.05), 3.62, zs, dx(2.07), 3.48, zs,
      ...rect(dx(0.2), dx(0.85), 0.9, 1.0, zs), ...rect(dx(0.2), dx(0.85), 1.12, 1.22, zs)], M.faint);
    for (const sg of [1, -1]) {
      if (v.kind === 'semi') P.box(X0 - 0.32, X0 + 0.02, 1.7, 3.92, sg * 1.2 - 0.015, sg * 1.2 + 0.015, { hidden: false });
      P.segs([dx(2.27), 3.22, sg * 1.225, dx(2.43), 3.2, sg * 1.4], M.ink);
      P.box(dx(2.37), dx(2.51), 3.1, 3.24, sg * 1.37, sg * 1.47, { hidden: false });
    }
    refs.frontX = fx(1.0) + 0.02;
  }

  /* ---------- chassis ---------- */
  if (v.kind === 'semi') {
    const drive = v.axles.find(a => a.id === 'drive')!, tr = v.axles.find(a => a.id === 'trailer')!, kp = v.kingpin!;
    for (const s of [1, -1]) P.box(drive.x - 1.1, X0 + 2.4, 0.8, 1.0, s * 0.39, s * 0.51);
    tag('doubleTrailer', P.box(kp - 0.5, kp + 0.5, 1.0, 1.06, -0.8, 0.8));
    tag('doubleTrailer', P.segs([kp, 1.06, 0, kp, C.y0 - 0.24, 0, kp - 0.12, 1.06, 0, kp + 0.12, 1.06, 0], M.ink));
    { const g = new THREE.CylinderGeometry(0.3, 0.3, 0.8, 32); g.rotateZ(Math.PI / 2); P.part(g, X0 - 0.43, 0.72, 0.98); P.segs([X0 - 0.7, 0.42, 1.285, X0 - 0.7, 1.02, 1.285, X0 - 0.16, 0.42, 1.285, X0 - 0.16, 1.02, 1.285], M.detail); }
    for (const s of [1, -1]) P.box(drive.x - 0.68, drive.x - 0.64, 0.18, 0.9, s * 0.62, s * 1.22);
    for (const s of [1, -1]) P.box(C.x0 + 0.1, C.x1 - 0.2, 1.06, C.y0, s * 0.4, s * 0.52);
    const lg = kp - 2.2;
    for (const s of [1, -1]) { tag('doubleTrailer', P.box(lg - 0.06, lg + 0.06, 0.22, 1.06, s * 0.86, s * 0.98)); P.box(lg - 0.16, lg + 0.16, 0.16, 0.22, s * 0.78, s * 1.06, { hidden: false }); }
    P.segs([lg, 0.7, -0.92, lg, 0.7, 0.92], M.faint);
    const trFront = tr.x + (tr.count - 1) * tr.spacing / 2 + 0.75, trRear = tr.x - (tr.count - 1) * tr.spacing / 2 - 0.68;
    P.box(trFront, lg - 0.35, 0.34, 1.04, 1.17, 1.2, { hidden: false });
    P.segs([trFront + 0.1, 0.62, 1.203, lg - 0.45, 0.62, 1.203], M.faint);
    for (const s of [1, -1]) P.box(trRear - 0.02, trRear + 0.02, 0.18, 1.06, s * 0.6, s * 1.22, { hidden: false });
  } else {
    const rear = v.axles.find(a => a.id === 'rear')!, steer = v.axles.find(a => a.id === 'steer')!;
    for (const s of [1, -1]) P.box(C.x0 + 0.1, X0 + 2.4, 0.8, 1.0, s * 0.39, s * 0.51);
    for (const s of [1, -1]) P.box(C.x0 + 0.1, C.x1 - 0.05, 1.0, C.y0, s * 0.42, s * 0.54);
    const rearFront = rear.x + (rear.count - 1) * rear.spacing / 2 + 0.62, rearBack = rear.x - (rear.count - 1) * rear.spacing / 2 - 0.68;
    const gx0 = rearFront + 0.1, gx1 = steer.x - 0.72;
    if (gx1 - gx0 > 1.4) {
      { const g = new THREE.CylinderGeometry(0.28, 0.28, 0.75, 32); g.rotateZ(Math.PI / 2); P.part(g, gx1 - 0.55, 0.72, 0.98); }
      for (const y of [0.5, 0.82]) P.box(gx0, gx1 - 1.0, y - 0.03, y + 0.03, 1.12, 1.18, { hidden: false });
    }
    for (const s of [1, -1]) P.box(rearBack - 0.02, rearBack + 0.02, 0.18, 1.0, s * 0.6, s * (C.hw - 0.02), { hidden: false });
  }
  // rear under-ride guard
  P.box(C.x0 + 0.05, C.x0 + 0.17, 0.42, 0.58, -1.15, 1.15);
  for (const s of [1, -1]) P.box(C.x0 + 0.05, C.x0 + 0.17, 0.58, C.y0 - 0.24, s * 0.62, s * 0.74);

  /* ---------- body ---------- */
  {
    const L = C.x1 - C.x0, H = C.h;
    // see-through shell: a faint tinted volume plus its outline, no hidden pass
    const g = new THREE.BoxGeometry(L, H, C.hw * 2);
    const shell = new THREE.Mesh(g, M.shell);
    shell.position.set((C.x0 + C.x1) / 2, C.y0 + H / 2, 0);
    group.add(shell);
    P.part(g, (C.x0 + C.x1) / 2, C.y0 + H / 2, 0, { fill: null, hidden: false });
    const z = C.hw + 0.004;
    const rib: number[] = [];
    if (v.body === 'box' || v.body === 'mega') {
      for (let x = C.x0 + 0.3; x < C.x1 - 0.2; x += 0.3) rib.push(x, C.y0 + 0.14, z, x, yTop - 0.14, z, x + 0.08, C.y0 + 0.14, z, x + 0.08, yTop - 0.14, z);
      rib.push(C.x0, C.y0 + 0.14, z, C.x1, C.y0 + 0.14, z, C.x0, yTop - 0.14, z, C.x1, yTop - 0.14, z);
      for (let x = C.x0 + 0.6; x < C.x1 - 0.3; x += 0.6) rib.push(x, yTop + 0.004, -C.hw + 0.1, x, yTop + 0.004, C.hw - 0.1);
      for (const x of [C.x0 + 0.09, C.x1 - 0.09]) for (const y of [C.y0 + 0.07, yTop - 0.07]) for (const s of [1, -1])
        P.box(x - 0.09, x + 0.09, y - 0.07, y + 0.07, s * (C.hw - 0.09) - 0.09, s * (C.hw - 0.09) + 0.09, { hidden: false });
    }
    if (v.body === 'reefer') {
      for (let x = C.x0 + 1.2; x < C.x1 - 0.3; x += 1.2) rib.push(x, C.y0 + 0.1, z, x, yTop - 0.1, z);
      rib.push(C.x0, C.y0 + 0.1, z, C.x1, C.y0 + 0.1, z, C.x0, yTop - 0.1, z, C.x1, yTop - 0.1, z);
      for (let x = C.x0 + 1.2; x < C.x1 - 0.3; x += 1.2) rib.push(x, yTop + 0.004, -C.hw + 0.06, x, yTop + 0.004, C.hw - 0.06);
      const ru = P.box(C.x1, C.x1 + 0.3, C.y0 + C.h * 0.44, yTop - 0.15, -0.95, 0.95);
      const fx = C.x1 + 0.303, rf: number[] = [], top = yTop - 0.15, bot = C.y0 + C.h * 0.44;
      for (let y = bot + 0.2; y < bot + (top - bot) * 0.55; y += 0.11) rf.push(fx, y, -0.75, fx, y, 0.75);
      const rr = ring(0, 0, 0, 0.22, 28); for (let i = 0; i < rr.length; i += 3) rf.push(fx, top - 0.3 + rr[i], rr[i + 1]);
      const rfl = P.segs(rf, M.detail);
      tag('coolingUnit', ru); tag('coolingUnit', rfl);
    }
    if (v.body === 'curtain') {
      let x = C.x0 + 0.25, k = 0;
      while (x < C.x1 - 0.2) { rib.push(x, C.y0 + 0.18, z, x + (k % 2 ? 0.02 : -0.02), yTop - 0.16, z); x += 0.22 + ((k * 37) % 5) * 0.04; k++; }
      rib.push(C.x0, yTop - 0.16, z, C.x1, yTop - 0.16, z, C.x0, C.y0 + 0.18, z, C.x1, C.y0 + 0.18, z);
      for (let xs = C.x0 + 0.6; xs < C.x1 - 0.3; xs += 1.1) rib.push(xs, yTop - 0.16, z + 0.002, xs, C.y0 + 0.05, z + 0.002);
      for (let xs = C.x0 + 1.0; xs < C.x1 - 0.3; xs += 1.0) rib.push(xs, yTop + 0.004, -C.hw + 0.05, xs, yTop + 0.004, C.hw - 0.05);
    }
    P.segs(rib, M.faint);
    if (v.body !== 'curtain') {
      const ml: number[] = []; for (let x = C.x0 + 1.2; x < C.x1 - 0.6; x += 2.2) ml.push(...rect(x - 0.06, x + 0.06, C.y0 - 0.14, C.y0 - 0.06, C.hw + 0.003));
      P.segs(ml, M.detail);
    }
    // variofloor: a movable deck shown as a dashed outline at mid height
    if (v.subsystems.includes('variofloor')) {
      const dy = C.y0 + C.h * 0.52, deck: number[] = [];
      deck.push(...[C.x0 + 0.1, dy, -C.hw + 0.08, C.x1 - 0.1, dy, -C.hw + 0.08, C.x1 - 0.1, dy, -C.hw + 0.08, C.x1 - 0.1, dy, C.hw - 0.08, C.x1 - 0.1, dy, C.hw - 0.08, C.x0 + 0.1, dy, C.hw - 0.08, C.x0 + 0.1, dy, C.hw - 0.08, C.x0 + 0.1, dy, -C.hw + 0.08]);
      for (let x = C.x0 + 1.0; x < C.x1 - 0.5; x += 1.6) deck.push(x, dy, -C.hw + 0.08, x, dy, C.hw - 0.08);
      tag('variofloor', P.segs(deck, M.accentFaint));
    }
  }

  // shadow under the vehicle
  {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const x = cv.getContext('2d')!, gr = x.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    if (!M.shadow.map) M.shadow.map = new THREE.CanvasTexture(cv);
    const len = refs.frontX - C.x0 + 3;
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(len, 4.6), M.shadow);
    sh.rotation.x = -Math.PI / 2; sh.position.set((refs.frontX + C.x0) / 2, 0.002, 0); group.add(sh);
  }

  refs.bounds.set(new THREE.Vector3(C.x0 - 0.2, 0, -1.5), new THREE.Vector3(refs.frontX + 0.1, Math.max(yTop, 3.98) + 0.1, 1.5));
  return { group, refs };
}
