import React, { useState } from 'react';
import { Search, Terminal, FileText, Shield } from 'lucide-react';
import { hunt } from '../services/api';
import { SeverityBadge, MitreTag, Panel, Spinner, EmptyState, TimeAgo } from '../components/ui';

const EVENT_IDS = [
  { value: '', label: 'Any Event ID' },
  { value: '1',    label: '1 – Process Started' },
  { value: '3',    label: '3 – Network Connection' },
  { value: '4624', label: '4624 – Successful Login' },
  { value: '4625', label: '4625 – Failed Login' },
  { value: '4688', label: '4688 – Process Create (Security)' },
  { value: '6416', label: '6416 – Device Connected' },
  { value: '1102', label: '1102 – Security Log Cleared' },
  { value: '7045', label: '7045 – Service Installed' },
  { value: '4104', label: '4104 – PowerShell Script' },
  { value: '1116', label: '1116 – Defender Detection' },
  { value: '5001', label: '5001 – Defender Disabled' },
];

const QUICK_QUERIES = [
  { label: 'Encoded PowerShell', query: 'powershell -enc' },
  { label: 'Temp Execution',     query: 'AppData\\Temp' },
  { label: 'Mimikatz',           query: 'mimikatz' },
  { label: 'Certutil Abuse',     query: 'certutil -urlcache' },
  { label: 'Failed Logins',      query: '', event_id: '4625' },
  { label: 'Net Commands',       query: 'net user' },
];

export default function HuntConsole() {
  const [form, setForm]     = useState({ query: '', event_id: '', username: '', severity: '', process: '' });
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('alerts');
  const [error, setError] = useState('');

  const doHunt = async (overrides = {}) => {
    setLoading(true);
    setError('');
    try {
      const body = Object.fromEntries(Object.entries({ ...form, ...overrides }).filter(([, v]) => v !== ''));
      const data = await hunt(body);
      setResults(data);
      setActiveTab(data.total_alerts > 0 ? 'alerts' : 'logs');
    } catch {
      setError('The search failed. Check that the backend is running on port 8000.');
    } finally {
      setLoading(false);
    }
  };

  const applyQuick = (q) => {
    const newForm = { username: '', severity: '', process: '', query: q.query || '', event_id: q.event_id || '' };
    setForm(newForm);
    doHunt(newForm);
  };

  return (
    <div className="page">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Search size={20} className="text-accent" />
        <h1 className="page-title">Hunt Console</h1>
      </div>

      {/* Search form */}
      <Panel title="Hunt Query">
        <div className="p-5 space-y-4">
          {/* Main search */}
          <div className="flex gap-3">
            <div className="relative flex-1">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <input
                type="text"
                aria-label="Search text" placeholder="Search programs, commands, users or IPs"
                value={form.query}
                onChange={e => setForm(f => ({ ...f, query: e.target.value }))}
                onKeyDown={e => e.key === 'Enter' && doHunt()}
                className="field w-full pl-9"
              />
            </div>
            <button
              onClick={() => doHunt()}
              disabled={loading}
              className="btn-primary"
            >
              {loading ? <Spinner size="sm" /> : <Search size={14} />}
              Hunt
            </button>
          </div>

          {/* Filters */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <select aria-label="Event type" value={form.event_id}
              onChange={e => setForm(f => ({ ...f, event_id: e.target.value }))}
              className="field">
              {EVENT_IDS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <input aria-label="Username" placeholder="Username" value={form.username}
              onChange={e => setForm(f => ({ ...f, username: e.target.value }))}
              className="field" />
            <input aria-label="Program name" placeholder="Program name" value={form.process}
              onChange={e => setForm(f => ({ ...f, process: e.target.value }))}
              className="field" />
            <select aria-label="Severity" value={form.severity}
              onChange={e => setForm(f => ({ ...f, severity: e.target.value }))}
              className="field">
              <option value="">Any Severity</option>
              {['CRITICAL','HIGH','MEDIUM','LOW'].map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          {/* Quick queries */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted">Quick:</span>
            {QUICK_QUERIES.map(q => (
              <button key={q.label} onClick={() => applyQuick(q)}
                className="btn">
                {q.label}
              </button>
            ))}
          </div>
        </div>
      </Panel>

      {error && <p role="alert" className="text-sm text-critical">{error}</p>}

      {/* Results */}
      {results && (
        <div className="space-y-4">
          {/* Summary */}
          <div className="flex items-center gap-4">
            <div className="flex gap-3">
              <button onClick={() => setActiveTab('alerts')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm border transition-all ${
                  activeTab === 'alerts'
                    ? 'bg-accent/10 border-accent/30 text-accent'
                    : 'bg-raised border-line text-muted'
                }`}>
                <Shield size={12} /> Alerts ({results.total_alerts})
              </button>
              <button onClick={() => setActiveTab('logs')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm border transition-all ${
                  activeTab === 'logs'
                    ? 'bg-accent/10 border-accent/30 text-accent'
                    : 'bg-raised border-line text-muted'
                }`}>
                <FileText size={12} /> Logs ({results.total_logs})
              </button>
            </div>
            <span className="text-sm text-muted">
              Query: "{results.query?.query || '(all)'}"
            </span>
          </div>

          {/* Alerts tab */}
          {activeTab === 'alerts' && (
            <Panel>
              {results.alerts.length === 0 ? (
                <EmptyState message="No matching alerts" icon={Shield} />
              ) : (
                <div className="divide-y divide-line">
                  {results.alerts.map(alert => (
                    <div key={alert.id} className="px-5 py-3 hover:bg-raised transition-colors">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 flex-wrap">
                          <SeverityBadge severity={alert.severity} />
                          <span className="text-sm text-ink">{alert.alert_type}</span>
                          <MitreTag id={alert.mitre_id} />
                        </div>
                        <TimeAgo timestamp={alert.timestamp} />
                      </div>
                      <p className="text-sm text-muted mt-1.5">{alert.description}</p>
                      {alert.command_line && (
                        <div className="mt-2 bg-ground rounded border border-line px-3 py-1.5">
                          <p className="font-mono text-sm text-ink truncate">
                            <span className="text-muted">$ </span>{alert.command_line}
                          </p>
                        </div>
                      )}
                      <div className="flex items-center gap-3 mt-1.5">
                        <span className="text-sm text-muted">{alert.host}</span>
                        {alert.username && <span className="text-sm text-muted">· {alert.username}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          )}

          {/* Logs tab */}
          {activeTab === 'logs' && (
            <Panel>
              {results.logs.length === 0 ? (
                <EmptyState message="No matching log entries" icon={Terminal} />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-line text-left">
                        {['Time', 'Source', 'Event ID', 'Host', 'User', 'IPs', 'Process', 'Command'].map(h => (
                          <th key={h} className="px-4 py-3 text-left text-muted text-sm whitespace-nowrap">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {results.logs.map(log => (
                        <tr key={log.id} className="hover:bg-raised">
                          <td className="px-4 py-2 whitespace-nowrap"><TimeAgo timestamp={log.timestamp} /></td>
                          <td className="px-4 py-2 whitespace-nowrap">
                            <span className={`px-1.5 py-0.5 rounded text-sm ${
                              log.source === 'sysmon' ? 'bg-accent/20 text-accent' :
                              log.source === 'security' ? 'bg-low/20 text-low' :
                              'bg-line text-muted'
                            }`}>{log.source}</span>
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap font-mono text-muted">{log.event_id}</td>
                          <td className="px-4 py-2 whitespace-nowrap text-muted">{log.hostname}</td>
                          <td className="px-4 py-2 whitespace-nowrap text-muted">{log.user || '—'}</td>
                          <td className="px-4 py-2 whitespace-nowrap">
                            <div className="flex flex-col font-mono text-xs">
                              <span className="text-ink">{log.src_ip || '—'}</span>
                              <span className="text-muted">{log.dst_ip ? `→ ${log.dst_ip}` : ''}</span>
                            </div>
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-ink max-w-xs truncate">
                            {log.process?.split('\\').pop() || '—'}
                          </td>
                          <td className="px-4 py-2 font-mono text-xs text-muted max-w-sm truncate">
                            {log.command_line || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          )}
        </div>
      )}

      {!results && !loading && (
        <Panel>
          <div className="flex flex-col items-center justify-center py-20 text-muted">
            <Search size={48} className="mb-4 opacity-70" />
            <p className="text-sm">Enter a query above to start hunting</p>
            <p className="text-sm mt-1 opacity-70">Every search runs on the events collected from this PC.</p>
          </div>
        </Panel>
      )}
    </div>
  );
}
