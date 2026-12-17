import { create } from 'zustand';
import type { DrawStyle, PlanStrategy, SubsystemId, ViewId } from '../kit/types';
import type { Proposal } from '../kit/engine/planner';
import { DEFAULT_STRATEGY } from '../kit/engine/loadEngine';
import { FLEET, DEFAULT_SEQUENCE } from './config/fleet';

export type Page = 'overview' | 'load' | 'orders' | 'documents' | 'schedule';
export interface VehicleLoad { counts: Record<string, number>; sequence: string[]; strategy: PlanStrategy }

export interface AppState {
  page: Page;
  vehicleId: string;
  style: DrawStyle;
  view: ViewId;
  focus: number | null;
  subsystem: SubsystemId;
  loads: Record<string, VehicleLoad>;
  proposal: Proposal | null;
  intro: number;           // bump to replay the intro
  toast: string | null;
  set: (p: Partial<AppState>) => void;
  setCount: (id: string, delta: number) => void;
  reorder: (from: number, to: number) => void;
  applyProposal: () => void;
  resetLoad: () => void;
  notify: (msg: string) => void;
}

export const initialLoads = (): Record<string, VehicleLoad> => Object.fromEntries(FLEET.map(v => [v.id, {
  counts: { ...v.defaultLoad }, sequence: [...DEFAULT_SEQUENCE], strategy: DEFAULT_STRATEGY(v)
}]));

export const useApp = create<AppState>((set, get) => ({
  page: 'load',
  vehicleId: 'orion-z5',
  style: 'line',
  view: 'iso',
  focus: null,
  subsystem: 'axleLoad',
  loads: initialLoads(),
  proposal: null,
  intro: 0,
  toast: null,
  set: p => set(p),
  setCount: (id, delta) => set(s => {
    const L = s.loads[s.vehicleId];
    const counts = { ...L.counts, [id]: Math.max(0, Math.min(60, (L.counts[id] || 0) + delta)) };
    return { loads: { ...s.loads, [s.vehicleId]: { ...L, counts } }, proposal: null };
  }),
  reorder: (from, to) => set(s => {
    const L = s.loads[s.vehicleId], seq = [...L.sequence], [m] = seq.splice(from, 1);
    seq.splice(to, 0, m);
    // a manual reorder means "use my sequence" again
    return { loads: { ...s.loads, [s.vehicleId]: { ...L, sequence: seq, strategy: { ...L.strategy, order: 'sequence' } } }, proposal: null };
  }),
  applyProposal: () => {
    const p = get().proposal; if (!p) return;
    set(s => ({ loads: { ...s.loads, [s.vehicleId]: { ...s.loads[s.vehicleId], counts: p.counts, strategy: p.strategy } }, proposal: null, focus: null }));
    get().notify('Plan applied');
  },
  resetLoad: () => set(s => {
    const v = FLEET.find(f => f.id === s.vehicleId)!;
    return { loads: { ...s.loads, [s.vehicleId]: { counts: { ...v.defaultLoad }, sequence: [...DEFAULT_SEQUENCE], strategy: DEFAULT_STRATEGY(v) } }, proposal: null, focus: null };
  }),
  notify: msg => { set({ toast: msg }); setTimeout(() => get().toast === msg && set({ toast: null }), 2600); }
}));
