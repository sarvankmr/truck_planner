import { useState } from 'react';
import { plan } from '../../kit/engine/planner';
import { channelsFor, SUBSYSTEMS, type Channel } from '../../kit/telemetry/simulator';
import { axlePositions, cabBack } from '../../kit/scene/buildVehicle';
import { IsoIcon } from '../../kit/ui/IsoIcon';
import type { LoadResult, VehicleConfig } from '../../kit/types';
import { cargoById, fleetById } from '../config/fleet';
import { useApp } from '../store';
import { kgText, useTicker } from '../hooks';
import { Icon } from './icons';

export function VehicleHeader({ v, r }: { v: VehicleConfig; r: LoadResult }) {
  const { set, loads, proposal } = useApp();
  const C = v.cargo;
  const balance = () => { const L = loads[v.id]; set({ proposal: plan('Balance the load so every axle is within limits', v, L.counts, L.sequence, L.strategy, cargoById) }); };
  return <div className="vhead">
    <div className="vtitle">
      <h1>{v.name}</h1>
      <p className="muted">{Math.round((C.x1 - C.x0) * 100)} × {Math.round(C.hw * 200)} × {Math.round(C.h * 100)} cm · {v.plate}</p>
      <p className="specs"><span><Icon name="truck" size={14} /> Engine <b>{v.engine}</b></span><span>Turbine type <b>{v.turbine}</b></span><span>Torque <b>{v.torque}</b></span></p>
    </div>
    <div className="gauge" aria-label={`Total load ${r.totalPct} percent`}>
      <div className="gtrack"><i style={{ width: Math.min(100, r.totalPct) + '%' }} className={r.totalPct > 100 ? 'over' : ''} /><b style={{ left: Math.min(100, r.totalPct) + '%' }} /></div>
      <div className="gnums"><span>0%</span><span>{r.totalPct}%</span><span>100%</span></div>
      <div className="gbig"><span className="big">{r.totalPct}<sup>%</sup></span><span className="muted">Total<br />{r.weightPct >= r.volumePct ? 'by weight' : 'by volume'}</span></div>
    </div>
    {r.warnings.length > 0 && !proposal && <button className="warnbar" onClick={balance}>
      <Icon name="warn" size={15} /> {r.warnings.join(' · ')} <span>Balance load</span></button>}
  </div>;
}

/** Top-down schematic drawn from the vehicle config: axle spacing, sections and tyre pressures. */
export function Schematic({ v, r }: { v: VehicleConfig; r: LoadResult }) {
  const t = useTicker(2000);
  const C = v.cargo, X0 = cabBack(v), front = X0 + 2.6, rear = C.x0 - 0.1, L = front - rear;
  const W = 300, H = 92, sx = (x: number) => 10 + (front - x) / L * (W - 20), sy = (z: number) => 40 + z * 13;
  const tyres = channelsFor('wheelArches', v, r, t).filter(c => c.icon === 'tyre');
  const pressureFor = (id: string) => tyres.find(c => c.key === (id === 'steer' ? 'ps' : id === 'drive' ? 'pd' : 'pt'));
  const groups = [...v.axles].sort((a, b) => b.x - a.x);
  return <div className="card schematic">
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Top-down axle schematic">
      <rect x={sx(front)} y={sy(-1.225)} width={sx(X0) - sx(front)} height={1.225 * 2 * 13} rx="4" className="s-cab" />
      <path d={`M${sx(front) + 6} ${sy(-0.9)}h${(sx(X0) - sx(front)) * 0.32}v${1.8 * 13}h-${(sx(X0) - sx(front)) * 0.32}`} className="s-thin" />
      <rect x={sx(C.x1)} y={sy(-C.hw)} width={sx(C.x0) - sx(C.x1)} height={C.hw * 2 * 13} className="s-body" />
      {r.sections.map(s => {
        const inSec = r.placements.filter(p => p.section === s.index);
        const back = inSec.length ? Math.max(s.x0, Math.min(...inSec.map(p => p.x - p.l / 2))) : s.x1;
        return <g key={s.index}>
          {inSec.length > 0 && <rect x={sx(s.x1)} y={sy(-C.hw) + 3} width={sx(back) - sx(s.x1)} height={C.hw * 2 * 13 - 6} className="s-fill" />}
          {s.index > 0 && <line x1={sx(s.x1)} x2={sx(s.x1)} y1={sy(-C.hw)} y2={sy(C.hw)} className="s-div" />}
        </g>;
      })}
      {groups.map(g => axlePositions(g).map(x => <g key={g.id + x}>
        <line x1={sx(x)} x2={sx(x)} y1={sy(-1.2)} y2={sy(1.2)} className="s-thin" />
        {[-1, 1].map(s => <rect key={s} x={sx(x) - 5} y={sy(s * 1.06) - 3} width="10" height="6" rx="1.5" className={'s-tyre' + (r.axles.find(a => a.id === g.id)?.over ? ' over' : '')} />)}
      </g>))}
      {groups.map(g => { const p = pressureFor(g.id); const bad = p && (p.value < p.okMin || p.value > p.okMax);
        return <text key={g.id} x={sx(g.x)} y={H - 4} textAnchor="middle" className={'s-label' + (bad ? ' warn' : '')}>{p ? p.value.toFixed(1) + ' bar' : ''}</text>; })}
      {groups.slice(0, -1).map((g, i) => { const n = groups[i + 1], mid = (g.x + n.x) / 2;
        return <g key={'d' + g.id}><line x1={sx(g.x)} x2={sx(n.x)} y1="10" y2="10" className="s-thin" /><text x={sx(mid)} y="7" textAnchor="middle" className="s-label">{(g.x - n.x).toFixed(1)} m</text></g>; })}
    </svg>
  </div>;
}

export function SectionCards({ r }: { r: LoadResult }) {
  const { focus, set } = useApp();
  const hot = focus ?? r.sections.reduce((b, s) => s.pct > r.sections[b].pct ? s.index : b, 0);
  return <div className="seccards">
    {r.sections.map(s => <button key={s.index} className={'card sec' + (hot === s.index ? ' hot' : '')} aria-pressed={focus === s.index}
      onClick={() => set({ focus: focus === s.index ? null : s.index })}>
      <div className="sec-top"><span className="small">Section {s.index + 1}</span><SecGlyph pct={s.pct} /></div>
      <div className="sec-row"><span className="big">{s.pct}<sup>%</sup></span>
        <span className="sec-meta"><b>{kgText(s.kg)}</b><span>{s.count} items</span><span>{s.clearanceCm} cm clear →</span></span></div>
      <span className="small">Loaded space</span>
    </button>)}
  </div>;
}

/** Mini isometric bay with its fill level. */
function SecGlyph({ pct }: { pct: number }) {
  const P = (x: number, y: number, z: number) => `${30 + (x - z) * 0.866},${22 + (x + z) * 0.5 - y}`;
  const f = Math.min(1, pct / 100) * 14;
  return <svg width="64" height="40" viewBox="0 0 60 40" fill="none" aria-hidden="true" className="glyph">
    <path d={`M${P(-14, 0, -6)}L${P(14, 0, -6)}L${P(14, 0, 6)}L${P(-14, 0, 6)}Z`} className="g-floor" />
    {f > 0 && <path d={`M${P(-14, f, 6)}L${P(14, f, 6)}L${P(14, f, -6)}L${P(14, 0, -6)}L${P(14, 0, 6)}L${P(-14, 0, 6)}Z`} className="g-fill" />}
    <path d={`M${P(-14, 0, 6)}L${P(-14, 14, 6)}L${P(14, 14, 6)}L${P(14, 0, 6)}M${P(14, 14, 6)}L${P(14, 14, -6)}L${P(14, 0, -6)}M${P(-14, 14, 6)}L${P(-14, 14, -6)}L${P(14, 14, -6)}`} className="g-line" />
  </svg>;
}

export function SubsystemStrip({ v, r }: { v: VehicleConfig; r: LoadResult }) {
  const { subsystem, set } = useApp();
  const [spin, setSpin] = useState(0);
  const t = useTicker(1500) + spin;
  const active = v.subsystems.includes(subsystem) ? subsystem : 'axleLoad';
  const ch = channelsFor(active, v, r, t);
  return <div className="subsys">
    <div className="subtabs">
      <div className="pills scroll" role="tablist" aria-label="Subsystems">
        {SUBSYSTEMS.map(s => { const on = v.subsystems.includes(s.id);
          return <button key={s.id} role="tab" aria-selected={active === s.id} disabled={!on} title={on ? '' : `Not fitted on ${v.name}`}
            className={'pill' + (active === s.id ? ' on' : '')} onClick={() => set({ subsystem: s.id })}>{s.label}</button>; })}
      </div>
      <button className="iconbtn" aria-label="Refresh readings" onClick={() => setSpin(x => x + 7)}><Icon name="refresh" size={16} /></button>
    </div>
    <div className="strip">{ch.map(c => <Gauge key={c.key} c={c} />)}</div>
    <p className="muted tiny-note">Simulated telemetry · {active === 'axleLoad' || active === 'doubleTrailer' ? 'loads from the planning engine' : 'live feed contract ready for MQTT'}</p>
  </div>;
}

function Gauge({ c }: { c: Channel }) {
  const pct = (x: number) => Math.max(0, Math.min(100, (x - c.min) / (c.max - c.min) * 100));
  const bad = c.value < c.okMin || c.value > c.okMax;
  return <div className={'chan' + (bad ? ' bad' : '')}>
    <span className="small">{c.label}</span>
    <span className="cval">{c.text ?? (c.digits ? c.value.toFixed(c.digits) : c.value)}<small>{c.text ? '' : ' ' + c.unit}</small></span>
    {!c.text && <div className="range"><i className="ok" style={{ left: pct(c.okMin) + '%', width: pct(c.okMax) - pct(c.okMin) + '%' }} /><b style={{ left: pct(c.value) + '%' }} /></div>}
    {!c.text && <div className="rlabels"><span>{c.min}</span><span>{c.max}</span></div>}
    <IsoIcon id={c.icon} alert={bad} />
  </div>;
}
