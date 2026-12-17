// Shared types for the asset-cockpit kit. Every app (truck, reefer, rail wagon…) is described
// by a VehicleConfig plus a list of CargoTypes; the scene, engine and UI read only these.

export type VehicleKind = 'semi' | 'rigid';
export type BodyKind = 'box' | 'reefer' | 'curtain' | 'mega';
export type SubsystemId = 'doubleTrailer' | 'axleLoad' | 'wheelArches' | 'coolingUnit' | 'variofloor';
export type DrawStyle = 'line' | 'blueprint';
export type ViewId = 'iso' | 'side' | 'top';

/** An axle group: `count` axles spaced `spacing` m apart, centred on `x`. */
export interface AxleGroup {
  id: 'steer' | 'drive' | 'rear' | 'trailer';
  label: string;
  x: number;
  count: number;
  spacing: number;
  dual: boolean;          // twin tyres per side
  maxKg: number;          // legal/plated limit for the whole group
}

export interface VehicleConfig {
  id: string;
  name: string;
  kind: VehicleKind;
  body: BodyKind;
  plate: string;
  engine: string;
  turbine: string;
  torque: string;
  /** Cargo space in metres: front of the vehicle is +x. */
  cargo: { x0: number; x1: number; y0: number; h: number; hw: number };
  axles: AxleGroup[];
  kingpin?: number;       // semi only
  tare: { tractor?: { kg: number; x: number }; trailer?: { kg: number; x: number }; chassis?: { kg: number; x: number } };
  maxPayloadKg: number;
  sections: number;       // default number of loading sections
  subsystems: SubsystemId[];
  customer: { name: string; role: string; phone: string; initials: string };
  route: { seed: number; from: string; to: string };
  status: 'online' | 'idle' | 'offline';
  defaultLoad: Record<string, number>;
}

export interface CargoType {
  id: string;
  name: string;
  l: number; w: number; h: number;   // metres (l along the vehicle)
  kg: number;
  stackable: boolean;     // accepts items on top
  maxStack: number;       // max items in one column, including itself
  floorOnly: boolean;     // must stand on the floor
  look: 'pallet' | 'container' | 'box' | 'bag';
}

export interface Placement {
  i: number;               // index in the unit order
  type: string;
  x: number; z: number; y: number;  // centre x/z, bottom y
  l: number; w: number; h: number;
  section: number;         // 0-based
  layer: number;
}

export interface SectionStat { index: number; x0: number; x1: number; count: number; kg: number; pct: number; clearanceCm: number }
export interface AxleLoad { id: AxleGroup['id']; label: string; x: number; kg: number; maxKg: number; over: boolean; perAxleKg: number }

export interface PlanStrategy {
  order: 'sequence' | 'heavyFirst' | 'heavyLast' | 'heavyMiddle' | 'interleave';
  frontGap: number;        // metres left empty at the front wall
  stackFirst: boolean;     // stack onto existing columns before opening new floor space
  fragileOnTop: boolean;
  sections: number;
}

export interface LoadResult {
  placements: Placement[];
  unplaced: Record<string, number>;
  sections: SectionStat[];
  axles: AxleLoad[];
  payloadKg: number;
  volumePct: number;
  weightPct: number;
  totalPct: number;
  comX: number;
  warnings: string[];
  ok: boolean;
}
