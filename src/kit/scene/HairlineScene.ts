import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { createMats, applyPalette, PALETTE, Pen, MAX_SECTIONS, type Mats } from './pen';
import { buildVehicle, type VehicleRefs } from './buildVehicle';
import { CargoFactory } from './buildCargo';
import type { CargoType, DrawStyle, LoadResult, SubsystemId, VehicleConfig, ViewId } from '../types';

// The hairline stage: one vehicle, its cargo, labels and a camera that never free-spins.
// Views are fixed (iso / side / top); the pointer only tilts the camera a few degrees.

const VIEWS: Record<ViewId, { dir: [number, number, number]; up: [number, number, number] }> = {
  iso: { dir: [0.62, 0.52, 1], up: [0, 1, 0] },   // a flatter 3/4 view that suits a wide stage
  side: { dir: [0, 0.0001, 1], up: [0, 1, 0] },
  top: { dir: [0, 1, 0.0001], up: [0, 0, -1] }
};
const reduceMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

interface CargoObj { obj: THREE.Group; from: THREE.Vector3; to: THREE.Vector3; t: number; section: number }

export class HairlineScene {
  private renderer: THREE.WebGLRenderer;
  private labels: CSS2DRenderer;
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 400);
  private M: Mats;
  private clip = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 999);
  private grid = new THREE.GridHelper(120, 120);
  private vehicle?: { cfg: VehicleConfig; group: THREE.Group; refs: VehicleRefs; overlay: THREE.Group; labels: CSS2DObject[] };
  private cargo = new Map<string, CargoObj>();
  private factory: CargoFactory;
  private bands: THREE.Mesh[] = [];
  private secLabels: CSS2DObject[] = [];
  private axleLabels: Record<string, CSS2DObject> = {};
  private result?: LoadResult;
  private style: DrawStyle = 'line';
  private view: ViewId = 'iso';
  private focus: number | null = null;
  private highlight: SubsystemId | null = null;
  private userZoom = 1;
  private pad = { top: 0, bottom: 0 };
  private goal = { dir: new THREE.Vector3(1, 1, 1).normalize(), up: new THREE.Vector3(0, 1, 0), target: new THREE.Vector3(), zoom: 1 };
  private cur = { dir: new THREE.Vector3(1, 1, 1).normalize(), up: new THREE.Vector3(0, 1, 0), target: new THREE.Vector3(), zoom: 1, tx: 0, ty: 0, half: 8 };
  private fitHalf = 8;
  private tilt = { x: 0, y: 0 };
  private intro: { t0: number } | null = null;
  private raf = 0;
  private last = performance.now();
  private ro: ResizeObserver;
  private scan: LineSegments2;

  constructor(private el: HTMLElement, private types: Record<string, CargoType>, private onSectionClick?: (k: number) => void) {
    const dpr = Math.min(devicePixelRatio, 2);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(dpr);
    this.renderer.clippingPlanes = [this.clip];
    this.renderer.domElement.style.display = 'block';
    el.appendChild(this.renderer.domElement);
    this.labels = new CSS2DRenderer();
    this.labels.domElement.className = 'stage-labels';
    this.labels.domElement.style.cssText = 'position:absolute;inset:0;pointer-events:none';
    el.appendChild(this.labels.domElement);
    this.M = createMats(dpr);
    this.factory = new CargoFactory(this.M);
    this.grid.position.y = -0.002; this.scene.add(this.grid);
    const pen = new Pen(this.M, new THREE.Group());
    this.scan = pen.segs([0, -0.3, 1.7, 0, 4.6, 1.7, 0, 4.6, 1.7, 0, 4.6, -1.7], this.M.scan);
    this.scan.visible = false; this.scene.add(this.scan);
    this.setStyle('line');
    el.addEventListener('pointermove', this.onMove);
    el.addEventListener('pointerleave', this.onLeave);
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(el);
    this.resize();
    this.raf = requestAnimationFrame(this.tick);
  }

  /* ---------------- public API ---------------- */

  setVehicle(cfg: VehicleConfig, intro = false) {
    if (this.vehicle) {
      this.scene.remove(this.vehicle.group, this.vehicle.overlay);
      for (const l of this.vehicle.labels) l.removeFromParent();
    }
    for (const c of this.cargo.values()) c.obj.removeFromParent();
    this.cargo.clear(); this.result = undefined; this.focus = null;
    const { group, refs } = buildVehicle(cfg, this.M);
    group.traverse(o => { if (o instanceof LineSegments2) o.userData.orig = o.material; });
    this.scene.add(group);
    const overlay = new THREE.Group(); this.scene.add(overlay);
    this.vehicle = { cfg, group, refs, overlay, labels: [] };
    this.buildOverlay(cfg.sections);
    this.restyle();
    this.setGoals(true);
    if (intro) this.playIntro();
  }

  setLoad(r: LoadResult) {
    if (!this.vehicle) return;
    if (!this.result || this.result.sections.length !== r.sections.length) this.buildOverlay(r.sections.length);
    this.result = r;
    const seen = new Set<string>(), nth: Record<string, number> = {};
    let stagger = 0;
    // stable identity per cargo type: "the 3rd euro pallet" keeps its object when the plan reorders units
    const sorted = [...r.placements].sort((a, b) => a.i - b.i);
    for (const p of sorted) {
      const k = `${p.type}#${(nth[p.type] = (nth[p.type] ?? 0) + 1)}`;
      seen.add(k);
      const to = new THREE.Vector3(p.x, p.y, p.z);
      let c = this.cargo.get(k);
      if (!c) {
        const obj = this.factory.create(this.types[p.type], p.section);
        obj.position.copy(to).add(new THREE.Vector3(0, 1.4, 0));
        this.scene.add(obj);
        c = { obj, from: obj.position.clone(), to, t: reduceMotion() ? 1 : -(stagger++) * 0.035, section: p.section };
        if (reduceMotion()) obj.position.copy(to);
        this.cargo.set(k, c);
      } else if (!c.to.equals(to)) {
        c.from = c.obj.position.clone(); c.to = to; c.t = reduceMotion() ? 1 : 0;
        if (reduceMotion()) c.obj.position.copy(to);
      }
      if (c.section !== p.section) { this.factory.setSection(c.obj, p.section); c.section = p.section; }
    }
    for (const [k, c] of this.cargo) if (!seen.has(k)) { c.obj.removeFromParent(); this.cargo.delete(k); }
    this.updateBands(); this.updateAxles(); this.updateSectionLabels();
  }

  setStyle(s: DrawStyle) {
    this.style = s;
    applyPalette(this.M, s);
    const P = PALETTE[s];
    this.renderer.setClearColor(P.bg, 1);
    this.grid.visible = s === 'blueprint';
    const gm = this.grid.material as THREE.LineBasicMaterial;
    gm.vertexColors = false; gm.color.set(P.grid); gm.needsUpdate = true;
  }

  setView(v: ViewId) { this.view = v; this.setGoals(); }
  setFocus(k: number | null) { this.focus = k; this.setGoals(); this.updateSectionLabels(); }
  setHighlight(h: SubsystemId | null) { this.highlight = h; this.restyle(); }
  zoomBy(f: number) { this.userZoom = Math.min(3, Math.max(0.6, this.userZoom * f)); this.setGoals(); }
  resetZoom() { this.userZoom = 1; this.focus = null; this.setGoals(); this.updateSectionLabels(); }
  setPadding(top: number, bottom: number) { this.pad = { top, bottom }; this.resize(); }

  playIntro() {
    if (reduceMotion() || !this.vehicle) return;
    this.labels.domElement.style.opacity = '0';
    this.setFillAlpha(0);
    for (const c of this.cargo.values()) c.obj.visible = false;
    this.intro = { t0: performance.now() };
  }

  /** Renders the current view to a PNG data URL (used for the plan export). */
  snapshot() { this.renderer.render(this.scene, this.cam); return this.renderer.domElement.toDataURL('image/png'); }

  dispose() {
    cancelAnimationFrame(this.raf); this.ro.disconnect();
    this.el.removeEventListener('pointermove', this.onMove); this.el.removeEventListener('pointerleave', this.onLeave);
    this.renderer.dispose(); this.renderer.domElement.remove(); this.labels.domElement.remove();
  }

  /* ---------------- overlay: sections, bands, dimensions, axle callouts ---------------- */

  private label(html: string, x: number, y: number, z: number, cls: string) {
    const d = document.createElement('div'); d.className = 'lbl ' + cls; d.innerHTML = html;
    const o = new CSS2DObject(d); o.position.set(x, y, z); this.scene.add(o);
    this.vehicle!.labels.push(o); return o;
  }

  private buildOverlay(n: number) {
    const V = this.vehicle!, C = V.cfg.cargo, M = this.M, pen = new Pen(M, V.overlay);
    V.overlay.clear();
    for (const l of V.labels) l.removeFromParent();
    V.labels = []; this.secLabels = []; this.axleLabels = {}; this.bands = [];
    const L = C.x1 - C.x0, yTop = C.y0 + C.h, sl = L / n;
    const div: number[] = [];
    for (let k = 1; k < n; k++) { const x = C.x1 - k * sl; div.push(x, C.y0, C.hw + 0.006, x, yTop, C.hw + 0.006, x, yTop + 0.006, -C.hw, x, yTop + 0.006, C.hw); }
    if (div.length) pen.segs(div, M.accentFaint);
    for (let k = 0; k < n; k++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, C.hw * 2 - 0.1), M.band[Math.min(k, MAX_SECTIONS - 1)]);
      m.rotation.x = -Math.PI / 2; m.position.y = C.y0 + 0.006; m.visible = false; V.overlay.add(m); this.bands.push(m);
      const sec = this.label(`Section ${k + 1}`, C.x1 - (k + 0.5) * sl, yTop + 0.4, C.hw, 'sec');
      sec.element.addEventListener('click', () => this.onSectionClick?.(k));
      this.secLabels.push(sec);
    }
    // dimensions with architectural slash ticks
    const t = 0.18, y = yTop + 1.05, z = C.hw;
    pen.segs([C.x0 - 0.2, y, z, C.x1 + 0.2, y, z, C.x0 - t * 0.6, y - t * 0.6, z, C.x0 + t * 0.6, y + t * 0.6, z, C.x1 - t * 0.6, y - t * 0.6, z, C.x1 + t * 0.6, y + t * 0.6, z,
      C.x0, y - 0.25, z, C.x0, y + 0.05, z, C.x1, y - 0.25, z, C.x1, y + 0.05, z], M.faint);
    this.label(`${L.toFixed(2)} m`, (C.x0 + C.x1) / 2, y + 0.28, z, 'dim');
    pen.segs([C.x0 - 0.45, C.y0, z, C.x0 - 0.45, yTop, z, C.x0 - 0.56, C.y0 - 0.11, z, C.x0 - 0.34, C.y0 + 0.11, z, C.x0 - 0.56, yTop - 0.11, z, C.x0 - 0.34, yTop + 0.11, z], M.faint);
    this.label(`${C.h.toFixed(2)} m`, C.x0 - 1.05, C.y0 + C.h / 2, z, 'dim');
    for (const a of V.cfg.axles) {
      pen.segs([a.x, 0.02, 1.3, a.x, -0.55, 1.3], M.faint);
      this.axleLabels[a.id] = this.label('', a.x, -0.95, 1.3, 'axle');
    }
  }

  private updateBands() {
    const r = this.result, V = this.vehicle; if (!r || !V) return;
    r.sections.forEach((s, k) => {
      const inSec = r.placements.filter(p => p.section === k);
      const b = this.bands[k]; if (!b) return;
      if (!inSec.length) { b.visible = false; return; }
      const rear = Math.max(s.x0, Math.min(...inSec.map(p => p.x - p.l / 2)));
      b.visible = true; b.scale.x = s.x1 - rear; b.position.x = (s.x1 + rear) / 2;
    });
  }

  private updateAxles() {
    const r = this.result; if (!r) return;
    for (const a of r.axles) {
      const el = this.axleLabels[a.id]?.element; if (!el) continue;
      el.className = 'lbl axle' + (a.over ? ' over' : '');
      el.innerHTML = `<b>${(a.kg / 1000).toFixed(1)} t</b><span>${a.label} · max ${(a.maxKg / 1000).toFixed(1)} t</span>`;
    }
    this.restyle();
  }

  private updateSectionLabels() {
    const r = this.result;
    this.secLabels.forEach((o, k) => {
      const s = r?.sections[k];
      o.element.innerHTML = this.focus === k && s
        ? `Section ${k + 1} · ${s.count} items · ${s.kg.toLocaleString('en-US')} kg · ${s.clearanceCm} cm clear`
        : `Section ${k + 1}`;
      o.element.classList.toggle('dimmed', this.focus !== null && this.focus !== k);
    });
    for (const l of this.vehicle?.labels ?? []) if (l.element.classList.contains('dim')) l.element.classList.toggle('dimmed', this.focus !== null);
  }

  /** Reset every vehicle line to its own material, then apply highlight and overload colours. */
  private restyle() {
    const V = this.vehicle; if (!V) return;
    V.group.traverse(o => { if (o instanceof LineSegments2 && o.userData.orig) o.material = o.userData.orig; });
    const paint = (o: THREE.Object3D, m: THREE.Material) => o.traverse(c => { if (c instanceof LineSegments2 && !c.userData.hiddenPass) c.material = m as never; });
    if (this.highlight) for (const o of V.refs.highlight[this.highlight] ?? []) paint(o, this.M.hl);
    for (const a of this.result?.axles ?? []) if (a.over) for (const w of V.refs.wheels[a.id] ?? []) paint(w, this.M.warn);
  }

  private setFillAlpha(a: number) {
    for (const m of [this.M.fill, ...this.M.cargoFill]) {
      const t = a < 1;
      if (m.transparent !== t) { m.transparent = t; m.needsUpdate = true; }
      m.opacity = a; m.depthWrite = !t;
    }
  }

  /* ---------------- camera ---------------- */

  private fit(dir: THREE.Vector3, up: THREE.Vector3) {
    const b = this.vehicle?.refs.bounds; if (!b) return { center: new THREE.Vector3(), halfW: 8, halfH: 4 };
    const center = b.getCenter(new THREE.Vector3());
    const c = new THREE.OrthographicCamera(); c.position.copy(center).addScaledVector(dir, 60); c.up.copy(up); c.lookAt(center); c.updateMatrixWorld();
    const inv = c.matrixWorldInverse, v = new THREE.Vector3(); let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y - 1.2, b.max.y + 1.4]) for (const z of [b.min.z, b.max.z]) {
      v.set(x, y, z).applyMatrix4(inv); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
    }
    // the projected box centre, taken back to world space on the plane through the bounds centre
    const mid = new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, -60).applyMatrix4(c.matrixWorld);
    return { center: mid, halfW: (x1 - x0) / 2, halfH: (y1 - y0) / 2 };
  }

  private setGoals(instant = false) {
    const V = VIEWS[this.view];
    this.goal.dir.set(...V.dir).normalize(); this.goal.up.set(...V.up);
    const f = this.fit(this.goal.dir, this.goal.up);
    const w = this.el.clientWidth || 1, h = this.el.clientHeight || 1, a = w / h, avail = Math.max(0.35, 1 - (this.pad.top + this.pad.bottom) / h);
    // vertical padding only shrinks the height that is available; width is unaffected
    this.fitHalf = Math.max(f.halfH / avail, f.halfW / a) * 1.04;
    this.goal.target.copy(f.center);
    this.goal.zoom = this.userZoom;
    if (this.focus !== null && this.result && this.vehicle) {
      const s = this.result.sections[this.focus], C = this.vehicle.cfg.cargo;
      if (s) {
        this.goal.target.set((s.x0 + s.x1) / 2, this.view === 'top' ? 0 : C.y0 + C.h / 2, 0);
        const L = this.vehicle.refs.bounds.max.x - this.vehicle.refs.bounds.min.x;
        this.goal.zoom = this.userZoom * Math.min(1.75, Math.max(1.2, L / ((s.x1 - s.x0) + 6)));
      }
    }
    if (instant || reduceMotion()) {
      this.cur.dir.copy(this.goal.dir); this.cur.up.copy(this.goal.up); this.cur.target.copy(this.goal.target); this.cur.zoom = this.goal.zoom; this.cur.half = this.fitHalf;
    }
  }

  private resize() {
    const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h) return;
    this.renderer.setSize(w, h); this.labels.setSize(w, h);
    for (const m of this.M.lines) m.resolution.set(w, h);
    this.setGoals(true);
  }

  private onMove = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    const r = this.el.getBoundingClientRect();
    this.tilt.x = ((e.clientX - r.left) / r.width) * 2 - 1; this.tilt.y = ((e.clientY - r.top) / r.height) * 2 - 1;
  };
  private onLeave = () => { this.tilt.x = this.tilt.y = 0; };

  private qa = new THREE.Quaternion(); private qb = new THREE.Quaternion(); private right = new THREE.Vector3(); private tmp = new THREE.Vector3();
  private placeCamera() {
    const c = this.cur, w = this.el.clientWidth || 1, h = this.el.clientHeight || 1, a = w / h;
    this.right.crossVectors(c.up, c.dir).normalize();
    this.tmp.copy(c.dir)
      .applyQuaternion(this.qa.setFromAxisAngle(c.up, c.tx * THREE.MathUtils.degToRad(4)))
      .applyQuaternion(this.qb.setFromAxisAngle(this.right, c.ty * THREE.MathUtils.degToRad(3)));
    this.cam.position.copy(c.target).addScaledVector(this.tmp.normalize(), 60);
    this.cam.up.copy(c.up); this.cam.lookAt(c.target);
    const T = c.half, off = (this.pad.bottom - this.pad.top) / h;
    this.cam.left = -T * a; this.cam.right = T * a; this.cam.top = T * (1 - off); this.cam.bottom = -T * (1 + off);
    this.cam.zoom = c.zoom; this.cam.updateProjectionMatrix();
  }

  /* ---------------- loop ---------------- */

  private tick = (now: number) => {
    const dt = Math.min((now - this.last) / 1000, 0.05); this.last = now;
    const rm = reduceMotion(), k = rm ? 1 : 1 - Math.exp(-dt * 6), c = this.cur, g = this.goal;
    c.dir.lerp(g.dir, k).normalize(); c.up.lerp(g.up, k).normalize(); c.target.lerp(g.target, k);
    c.zoom += (g.zoom - c.zoom) * k; c.half += (this.fitHalf - c.half) * k;
    const kt = rm ? 1 : 1 - Math.exp(-dt * 3);
    c.tx += ((rm ? 0 : this.tilt.x) - c.tx) * kt; c.ty += ((rm ? 0 : this.tilt.y) - c.ty) * kt;
    this.placeCamera();

    // focus fades everything except the chosen section
    const M = this.M, kf = rm ? 1 : 1 - Math.exp(-dt * 8), f = this.focus, dim = f !== null ? 0.16 : 1;
    for (const m of [M.ink, M.detail, M.faint, M.accentFaint, M.warn, M.hl]) m.opacity += (dim - m.opacity) * kf;
    const hiddenGoal = this.intro ? 0 : this.view !== 'iso' ? 0 : f !== null ? 0.08 : 0.42;
    M.hidden.opacity += (hiddenGoal - M.hidden.opacity) * kf;
    const P = PALETTE[this.style];
    for (let s = 0; s < MAX_SECTIONS; s++) {
      const on = f === null || f === s;
      M.cargoLine[s].opacity += ((on ? 1 : 0.18) - M.cargoLine[s].opacity) * kf;
      const fill = M.cargoFill[s], u = fill.userData as { uAmt: { value: number }; base: THREE.Color };
      u.uAmt.value += ((on ? 0.55 : 0) - u.uAmt.value) * kf;
      fill.color.lerpColors(new THREE.Color(P.surface), u.base, on ? 1 : 0.15);
      const band = M.band[s], bo = (band.userData.op as number) ?? 0.2;
      band.opacity += ((on ? bo * (f !== null ? 1.4 : 1) : 0.04) - band.opacity) * kf;
    }

    if (this.intro && this.vehicle) {
      const b = this.vehicle.refs.bounds, el = now - this.intro.t0, t = Math.min(el / 1500, 1), e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      const x = b.min.x - 0.8 + e * (b.max.x - b.min.x + 1.6);
      this.clip.constant = t < 1 ? x : 999;
      this.scan.visible = t < 1; this.scan.position.x = x;
      if (t >= 1) this.setFillAlpha(Math.min((el - 1500) / 600, 1));
      if (el >= 2100) {
        this.intro = null; this.setFillAlpha(1); this.labels.domElement.style.opacity = '1';
        let i = 0;
        for (const cg of this.cargo.values()) { cg.obj.visible = true; cg.from = cg.to.clone().add(new THREE.Vector3(0, 1.4, 0)); cg.obj.position.copy(cg.from); cg.t = -(i++) * 0.035; }
      }
    }
    for (const cg of this.cargo.values()) {
      if (cg.t >= 1) continue;
      cg.t = Math.min(1, cg.t + dt / 0.45);
      const tt = Math.max(0, cg.t), e = 1 - (1 - tt) ** 3;
      cg.obj.position.lerpVectors(cg.from, cg.to, e);
    }
    this.renderer.render(this.scene, this.cam);
    this.labels.render(this.scene, this.cam);
    this.raf = requestAnimationFrame(this.tick);
  };
}
