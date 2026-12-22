import React, { useEffect, useState } from 'react';
import { Monitor, RefreshCw, Wifi, WifiOff, AlertTriangle } from 'lucide-react';
import { getHosts } from '../services/api';
import { Panel, Spinner, EmptyState } from '../components/ui';

function RiskMeter({ score }) {
  const pct = Math.min(100, (score / 20) * 100);
  const color = pct > 75 ? 'bg-red-500' : pct > 50 ? 'bg-orange-500' : pct > 25 ? 'bg-yellow-500' : 'bg-green-500';
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-[10px] font-mono text-slate-500 w-6">{score}</span>
    </div>
  );
}

export default function HostInventory() {
  const [hosts, setHosts] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const data = await getHosts();
      setHosts(data);
    } catch {
      setHosts([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);
  useEffect(() => { const t = setInterval(load, 15000); return () => clearInterval(t); }, []);

  const now = Date.now();
  const isOnline = (lastSeen) => lastSeen && (now - new Date(lastSeen).getTime()) < 5 * 60 * 1000;

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Monitor size={20} className="text-cyan-400" />
          <h1 className="text-xl font-bold text-white font-mono">Host Inventory</h1>
          <span className="px-2 py-0.5 bg-cyan-500/10 border border-cyan-500/20 rounded text-xs font-mono text-cyan-400">
            {hosts.length} monitored
          </span>
        </div>
        <button onClick={load}
          className="flex items-center gap-2 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg text-xs font-mono text-slate-400 transition-colors">
          <RefreshCw size={13} /> Refresh
        </button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-slate-900/60 border border-slate-700/50 rounded-xl p-4 text-center">
          <p className="text-2xl font-bold font-mono text-white">{hosts.length}</p>
          <p className="text-xs text-slate-500 font-mono uppercase tracking-wider mt-1">Total Hosts</p>
        </div>
        <div className="bg-green-500/5 border border-green-500/20 rounded-xl p-4 text-center">
          <p className="text-2xl font-bold font-mono text-green-400">
            {hosts.filter(h => isOnline(h.last_seen)).length}
          </p>
          <p className="text-xs text-slate-500 font-mono uppercase tracking-wider mt-1">Online</p>
        </div>
        <div className="bg-red-500/5 border border-red-500/20 rounded-xl p-4 text-center">
          <p className="text-2xl font-bold font-mono text-red-400">
            {hosts.filter(h => h.alert_count > 0).length}
          </p>
          <p className="text-xs text-slate-500 font-mono uppercase tracking-wider mt-1">With Alerts</p>
        </div>
      </div>

      <Panel>
        {loading ? (
          <div className="flex items-center justify-center py-16"><Spinner size="lg" /></div>
        ) : hosts.length === 0 ? (
          <EmptyState message="No hosts detected yet" icon={Monitor} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="border-b border-slate-800">
                  {['Status', 'Hostname', 'IP Address', 'OS', 'Alerts', 'Risk Level', 'Last Seen'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-slate-500 uppercase tracking-widest text-[10px] whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/40">
                {hosts.map(host => {
                  const online = isOnline(host.last_seen);
                  const lastSeen = host.last_seen ? new Date(host.last_seen) : null;
                  const minsAgo = lastSeen ? Math.floor((now - lastSeen) / 60000) : null;
                  return (
                    <tr key={host.id} className="hover:bg-slate-800/20 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          {online
                            ? <><span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" /><Wifi size={11} className="text-green-500" /></>
                            : <><span className="w-2 h-2 rounded-full bg-slate-600" /><WifiOff size={11} className="text-slate-600" /></>
                          }
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-slate-200 font-semibold">{host.hostname}</span>
                      </td>
                      <td className="px-4 py-3 text-slate-400">{host.ip || '—'}</td>
                      <td className="px-4 py-3 text-slate-400">{host.os || 'Windows'}</td>
                      <td className="px-4 py-3">
                        {host.alert_count > 0 ? (
                          <span className="flex items-center gap-1 text-orange-400">
                            <AlertTriangle size={11} />
                            {host.alert_count}
                          </span>
                        ) : (
                          <span className="text-slate-600">0</span>
                        )}
                      </td>
                      <td className="px-4 py-3 min-w-[120px]">
                        <RiskMeter score={host.alert_count} />
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        {minsAgo !== null
                          ? minsAgo < 1 ? 'just now'
                          : minsAgo < 60 ? `${minsAgo}m ago`
                          : `${Math.floor(minsAgo / 60)}h ago`
                          : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
