import { useEffect, useRef, useState } from 'react';
import { HairlineScene } from '../../kit/scene/HairlineScene';
import { plan } from '../../kit/engine/planner';
import type { ViewId } from '../../kit/types';
import { cargoById, fleetById } from '../config/fleet';
import { useApp } from '../store';
import { useCurrentLoad } from '../hooks';
import { Icon } from './icons';

export function Stage() {
  const host = useRef<HTMLDivElement>(null), sceneRef = useRef<HairlineScene | null>(null);
  const { vehicleId, style, view, focus, subsystem, intro, proposal, set } = useApp();
  const result = useCurrentLoad();
  const first = useRef(true);

  useEffect(() => {
    const s = new HairlineScene(host.current!, cargoById, k => { const f = useApp.getState().focus; useApp.getState().set({ focus: f === k ? null : k }); });
    sceneRef.current = s;
    return () => s.dispose();
  }, []);
  useEffect(() => { sceneRef.current?.setVehicle(fleetById[vehicleId], first.current); first.current = false; }, [vehicleId]);
  useEffect(() => { if (intro) sceneRef.current?.playIntro(); }, [intro]);
  useEffect(() => { sceneRef.current?.setLoad(result); }, [result]);
  useEffect(() => { sceneRef.current?.setStyle(style); }, [style]);
  useEffect(() => { sceneRef.current?.setView(view); }, [view]);
  useEffect(() => { sceneRef.current?.setFocus(focus); }, [focus, result]);
  useEffect(() => { sceneRef.current?.setHighlight(subsystem); }, [subsystem, vehicleId]);
  useEffect(() => {
    const el = host.current!; const pad = () => sceneRef.current?.setPadding(8, el.clientWidth < 560 ? 132 : 92);
    pad(); const ro = new ResizeObserver(pad); ro.observe(el); return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && useApp.getState().focus !== null) set({ focus: null }); };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [set]);

  return <div className="stage">
    <div className="canvas" ref={host} aria-label="Hairline drawing of the vehicle and its cargo" role="img" />
    {proposal && <div className="preview-badge"><Icon name="sparkle" size={14} /> Plan preview</div>}
    <div className="stage-tl">
      <div className="seg small" role="group" aria-label="Camera view">
        {(['iso', 'side', 'top'] as ViewId[]).map(v => <button key={v} aria-pressed={view === v} onClick={() => set({ view: v })}>{({ iso: '3/4', side: 'Side', top: 'Top' })[v]}</button>)}
      </div>
      {focus !== null && <button className="ghost small" onClick={() => set({ focus: null })}>Show whole vehicle</button>}
    </div>
    <div className="stage-br">
      <button className="iconbtn" aria-label="Zoom in" onClick={() => sceneRef.current?.zoomBy(1.2)}><Icon name="zoomIn" /></button>
      <button className="iconbtn" aria-label="Fit vehicle" onClick={() => { sceneRef.current?.resetZoom(); set({ focus: null }); }}><Icon name="fit" /></button>
      <button className="iconbtn" aria-label="Zoom out" onClick={() => sceneRef.current?.zoomBy(1 / 1.2)}><Icon name="zoomOut" /></button>
      <button className="iconbtn" aria-label="Replay drawing intro" onClick={() => set({ intro: Date.now() })}><Icon name="play" /></button>
    </div>
    <PromptBar />
  </div>;
}

const CHIPS = [
  { label: 'Load planner', text: 'Plan the load across 3 sections' },
  { label: 'Balance load', text: 'Balance the load so every axle is within limits' },
  { label: 'Fragile on top', text: 'Put fragile boxes on top and keep axles in limits' }
];

function PromptBar() {
  const { vehicleId, loads, proposal, set, applyProposal } = useApp();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const run = (q: string) => {
    if (!q.trim()) return;
    setBusy(true);
    setTimeout(() => {
      const L = loads[vehicleId];
      set({ proposal: plan(q, fleetById[vehicleId], L.counts, L.sequence, L.strategy, cargoById), focus: null });
      setBusy(false);
    }, 380);
  };
  return <div className="prompt">
    {proposal && <div className="proposal" role="dialog" aria-label="Plan preview">
      <div className="ph"><Icon name={proposal.feasible ? 'check' : 'warn'} size={16} /><b>{proposal.title}</b>
        <button className="iconbtn tiny" aria-label="Discard plan" onClick={() => set({ proposal: null })}><Icon name="close" size={14} /></button></div>
      <div className="understood">{proposal.understood.map(u => <span key={u}>{u}</span>)}</div>
      <ul>{proposal.summary.map(s => <li key={s}>{s}</li>)}</ul>
      <div className="row"><button className="primary" onClick={applyProposal}>Apply plan</button><button className="ghost" onClick={() => set({ proposal: null })}>Discard</button>
        <span className="muted small">Planning estimate · rule-based planner</span></div>
    </div>}
    <div className="chips scroll">{CHIPS.map(c => <button key={c.label} onClick={() => { setText(c.text); run(c.text); }}>{c.label} <Icon name="plus" size={12} /></button>)}</div>
    <form className="bar" onSubmit={e => { e.preventDefault(); run(text); }}>
      <span className="pmark"><Icon name="sparkle" size={16} /></span>
      <input id="planner-input" value={text} onChange={e => setText(e.target.value)} placeholder="Plan the load across 3 sections" aria-label="Ask the planner" />
      <button type="submit" className="send" aria-label="Send to planner" disabled={busy}>{busy ? <span className="spin" /> : <Icon name="send" size={16} />}</button>
    </form>
  </div>;
}
