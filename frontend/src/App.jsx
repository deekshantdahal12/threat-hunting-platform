import React, { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Link, Routes, Route } from 'react-router-dom';
import { Menu, Moon, Sun } from 'lucide-react';
import Sidebar from './components/Sidebar';
import { Segmented } from './components/ui';
import useSetting from './hooks/useSetting';
import Dashboard from './pages/Dashboard';
import AlertsPage from './pages/Alerts';
import AlertDetail from './pages/AlertDetail';
import HuntConsole from './pages/HuntConsole';
import Timeline from './pages/Timeline';
import HostInventory from './pages/Hosts';
import { getStats, getHealth } from './services/api';

const THEMES = [
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'light', label: 'Light', icon: Sun },
];

function AppLayout() {
  const [theme, setTheme] = useSetting('theme', ['dark', 'light']);
  const [menuOpen, setMenuOpen] = useState(false);
  const [unacked, setUnacked] = useState(0);
  const [collector, setCollector] = useState(null);
  const [online, setOnline] = useState(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#f5f6f4' : '#121212');
  }, [theme]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const close = (e) => e.key === 'Escape' && setMenuOpen(false);
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [menuOpen]);

  const load = useCallback(async () => {
    try {
      const [stats, health] = await Promise.all([getStats(), getHealth()]);
      setUnacked(stats.unacknowledged || 0);
      setCollector(health.collector);
      setOnline(true);
    } catch {
      setOnline(false);
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [load]);

  const failed = collector?.channels?.filter(c => !c.ok).length || 0;
  const status = online === null ? 'Connecting'
    : !online ? 'Backend offline'
    : failed ? `Monitoring, ${failed} source${failed !== 1 ? 's' : ''} unavailable`
    : 'Monitoring';
  const dot = online === null ? 'bg-muted' : !online ? 'bg-critical' : failed ? 'bg-medium' : 'bg-healthy';

  return (
    <div className="flex h-screen overflow-hidden bg-ground text-ink">
      <Sidebar alertCount={unacked} open={menuOpen} onClose={() => setMenuOpen(false)} />
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="flex h-16 flex-shrink-0 items-center gap-3 border-b border-line bg-surface px-4 md:px-6">
          <button type="button" onClick={() => setMenuOpen(true)} aria-label="Open menu" aria-expanded={menuOpen} aria-controls="sidebar"
            className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg text-ink hover:bg-raised md:hidden">
            <Menu size={20} />
          </button>
          <div className="flex min-w-0 flex-1 items-center gap-2.5" role="status">
            <span className={`h-2 w-2 flex-shrink-0 rounded-full ${dot}`} aria-hidden="true" />
            <span className="text-sm leading-tight text-muted">{status}</span>
          </div>
          {unacked > 0 && (
            <Link to="/alerts" className="hidden h-10 items-center rounded-lg px-3 text-sm font-medium text-accent hover:underline sm:flex">
              {unacked} to review
            </Link>
          )}
          <Segmented label="Colours" options={THEMES} value={theme} onChange={setTheme} />
        </div>
        <Routes>
          <Route path="/"           element={<Dashboard collector={collector} online={online} onChange={load} />} />
          <Route path="/alerts"     element={<AlertsPage onChange={load} />} />
          <Route path="/alerts/:id" element={<AlertDetail onChange={load} />} />
          <Route path="/hunt"       element={<HuntConsole />} />
          <Route path="/timeline"   element={<Timeline />} />
          <Route path="/hosts"      element={<HostInventory />} />
        </Routes>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppLayout />
    </BrowserRouter>
  );
}
