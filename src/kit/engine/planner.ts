import type { CargoType, LoadResult, PlanStrategy, VehicleConfig } from '../types';
import { buildUnits, computeLoad } from './loadEngine';

// Rule-based planner behind the prompt bar. It reads a few intents from plain English,
// then searches orderings, front gaps and stacking modes, and keeps the plan the engine
// scores best. The engine validates every candidate, so a proposed plan is always physical.

export interface Proposal {
  title: string;
  understood: string[];
  summary: string[];
  strategy: PlanStrategy;
  counts: Record<string, number>;
  before: LoadResult;
  after: LoadResult;
  feasible: boolean;
}

const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, eight: 8, ten: 10 };
const ALIASES: [RegExp, string][] = [
  [/wide euro|euro|pallet/, 'euro'], [/iso|container/, 'iso'], [/fragile|box/, 'fragile'], [/fibc|bulk|bag/, 'fibc']
];

export function plan(text: string, v: VehicleConfig, counts: Record<string, number>, sequence: string[], current: PlanStrategy, types: Record<string, CargoType>): Proposal {
  const t = text.toLowerCase();
  const understood: string[] = [];
  const next = { ...counts };

  // quantity edits: "add 4 euro pallets", "remove 2 bags"
  for (const m of t.matchAll(/(add|plus|load|remove|drop|unload|minus)\s+(\d+|one|two|three|four|five|six|eight|ten)\s+([a-z ]+?)(?=,|\.| and |$)/g)) {
    const n = Number(m[2]) || WORDS[m[2]] || 0, id = ALIASES.find(([re]) => re.test(m[3]))?.[1];
    if (!id || !n) continue;
    const sign = /add|plus|load/.test(m[1]) ? 1 : -1;
    next[id] = Math.max(0, (next[id] || 0) + sign * n);
    understood.push(`${sign > 0 ? 'Add' : 'Remove'} ${n} × ${types[id].name}`);
  }
  // sections
  const sm = t.match(/(\d|two|three|four)\s*(?:sections?|zones?|parts?)/);
  let sections = current.sections;
  if (sm) { sections = Math.min(4, Math.max(1, Number(sm[1]) || WORDS[sm[1]])); understood.push(`Spread across ${sections} sections`); }
  // placement wishes
  const fragileOnTop = /fragile/.test(t) && /(top|last|upper|careful)/.test(t) ? true : current.fragileOnTop;
  if (fragileOnTop && !current.fragileOnTop) understood.push('Fragile boxes last, on top');
  let orders: PlanStrategy['order'][] = ['sequence', 'heavyFirst', 'heavyLast', 'heavyMiddle', 'interleave'];
  if (/heavy/.test(t) && /(front|forward|cab)/.test(t)) { orders = ['heavyFirst']; understood.push('Heavy items to the front'); }
  else if (/heavy/.test(t) && /(rear|back|door)/.test(t)) { orders = ['heavyLast']; understood.push('Heavy items to the rear'); }
  else if (/heavy/.test(t) && /(middle|centre|center)/.test(t)) { orders = ['heavyMiddle']; understood.push('Heavy items in the middle'); }
  const tight = /(no gap|tight|from the front|against the wall)/.test(t);
  if (tight) understood.push('No gap at the front wall');
  const balance = /balanc|axle|even|spread|plan|optim/.test(t) || !understood.length;
  if (balance) understood.push('Keep every axle within its limit');

  const before = computeLoad(v, buildUnits(counts, sequence, current, types), current, types);
  const gaps = tight ? [0] : [0, 0.3, 0.6, 0.9, 1.2, 1.5, 1.8, 2.2];
  let best: { s: PlanStrategy; r: LoadResult; score: number } | null = null;
  for (const order of orders) for (const frontGap of gaps) for (const stackFirst of [true, false]) {
    const s: PlanStrategy = { order, frontGap, stackFirst, fragileOnTop, sections };
    const r = computeLoad(v, buildUnits(next, sequence, s, types), s, types);
    const score = scoreOf(r, s, sections !== current.sections || /section|spread|even/.test(t));
    if (!best || score < best.score) best = { s, r, score };
  }
  const { s, r } = best!;

  const summary: string[] = [];
  if (sections !== current.sections || /section|spread|even/.test(t)) summary.push(`Sections: ${r.sections.map(x => x.pct + '%').join(' · ')}`);
  for (const a of r.axles) {
    const b = before.axles.find(x => x.id === a.id)!;
    if (Math.abs(a.kg - b.kg) >= 100 || a.over || b.over)
      summary.push(`${a.label} axle ${(b.kg / 1000).toFixed(1)} t → ${(a.kg / 1000).toFixed(1)} t (max ${(a.maxKg / 1000).toFixed(1)} t)`);
  }
  if (s.frontGap > 0) summary.push(`Leave ${s.frontGap.toFixed(1)} m free at the front wall to move weight rearward`);
  const orderText: Record<PlanStrategy['order'], string> = {
    sequence: 'Keep your loading sequence', heavyFirst: 'Load heavy items first, nearest the cab',
    heavyLast: 'Load heavy items last, nearest the doors', heavyMiddle: 'Put heavy items over the middle of the floor', interleave: 'Alternate heavy and light items along the floor'
  };
  summary.push(orderText[s.order] + (s.stackFirst ? ', stacking as you go' : ', floor first, then stack'));
  const lost = Object.entries(r.unplaced).filter(([, n]) => n);
  if (lost.length) summary.push('Still does not fit: ' + lost.map(([id, n]) => `${n} × ${types[id].name}`).join(', '));
  const feasible = r.ok;
  const title = feasible ? 'Plan ready: every axle within limits' : `Best plan found, but ${r.warnings[0]?.toLowerCase()}`;
  return { title, understood, summary, strategy: s, counts: next, before, after: r, feasible };
}

function scoreOf(r: LoadResult, s: PlanStrategy, evenSections: boolean) {
  let score = 0;
  for (const a of r.axles) { score += Math.max(0, a.kg - a.maxKg) * 20; score += (a.kg / a.maxKg) ** 4 * 300; }
  score += Object.values(r.unplaced).reduce((a, b) => a + b, 0) * 8000;
  if (evenSections && r.sections.length > 1) {
    const m = r.sections.reduce((a, x) => a + x.pct, 0) / r.sections.length;
    score += r.sections.reduce((a, x) => a + (x.pct - m) ** 2, 0) * 6;
  }
  score += s.frontGap * 40 + (s.order === 'sequence' ? 0 : 30);
  return score;
}
