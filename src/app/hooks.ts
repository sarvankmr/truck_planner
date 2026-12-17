import { useEffect, useMemo, useState } from 'react';
import { computeLoad, buildUnits } from '../kit/engine/loadEngine';
import { renderThumbs } from '../kit/scene/thumbs';
import type { DrawStyle, LoadResult } from '../kit/types';
import { CARGO, FLEET, cargoById, fleetById } from './config/fleet';
import { useApp, type VehicleLoad } from './store';

export const loadFor = (vehicleId: string, L: VehicleLoad): LoadResult =>
  computeLoad(fleetById[vehicleId], buildUnits(L.counts, L.sequence, L.strategy, cargoById), L.strategy, cargoById);

/** The load shown on screen: the plan preview when one is open, otherwise the committed load. */
export function useCurrentLoad() {
  const vehicleId = useApp(s => s.vehicleId), L = useApp(s => s.loads[s.vehicleId]), proposal = useApp(s => s.proposal);
  return useMemo(() => proposal ? proposal.after : loadFor(vehicleId, L), [vehicleId, L, proposal]);
}

export function useAllLoads() {
  const loads = useApp(s => s.loads);
  return useMemo(() => Object.fromEntries(FLEET.map(v => [v.id, loadFor(v.id, loads[v.id])])) as Record<string, LoadResult>, [loads]);
}

const thumbCache: Partial<Record<DrawStyle, ReturnType<typeof renderThumbs>>> = {};
export function useThumbs(style: DrawStyle) {
  const [t, setT] = useState(() => thumbCache[style] ?? null);
  useEffect(() => {
    if (thumbCache[style]) { setT(thumbCache[style]!); return; }
    const id = setTimeout(() => { thumbCache[style] = renderThumbs(FLEET, CARGO, style); setT(thumbCache[style]!); }, 30);
    return () => clearTimeout(id);
  }, [style]);
  return t;
}

/** A clock that ticks every `ms` — drives the simulated telemetry. */
export function useTicker(ms = 1500) {
  const [t, setT] = useState(() => performance.now() / 1000);
  useEffect(() => { const id = setInterval(() => setT(performance.now() / 1000), ms); return () => clearInterval(id); }, [ms]);
  return t;
}

export const kgText = (kg: number) => kg.toLocaleString('en-US') + ' kg';
export const tText = (kg: number) => (kg / 1000).toFixed(1) + ' t';
