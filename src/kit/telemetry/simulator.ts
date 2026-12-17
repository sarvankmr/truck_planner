import type { LoadResult, SubsystemId, VehicleConfig } from '../types';

// Simulated telemetry with the same shape a real MQTT feed would deliver. Values that the
// load engine knows (axle loads, kingpin load, upper-deck weight) come from the engine;
// the rest drift smoothly around plausible set points.

export type IconId = 'coupling' | 'gauge' | 'lock' | 'battery' | 'legs' | 'tyre' | 'suspension' | 'payload' | 'thermo' | 'arch' | 'compressor' | 'fan' | 'deck' | 'motor';

export interface Channel {
  key: string; label: string; unit: string; icon: IconId;
  value: number; min: number; max: number; okMin: number; okMax: number;
  digits?: number; text?: string;
}

export const SUBSYSTEMS: { id: SubsystemId; label: string }[] = [
  { id: 'doubleTrailer', label: 'Coupling' },
  { id: 'axleLoad', label: 'Axle Load' },
  { id: 'wheelArches', label: 'Wheel Arches' },
  { id: 'coolingUnit', label: 'Cooling Unit' },
  { id: 'variofloor', label: 'Variofloor' }
];

const wave = (t: number, seed: number, f = 0.11) => Math.sin(t * f + seed) * 0.6 + Math.sin(t * f * 2.7 + seed * 1.7) * 0.4;

export function kingpinKg(v: VehicleConfig, r: LoadResult) {
  if (v.kind !== 'semi' || !v.kingpin) return 0;
  const tr = v.axles.find(a => a.id === 'trailer')!, T = v.tare.trailer!;
  const lever = (kg: number, x: number) => kg * (x - tr.x) / (v.kingpin! - tr.x);
  return lever(r.payloadKg, r.comX) + lever(T.kg, T.x);
}

export function channelsFor(sub: SubsystemId, v: VehicleConfig, r: LoadResult, t: number): Channel[] {
  const s = v.route.seed, load = r.payloadKg / v.maxPayloadKg;
  const tyre = (key: string, label: string, base: number, k: number, over: boolean): Channel =>
    ({ key, label, unit: 'bar', icon: 'tyre', value: +(base + wave(t, s + k) * 0.08 - (over ? 0.9 : 0)).toFixed(1), min: 6, max: 10, okMin: 7.8, okMax: 9.4, digits: 1 });
  switch (sub) {
    case 'doubleTrailer': {
      const kp = kingpinKg(v, r) / 1000;
      return [
        { key: 'kingpin', label: 'Kingpin load', unit: 't', icon: 'coupling', value: +kp.toFixed(1), min: 0, max: 14, okMin: 0, okMax: 11, digits: 1 },
        { key: 'air', label: 'Brake air', unit: 'bar', icon: 'gauge', value: +(7.9 + wave(t, s) * 0.25).toFixed(1), min: 5, max: 9, okMin: 6.5, okMax: 8.5, digits: 1 },
        { key: 'lock', label: 'Fifth wheel', unit: '', icon: 'lock', value: 1, min: 0, max: 1, okMin: 1, okMax: 1, text: 'Locked' },
        { key: 'legs', label: 'Landing gear', unit: '', icon: 'legs', value: 1, min: 0, max: 1, okMin: 1, okMax: 1, text: 'Raised' },
        { key: 'tbat', label: 'Trailer battery', unit: '%', icon: 'battery', value: Math.round(86 + wave(t, s + 3) * 3), min: 0, max: 100, okMin: 30, okMax: 100 }
      ];
    }
    case 'axleLoad':
      return ([
        ...r.axles.map((a, i): Channel => ({ key: a.id, label: `${a.label} axle`, unit: 't', icon: 'tyre', value: +(a.kg / 1000).toFixed(1), min: 0, max: +(a.maxKg / 1000 * 1.25).toFixed(1), okMin: 0, okMax: +(a.maxKg / 1000).toFixed(1), digits: 1 })),
        { key: 'susp', label: 'Air suspension', unit: 'bar', icon: 'suspension', value: +(3.2 + load * 2.6 + wave(t, s + 5) * 0.05).toFixed(1), min: 0, max: 8, okMin: 1.5, okMax: 7, digits: 1 },
        { key: 'payload', label: 'Payload', unit: 't', icon: 'payload', value: +(r.payloadKg / 1000).toFixed(1), min: 0, max: +(v.maxPayloadKg / 1000 * 1.2).toFixed(1), okMin: 0, okMax: +(v.maxPayloadKg / 1000).toFixed(1), digits: 1 }
      ] as Channel[]).slice(0, 5);
    case 'wheelArches': {
      const over = (id: string) => !!r.axles.find(a => a.id === id)?.over;
      const back = v.kind === 'semi' ? 'trailer' : 'rear';
      return ([
        tyre('ps', 'Steer tyres', 9.0, 1, over('steer')),
        ...(v.kind === 'semi' ? [tyre('pd', 'Drive tyres', 8.6, 2, over('drive'))] : []),
        tyre('pt', v.kind === 'semi' ? 'Trailer tyres' : 'Rear tyres', 8.5, 3, over(back)),
        { key: 'temp', label: 'Tyre temperature', unit: '°C', icon: 'thermo', value: Math.round(38 + load * 14 + wave(t, s + 4) * 2), min: 0, max: 100, okMin: 0, okMax: 75 },
        { key: 'arch', label: 'Arch clearance', unit: 'cm', icon: 'arch', value: Math.round(14 - load * 6 + wave(t, s + 6) * 0.4), min: 0, max: 20, okMin: 4, okMax: 20 }
      ] as Channel[]).slice(0, 5);
    }
    case 'coolingUnit':
      return [
        { key: 'front', label: 'Front zone', unit: '°C', icon: 'thermo', value: +(-18.2 + wave(t, s) * 0.6).toFixed(1), min: -30, max: 0, okMin: -22, okMax: -15, digits: 1 },
        { key: 'rear', label: 'Rear zone', unit: '°C', icon: 'thermo', value: +(-16.4 + wave(t, s + 2) * 0.9).toFixed(1), min: -30, max: 0, okMin: -22, okMax: -15, digits: 1 },
        { key: 'comp', label: 'Compressor', unit: '%', icon: 'compressor', value: Math.round(58 + wave(t, s + 4) * 12), min: 0, max: 100, okMin: 0, okMax: 90 },
        { key: 'fan', label: 'Fan', unit: 'rpm', icon: 'fan', value: Math.round(2150 + wave(t, s + 1) * 180), min: 0, max: 3500, okMin: 800, okMax: 3000 },
        { key: 'bat', label: 'Unit battery', unit: '%', icon: 'battery', value: Math.round(74 + wave(t, s + 7) * 4), min: 0, max: 100, okMin: 30, okMax: 100 }
      ];
    case 'variofloor': {
      const upper = r.placements.filter(p => p.layer > 0).reduce((a, p) => a + (p.type === 'fibc' ? 950 : p.type === 'fragile' ? 120 : p.type === 'iso' ? 420 : 480), 0);
      return [
        { key: 'deck', label: 'Deck height', unit: 'cm', icon: 'deck', value: 148, min: 0, max: 200, okMin: 100, okMax: 180 },
        { key: 'upper', label: 'Upper-level load', unit: 't', icon: 'payload', value: +(upper / 1000).toFixed(1), min: 0, max: 8, okMin: 0, okMax: 6, digits: 1 },
        { key: 'motor', label: 'Lift motor', unit: 'A', icon: 'motor', value: Math.round(4 + wave(t, s + 2) * 1.5), min: 0, max: 40, okMin: 0, okMax: 30 },
        { key: 'locks', label: 'Deck locks', unit: '', icon: 'lock', value: 1, min: 0, max: 1, okMin: 1, okMax: 1, text: '8 of 8 set' },
        { key: 'vbat', label: 'Deck battery', unit: '%', icon: 'battery', value: Math.round(81 + wave(t, s + 9) * 3), min: 0, max: 100, okMin: 30, okMax: 100 }
      ];
    }
  }
}
