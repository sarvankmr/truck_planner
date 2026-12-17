import type { CargoType, VehicleConfig } from '../../kit/types';

// Sample fleet for the pitch. Every number here drives the drawing, the engine and the UI.
// Front of each vehicle is +x; cab back sits 0.15–0.45 m ahead of the cargo space.

export const CARGO: CargoType[] = [
  { id: 'euro',    name: 'Wide Euro pallet', l: 1.2, w: 1.0, h: 1.05, kg: 480, stackable: true,  maxStack: 2, floorOnly: false, look: 'pallet' },
  { id: 'iso',     name: 'ISO container',    l: 1.2, w: 1.0, h: 1.0,  kg: 420, stackable: true,  maxStack: 2, floorOnly: false, look: 'container' },
  { id: 'fragile', name: 'Fragile box',      l: 1.0, w: 0.8, h: 0.9,  kg: 120, stackable: false, maxStack: 1, floorOnly: false, look: 'box' },
  { id: 'fibc',    name: 'FIBC bulk bag',    l: 1.0, w: 1.0, h: 1.25, kg: 950, stackable: false, maxStack: 1, floorOnly: true,  look: 'bag' }
];
export const cargoById = Object.fromEntries(CARGO.map(c => [c.id, c])) as Record<string, CargoType>;

const semiAxles = (steer: number, drive: number, trailer: number) => [
  { id: 'steer' as const,   label: 'Steer',   x: steer,   count: 1, spacing: 0,   dual: false, maxKg: 7100 },
  { id: 'drive' as const,   label: 'Drive',   x: drive,   count: 1, spacing: 0,   dual: true,  maxKg: 11500 },
  { id: 'trailer' as const, label: 'Tridem',  x: trailer, count: 3, spacing: 1.3, dual: true,  maxKg: 24000 }
];

export const FLEET: VehicleConfig[] = [
  {
    id: 'zypher-x1', name: 'Zypher X1', kind: 'rigid', body: 'box', plate: 'B 4471 ZX',
    engine: 'XC9G', turbine: 'eWG', torque: '850–1,200 rpm',
    cargo: { x0: -3.6, x1: 3.6, y0: 1.25, h: 2.5, hw: 1.25 },
    axles: [
      { id: 'steer', label: 'Steer', x: 5.3, count: 1, spacing: 0, dual: false, maxKg: 7100 },
      { id: 'rear',  label: 'Rear',  x: -1.7, count: 1, spacing: 0, dual: true,  maxKg: 11500 }
    ],
    tare: { chassis: { kg: 7800, x: 2.2 } }, maxPayloadKg: 9000, sections: 2,
    subsystems: ['axleLoad', 'wheelArches'],
    customer: { name: 'Priya Raman', role: 'Customer · Coastline Foods', phone: '+00 555 0142', initials: 'PR' },
    route: { seed: 11, from: 'North Depot', to: 'Harbour Market' }, status: 'online',
    defaultLoad: { euro: 6, iso: 2, fragile: 4, fibc: 0 }
  },
  {
    id: 'aero-s2', name: 'Aero S2', kind: 'rigid', body: 'box', plate: 'B 2280 AS',
    engine: 'XC5G', turbine: 'VGT', torque: '1,200–1,600 rpm',
    cargo: { x0: -2.2, x1: 2.6, y0: 1.2, h: 2.3, hw: 1.1 },
    axles: [
      { id: 'steer', label: 'Steer', x: 4.3, count: 1, spacing: 0, dual: false, maxKg: 4000 },
      { id: 'rear',  label: 'Rear',  x: -0.8, count: 1, spacing: 0, dual: true,  maxKg: 7500 }
    ],
    tare: { chassis: { kg: 5200, x: 2.0 } }, maxPayloadKg: 5000, sections: 2,
    subsystems: ['axleLoad', 'wheelArches'],
    customer: { name: 'Tomas Lind', role: 'Customer · Lind Pharma', phone: '+00 555 0188', initials: 'TL' },
    route: { seed: 23, from: 'City Hub', to: 'Clinic Row' }, status: 'online',
    defaultLoad: { euro: 0, iso: 2, fragile: 6, fibc: 0 }
  },
  {
    id: 'nova-c3', name: 'Nova C3', kind: 'rigid', body: 'curtain', plate: 'B 7731 NC',
    engine: 'XC11G', turbine: 'eWG', torque: '950–1,400 rpm',
    cargo: { x0: -5.0, x1: 4.6, y0: 1.3, h: 2.6, hw: 1.25 },
    axles: [
      { id: 'steer', label: 'Steer', x: 6.3, count: 1, spacing: 0, dual: false, maxKg: 8000 },
      { id: 'rear',  label: 'Tandem', x: -2.4, count: 2, spacing: 1.36, dual: true, maxKg: 19000 }
    ],
    tare: { chassis: { kg: 10500, x: 1.5 } }, maxPayloadKg: 15000, sections: 2,
    subsystems: ['axleLoad', 'wheelArches'],
    customer: { name: 'Amara Okafor', role: 'Customer · Okafor Build', phone: '+00 555 0107', initials: 'AO' },
    route: { seed: 37, from: 'Quarry Gate', to: 'Westside Site' }, status: 'idle',
    defaultLoad: { euro: 10, iso: 0, fragile: 0, fibc: 2 }
  },
  {
    id: 'orion-z5', name: 'Orion Z5', kind: 'semi', body: 'box', plate: 'B 9124 KX',
    engine: 'XC13G', turbine: 'eWG', torque: '1,000–1,500 rpm',
    cargo: { x0: -7.2, x1: 6.2, y0: 1.3, h: 2.85, hw: 1.25 },
    axles: semiAxles(8.1, 5.1, -4.6), kingpin: 5.1,
    tare: { tractor: { kg: 7500, x: 7.0 }, trailer: { kg: 7000, x: -0.5 } }, maxPayloadKg: 24000, sections: 2,
    subsystems: ['doubleTrailer', 'axleLoad', 'wheelArches', 'coolingUnit', 'variofloor'],
    customer: { name: 'Elena Moretti', role: 'Customer · Moretti Retail', phone: '+00 555 0123', initials: 'EM' },
    route: { seed: 5, from: 'Central DC', to: 'Lakeside Store' }, status: 'online',
    defaultLoad: { euro: 12, iso: 4, fragile: 8, fibc: 2 }
  },
  {
    id: 'echo-v4', name: 'Echo V4', kind: 'semi', body: 'reefer', plate: 'B 3307 EV',
    engine: 'XC13G', turbine: 'eWG', torque: '1,000–1,500 rpm',
    cargo: { x0: -7.1, x1: 6.2, y0: 1.3, h: 2.8, hw: 1.25 },
    axles: semiAxles(8.4, 5.1, -4.5), kingpin: 5.1,
    tare: { tractor: { kg: 7600, x: 7.2 }, trailer: { kg: 8400, x: -0.3 } }, maxPayloadKg: 22000, sections: 3,
    subsystems: ['doubleTrailer', 'axleLoad', 'wheelArches', 'coolingUnit'],
    customer: { name: 'Kenji Watanabe', role: 'Customer · FreshPoint', phone: '+00 555 0164', initials: 'KW' },
    route: { seed: 52, from: 'Cold Store 2', to: 'Market Square' }, status: 'online',
    defaultLoad: { euro: 12, iso: 8, fragile: 0, fibc: 0 }
  },
  {
    id: 'pinnacle-p6', name: 'Pinnacle P6', kind: 'semi', body: 'curtain', plate: 'B 6602 PP',
    engine: 'XC13G', turbine: 'eWG', torque: '1,000–1,500 rpm',
    cargo: { x0: -7.4, x1: 6.2, y0: 1.3, h: 2.75, hw: 1.25 },
    axles: semiAxles(8.1, 5.1, -4.8), kingpin: 5.1,
    tare: { tractor: { kg: 7400, x: 7.0 }, trailer: { kg: 6600, x: -0.6 } }, maxPayloadKg: 25000, sections: 2,
    subsystems: ['doubleTrailer', 'axleLoad', 'wheelArches'],
    customer: { name: 'Sofia Alvarez', role: 'Customer · Alvarez Steel', phone: '+00 555 0150', initials: 'SA' },
    route: { seed: 64, from: 'Mill Road', to: 'Port Terminal' }, status: 'online',
    defaultLoad: { euro: 8, iso: 0, fragile: 0, fibc: 5 }
  },
  {
    id: 'vertex-v7', name: 'Vertex V7', kind: 'semi', body: 'mega', plate: 'B 1194 VV',
    engine: 'XC13G', turbine: 'eWG', torque: '1,000–1,500 rpm',
    cargo: { x0: -7.4, x1: 6.2, y0: 1.15, h: 3.0, hw: 1.25 },
    axles: semiAxles(8.1, 5.1, -4.8), kingpin: 5.1,
    tare: { tractor: { kg: 7500, x: 7.0 }, trailer: { kg: 7900, x: -0.5 } }, maxPayloadKg: 23500, sections: 2,
    subsystems: ['doubleTrailer', 'axleLoad', 'wheelArches', 'variofloor'],
    customer: { name: 'Noah Becker', role: 'Customer · Becker Home', phone: '+00 555 0119', initials: 'NB' },
    route: { seed: 78, from: 'Furniture Park', to: 'Southgate Mall' }, status: 'idle',
    defaultLoad: { euro: 12, iso: 4, fragile: 10, fibc: 0 }
  },
  {
    id: 'stratos-s8', name: 'Stratos S8', kind: 'rigid', body: 'reefer', plate: 'B 5518 SS',
    engine: 'XC11G', turbine: 'eWG', torque: '950–1,400 rpm',
    cargo: { x0: -4.4, x1: 4.1, y0: 1.3, h: 2.6, hw: 1.25 },
    axles: [
      { id: 'steer', label: 'Steer', x: 6.1, count: 1, spacing: 0, dual: false, maxKg: 8000 },
      { id: 'rear',  label: 'Tandem', x: -2.1, count: 2, spacing: 1.36, dual: true, maxKg: 19000 }
    ],
    tare: { chassis: { kg: 11200, x: 1.6 } }, maxPayloadKg: 13000, sections: 2,
    subsystems: ['axleLoad', 'wheelArches', 'coolingUnit'],
    customer: { name: 'Lea Fischer', role: 'Customer · Alpine Dairy', phone: '+00 555 0176', initials: 'LF' },
    route: { seed: 91, from: 'Dairy Co-op', to: 'Hillcrest Shops' }, status: 'offline',
    defaultLoad: { euro: 6, iso: 6, fragile: 0, fibc: 0 }
  }
];
export const fleetById = Object.fromEntries(FLEET.map(v => [v.id, v])) as Record<string, VehicleConfig>;

/** Cab back x for a config (the steer axle sits 1.55 m behind the cab's back face + 1.55). */
export const cabX0 = (v: VehicleConfig) => v.axles.find(a => a.id === 'steer')!.x - 1.55;

/** Default loading sequence: bulk bags go in first, against the cab wall. */
export const DEFAULT_SEQUENCE = ['fibc', 'euro', 'iso', 'fragile'];
