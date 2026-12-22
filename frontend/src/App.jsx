import React, { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Sidebar from './components/Sidebar';
import Dashboard from './pages/Dashboard';
import AlertsPage from './pages/Alerts';
import AlertDetail from './pages/AlertDetail';
import HuntConsole from './pages/HuntConsole';
import Timeline from './pages/Timeline';
import HostInventory from './pages/Hosts';
import { getStats, getHealth } from './services/api';

function AppLayout() {
  const [unacked, setUnacked] = useState(0);
  const [collector, setCollector] = useState(null);
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const [stats, health] = await Promise.all([getStats(), getHealth()]);
        setUnacked(stats.unacknowledged || 0);
        setCollector(health.collector);
        setOnline(true);
      } catch {
        setOnline(false);
      }
    };
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, []);

  const failed = collector?.channels?.filter(c => !c.ok) || [];
  const status = !online ? 'Backend offline'
    : failed.length ? `Live · ${failed.map(c => `${c.name}: ${c.error}`).join(', ')}`
    : 'Live monitoring';
  const dot = !online ? 'bg-red-500' : failed.length ? 'bg-yellow-500' : 'bg-green-500 animate-pulse';

  return (
    <div className="flex h-screen bg-slate-950 text-white overflow-hidden">
      {/* Subtle grid background */}
      <div className="fixed inset-0 pointer-events-none opacity-[0.03]"
        style={{
          backgroundImage: 'linear-gradient(#0ea5e9 1px, transparent 1px), linear-gradient(90deg, #0ea5e9 1px, transparent 1px)',
          backgroundSize: '40px 40px'
        }}
      />
      <Sidebar alertCount={unacked} online={online} />
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Top bar */}
        <div className="flex items-center justify-between px-6 py-3 border-b border-slate-800/60 bg-slate-950/50 backdrop-blur-sm">
          <div className="flex items-center gap-2">
            <div className={`w-2 h-2 rounded-full ${dot}`} />
            <span className="text-xs font-mono text-slate-400">{status} · {new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</span>
          </div>
          {unacked > 0 && (
            <div className="flex items-center gap-2 px-2.5 py-1 bg-red-500/10 border border-red-500/20 rounded-lg">
              <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping" />
              <span className="text-xs font-mono text-red-400">{unacked} unacknowledged alert{unacked !== 1 ? 's' : ''}</span>
            </div>
          )}
        </div>
        {/* Page content */}
        <Routes>
          <Route path="/"           element={<Dashboard />} />
          <Route path="/alerts"     element={<AlertsPage />} />
          <Route path="/alerts/:id" element={<AlertDetail />} />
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
