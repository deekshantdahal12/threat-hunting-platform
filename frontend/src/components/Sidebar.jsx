import React from 'react';
import { NavLink } from 'react-router-dom';
import { Shield, LayoutDashboard, Search, Bell, GitBranch, Monitor, X } from 'lucide-react';

const NAV_ITEMS = [
  { to: '/',         label: 'Dashboard',      icon: LayoutDashboard },
  { to: '/alerts',   label: 'Alerts',         icon: Bell },
  { to: '/hunt',     label: 'Hunt Console',   icon: Search },
  { to: '/timeline', label: 'Timeline',       icon: GitBranch },
  { to: '/hosts',    label: 'Host Inventory', icon: Monitor },
];

export default function Sidebar({ alertCount = 0, open, onClose }) {
  return (
    <>
      {open && <div className="fixed inset-0 z-20 bg-black/60 md:hidden" onClick={onClose} aria-hidden="true" />}
      <aside id="sidebar" className={`${open ? 'fixed inset-y-0 left-0 z-30 flex' : 'hidden'} w-60 flex-shrink-0 flex-col border-r border-line bg-surface md:static md:flex`}>
        <div className="flex h-16 items-center gap-3 border-b border-line px-5">
          <Shield size={24} className="text-accent" aria-hidden="true" />
          <div className="flex-1">
            <p className="text-base font-bold leading-tight text-ink">ThreatHunter</p>
            <p className="font-mono text-xs text-muted">v2.0</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close menu" className="flex h-10 w-10 items-center justify-center rounded-lg text-muted hover:text-ink md:hidden">
            <X size={20} />
          </button>
        </div>
        <nav aria-label="Main" className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'} onClick={onClose}
              className={({ isActive }) =>
                `flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors duration-150 ${
                  isActive ? 'bg-accent/10 text-accent' : 'text-muted hover:bg-raised hover:text-ink'
                }`
              }>
              <Icon size={18} aria-hidden="true" />
              <span className="flex-1">{label}</span>
              {to === '/alerts' && alertCount > 0 && (
                <span className="font-mono text-xs" aria-label={`${alertCount} to review`}>{alertCount}</span>
              )}
            </NavLink>
          ))}
        </nav>
      </aside>
    </>
  );
}
