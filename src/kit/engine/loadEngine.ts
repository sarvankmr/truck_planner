import type { AxleLoad, CargoType, LoadResult, Placement, PlanStrategy, SectionStat, VehicleConfig } from '../types';

// Planning estimates only: static moment balance, rigid floor, no dynamic effects.

export const DEFAULT_STRATEGY = (v: VehicleConfig): PlanStrategy =>
  ({ order: 'sequence', frontGap: 0, stackFirst: false, fragileOnTop: false, sections: v.sections });

/** Expand counts + loading sequence into an ordered unit list for a strategy. */
export function buildUnits(counts: Record<string, number>, sequence: string[], s: PlanStrategy, types: Record<string, CargoType>): string[] {
  let units: string[] = [];
  for (const id of sequence) for (let i = 0; i < (counts[id] || 0); i++) units.push(id);
  const fragile = s.fragileOnTop ? units.filter(u => !types[u].stackable && !types[u].floorOnly && types[u].kg < 200) : [];
  if (fragile.length) units = units.filter(u => !fragile.includes(u));
  const kg = (u: string) => types[u].kg;
  if (s.order === 'heavyFirst') units.sort((a, b) => kg(b) - kg(a));
  if (s.order === 'heavyLast') units.sort((a, b) => kg(a) - kg(b));
  if (s.order === 'heavyMiddle') {
    const sorted = [...units].sort((a, b) => kg(a) - kg(b)), front: string[] = [], back: string[] = [];
    sorted.forEach((u, i) => (i % 2 ? back : front).push(u));
    units = [...front, ...back.reverse()];
  }
  if (s.order === 'interleave') {
    const sorted = [...units].sort((a, b) => kg(b) - kg(a)), out: string[] = [];
    while (sorted.length) { out.push(sorted.shift()!); if (sorted.length) out.push(sorted.pop()!); }
    units = out;
  }
  return [...units, ...fragile];
}

interface Column { lane: number; x: number; l: number; w: number; items: { type: string; y: number; h: number }[]; top: CargoType; height: number }

export function computeLoad(v: VehicleConfig, units: string[], s: PlanStrategy, types: Record<string, CargoType>): LoadResult {
  const C = v.cargo, usableH = C.h - 0.1, lanes = 2, laneZ = [C.hw / 2, -C.hw / 2];
  const cursor = [C.x1 - 0.05 - s.frontGap, C.x1 - 0.05 - s.frontGap];
  const cols: Column[] = [], placements: Placement[] = [], unplaced: Record<string, number> = {};

  // a column accepts an item when its top carries load, the item may leave the floor,
  // it fits under the roof and on the footprint, and same-type stacks stay within maxStack
  const accepts = (c: Column, t: CargoType) => !t.floorOnly && c.top.stackable
    && c.height + t.h <= usableH && t.l <= c.l + 0.02 && t.w <= c.w + 0.02
    && c.items.filter(it => it.type === t.id).length < t.maxStack;

  units.forEach((id, i) => {
    const t = types[id];
    if (s.stackFirst) { const col = cols.find(c => accepts(c, t)); if (col) { place(col, t, i); return; } }
    const lane = cursor[0] >= cursor[1] ? 0 : 1;
    if (cursor[lane] - t.l >= C.x0 + 0.05 && t.w <= C.hw - 0.02) {
      const col: Column = { lane, x: cursor[lane] - t.l / 2, l: t.l, w: t.w, items: [], top: t, height: 0 };
      cursor[lane] -= t.l + 0.04;
      cols.push(col); place(col, t, i); return;
    }
    // floor is full: fall back to stacking anywhere it fits
    const col = cols.find(c => accepts(c, t));
    if (col) { place(col, t, i); return; }
    unplaced[id] = (unplaced[id] || 0) + 1;
  });

  function place(col: Column, t: CargoType, i: number) {
    const y = C.y0 + col.height;
    col.items.push({ type: t.id, y, h: t.h }); col.height += t.h + 0.01; col.top = t;
    placements.push({ i, type: t.id, x: col.x, z: laneZ[col.lane], y, l: t.l, w: t.w, h: t.h, section: 0, layer: col.items.length - 1 });
  }

  // sections: equal slices of the cargo length, front to back
  const L = C.x1 - C.x0, n = Math.max(1, s.sections), secLen = L / n;
  const secVol = secLen * C.hw * 2 * usableH;
  const sections: SectionStat[] = [];
  for (let k = 0; k < n; k++) sections.push({ index: k, x1: C.x1 - k * secLen, x0: C.x1 - (k + 1) * secLen, count: 0, kg: 0, pct: 0, clearanceCm: Math.round(usableH * 100) });
  let vol = 0, payload = 0, moment = 0;
  for (const p of placements) {
    p.section = Math.min(n - 1, Math.max(0, Math.floor((C.x1 - p.x) / secLen)));
    const t = types[p.type], sec = sections[p.section];
    sec.count++; sec.kg += t.kg; sec.pct += (p.l * p.w * p.h) / secVol;
    sec.clearanceCm = Math.min(sec.clearanceCm, Math.round((C.y0 + usableH - (p.y + p.h)) * 100));
    vol += p.l * p.w * p.h; payload += t.kg; moment += t.kg * p.x;
  }
  sections.forEach(sec => (sec.pct = Math.round(sec.pct * 100)));
  const comX = payload ? moment / payload : (C.x0 + C.x1) / 2;
  const axles = axleLoads(v, payload, moment);
  const volumePct = Math.round(vol / (L * C.hw * 2 * usableH) * 100);
  const weightPct = Math.round(payload / v.maxPayloadKg * 100);
  const warnings: string[] = [];
  for (const a of axles) if (a.over) warnings.push(`${a.label} axle over by ${((a.kg - a.maxKg) / 1000).toFixed(1)} t`);
  if (payload > v.maxPayloadKg) warnings.push(`Payload over by ${((payload - v.maxPayloadKg) / 1000).toFixed(1)} t`);
  const unplacedN = Object.values(unplaced).reduce((a, b) => a + b, 0);
  if (unplacedN) warnings.push(`${unplacedN} item${unplacedN > 1 ? 's' : ''} do not fit`);
  return { placements, unplaced, sections, axles, payloadKg: payload, volumePct, weightPct, totalPct: Math.max(volumePct, weightPct), comX, warnings, ok: warnings.length === 0 };
}

/** Static moment balance. Semi: trailer rests on kingpin + trailer group; tractor on steer + drive. Rigid: one beam. */
export function axleLoads(v: VehicleConfig, payload: number, moment: number): AxleLoad[] {
  const ax = Object.fromEntries(v.axles.map(a => [a.id, a]));
  const out: Record<string, number> = {};
  const lever = (front: number, rear: number, kg: number, x: number) => { const f = kg * (x - rear) / (front - rear); return [f, kg - f]; };
  if (v.kind === 'semi') {
    const kp = v.kingpin!, tr = ax.trailer, T = v.tare;
    const comX = payload ? moment / payload : 0;
    const [kpCargo, trCargo] = payload ? lever(kp, tr.x, payload, comX) : [0, 0];
    const [kpTare, trTare] = lever(kp, tr.x, T.trailer!.kg, T.trailer!.x);
    const kingpinKg = kpCargo + kpTare;
    out.trailer = trCargo + trTare;
    const [st, dr] = lever(ax.steer.x, ax.drive.x, T.tractor!.kg, T.tractor!.x);
    const [st2, dr2] = lever(ax.steer.x, ax.drive.x, kingpinKg, kp);
    out.steer = st + st2; out.drive = dr + dr2;
  } else {
    const rear = ax.rear, T = v.tare.chassis!;
    const [s1, r1] = lever(ax.steer.x, rear.x, T.kg, T.x);
    const [s2, r2] = payload ? lever(ax.steer.x, rear.x, payload, moment / payload) : [0, 0];
    out.steer = s1 + s2; out.rear = r1 + r2;
  }
  return v.axles.map(a => ({ id: a.id, label: a.label, x: a.x, kg: Math.round(out[a.id]), maxKg: a.maxKg, over: out[a.id] > a.maxKg, perAxleKg: Math.round(out[a.id] / a.count) }));
}
