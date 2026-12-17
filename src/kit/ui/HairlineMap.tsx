import { useMemo } from 'react';

// A procedural hairline street map: deterministic per seed, drawn as SVG so it needs no tiles
// or network. Major roads are straight lines, so the route runs exactly along them.

function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
type Pt = [number, number];
const W = 320, H = 190;

export interface MapModel { minor: string; major: string; river: string; ring: string; route: Pt[]; length: number; from: Pt; to: Pt }

export function buildMap(seed: number): MapModel {
  const r = rng(seed);
  // major roads: y = a + b*x (horizontal-ish) and x = c + d*y (vertical-ish)
  const hs = [0.18, 0.42, 0.66, 0.86].map(f => ({ a: H * f + (r() - 0.5) * 14, b: (r() - 0.5) * 0.16 }));
  const vs = [0.12, 0.3, 0.5, 0.7, 0.9].map(f => ({ c: W * f + (r() - 0.5) * 20, d: (r() - 0.5) * 0.22 }));
  const cross = (h: typeof hs[0], v: typeof vs[0]): Pt => { const y = (h.a + h.b * v.c) / (1 - h.b * v.d); return [v.c + v.d * y, y]; };
  let major = '';
  for (const h of hs) major += `M-10 ${h.a - h.b * 10}L${W + 10} ${h.a + h.b * (W + 10)}`;
  for (const v of vs) major += `M${v.c - v.d * 10} -10L${v.c + v.d * (H + 10)} ${H + 10}`;
  let minor = '';
  for (let i = 0; i < 26; i++) {
    const horiz = r() > 0.5, p = r(), len = 30 + r() * 90, s = r();
    if (horiz) { const y = p * H, x = s * W; minor += `M${x} ${y}L${x + len} ${y + (r() - 0.5) * 8}`; }
    else { const x = p * W, y = s * H; minor += `M${x} ${y}L${x + (r() - 0.5) * 8} ${y + len}`; }
  }
  for (let i = 0; i < 3; i++) { const x = r() * W, y = r() * H, l = 60 + r() * 80, a = r() * Math.PI; minor += `M${x} ${y}L${x + Math.cos(a) * l} ${y + Math.sin(a) * l}`; }
  const ry = H * (0.25 + r() * 0.5);
  const river = `M-10 ${ry}C${W * 0.25} ${ry - 50 + r() * 100},${W * 0.6} ${ry - 50 + r() * 100},${W + 10} ${ry + (r() - 0.5) * 60}`;
  const cx = W * (0.4 + r() * 0.2), cy = H * (0.4 + r() * 0.2), rr = 70 + r() * 20;
  const ring = `M${cx - rr} ${cy}A${rr} ${rr * 0.7} 0 1 0 ${cx + rr} ${cy}A${rr} ${rr * 0.7} 0 1 0 ${cx - rr} ${cy}`;
  // route: staircase along major roads from bottom-left to top-right
  const route: Pt[] = [cross(hs[3], vs[0]), cross(hs[3], vs[1]), cross(hs[2], vs[1]), cross(hs[2], vs[3]), cross(hs[1], vs[3]), cross(hs[0], vs[3]), cross(hs[0], vs[4])];
  let length = 0; for (let i = 1; i < route.length; i++) length += Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]);
  return { minor, major, river, ring, route, length, from: route[0], to: route[route.length - 1] };
}

export function pointAt(m: MapModel, p: number): Pt {
  let d = Math.max(0, Math.min(1, p)) * m.length;
  for (let i = 1; i < m.route.length; i++) {
    const a = m.route[i - 1], b = m.route[i], s = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d <= s) return [a[0] + (b[0] - a[0]) * d / s, a[1] + (b[1] - a[1]) * d / s];
    d -= s;
  }
  return m.to;
}

/** Route progress for a time of day in hours: depot until 8:00, stop 11:00–12:00, arrive 15:00. */
export const progressAt = (h: number) => h < 8 ? 0 : h < 11 ? (h - 8) / 3 * 0.55 : h < 12 ? 0.55 : h < 15 ? 0.55 + (h - 12) / 3 * 0.45 : 1;

export function HairlineMap({ seed, hour, zoom, from, to }: { seed: number; hour: number; zoom: number; from: string; to: string }) {
  const m = useMemo(() => buildMap(seed), [seed]);
  const p = progressAt(hour), [tx, ty] = pointAt(m, p);
  const done: Pt[] = []; { let d = p * m.length; done.push(m.route[0]); for (let i = 1; i < m.route.length && d > 0; i++) { const a = m.route[i - 1], b = m.route[i], s = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d >= s) { done.push(b); d -= s; } else { done.push([a[0] + (b[0] - a[0]) * d / s, a[1] + (b[1] - a[1]) * d / s]); d = 0; } } }
  const poly = (pts: Pt[]) => 'M' + pts.map(q => q.join(' ')).join('L');
  const tf = `translate(${W / 2} ${H / 2}) scale(${zoom}) translate(${-(zoom > 1 ? tx : W / 2)} ${-(zoom > 1 ? ty : H / 2)})`;
  return <svg viewBox={`0 0 ${W} ${H}`} className="hmap" role="img" aria-label={`Route from ${from} to ${to}`}>
    <g transform={tf}>
      <path d={m.river} className="m-river" />
      <path d={m.ring} className="m-minor" />
      <path d={m.minor} className="m-minor" />
      <path d={m.major} className="m-major" />
      <path d={poly(m.route)} className="m-route" />
      <path d={poly(done)} className="m-done" />
      <circle cx={m.from[0]} cy={m.from[1]} r={3 / zoom} className="m-stop" />
      <circle cx={m.to[0]} cy={m.to[1]} r={3 / zoom} className="m-stop end" />
      <text x={m.from[0] + 6 / zoom} y={m.from[1] - 6 / zoom} className="m-label" style={{ fontSize: 9 / zoom }}>{from}</text>
      <text x={m.to[0] - 6 / zoom} y={m.to[1] + 13 / zoom} textAnchor="end" className="m-label" style={{ fontSize: 9 / zoom }}>{to}</text>
      <g transform={`translate(${tx} ${ty}) scale(${1 / zoom})`}>
        <circle r="9" className="m-halo" /><path d="M0 -14c-4.4 0-8 3.4-8 7.8C-8 -0.8 0 6 0 6s8-6.8 8-12.2C8 -10.6 4.4-14 0-14z" className="m-pin" /><circle cy="-7" r="2.6" className="m-pin-dot" />
      </g>
    </g>
  </svg>;
}
