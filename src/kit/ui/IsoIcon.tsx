import { useId, type ReactNode } from 'react';
import type { IconId } from '../telemetry/simulator';

// Isometric line icons drawn with the same rules as the 3D scene: true 30° projection,
// hairline strokes, screen-right-facing faces hatched, one accent part per icon.

const P = (x: number, y: number, z: number) => [24 + (x - z) * 0.866, 27 + (x + z) * 0.5 - y] as const;
const poly = (pts: (readonly [number, number])[]) => 'M' + pts.map(p => p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join('L') + 'Z';

function Box({ x, y, z, w, h, d, accent, hatch }: { x: number; y: number; z: number; w: number; h: number; d: number; accent?: boolean; hatch: string }) {
  const x1 = x + w, y1 = y + h, z1 = z + d;
  const top = poly([P(x, y1, z), P(x1, y1, z), P(x1, y1, z1), P(x, y1, z1)]);
  const right = poly([P(x1, y, z), P(x1, y, z1), P(x1, y1, z1), P(x1, y1, z)]);
  const left = poly([P(x, y, z1), P(x1, y, z1), P(x1, y1, z1), P(x, y1, z1)]);
  const fill = accent ? 'var(--accent)' : 'var(--icon-surface)';
  return <g strokeLinejoin="round">
    <path d={left} fill={fill} fillOpacity={accent ? 0.16 : 1} />
    <path d={right} fill={accent ? 'var(--accent)' : `url(#${hatch})`} fillOpacity={accent ? 0.3 : 1} />
    <path d={top} fill={fill} fillOpacity={accent ? 0.08 : 1} />
  </g>;
}
/** Circle standing in the XY plane at depth z (faces the viewer's left-down). */
const discZ = (cx: number, cy: number, z: number, r: number, n = 28) => poly(Array.from({ length: n }, (_, i) => P(cx + Math.cos(i / n * 6.283) * r, cy + Math.sin(i / n * 6.283) * r, z)));
/** Circle lying flat at height y. */
const discY = (cx: number, y: number, cz: number, r: number, n = 28) => poly(Array.from({ length: n }, (_, i) => P(cx + Math.cos(i / n * 6.283) * r, y, cz + Math.sin(i / n * 6.283) * r)));
const line = (a: readonly [number, number], b: readonly [number, number]) => `M${a[0]} ${a[1]}L${b[0]} ${b[1]}`;

export function IsoIcon({ id, size = 44, alert = false }: { id: IconId; size?: number; alert?: boolean }) {
  const h = 'h' + useId().replace(/:/g, '');
  const B = (p: Omit<Parameters<typeof Box>[0], 'hatch'>) => <Box {...p} hatch={h} />;
  let body: ReactNode = null;
  switch (id) {
    case 'thermo': body = <>{B({ x: -8, y: 0, z: -8, w: 16, h: 12, d: 16 })}<path d={line(P(0, 12, 0), P(0, 28, 0))} strokeWidth={3} stroke="var(--accent)" /><path d={discY(0, 12, 0, 3)} fill="var(--accent)" /></>; break;
    case 'compressor': body = <>{B({ x: -10, y: 0, z: -7, w: 20, h: 4, d: 14 })}<path d={discY(0, 4, 0, 6)} fill="var(--icon-surface)" /><path d={line(P(-6, 4, 0), P(-6, 18, 0)) + line(P(6, 4, 0), P(6, 18, 0))} /><path d={discY(0, 18, 0, 6)} fill="var(--accent)" fillOpacity={0.25} /></>; break;
    case 'fan': body = <>{B({ x: -9, y: 0, z: -9, w: 18, h: 18, d: 18 })}<path d={discZ(0, 9, 9.01, 7)} fill="var(--icon-surface)" /><path d={[0, 1, 2, 3].map(i => line(P(0, 9, 9.01), P(Math.cos(i * 1.571 + 0.5) * 6, 9 + Math.sin(i * 1.571 + 0.5) * 6, 9.01))).join('')} stroke="var(--accent)" /></>; break;
    case 'battery': body = <>{B({ x: -11, y: 0, z: -7, w: 22, h: 13, d: 14 })}{B({ x: -8, y: 13, z: -2, w: 4, h: 3, d: 4, accent: true })}{B({ x: 4, y: 13, z: -2, w: 4, h: 3, d: 4 })}<path d={'M' + P(-3, 11, 7.01).join(' ') + 'L' + P(1, 6, 7.01).join(' ') + 'L' + P(-1, 6, 7.01).join(' ') + 'L' + P(3, 1, 7.01).join(' ')} stroke="var(--accent)" fill="none" /></>; break;
    case 'tyre': case 'arch': body = <><path d={discZ(0, 11, -4, 11)} fill="var(--icon-surface)" /><path d={line(P(0, 22, -4), P(0, 22, 4)) + line(P(0, 0, -4), P(0, 0, 4))} /><path d={discZ(0, 11, 4, 11)} fill="var(--icon-surface)" /><path d={discZ(0, 11, 4, 6.5)} fill="none" /><path d={discZ(0, 11, 4, 2.2)} fill="var(--accent)" />{id === 'arch' && <path d={'M' + Array.from({ length: 13 }, (_, i) => P(Math.cos(i / 12 * 3.1416) * 14, 11 + Math.sin(i / 12 * 3.1416) * 14, 4).join(' ')).join('L')} stroke="var(--accent)" fill="none" />}</>; break;
    case 'coupling': body = <>{B({ x: -12, y: 0, z: -9, w: 24, h: 3, d: 18 })}<path d={discY(0, 3, 0, 6)} fill="var(--icon-surface)" /><path d={line(P(-2, 3, 0), P(-2, 14, 0)) + line(P(2, 3, 0), P(2, 14, 0))} stroke="var(--accent)" />{B({ x: -6, y: 14, z: -6, w: 12, h: 2, d: 12, accent: true })}</>; break;
    case 'gauge': case 'suspension': body = <>{B({ x: -9, y: 0, z: -4, w: 18, h: 18, d: 8 })}<path d={discZ(0, 9, 4.01, 7)} fill="var(--icon-surface)" /><path d={line(P(0, 9, 4.01), P(id === 'gauge' ? 5 : -4, id === 'gauge' ? 13 : 14, 4.01))} stroke="var(--accent)" strokeWidth={1.6} /></>; break;
    case 'lock': body = <>{B({ x: -8, y: 0, z: -5, w: 16, h: 13, d: 10 })}<path d={'M' + Array.from({ length: 13 }, (_, i) => P(Math.cos(i / 12 * 3.1416) * 5, 13 + Math.sin(i / 12 * 3.1416) * 7, 0).join(' ')).join('L')} stroke="var(--accent)" strokeWidth={1.6} fill="none" /></>; break;
    case 'legs': body = <>{B({ x: -12, y: 14, z: -8, w: 24, h: 3, d: 16 })}{B({ x: -7, y: 2, z: 2, w: 3, h: 12, d: 3 })}{B({ x: 4, y: 2, z: 2, w: 3, h: 12, d: 3 })}{B({ x: -9, y: 0, z: 0, w: 7, h: 2, d: 7, accent: true })}{B({ x: 2, y: 0, z: 0, w: 7, h: 2, d: 7, accent: true })}</>; break;
    case 'payload': body = <>{B({ x: -11, y: 0, z: -8, w: 22, h: 3, d: 16 })}{B({ x: -10, y: 3, z: -7, w: 20, h: 13, d: 14, accent: true })}</>; break;
    case 'deck': body = <>{B({ x: -12, y: 0, z: -8, w: 24, h: 2, d: 16 })}{B({ x: -12, y: 12, z: -8, w: 24, h: 2, d: 16, accent: true })}<path d={line(P(-12, 2, 8), P(-12, 12, 8)) + line(P(12, 2, 8), P(12, 12, 8)) + line(P(12, 2, -8), P(12, 12, -8))} strokeDasharray="2 2" /></>; break;
    case 'motor': body = <>{B({ x: -10, y: 0, z: -7, w: 20, h: 3, d: 14 })}<path d={discZ(0, 10, 6, 7)} fill="var(--icon-surface)" /><path d={line(P(0, 17, -6), P(0, 17, 6)) + line(P(0, 3, -6), P(0, 3, 6))} /><path d={discZ(0, 10, -6, 7)} fill="none" strokeDasharray="2 2" /><path d={discZ(0, 10, 6.01, 2.5)} fill="var(--accent)" /></>; break;
  }
  return <svg width={size} height={size} viewBox="0 0 48 44" fill="none" stroke={alert ? 'var(--warn)' : 'var(--icon-ink)'} strokeWidth={0.9} aria-hidden="true">
    <defs><pattern id={h} width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3" height="3" fill="var(--icon-surface)" /><line x1="0" y1="0" x2="0" y2="3" stroke="var(--icon-hatch)" strokeWidth="0.8" /></pattern></defs>
    {body}
  </svg>;
}
