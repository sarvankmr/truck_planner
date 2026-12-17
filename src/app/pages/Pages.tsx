import { FLEET, cargoById, fleetById } from '../config/fleet';
import { useApp } from '../store';
import { kgText, tText, useAllLoads, useCurrentLoad, useThumbs } from '../hooks';
import { VehicleList } from '../components/VehicleList';
import { Stage } from '../components/Stage';
import { Schematic, SectionCards, SubsystemStrip, VehicleHeader } from '../components/Panels';
import { AddedLoads, ContactCard, TrackingCard } from '../components/RightRail';
import { Icon } from '../components/icons';
import type { LoadResult, VehicleConfig } from '../../kit/types';

export function LoadPage() {
  const vehicleId = useApp(s => s.vehicleId), v = fleetById[vehicleId], r = useCurrentLoad();
  return <div className="loadpage">
    <VehicleList />
    <main className="center" aria-label={`${v.name} load`}>
      <section className="card stagecard">
        <VehicleHeader v={v} r={r} />
        <Stage />
      </section>
      <div className="row2"><Schematic v={v} r={r} /><SectionCards r={r} /></div>
      <section className="card"><SubsystemStrip v={v} r={r} /></section>
    </main>
    <aside className="rail" aria-label="Vehicle details">
      <TrackingCard v={v} />
      <ContactCard v={v} />
      <AddedLoads v={v} r={r} />
    </aside>
  </div>;
}

const statusText = (v: VehicleConfig, r: LoadResult) => v.status === 'offline' ? 'Offline' : r.warnings.length ? 'Needs balancing' : v.status === 'idle' ? 'Loading' : 'In transit';

export function OverviewPage() {
  const { style, set } = useApp();
  const loads = useAllLoads(), thumbs = useThumbs(style);
  const online = FLEET.filter(v => v.status !== 'offline').length;
  const avg = Math.round(FLEET.reduce((a, v) => a + loads[v.id].totalPct, 0) / FLEET.length);
  const alerts = FLEET.filter(v => loads[v.id].warnings.length);
  const payload = FLEET.reduce((a, v) => a + loads[v.id].payloadKg, 0);
  const open = (id: string) => set({ vehicleId: id, page: 'load', focus: null, proposal: null });
  return <div className="page">
    <div className="pagehead"><h1>Fleet overview</h1><p className="muted">Sample fleet of eight vehicles · planning estimates</p></div>
    <div className="kpis">
      <div className="card kpi"><span className="small">Vehicles online</span><b className="big">{online}<sup>/{FLEET.length}</sup></b></div>
      <div className="card kpi"><span className="small">Average load</span><b className="big">{avg}<sup>%</sup></b><div className="mini"><i style={{ width: avg + '%' }} /></div></div>
      <div className={'card kpi' + (alerts.length ? ' alert' : '')}><span className="small">Need balancing</span><b className="big">{alerts.length}</b><span className="small">{alerts.map(v => v.name).join(', ') || 'All within limits'}</span></div>
      <div className="card kpi"><span className="small">Payload planned</span><b className="big">{(payload / 1000).toFixed(1)}<sup> t</sup></b></div>
    </div>
    <div className="fleetgrid">
      {FLEET.map(v => { const r = loads[v.id];
        return <button key={v.id} className="card fcard" onClick={() => open(v.id)}>
          <div className="fthumb">{thumbs?.vehicles[v.id] && <img src={thumbs.vehicles[v.id]} alt="" />}</div>
          <div className="frow"><b>{v.name}</b><span className={'tag ' + (r.warnings.length ? 'warn' : v.status)}>{statusText(v, r)}</span></div>
          <span className="muted small">{v.plate} · {v.route.from} → {v.route.to}</span>
          <div className="fbar"><i style={{ width: Math.min(100, r.totalPct) + '%' }} /></div>
          <div className="frow small"><span>{r.totalPct}% loaded</span><span>{tText(r.payloadKg)}</span></div>
          <div className="axrow">{r.axles.map(a => <span key={a.id} className={a.over ? 'over' : ''}>{a.label} {tText(a.kg)}</span>)}</div>
        </button>; })}
    </div>
  </div>;
}

const summary = (r: LoadResult) => Object.entries(r.placements.reduce<Record<string, number>>((a, p) => (a[p.type] = (a[p.type] || 0) + 1, a), {})).map(([id, n]) => `${n} × ${cargoById[id].name}`).join(', ') || 'Empty';

export function OrdersPage() {
  const { set } = useApp(); const loads = useAllLoads();
  return <div className="page">
    <div className="pagehead"><h1>Orders</h1><p className="muted">One order per vehicle today · sample data</p></div>
    <div className="card scroll">
      <table className="stack">
        <thead><tr><th>Order</th><th>Customer</th><th>Vehicle</th><th>Items</th><th>Weight</th><th>Status</th></tr></thead>
        <tbody>{FLEET.map((v, i) => { const r = loads[v.id];
          return <tr key={v.id} onClick={() => set({ vehicleId: v.id, page: 'load' })} tabIndex={0} onKeyDown={e => e.key === 'Enter' && set({ vehicleId: v.id, page: 'load' })}>
            <td>ORD-{2412 + i * 7}</td><td>{v.customer.name}</td><td>{v.name}</td><td>{summary(r)}</td><td>{kgText(r.payloadKg)}</td>
            <td><span className={'tag ' + (r.warnings.length ? 'warn' : v.status)}>{statusText(v, r)}</span></td></tr>; })}</tbody>
      </table>
    </div>
  </div>;
}

export function DocumentsPage() {
  const { notify } = useApp(); const loads = useAllLoads();
  const planText = (v: VehicleConfig, r: LoadResult) => [
    `LOAD PLAN — ${v.name} (${v.plate})`, `${v.route.from} → ${v.route.to} · customer ${v.customer.name}`,
    `Payload ${kgText(r.payloadKg)} of ${kgText(v.maxPayloadKg)} · total ${r.totalPct}%`,
    ...r.sections.map(s => `Section ${s.index + 1}: ${s.count} items, ${kgText(s.kg)}, ${s.pct}% space, ${s.clearanceCm} cm clear`),
    ...r.axles.map(a => `${a.label} axle: ${tText(a.kg)} of ${tText(a.maxKg)}${a.over ? '  ← OVER' : ''}`),
    `Items: ${summary(r)}`, 'Planning estimate from Loadframe. Not a certified weight.'
  ].join('\n');
  const copy = async (v: VehicleConfig) => { try { await navigator.clipboard.writeText(planText(v, loads[v.id])); notify(`Load plan for ${v.name} copied`); } catch { notify('Copy is blocked in this view'); } };
  return <div className="page">
    <div className="pagehead"><h1>Documents</h1><p className="muted">Load plans are generated from the current plan of each vehicle</p></div>
    <div className="doclist">
      {FLEET.map(v => { const r = loads[v.id];
        return <div key={v.id} className="card doc">
          <Icon name="docs" size={22} />
          <div><b>Load plan · {v.name}</b><span className="muted small">{summary(r)}</span></div>
          <span className={'tag ' + (r.warnings.length ? 'warn' : 'online')}>{r.warnings.length ? 'Needs balancing' : 'Ready'}</span>
          <button className="ghost small" onClick={() => copy(v)}><Icon name="copy" size={14} /> Copy plan</button>
        </div>; })}
    </div>
  </div>;
}

export function SchedulePage() {
  const { set } = useApp();
  const now = new Date(), nowH = now.getHours() + now.getMinutes() / 60;
  const pct = (h: number) => (h - 6) / 17 * 100;
  return <div className="page">
    <div className="pagehead"><h1>Schedule</h1><p className="muted">Today, 06:00 to 23:00 · sample departures</p></div>
    <div className="card sched">
      <div className="hours">{Array.from({ length: 18 }, (_, i) => <span key={i} style={{ left: pct(6 + i) + '%' }}>{String(6 + i).padStart(2, '0')}</span>)}</div>
      {FLEET.map(v => { const off = (v.route.seed % 4) - 1, dep = 8 + off, stop = 11 + off, arr = 15 + off;
        return <button key={v.id} className="srow" onClick={() => set({ vehicleId: v.id, page: 'load' })}>
          <span className="sname">{v.name}</span>
          <span className="slane">
            <i className="load" style={{ left: pct(dep - 1.5) + '%', width: pct(dep) - pct(dep - 1.5) + '%' }} title="Loading" />
            <i className="drive" style={{ left: pct(dep) + '%', width: pct(stop) - pct(dep) + '%' }} title="Driving" />
            <i className="stop" style={{ left: pct(stop) + '%', width: pct(stop + 1) - pct(stop) + '%' }} title="Rest stop" />
            <i className="drive" style={{ left: pct(stop + 1) + '%', width: pct(arr) - pct(stop + 1) + '%' }} title="Driving" />
          </span>
        </button>; })}
      {nowH >= 6 && nowH <= 23 && <i className="nowline" style={{ left: `calc(120px + (100% - 136px) * ${pct(nowH) / 100})` }} />}
      <div className="legend"><span><i className="load" /> Loading</span><span><i className="drive" /> Driving</span><span><i className="stop" /> Rest stop</span></div>
    </div>
  </div>;
}
