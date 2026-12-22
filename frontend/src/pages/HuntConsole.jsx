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
    <div className="flex-1 overflow-y-auto p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Search size={20} className="text-cyan-400" />
        <h1 className="text-xl font-bold text-white font-mono">Threat Hunt Console</h1>
      </div>

      {/* Search form */}
      <Panel title="Hunt Query">
        <div className="p-5 space-y-4">
          {/* Main search */}
          <div className="flex gap-3">
            <div className="relative flex-1">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                placeholder="Search processes, commands, usernames, IPs…"
                value={form.query}
                onChange={e => setForm(f => ({ ...f, query: e.target.value }))}
                onKeyDown={e => e.key === 'Enter' && doHunt()}
                className="w-full bg-slate-800 border border-slate-700 text-slate-200 placeholder-slate-600 font-mono text-sm rounded-lg pl-9 pr-4 py-2.5 focus:outline-none focus:border-cyan-500 transition-colors"
              />
            </div>
            <button
              onClick={() => doHunt()}
              disabled={loading}
              className="px-6 py-2.5 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white font-mono text-sm rounded-lg transition-colors font-semibold flex items-center gap-2"
            >
              {loading ? <Spinner size="sm" /> : <Search size={14} />}
              Hunt
            </button>
          </div>

          {/* Filters */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <select value={form.event_id}
              onChange={e => setForm(f => ({ ...f, event_id: e.target.value }))}
              className="bg-slate-800 border border-slate-700 text-slate-300 text-xs font-mono rounded-lg px-3 py-2 focus:outline-none focus:border-cyan-500">
              {EVENT_IDS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <input placeholder="Username…" value={form.username}
              onChange={e => setForm(f => ({ ...f, username: e.target.value }))}
              className="bg-slate-800 border border-slate-700 text-slate-300 placeholder-slate-600 text-xs font-mono rounded-lg px-3 py-2 focus:outline-none focus:border-cyan-500" />
            <input placeholder="Process name…" value={form.process}
              onChange={e => setForm(f => ({ ...f, process: e.target.value }))}
              className="bg-slate-800 border border-slate-700 text-slate-300 placeholder-slate-600 text-xs font-mono rounded-lg px-3 py-2 focus:outline-none focus:border-cyan-500" />
            <select value={form.severity}
              onChange={e => setForm(f => ({ ...f, severity: e.target.value }))}
              className="bg-slate-800 border border-slate-700 text-slate-300 text-xs font-mono rounded-lg px-3 py-2 focus:outline-none focus:border-cyan-500">
              <option value="">Any Severity</option>
              {['CRITICAL','HIGH','MEDIUM','LOW'].map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          {/* Quick queries */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-mono text-slate-600 uppercase tracking-widest">Quick:</span>
            {QUICK_QUERIES.map(q => (
              <button key={q.label} onClick={() => applyQuick(q)}
                className="px-2.5 py-1 bg-slate-800 hover:bg-cyan-500/10 border border-slate-700 hover:border-cyan-500/30 rounded text-xs font-mono text-slate-400 hover:text-cyan-400 transition-all">
                {q.label}
              </button>
            ))}
          </div>
        </div>
      </Panel>

      {error && <p role="alert" className="text-sm font-mono text-red-400">{error}</p>}

      {/* Results */}
      {results && (
        <div className="space-y-4">
          {/* Summary */}
          <div className="flex items-center gap-4">
            <div className="flex gap-3">
              <button onClick={() => setActiveTab('alerts')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-mono border transition-all ${
                  activeTab === 'alerts'
                    ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-400'
                    : 'bg-slate-800 border-slate-700 text-slate-400'
                }`}>
                <Shield size={12} /> Alerts ({results.total_alerts})
              </button>
              <button onClick={() => setActiveTab('logs')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-mono border transition-all ${
                  activeTab === 'logs'
                    ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-400'
                    : 'bg-slate-800 border-slate-700 text-slate-400'
                }`}>
                <FileText size={12} /> Logs ({results.total_logs})
              </button>
            </div>
            <span className="text-xs text-slate-600 font-mono">
              Query: "{results.query?.query || '(all)'}"
            </span>
          </div>

          {/* Alerts tab */}
          {activeTab === 'alerts' && (
            <Panel>
              {results.alerts.length === 0 ? (
                <EmptyState message="No matching alerts" icon={Shield} />
              ) : (
                <div className="divide-y divide-slate-800/40">
                  {results.alerts.map(alert => (
                    <div key={alert.id} className="px-5 py-3 hover:bg-slate-800/30 transition-colors">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 flex-wrap">
                          <SeverityBadge severity={alert.severity} />
                          <span className="text-xs font-mono text-slate-200">{alert.alert_type}</span>
                          <MitreTag id={alert.mitre_id} />
                        </div>
                        <TimeAgo timestamp={alert.timestamp} />
                      </div>
                      <p className="text-xs text-slate-500 font-mono mt-1.5">{alert.description}</p>
                      {alert.command_line && (
                        <div className="mt-2 bg-slate-950/80 rounded border border-slate-800 px-3 py-1.5">
                          <p className="text-[11px] font-mono text-green-400/80 truncate">
                            <span className="text-slate-600">$ </span>{alert.command_line}
                          </p>
                        </div>
                      )}
                      <div className="flex items-center gap-3 mt-1.5">
                        <span className="text-[10px] font-mono text-slate-600">{alert.host}</span>
                        {alert.username && <span className="text-[10px] font-mono text-slate-600">· {alert.username}</span>}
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
                  <table className="w-full text-xs font-mono">
                    <thead>
                      <tr className="border-b border-slate-800">
                        {['Time', 'Source', 'Event ID', 'Host', 'User', 'IPs', 'Process', 'Command'].map(h => (
                          <th key={h} className="px-4 py-3 text-left text-slate-500 uppercase tracking-widest text-[10px] whitespace-nowrap">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/40">
                      {results.logs.map(log => (
                        <tr key={log.id} className="hover:bg-slate-800/20">
                          <td className="px-4 py-2 whitespace-nowrap"><TimeAgo timestamp={log.timestamp} /></td>
                          <td className="px-4 py-2 whitespace-nowrap">
                            <span className={`px-1.5 py-0.5 rounded text-[10px] ${
                              log.source === 'sysmon' ? 'bg-purple-500/20 text-purple-400' :
                              log.source === 'security' ? 'bg-blue-500/20 text-blue-400' :
                              'bg-slate-700 text-slate-400'
                            }`}>{log.source}</span>
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-slate-400">{log.event_id}</td>
                          <td className="px-4 py-2 whitespace-nowrap text-slate-400">{log.hostname}</td>
                          <td className="px-4 py-2 whitespace-nowrap text-slate-400">{log.user || '—'}</td>
                          <td className="px-4 py-2 whitespace-nowrap">
                            <div className="flex flex-col text-[10px]">
                              <span className="text-slate-300">{log.src_ip || '—'}</span>
                              <span className="text-slate-500">{log.dst_ip ? `→ ${log.dst_ip}` : ''}</span>
                            </div>
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-slate-300 max-w-xs truncate">
                            {log.process?.split('\\').pop() || '—'}
                          </td>
                          <td className="px-4 py-2 text-slate-500 max-w-sm truncate">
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
          <div className="flex flex-col items-center justify-center py-20 text-slate-600">
            <Search size={48} className="mb-4 opacity-20" />
            <p className="font-mono text-sm">Enter a query above to start hunting</p>
            <p className="font-mono text-xs mt-1 opacity-60">Search processes, commands, IPs, users…</p>
          </div>
        </Panel>
      )}
    </div>
  );
}
