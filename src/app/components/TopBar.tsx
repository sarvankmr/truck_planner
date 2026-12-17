import { useMemo, useRef, useState } from 'react';
import { useApp, type Page } from '../store';
import { FLEET } from '../config/fleet';
import { useAllLoads } from '../hooks';
import { Icon, Mark } from './icons';

const TABS: { id: Page; label: string; icon: string }[] = [
  { id: 'overview', label: 'Overview', icon: 'home' },
  { id: 'load', label: 'Vehicle Load', icon: 'truck' },
  { id: 'orders', label: 'Orders', icon: 'orders' },
  { id: 'documents', label: 'Documents', icon: 'docs' },
  { id: 'schedule', label: 'Schedule', icon: 'calendar' }
];

export function TopBar() {
  const { page, style, set } = useApp();
  const loads = useAllLoads();
  const [q, setQ] = useState(''), [open, setOpen] = useState(false), [bell, setBell] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const hits = useMemo(() => q.trim() ? FLEET.filter(v => (v.name + ' ' + v.plate + ' ' + v.customer.name).toLowerCase().includes(q.toLowerCase())).slice(0, 6) : [], [q]);
  const alerts = FLEET.filter(v => loads[v.id].warnings.length);
  const go = (id: string) => { set({ vehicleId: id, page: 'load', focus: null, proposal: null }); setQ(''); setOpen(false); };

  return <header className="topbar">
    <div className="brand"><Mark /> <span>Loadframe</span></div>
    <nav className="tabs scroll" aria-label="Sections">
      {TABS.map(t => <button key={t.id} className={'tab' + (page === t.id ? ' on' : '')} aria-current={page === t.id ? 'page' : undefined} onClick={() => set({ page: t.id })}>
        <Icon name={t.icon} size={16} /> <span>{t.label}</span></button>)}
    </nav>
    <div className="tools">
      <div className="search">
        <Icon name="search" size={16} />
        <input ref={inputRef} id="quick-search" value={q} placeholder="Quick search" aria-label="Search vehicles, plates or customers"
          onChange={e => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={e => { if (e.key === 'Enter' && hits[0]) go(hits[0].id); if (e.key === 'Escape') { setQ(''); inputRef.current?.blur(); } }} />
        {open && hits.length > 0 && <div className="pop">
          {hits.map(v => <button key={v.id} onMouseDown={() => go(v.id)}><b>{v.name}</b><span>{v.plate} · {v.customer.name}</span></button>)}
        </div>}
      </div>
      <div className="seg small" role="group" aria-label="Drawing style">
        <button aria-pressed={style === 'line'} onClick={() => set({ style: 'line' })} title="Pure line"><Icon name="sun" size={16} /><span>Pure line</span></button>
        <button aria-pressed={style === 'blueprint'} onClick={() => set({ style: 'blueprint' })} title="Blueprint dark"><Icon name="moon" size={16} /><span>Blueprint</span></button>
      </div>
      <div className="bellwrap">
        <button className="iconbtn" aria-label={`${alerts.length} alerts`} onClick={() => setBell(b => !b)} onBlur={() => setTimeout(() => setBell(false), 150)}>
          <Icon name="bell" />{alerts.length > 0 && <i className="dot">{alerts.length}</i>}
        </button>
        {bell && <div className="pop right">
          {alerts.length ? alerts.map(v => <button key={v.id} onMouseDown={() => go(v.id)}><b><Icon name="warn" size={14} /> {v.name}</b><span>{loads[v.id].warnings[0]}</span></button>)
            : <p className="muted">No alerts. Every vehicle is within limits.</p>}
        </div>}
      </div>
      <div className="avatar" title="Planner">PL</div>
    </div>
  </header>;
}
