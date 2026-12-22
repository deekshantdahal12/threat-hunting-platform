import React, { useCallback, useEffect, useState } from 'react';
import { GitBranch, RefreshCw, AlertTriangle } from 'lucide-react';
import { getTimeline } from '../services/api';
import { SeverityBadge, MitreTag, Panel, Spinner, EmptyState } from '../components/ui';

const SEVERITY_DOT = {
  CRITICAL: 'bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.8)]',
  HIGH:     'bg-orange-500 shadow-[0_0_6px_rgba(249,115,22,0.6)]',
  MEDIUM:   'bg-yellow-500',
  LOW:      'bg-blue-500',
};

function TimelineEvent({ event, isLast }) {
  const dotColor = SEVERITY_DOT[event.severity] || SEVERITY_DOT.LOW;
  return (
    <div className="relative flex gap-4">
      {/* Connector line */}
      {!isLast && (
        <div className="absolute left-[13px] top-5 bottom-0 w-px bg-slate-800" />
      )}
      {/* Dot */}
      <div className={`relative z-10 mt-1.5 flex-shrink-0 w-[26px] h-[26px] rounded-full border-2 border-slate-900 flex items-center justify-center ${dotColor}`}>
        <div className="w-2 h-2 rounded-full bg-white/60" />
      </div>
      {/* Content */}
      <div className="flex-1 pb-6">
        <div className="bg-slate-900/60 border border-slate-800/60 rounded-xl p-4 hover:border-slate-700 transition-colors">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <SeverityBadge severity={event.severity} />
              <span className="text-sm font-mono font-semibold text-slate-200">{event.alert_type}</span>
              <MitreTag id={event.mitre_id} />
            </div>
            <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap">
              {new Date(event.timestamp).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
          <p className="text-xs text-slate-500 font-mono mt-2">{event.description}</p>
          {event.process && (
            <div className="mt-2.5 flex items-center gap-2">
              <span className="text-[10px] font-mono text-slate-600 uppercase">Process</span>
              <span className="text-xs font-mono text-orange-400/80 bg-orange-500/5 border border-orange-500/10 rounded px-2 py-0.5">
                {event.process.split('\\').pop()}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function Timeline() {
  const [data, setData]       = useState(null);
  const [loading, setLoading] = useState(true);
  const [hours, setHours]     = useState(24);
  const [hostFilter, setHostFilter] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await getTimeline({ hours, ...(hostFilter ? { host: hostFilter } : {}) });
      setData(res);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [hours, hostFilter]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { const t = setInterval(load, 15000); return () => clearInterval(t); }, [load]);

  const allHosts = data?.chains?.map(c => c.host) || [];
  const totalEvents = data?.chains?.reduce((acc, c) => acc + c.events.length, 0) || 0;

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <GitBranch size={20} className="text-cyan-400" />
          <h1 className="text-xl font-bold text-white font-mono">Attack Timeline</h1>
          {!loading && (
            <span className="px-2 py-0.5 bg-cyan-500/10 border border-cyan-500/20 rounded text-xs font-mono text-cyan-400">
              {totalEvents} events · {allHosts.length} host{allHosts.length !== 1 ? 's' : ''}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          <select value={hours} onChange={e => setHours(Number(e.target.value))}
            className="bg-slate-800 border border-slate-700 text-slate-300 text-xs font-mono rounded-lg px-3 py-1.5 focus:outline-none focus:border-cyan-500">
            <option value={1}>Last 1h</option>
            <option value={6}>Last 6h</option>
            <option value={24}>Last 24h</option>
            <option value={72}>Last 3d</option>
            <option value={168}>Last 7d</option>
          </select>
          <input placeholder="Filter by host…" value={hostFilter}
            onChange={e => setHostFilter(e.target.value)}
            className="bg-slate-800 border border-slate-700 text-slate-300 placeholder-slate-600 text-xs font-mono rounded-lg px-3 py-1.5 focus:outline-none focus:border-cyan-500" />
          <button onClick={load}
            className="flex items-center gap-2 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg text-xs font-mono text-slate-400 transition-colors">
            <RefreshCw size={13} />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-24"><Spinner size="lg" /></div>
      ) : !data?.chains?.length ? (
        <Panel>
          <EmptyState message={`No attack chains in the last ${hours}h`} icon={GitBranch} />
        </Panel>
      ) : (
        <div className="space-y-6">
          {data.chains.map(chain => (
            <Panel
              key={chain.host}
              title={null}
              className="overflow-hidden"
            >
              {/* Host header */}
              <div className="flex items-center gap-3 px-5 py-3.5 bg-slate-800/40 border-b border-slate-700/50">
                <div className="w-2 h-2 rounded-full bg-cyan-500 animate-pulse" />
                <span className="font-mono text-sm font-semibold text-cyan-400">{chain.host}</span>
                <span className="ml-auto text-xs font-mono text-slate-500">
                  {chain.events.length} event{chain.events.length !== 1 ? 's' : ''}
                </span>
                {chain.events.some(e => e.severity === 'CRITICAL') && (
                  <span className="flex items-center gap-1 px-2 py-0.5 bg-red-500/10 border border-red-500/20 rounded text-xs font-mono text-red-400">
                    <AlertTriangle size={10} /> CRITICAL
                  </span>
                )}
              </div>
              {/* Timeline */}
              <div className="p-5">
                {chain.events.map((ev, i) => (
                  <TimelineEvent key={ev.id} event={ev} isLast={i === chain.events.length - 1} />
                ))}
              </div>
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}
