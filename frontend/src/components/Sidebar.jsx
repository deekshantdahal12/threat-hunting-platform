import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  Shield, LayoutDashboard, Search, Bell, GitBranch,
  Monitor, ChevronRight
} from 'lucide-react';

const NAV_ITEMS = [
  { to: '/',          label: 'Dashboard',     icon: LayoutDashboard },
  { to: '/alerts',    label: 'Alerts',        icon: Bell },
  { to: '/hunt',      label: 'Hunt Console',  icon: Search },
  { to: '/timeline',  label: 'Timeline',      icon: GitBranch },
  { to: '/hosts',     label: 'Host Inventory',icon: Monitor },
];

export default function Sidebar({ alertCount = 0, online = true }) {
  return (
    <aside className="w-60 flex-shrink-0 flex flex-col bg-slate-950/80 border-r border-slate-800/60 backdrop-blur-xl">
      {/* Logo */}
      <div className="px-5 py-5 border-b border-slate-800/60">
        <div className="flex items-center gap-2.5">
          <div className="relative">
            <Shield size={26} className="text-cyan-400" />
            <span className="absolute -top-0.5 -right-0.5 flex h-2 w-2">
              <span className="relative inline-flex rounded-full h-2 w-2 bg-cyan-500"></span>
            </span>
          </div>
          <div>
            <p className="text-sm font-bold text-white font-mono tracking-tight">ThreatHunter</p>
            <p className="text-[10px] text-slate-500 font-mono uppercase tracking-widest">Platform v2.0</p>
          </div>
        </div>
      </div>

      {/* Status indicator */}
      <div className={`mx-4 my-3 px-3 py-2 border rounded-lg ${
        !online ? 'bg-red-500/10 border-red-500/20 text-red-400'
          : 'bg-green-500/10 border-green-500/20 text-green-400'
      }`}>
        <span className="text-xs font-mono">
          {!online ? 'BACKEND OFFLINE' : 'MONITORING ACTIVE'}
        </span>
        {alertCount > 0 && (
          <p className="text-xs text-slate-400 font-mono mt-0.5">{alertCount} unacknowledged</p>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-2 space-y-0.5">
        <p className="px-2 py-1.5 text-[10px] font-mono uppercase tracking-widest text-slate-600">Navigation</p>
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-sm font-mono transition-all group ${
                isActive
                  ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <div className="flex items-center gap-3">
                  <Icon size={16} className={isActive ? 'text-cyan-400' : 'opacity-60 group-hover:opacity-100'} />
                  <span>{label}</span>
                </div>
                {isActive && <ChevronRight size={12} className="opacity-50" />}
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}
