import { FLEET } from '../config/fleet';
import { useApp } from '../store';
import { useAllLoads, useThumbs } from '../hooks';
import { Icon } from './icons';

export function VehicleList() {
  const { vehicleId, style, set } = useApp();
  const thumbs = useThumbs(style), loads = useAllLoads();
  const alerts = FLEET.filter(v => loads[v.id].warnings.length).length;
  return <aside className="vlist" aria-label="Vehicle list">
    <h2>Vehicle list {alerts > 0 && <i className="count" title={`${alerts} with alerts`}>{alerts}</i>}</h2>
    <div className="vcards scroll">
      {FLEET.map(v => {
        const r = loads[v.id], C = v.cargo, warn = r.warnings.length > 0;
        return <button key={v.id} className={'vcard' + (v.id === vehicleId ? ' on' : '')} aria-pressed={v.id === vehicleId}
          onClick={() => set({ vehicleId: v.id, focus: null, proposal: null })}>
          <div className="thumb">{thumbs?.vehicles[v.id] ? <img src={thumbs.vehicles[v.id]} alt="" /> : <span className="ph" />}</div>
          <div className="vmeta">
            <b>{v.name}{warn && <span className="warnchip" title={r.warnings.join(', ')}><Icon name="warn" size={12} /></span>}</b>
            <span>{Math.round((C.x1 - C.x0) * 100)} × {Math.round(C.hw * 200)} × {Math.round(C.h * 100)} cm</span>
            <span>{r.totalPct}% loaded · max {(v.maxPayloadKg / 1000).toFixed(1)} t</span>
          </div>
          <i className={'status ' + v.status} title={v.status} />
        </button>;
      })}
    </div>
  </aside>;
}
