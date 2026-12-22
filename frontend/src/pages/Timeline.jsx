import React, { useCallback, useEffect, useState } from 'react';
import { GitBranch, RefreshCw, AlertTriangle } from 'lucide-react';
import { getTimeline } from '../services/api';
import { SeverityBadge, MitreTag, Panel, Spinner, EmptyState } from '../components/ui';

const SEVERITY_DOT = {
  CRITICAL: 'bg-critical',
  HIGH:     'bg-high',
  MEDIUM:   'bg-medium',
  LOW:      'bg-low',
};

function TimelineEvent({ event, isLast }) {
  const dotColor = SEVERITY_DOT[event.severity] || SEVERITY_DOT.LOW;
  return (
    <div className="relative flex gap-4">
      {/* Connector line */}
      {!isLast && (
        <div className="absolute left-[13px] top-5 bottom-0 w-px bg-line" />
      )}
      {/* Dot */}
      <div className={`relative z-10 mt-1.5 flex-shrink-0 w-[26px] h-[26px] rounded-full border-2 border-line flex items-center justify-center ${dotColor}`}>
        <div className="w-2 h-2 rounded-full bg-surface" />
      </div>
      {/* Content */}
      <div className="flex-1 pb-6">
        <div className="bg-surface border border-line rounded-xl p-4 transition-colors">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <SeverityBadge severity={event.severity} />
              <span className="text-sm font-semibold text-ink">{event.alert_type}</span>
              <MitreTag id={event.mitre_id} />
            </div>
            <span className="text-sm text-muted whitespace-nowrap">
              {new Date(event.timestamp).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
          <p className="text-sm text-muted mt-2">{event.description}</p>
          {event.process && (
            <div className="mt-2.5 flex items-center gap-2">
              <span className="text-sm text-muted">Process</span>
              <span className="text-sm text-high bg-high/5 border border-high/10 rounded px-2 py-0.5">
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
    <div className="page">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <GitBranch size={20} className="text-accent" />
          <h1 className="page-title">Attack Timeline</h1>
          {!loading && (
            <span className="px-2 py-0.5 bg-accent/10 border border-accent/20 rounded-md text-sm text-accent">
              {totalEvents} events · {allHosts.length} host{allHosts.length !== 1 ? 's' : ''}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <select aria-label="Time range" value={hours} onChange={e => setHours(Number(e.target.value))}
            className="field">
            <option value={1}>Last 1h</option>
            <option value={6}>Last 6h</option>
            <option value={24}>Last 24h</option>
            <option value={72}>Last 3d</option>
            <option value={168}>Last 7d</option>
          </select>
          <input aria-label="Host" placeholder="Filter by host" value={hostFilter}
            onChange={e => setHostFilter(e.target.value)}
            className="field" />
          <button onClick={load}
            className="btn">
            <RefreshCw size={16} aria-hidden="true" /> Refresh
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
              <div className="flex items-center gap-3 px-5 py-3.5 bg-raised border-b border-line">
                <div className="w-2 h-2 rounded-full bg-accent" />
                <span className="text-sm font-semibold text-accent">{chain.host}</span>
                <span className="ml-auto text-sm text-muted">
                  {chain.events.length} event{chain.events.length !== 1 ? 's' : ''}
                </span>
                {chain.events.some(e => e.severity === 'CRITICAL') && (
                  <span className="flex items-center gap-1 px-2 py-0.5 bg-critical/10 border border-critical/20 rounded text-sm text-critical">
                    <AlertTriangle size={10} /> Critical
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
