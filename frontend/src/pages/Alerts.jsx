import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Filter, RefreshCw, ChevronRight, CheckCircle } from 'lucide-react';
import { getAlerts, acknowledgeAlert } from '../services/api';
import { SeverityBadge, MitreTag, Panel, Spinner, EmptyState, TimeAgo } from '../components/ui';

const SEVERITIES = ['', 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

export default function AlertsPage({ onChange }) {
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
    try {
      await acknowledgeAlert(id, true);
      await load();
      onChange?.();
    } catch {
      setError('Could not acknowledge the alert. Try again.');
    }
  };

  return (
    <div className="page">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Bell size={20} className="text-accent" />
          <h1 className="page-title">Alerts</h1>
          <span className="px-2 py-0.5 bg-accent/10 border border-accent/20 rounded-md text-sm text-accent">
            {total} total
          </span>
        </div>
        <button onClick={load}
          className="btn">
          <RefreshCw size={13} /> Refresh
        </button>
      </div>

      {/* Filters */}
      <Panel>
        <div className="p-4 flex flex-wrap items-center gap-3">
          <Filter size={14} className="text-muted" />
          <select aria-label="Severity"
            value={filters.severity}
            onChange={e => { setFilters(f => ({ ...f, severity: e.target.value })); setPage(0); }}
            className="field"
          >
            {SEVERITIES.map(s => <option key={s} value={s}>{s ? s[0] + s.slice(1).toLowerCase() : 'All severities'}</option>)}
          </select>
          <input
            type="text"
            aria-label="Host" placeholder="Filter by host"
            value={filters.host}
            onChange={e => { setFilters(f => ({ ...f, host: e.target.value })); setPage(0); }}
            className="field"
          />
          <select aria-label="Status"
            value={filters.acknowledged}
            onChange={e => { setFilters(f => ({ ...f, acknowledged: e.target.value })); setPage(0); }}
            className="field"
          >
            <option value="">All statuses</option>
            <option value="false">To review</option>
            <option value="true">Reviewed</option>
          </select>
          {(filters.severity || filters.host || filters.acknowledged) && (
            <button
              onClick={() => { setFilters({ severity: '', host: '', acknowledged: '' }); setPage(0); }}
              className="text-sm text-critical hover:text-critical"
            >
              Clear filters
            </button>
          )}
        </div>
      </Panel>

      {error && <p role="alert" className="text-sm text-critical">{error}</p>}

      {/* Table */}
      <Panel>
        {loading ? (
          <div className="flex items-center justify-center py-16"><Spinner size="lg" /></div>
        ) : alerts.length === 0 ? (
          <EmptyState message="No alerts found" icon={Bell} />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-left">
                    {['Severity', 'Type', 'Host', 'MITRE', 'Score', 'Time', 'Status', ''].map(h => (
                      <th key={h} className="px-4 py-3 text-left text-muted text-sm font-semibold whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {alerts.map(alert => (
                    <tr key={alert.id}
                      className={`hover:bg-raised transition-colors ${alert.acknowledged ? 'opacity-50' : ''}`}>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <SeverityBadge severity={alert.severity} />
                      </td>
                      <td className="px-4 py-2.5">
                        <Link to={`/alerts/${alert.id}`}
                          className="text-ink hover:text-accent transition-colors flex items-center gap-1 group">
                          {alert.alert_type}
                          <ChevronRight size={10} className="opacity-0 group-hover:opacity-100 text-accent" />
                        </Link>
                        {alert.process && (
                          <p className="text-muted truncate max-w-xs mt-0.5">{alert.process.split('\\').pop()}</p>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-muted whitespace-nowrap">{alert.host}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <MitreTag id={alert.mitre_id} />
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span className={`font-bold ${
                          alert.score >= 80 ? 'text-critical' :
                          alert.score >= 60 ? 'text-high' :
                          alert.score >= 30 ? 'text-medium' : 'text-low'
                        }`}>
                          {Math.round(alert.score)}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <TimeAgo timestamp={alert.timestamp} />
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        {alert.acknowledged
                          ? <span className="text-healthy">Reviewed</span>
                          : <span className="text-medium">To review</span>
                        }
                      </td>
                      <td className="px-4 py-2.5">
                        {!alert.acknowledged && (
                          <button onClick={e => handleAck(alert.id, e)}
                            className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-healthy/10 transition-colors group"
                            title="Acknowledge" aria-label={`Acknowledge ${alert.alert_type} on ${alert.host}`}>
                            <CheckCircle size={18} className="text-muted group-hover:text-healthy" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Pagination */}
            <div className="flex items-center justify-between px-4 py-3 border-t border-line">
              <span className="text-sm text-muted">
                {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, total)} of {total}
              </span>
              <div className="flex gap-2">
                <button disabled={page === 0} onClick={() => setPage(p => p - 1)}
                  className="btn">
                  ← Prev
                </button>
                <button disabled={(page + 1) * PAGE_SIZE >= total} onClick={() => setPage(p => p + 1)}
                  className="btn">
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
