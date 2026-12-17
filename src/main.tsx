import { createRoot } from 'react-dom/client';
import { useEffect } from 'react';
import './styles.css';
import { useApp, initialLoads, type AppState } from './app/store';
import { TopBar } from './app/components/TopBar';
import { LoadPage, OverviewPage, OrdersPage, DocumentsPage, SchedulePage } from './app/pages/Pages';

function App() {
  const page = useApp(s => s.page), style = useApp(s => s.style), toast = useApp(s => s.toast);
  useEffect(() => { document.documentElement.dataset.style = style; }, [style]);
  return <div className="app">
    <TopBar />
    {page === 'load' && <LoadPage />}
    {page === 'overview' && <OverviewPage />}
    {page === 'orders' && <OrdersPage />}
    {page === 'documents' && <DocumentsPage />}
    {page === 'schedule' && <SchedulePage />}
    {toast && <div className="toast" role="status">{toast}</div>}
  </div>;
}

// Keep the session across reloads where the host offers it (claude.ai artifact hot reload).
type Saved = Pick<AppState, 'page' | 'vehicleId' | 'style' | 'view' | 'subsystem' | 'loads'>;
const hot = (window as unknown as { claude?: { hot?: { ready?: (f: (d: Partial<Saved>) => void) => void; snapshot?: (f: () => Saved) => void; data?: Partial<Saved> } } }).claude?.hot;
function start(d: Partial<Saved> = {}) {
  const loads = { ...initialLoads(), ...(d.loads ?? {}) };
  useApp.setState({ ...d, loads });
  hot?.snapshot?.(() => { const s = useApp.getState(); return { page: s.page, vehicleId: s.vehicleId, style: s.style, view: s.view, subsystem: s.subsystem, loads: s.loads }; });
  createRoot(document.getElementById('root')!).render(<App />);
}
hot?.ready ? hot.ready(start) : start(hot?.data ?? {});
