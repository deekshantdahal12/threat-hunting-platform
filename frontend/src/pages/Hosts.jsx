import React, { useEffect, useState } from 'react';
import { Monitor, RefreshCw, Wifi, WifiOff, AlertTriangle } from 'lucide-react';
import { getHosts } from '../services/api';
import { Panel, Spinner, EmptyState } from '../components/ui';

function RiskMeter({ score }) {
  const pct = Math.min(100, (score / 20) * 100);
  const color = pct > 75 ? 'bg-critical' : pct > 50 ? 'bg-high' : pct > 25 ? 'bg-medium' : 'bg-healthy';
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 bg-raised rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-sm text-muted w-6">{score}</span>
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
    <div className="page">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Monitor size={20} className="text-accent" />
          <h1 className="page-title">Host Inventory</h1>
          <span className="px-2 py-0.5 bg-accent/10 border border-accent/20 rounded-md text-sm text-accent">
            {hosts.length} monitored
          </span>
        </div>
        <button onClick={load}
          className="btn">
          <RefreshCw size={13} /> Refresh
        </button>
      </div>

      <p className="text-sm text-muted">Shows the computer this platform runs on. It does not collect from other computers.</p>

      {/* Summary cards */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-surface border border-line rounded-xl p-4 text-center">
          <p className="text-2xl font-bold text-ink">{hosts.length}</p>
          <p className="text-sm text-muted mt-1">Total Hosts</p>
        </div>
        <div className="bg-healthy/5 border border-healthy/20 rounded-xl p-4 text-center">
          <p className="text-2xl font-bold text-healthy">
            {hosts.filter(h => isOnline(h.last_seen)).length}
          </p>
          <p className="text-sm text-muted mt-1">Online</p>
        </div>
        <div className="bg-critical/5 border border-critical/20 rounded-xl p-4 text-center">
          <p className="text-2xl font-bold text-critical">
            {hosts.filter(h => h.alert_count > 0).length}
          </p>
          <p className="text-sm text-muted mt-1">With Alerts</p>
        </div>
      </div>

      <Panel>
        {loading ? (
          <div className="flex items-center justify-center py-16"><Spinner size="lg" /></div>
        ) : hosts.length === 0 ? (
          <EmptyState message="No hosts detected yet" icon={Monitor} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left">
                  {['Status', 'Hostname', 'IP Address', 'OS', 'Alerts', 'Risk Level', 'Last Seen'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-muted text-sm whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {hosts.map(host => {
                  const online = isOnline(host.last_seen);
                  const lastSeen = host.last_seen ? new Date(host.last_seen) : null;
                  const minsAgo = lastSeen ? Math.floor((now - lastSeen) / 60000) : null;
                  return (
                    <tr key={host.id} className="hover:bg-raised transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          {online
                            ? <><span className="w-2 h-2 rounded-full bg-healthy" /><Wifi size={11} className="text-healthy" /></>
                            : <><span className="w-2 h-2 rounded-full bg-line" /><WifiOff size={11} className="text-muted" /></>
                          }
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-ink font-semibold">{host.hostname}</span>
                      </td>
                      <td className="px-4 py-3 font-mono text-muted">{host.ip || '—'}</td>
                      <td className="px-4 py-3 text-muted">{host.os || 'Windows'}</td>
                      <td className="px-4 py-3">
                        {host.alert_count > 0 ? (
                          <span className="flex items-center gap-1 text-high">
                            <AlertTriangle size={11} />
                            {host.alert_count}
                          </span>
                        ) : (
                          <span className="text-muted">0</span>
                        )}
                      </td>
                      <td className="px-4 py-3 min-w-[120px]">
                        <RiskMeter score={host.alert_count} />
                      </td>
                      <td className="px-4 py-3 text-muted">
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
