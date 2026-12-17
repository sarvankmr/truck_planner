import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import type { DrawStyle } from '../types';

// Palettes and materials for the hairline look, plus a small "pen" for drawing parts.

export const PALETTE: Record<DrawStyle, {
  bg: string; surface: string; ink: string; detail: string; faint: string; hidden: string; hatch: string;
  accent: string; warn: string; grid: string; shadow: number; cargoMix: number; band: number; glass: number;
}> = {
  line:      { bg: '#F4F2EF', surface: '#FFFFFF', ink: '#232327', detail: '#77777E', faint: '#CFCAC2', hidden: '#BDB7AE', hatch: '#C9C3BA', accent: '#FF4A14', warn: '#E5383B', grid: '#E7E3DD', shadow: 0.15, cargoMix: 0.12, band: 0.2, glass: 0.07 },
  blueprint: { bg: '#121519', surface: '#161A20', ink: '#E2E8F0', detail: '#8D97A3', faint: '#343C46', hidden: '#4A535E', hatch: '#3A434E', accent: '#FF5A24', warn: '#FF5A5F', grid: '#1C2229', shadow: 0.0,  cargoMix: 0.2,  band: 0.3, glass: 0.1 }
};

export const MAX_SECTIONS = 4;

export interface Mats {
  ink: LineMaterial; detail: LineMaterial; faint: LineMaterial; hidden: LineMaterial; hl: LineMaterial;
  accentFaint: LineMaterial; warn: LineMaterial; scan: LineMaterial;
  cargoLine: LineMaterial[]; cargoFill: THREE.MeshBasicMaterial[]; band: THREE.MeshBasicMaterial[];
  fill: THREE.MeshBasicMaterial; shell: THREE.MeshBasicMaterial; glass: THREE.MeshBasicMaterial; shadow: THREE.MeshBasicMaterial;
  lines: LineMaterial[]; style: DrawStyle;
}

const lm = (w: number, o: Record<string, unknown> = {}) => {
  const m = new LineMaterial({ linewidth: w, worldUnits: false, transparent: true, ...o });
  m.alphaToCoverage = true;
  return m;
};

/** Solid fill whose screen-right-facing faces get fine diagonal hatching. */
function hatchFill(amt: number, dpr: number) {
  const m = new THREE.MeshBasicMaterial({ polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const u = { uHatch: { value: new THREE.Color() }, uAmt: { value: amt }, uSp: { value: 4 * dpr } };
  m.userData = { ...u, base: new THREE.Color(), amt };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'varying vec3 vVN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvVN = normalize(normalMatrix * normal);');
    sh.fragmentShader = 'varying vec3 vVN;\nuniform vec3 uHatch;\nuniform float uAmt;\nuniform float uSp;\n' +
      sh.fragmentShader.replace('#include <opaque_fragment>',
        'float hd = mod(gl_FragCoord.x + gl_FragCoord.y, uSp);\n' +
        'float hl = 1.0 - smoothstep(0.2, 0.75, min(hd, uSp - hd));\n' +
        'float face = smoothstep(0.28, 0.5, normalize(vVN).x);\n' +
        'outgoingLight = mix(outgoingLight, uHatch, hl * face * uAmt);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'hatch';
  return m;
}

export function createMats(dpr: number, scale = 1): Mats {
  const M: Mats = {
    ink: lm(0.95 * scale), detail: lm(0.62 * scale), faint: lm(0.5 * scale),
    hidden: lm(0.5 * scale, { dashed: true, dashSize: 0.09, gapSize: 0.07, depthWrite: false }),
    hl: lm(1.1 * scale), accentFaint: lm(0.6 * scale), warn: lm(1.1 * scale), scan: lm(1.2 * scale),
    cargoLine: Array.from({ length: MAX_SECTIONS }, () => lm(0.85 * scale)),
    cargoFill: Array.from({ length: MAX_SECTIONS }, () => hatchFill(0.55, dpr)),
    band: Array.from({ length: MAX_SECTIONS }, () => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide })),
    fill: hatchFill(0.7, dpr),
    shell: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.035, depthWrite: false, side: THREE.DoubleSide }),
    glass: new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    shadow: new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, color: 0x000000 }),
    lines: [], style: 'line'
  };
  M.hidden.depthFunc = THREE.GreaterDepth;
  M.lines = [M.ink, M.detail, M.faint, M.hidden, M.hl, M.accentFaint, M.warn, M.scan, ...M.cargoLine];
  return M;
}

export function applyPalette(M: Mats, style: DrawStyle) {
  const P = PALETTE[style], c = (h: string) => new THREE.Color(h);
  M.style = style;
  M.fill.color.set(P.surface); (M.fill.userData.uHatch as { value: THREE.Color }).value.set(P.hatch);
  for (const f of M.cargoFill) {
    f.color.lerpColors(c(P.surface), c(P.accent), P.cargoMix);
    (f.userData.base as THREE.Color).copy(f.color);
    (f.userData.uHatch as { value: THREE.Color }).value.set(P.accent);
  }
  for (const b of M.band) { b.color.set(P.accent); b.userData.op = P.band; b.opacity = P.band; }
  M.shell.color.set(P.accent);
  M.glass.color.set(P.ink); M.glass.opacity = P.glass;
  M.shadow.opacity = P.shadow;
  M.ink.color.set(P.ink); M.detail.color.set(P.detail); M.faint.color.set(P.faint); M.hidden.color.set(P.hidden);
  M.hl.color.set(P.accent); M.scan.color.set(P.accent); M.warn.color.set(P.warn);
  for (const l of M.cargoLine) l.color.set(P.accent);
  M.accentFaint.color.lerpColors(c(P.faint), c(P.accent), 0.55);
}

export const edgeGeo = (geo: THREE.BufferGeometry, deg = 15) => new LineSegmentsGeometry().fromEdgesGeometry(new THREE.EdgesGeometry(geo, deg));
export const segGeo = (flat: number[]) => new LineSegmentsGeometry().setPositions(flat);

export function ring(cx: number, cy: number, cz: number, r: number, n = 40) {
  const a: number[] = [];
  for (let i = 0; i < n; i++) {
    const t0 = i / n * Math.PI * 2, t1 = (i + 1) / n * Math.PI * 2;
    a.push(cx + Math.cos(t0) * r, cy + Math.sin(t0) * r, cz, cx + Math.cos(t1) * r, cy + Math.sin(t1) * r, cz);
  }
  return a;
}
export const rect = (x0: number, x1: number, y0: number, y1: number, z: number) =>
  [x0, y0, z, x1, y0, z, x1, y0, z, x1, y1, z, x1, y1, z, x0, y1, z, x0, y1, z, x0, y0, z];

/** Draws hairline parts into a group. Every solid gets a fill, an outline and (optionally) dashed hidden edges. */
export class Pen {
  constructor(public M: Mats, public root: THREE.Group) {}
  part(geo: THREE.BufferGeometry, x: number, y: number, z: number, o: { fill?: THREE.Material | null; line?: LineMaterial; hidden?: boolean; parent?: THREE.Object3D } = {}) {
    const g = new THREE.Group();
    const fill = o.fill === undefined ? this.M.fill : o.fill;
    if (fill) g.add(new THREE.Mesh(geo, fill));
    const eg = edgeGeo(geo);
    g.add(new LineSegments2(eg, o.line ?? this.M.ink));
    if (o.hidden !== false) { const h = new LineSegments2(eg, this.M.hidden); h.computeLineDistances(); h.userData.hiddenPass = true; g.add(h); }
    g.position.set(x, y, z);
    (o.parent ?? this.root).add(g);
    return g;
  }
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, o: Parameters<Pen['part']>[4] = {}) {
    return this.part(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, o);
  }
  segs(flat: number[], mat: LineMaterial = this.M.detail, parent: THREE.Object3D = this.root) {
    const l = new LineSegments2(segGeo(flat), mat);
    parent.add(l);
    return l;
  }
}
