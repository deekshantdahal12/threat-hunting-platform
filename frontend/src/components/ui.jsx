import React from 'react';

// ─── Severity Badge ───────────────────────────────────────────────────────────

const SEVERITY_STYLES = {
  CRITICAL: 'bg-red-500/20 text-red-400 border border-red-500/40 shadow-[0_0_8px_rgba(239,68,68,0.3)]',
  HIGH:     'bg-orange-500/20 text-orange-400 border border-orange-500/40',
  MEDIUM:   'bg-yellow-500/20 text-yellow-400 border border-yellow-500/40',
  LOW:      'bg-blue-500/20 text-blue-400 border border-blue-500/40',
};

export function SeverityBadge({ severity }) {
  const s = (severity || 'LOW').toUpperCase();
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-mono font-semibold uppercase tracking-wider ${SEVERITY_STYLES[s] || SEVERITY_STYLES.LOW}`}>
      {s}
    </span>
  );
}

// ─── Stat Card ────────────────────────────────────────────────────────────────

export function StatCard({ title, value, icon: Icon, color = 'cyan', subtitle, pulse }) {
  const colorMap = {
    cyan:   'from-cyan-500/10 to-cyan-500/5 border-cyan-500/20 text-cyan-400',
    red:    'from-red-500/10 to-red-500/5 border-red-500/20 text-red-400',
    orange: 'from-orange-500/10 to-orange-500/5 border-orange-500/20 text-orange-400',
    green:  'from-green-500/10 to-green-500/5 border-green-500/20 text-green-400',
    purple: 'from-purple-500/10 to-purple-500/5 border-purple-500/20 text-purple-400',
    yellow: 'from-yellow-500/10 to-yellow-500/5 border-yellow-500/20 text-yellow-400',
  };
  const cls = colorMap[color] || colorMap.cyan;
  return (
    <div className={`relative bg-gradient-to-br ${cls} border rounded-xl p-5 backdrop-blur-sm overflow-hidden`}>
      {pulse && (
        <span className="absolute top-3 right-3 flex h-2.5 w-2.5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500"></span>
        </span>
      )}
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs text-slate-400 uppercase tracking-widest font-mono mb-1">{title}</p>
          <p className={`text-3xl font-bold font-mono ${cls.split(' ').find(c => c.startsWith('text-'))}`}>{value}</p>
          {subtitle && <p className="text-xs text-slate-500 mt-1">{subtitle}</p>}
        </div>
        {Icon && (
          <div className={`p-2.5 rounded-lg bg-current/10 opacity-60`}>
            <Icon size={22} className={cls.split(' ').find(c => c.startsWith('text-'))} />
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Loading Spinner ──────────────────────────────────────────────────────────

export function Spinner({ size = 'md' }) {
  const sz = size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-10 w-10' : 'h-6 w-6';
  return (
    <div className={`${sz} border-2 border-cyan-500/20 border-t-cyan-500 rounded-full animate-spin`} />
  );
}

// ─── Empty State ──────────────────────────────────────────────────────────────

export function EmptyState({ message = 'No data found', icon: Icon }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-slate-500">
      {Icon && <Icon size={40} className="mb-3 opacity-30" />}
      <p className="font-mono text-sm">{message}</p>
    </div>
  );
}

// ─── Panel / Card wrapper ─────────────────────────────────────────────────────

export function Panel({ title, children, className = '', action }) {
  return (
    <div className={`bg-slate-900/70 border border-slate-700/50 rounded-xl backdrop-blur-sm ${className}`}>
      {title && (
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-700/50">
          <h3 className="text-xs font-mono font-semibold uppercase tracking-widest text-slate-400">{title}</h3>
          {action}
        </div>
      )}
      {children}
    </div>
  );
}

// ─── MITRE tag ─────────────────────────────────────────────────────────────────

export function MitreTag({ id, tactic }) {
  if (!id) return null;
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-purple-500/10 border border-purple-500/30 rounded text-xs font-mono text-purple-400">
      <span className="opacity-60">MITRE</span> {id}
      {tactic && <span className="opacity-50 hidden sm:inline">· {tactic}</span>}
    </span>
  );
}

// ─── Timestamp formatter ──────────────────────────────────────────────────────

export function TimeAgo({ timestamp }) {
  if (!timestamp) return <span className="text-slate-600">—</span>;
  const d = new Date(timestamp);
  const diff = Date.now() - d.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return <span className="text-slate-400 font-mono text-xs">just now</span>;
  if (mins < 60) return <span className="text-slate-400 font-mono text-xs">{mins}m ago</span>;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return <span className="text-slate-400 font-mono text-xs">{hrs}h ago</span>;
  return <span className="text-slate-400 font-mono text-xs">{d.toLocaleDateString()}</span>;
}
