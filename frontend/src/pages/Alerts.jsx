import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Filter, RefreshCw, ChevronRight, CheckCircle } from 'lucide-react';
import { getAlerts, acknowledgeAlert } from '../services/api';
import { SeverityBadge, MitreTag, Panel, Spinner, EmptyState, TimeAgo } from '../components/ui';

const SEVERITIES = ['', 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

export default function AlertsPage() {
  const [alerts, setAlerts] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState({ severity: '', host: '', acknowledged: '' });
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 25;

  const load = useCallback(async () => {
    try {
      const params = { limit: PAGE_SIZE, offset: page * PAGE_SIZE };
      if (filters.severity) params.severity = filters.severity;
      if (filters.host) params.host = filters.host;
      if (filters.acknowledged !== '') params.acknowledged = filters.acknowledged === 'true';
      const data = await getAlerts(params);
      setAlerts(data.alerts || []);
      setTotal(data.total || 0);
      setError('');
    } catch {
      setError('Could not load alerts. Check that the backend is running on port 8000.');
    } finally {
      setLoading(false);
    }
  }, [filters, page]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { const t = setInterval(load, 10000); return () => clearInterval(t); }, [load]);

  const handleAck = async (id, e) => {
    e.preventDefault(); e.stopPropagation();
    await acknowledgeAlert(id, true);
    load();
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Bell size={20} className="text-cyan-400" />
          <h1 className="text-xl font-bold text-white font-mono">Alerts</h1>
          <span className="px-2 py-0.5 bg-cyan-500/10 border border-cyan-500/20 rounded text-xs font-mono text-cyan-400">
            {total} total
          </span>
        </div>
        <button onClick={load}
          className="flex items-center gap-2 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg text-xs font-mono text-slate-400 transition-colors">
          <RefreshCw size={13} /> Refresh
        </button>
      </div>

      {/* Filters */}
      <Panel>
        <div className="p-4 flex flex-wrap items-center gap-3">
          <Filter size={14} className="text-slate-500" />
          <select
            value={filters.severity}
            onChange={e => { setFilters(f => ({ ...f, severity: e.target.value })); setPage(0); }}
            className="bg-slate-800 border border-slate-700 text-slate-300 text-xs font-mono rounded-lg px-3 py-1.5 focus:outline-none focus:border-cyan-500"
          >
            {SEVERITIES.map(s => <option key={s} value={s}>{s || 'All Severities'}</option>)}
          </select>
          <input
            type="text"
            placeholder="Filter by host…"
            value={filters.host}
            onChange={e => { setFilters(f => ({ ...f, host: e.target.value })); setPage(0); }}
            className="bg-slate-800 border border-slate-700 text-slate-300 placeholder-slate-600 text-xs font-mono rounded-lg px-3 py-1.5 focus:outline-none focus:border-cyan-500"
          />
          <select
            value={filters.acknowledged}
            onChange={e => { setFilters(f => ({ ...f, acknowledged: e.target.value })); setPage(0); }}
            className="bg-slate-800 border border-slate-700 text-slate-300 text-xs font-mono rounded-lg px-3 py-1.5 focus:outline-none focus:border-cyan-500"
          >
            <option value="">All Status</option>
            <option value="false">Unacknowledged</option>
            <option value="true">Acknowledged</option>
          </select>
          {(filters.severity || filters.host || filters.acknowledged) && (
            <button
              onClick={() => { setFilters({ severity: '', host: '', acknowledged: '' }); setPage(0); }}
              className="text-xs font-mono text-red-400 hover:text-red-300"
            >
              Clear filters
            </button>
          )}
        </div>
      </Panel>

      {error && <p role="alert" className="text-sm font-mono text-red-400">{error}</p>}

      {/* Table */}
      <Panel>
        {loading ? (
          <div className="flex items-center justify-center py-16"><Spinner size="lg" /></div>
        ) : alerts.length === 0 ? (
          <EmptyState message="No alerts found" icon={Bell} />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-xs font-mono">
                <thead>
                  <tr className="border-b border-slate-800">
                    {['Severity', 'Type', 'Host', 'MITRE', 'Score', 'Time', 'Status', ''].map(h => (
                      <th key={h} className="px-4 py-3 text-left text-slate-500 uppercase tracking-widest text-[10px] font-semibold whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/40">
                  {alerts.map(alert => (
                    <tr key={alert.id}
                      className={`hover:bg-slate-800/30 transition-colors ${alert.acknowledged ? 'opacity-50' : ''}`}>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <SeverityBadge severity={alert.severity} />
                      </td>
                      <td className="px-4 py-2.5">
                        <Link to={`/alerts/${alert.id}`}
                          className="text-slate-200 hover:text-cyan-400 transition-colors flex items-center gap-1 group">
                          {alert.alert_type}
                          <ChevronRight size={10} className="opacity-0 group-hover:opacity-100 text-cyan-400" />
                        </Link>
                        {alert.process && (
                          <p className="text-slate-600 truncate max-w-xs mt-0.5">{alert.process.split('\\').pop()}</p>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-slate-400 whitespace-nowrap">{alert.host}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <MitreTag id={alert.mitre_id} />
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span className={`font-bold ${
                          alert.score >= 80 ? 'text-red-400' :
                          alert.score >= 60 ? 'text-orange-400' :
                          alert.score >= 30 ? 'text-yellow-400' : 'text-blue-400'
                        }`}>
                          {Math.round(alert.score)}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <TimeAgo timestamp={alert.timestamp} />
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        {alert.acknowledged
                          ? <span className="text-green-500/60">ACK</span>
                          : <span className="text-yellow-500/80 animate-pulse">OPEN</span>
                        }
                      </td>
                      <td className="px-4 py-2.5">
                        {!alert.acknowledged && (
                          <button onClick={e => handleAck(alert.id, e)}
                            className="p-1 hover:bg-green-500/10 rounded transition-colors group"
                            title="Acknowledge" aria-label={`Acknowledge ${alert.alert_type} on ${alert.host}`}>
                            <CheckCircle size={14} className="text-slate-600 group-hover:text-green-400" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Pagination */}
            <div className="flex items-center justify-between px-4 py-3 border-t border-slate-800">
              <span className="text-xs font-mono text-slate-500">
                {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, total)} of {total}
              </span>
              <div className="flex gap-2">
                <button disabled={page === 0} onClick={() => setPage(p => p - 1)}
                  className="px-3 py-1 text-xs font-mono bg-slate-800 border border-slate-700 rounded disabled:opacity-30 hover:bg-slate-700 text-slate-300 transition-colors">
                  ← Prev
                </button>
                <button disabled={(page + 1) * PAGE_SIZE >= total} onClick={() => setPage(p => p + 1)}
                  className="px-3 py-1 text-xs font-mono bg-slate-800 border border-slate-700 rounded disabled:opacity-30 hover:bg-slate-700 text-slate-300 transition-colors">
                  Next →
                </button>
              </div>
            </div>
          </>
        )}
      </Panel>
    </div>
  );
}
