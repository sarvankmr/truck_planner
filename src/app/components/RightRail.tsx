import { useRef, useState } from 'react';
import { HairlineMap } from '../../kit/ui/HairlineMap';
import type { LoadResult, VehicleConfig } from '../../kit/types';
import { cargoById } from '../config/fleet';
import { useApp } from '../store';
import { kgText, useThumbs } from '../hooks';
import { Icon } from './icons';

const hm = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;

export function TrackingCard({ v }: { v: VehicleConfig }) {
  const now = new Date(), nowH = now.getHours() + now.getMinutes() / 60;
  const [hour, setHour] = useState(Math.min(23, Math.max(6, nowH)));
  const [zoom, setZoom] = useState(1);
  const date = now.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '.');
  const online = v.status !== 'offline';
  return <section className="card track" aria-label="Live tracking">
    <div className="track-head">
      <div><b>{v.name}</b><span>{date}, {hm(hour)}</span></div>
      <span className="plate"><i>R</i>{v.plate}</span>
    </div>
    <div className="track-status">
      <span className={'livepill' + (online ? '' : ' off')}>{online ? (v.status === 'idle' ? 'Idle' : 'Online') : 'Offline'}</span>
      <span><Icon name="gps" size={13} /> GPS</span><span><Icon name="signal" size={13} /> LTE</span>
    </div>
    <div className="mapwrap">
      <HairlineMap seed={v.route.seed} hour={hour} zoom={zoom} from={v.route.from} to={v.route.to} />
      <div className="mapbtns">
        <button className="iconbtn dark" aria-label="Zoom map in" onClick={() => setZoom(z => Math.min(3, z * 1.5))}><Icon name="plus" size={15} /></button>
        <button className="iconbtn dark" aria-label="Centre on vehicle" onClick={() => setZoom(z => (z > 1 ? z : 1.8))}><Icon name="locate" size={15} /></button>
        <button className="iconbtn dark" aria-label="Zoom map out" onClick={() => setZoom(z => Math.max(1, z / 1.5))}><Icon name="minus" size={15} /></button>
      </div>
    </div>
    <div className="scrub">
      <span>06 AM</span>
      <input type="range" id="track-time" min={6} max={23} step={0.25} value={hour} onChange={e => setHour(Number(e.target.value))} aria-label="Time of day on the route" />
      <span>11 PM</span>
    </div>
    <p className="track-note">{v.route.from} → {v.route.to} · sample route</p>
  </section>;
}

export function ContactCard({ v }: { v: VehicleConfig }) {
  const [show, setShow] = useState(false);
  const { notify } = useApp();
  const copy = async () => { try { await navigator.clipboard.writeText(v.customer.phone); notify('Number copied'); } catch { notify('Copy is blocked here: ' + v.customer.phone); } };
  return <section className="card contact">
    <div className="cav">{v.customer.initials}</div>
    <div className="cmeta"><b>{v.customer.name}</b><span>{v.customer.role}</span>{show && <span className="phone">{v.customer.phone} <button className="link" onClick={copy}>Copy</button></span>}</div>
    <button className="iconbtn" aria-label="Show phone number" aria-expanded={show} onClick={() => setShow(s => !s)}><Icon name="phone" size={16} /></button>
    <button className="iconbtn" aria-label="Copy a delivery update" onClick={async () => {
      const msg = `Hi ${v.customer.name.split(' ')[0]}, your delivery on ${v.name} (${v.plate}) is on its way from ${v.route.from} to ${v.route.to}.`;
      try { await navigator.clipboard.writeText(msg); notify('Delivery update copied'); } catch { notify('Copy is blocked in this view'); }
    }}><Icon name="message" size={16} /></button>
  </section>;
}

export function AddedLoads({ v, r }: { v: VehicleConfig; r: LoadResult }) {
  const { loads, style, setCount, reorder, resetLoad } = useApp();
  const L = loads[v.id], thumbs = useThumbs(style);
  const [open, setOpen] = useState(true);
  const [drag, setDrag] = useState<{ from: number; over: number } | null>(null);
  const rows = useRef<(HTMLLIElement | null)[]>([]);

  const onDown = (i: number) => (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    setDrag({ from: i, over: i });
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag) return;
    const over = rows.current.findIndex(el => { if (!el) return false; const b = el.getBoundingClientRect(); return e.clientY >= b.top && e.clientY <= b.bottom; });
    if (over >= 0 && over !== drag.over) setDrag({ ...drag, over });
  };
  const onUp = () => { if (drag && drag.from !== drag.over) reorder(drag.from, drag.over); setDrag(null); };

  const order = [...L.sequence];
  if (drag && drag.from !== drag.over) { const [m] = order.splice(drag.from, 1); order.splice(drag.over, 0, m); }

  return <section className="card loads" aria-label="Added loads">
    <div className="loads-head">
      <button className="link strong" aria-expanded={open} onClick={() => setOpen(o => !o)}>Added Loads <span className={'chev' + (open ? ' up' : '')}><Icon name="chevron" size={16} /></span></button>
      <button className="link" onClick={resetLoad}>Reset</button>
    </div>
    {open && <>
      <p className="muted small">Drag to set the loading order: the top row goes in first, against the front wall.</p>
      <ol className="loadlist" onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => setDrag(null)}>
        {order.map((id, i) => {
          const t = cargoById[id], n = L.counts[id] || 0, lost = r.unplaced[id] || 0;
          return <li key={id} ref={el => { rows.current[i] = el; }} className={drag && drag.over === i ? 'dragging' : ''}>
            <button className="grip" aria-label={`Move ${t.name}. Use arrow keys to reorder`} onPointerDown={onDown(L.sequence.indexOf(id))}
              onKeyDown={e => { const at = L.sequence.indexOf(id); if (e.key === 'ArrowUp' && at > 0) { e.preventDefault(); reorder(at, at - 1); } if (e.key === 'ArrowDown' && at < L.sequence.length - 1) { e.preventDefault(); reorder(at, at + 1); } }}>
              <Icon name="grip" size={16} stroke={2.4} /></button>
            <div className="lthumb">{thumbs?.items[id] ? <img src={thumbs.items[id]} alt="" /> : null}<i className={'badge' + (n ? '' : ' zero')}>{n}</i></div>
            <div className="lmeta"><b>{t.name}</b><span>{Math.round(t.l * 100)} × {Math.round(t.w * 100)} × {Math.round(t.h * 100)} cm</span>
              <span>{t.kg} kg each · {kgText(t.kg * n)}</span>{lost > 0 && <span className="lost"><Icon name="warn" size={12} /> {lost} do not fit</span>}</div>
            <div className="stepper">
              <button className="iconbtn tiny" aria-label={`Add one ${t.name}`} onClick={() => setCount(id, 1)}><Icon name="plus" size={14} /></button>
              <button className="iconbtn tiny" aria-label={`Remove one ${t.name}`} disabled={!n} onClick={() => setCount(id, -1)}><Icon name="minus" size={14} /></button>
            </div>
          </li>;
        })}
      </ol>
      <div className="loads-foot"><span>{kgText(r.payloadKg)}</span><span className="muted">of {kgText(v.maxPayloadKg)} payload</span></div>
    </>}
  </section>;
}
