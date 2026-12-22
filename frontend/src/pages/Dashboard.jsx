import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend
} from 'recharts';
import {
  AlertTriangle, ShieldAlert, Activity, Server,
  TrendingUp, ChevronRight, RefreshCw
} from 'lucide-react';
import { getStats, getAlerts } from '../services/api';
import { StatCard, SeverityBadge, Panel, MitreTag, Spinner, TimeAgo } from '../components/ui';

const COLORS = {
  CRITICAL: '#ef4444',
  HIGH:     '#f97316',
  MEDIUM:   '#eab308',
  LOW:      '#3b82f6',
};

const PIE_COLORS = ['#ef4444', '#f97316', '#eab308', '#3b82f6', '#8b5cf6', '#06b6d4', '#10b981'];

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-slate-900 border border-slate-700 rounded-lg p-3 text-xs font-mono shadow-xl">
      <p className="text-slate-400 mb-2">{label}</p>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full" style={{ background: p.color }} />
          <span className="text-slate-300">{p.name}:</span>
          <span style={{ color: p.color }}>{p.value}</span>
        </div>
      ))}
    </div>
  );
}

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [latestAlerts, setLatestAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [lastRefresh, setLastRefresh] = useState(new Date());

  const refresh = useCallback(async () => {
    try {
      const [statsData, alertData] = await Promise.all([
        getStats(),
        getAlerts({ limit: 10 }),
      ]);
      setStats(statsData);
      setLatestAlerts(alertData.alerts || []);
      setLastRefresh(new Date());
    } catch (e) {
      console.error('Dashboard fetch error', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, 8000);
    return () => clearInterval(interval);
  }, [refresh]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <Spinner size="lg" />
          <p className="text-slate-500 font-mono text-sm mt-3">Initializing platform…</p>
        </div>
      </div>
    );
  }

  const pieData = stats
    ? [
        { name: 'Critical', value: stats.critical },
        { name: 'High',     value: stats.high },
        { name: 'Medium',   value: stats.medium },
        { name: 'Low',      value: stats.low },
      ].filter(d => d.value > 0)
    : [];

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white font-mono">Security Operations Center</h1>
          <p className="text-xs text-slate-500 font-mono mt-0.5">
            Real-time threat monitoring · Last refresh: {lastRefresh.toLocaleTimeString()}
          </p>
        </div>
        <button
          onClick={refresh}
          className="flex items-center gap-2 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg text-xs font-mono text-slate-400 transition-colors"
        >
          <RefreshCw size={13} />
          Refresh
        </button>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <StatCard title="Total Alerts"    value={stats?.total_alerts ?? 0}   icon={ShieldAlert}   color="cyan" />
        <StatCard title="Critical"        value={stats?.critical ?? 0}        icon={AlertTriangle} color="red"    pulse={stats?.critical > 0} />
        <StatCard title="High"            value={stats?.high ?? 0}            icon={AlertTriangle} color="orange" />
        <StatCard title="Last 24h"        value={stats?.alerts_24h ?? 0}      icon={TrendingUp}    color="purple" />
        <StatCard title="Active Hosts"    value={stats?.active_hosts ?? 0}    icon={Server}        color="green" />
        <StatCard title="Unacked"         value={stats?.unacknowledged ?? 0}  icon={Activity}      color="yellow" pulse={stats?.unacknowledged > 0} />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Severity Trend */}
        <Panel title="7-Day Alert Trend" className="lg:col-span-2">
          <div className="p-4 h-52">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stats?.severity_trend || []} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                <defs>
                  {Object.entries(COLORS).map(([key, color]) => (
                    <linearGradient key={key} id={`grad-${key}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={color} stopOpacity={0.25} />
                      <stop offset="95%" stopColor={color} stopOpacity={0} />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="date" tick={{ fill: '#475569', fontSize: 10, fontFamily: 'monospace' }} />
                <YAxis tick={{ fill: '#475569', fontSize: 10, fontFamily: 'monospace' }} />
                <Tooltip content={<CustomTooltip />} />
                {Object.entries(COLORS).map(([key, color]) => (
                  <Area key={key} type="monotone" dataKey={key} stroke={color} strokeWidth={1.5}
                    fill={`url(#grad-${key})`} dot={false} />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        {/* Pie */}
        <Panel title="Severity Distribution">
          <div className="p-4 h-52">
            {pieData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={pieData} cx="50%" cy="50%" innerRadius={45} outerRadius={75}
                    paddingAngle={3} dataKey="value">
                    {pieData.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]}
                        stroke="rgba(0,0,0,0.3)" strokeWidth={1} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v, n) => [v, n]} contentStyle={{
                    background: '#0f172a', border: '1px solid #334155',
                    borderRadius: '8px', fontSize: '12px', fontFamily: 'monospace'
                  }} />
                  <Legend iconType="circle" iconSize={8}
                    formatter={(v) => <span className="text-xs font-mono text-slate-400">{v}</span>} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center">
                <p className="text-slate-600 font-mono text-xs">No alert data yet</p>
              </div>
            )}
          </div>
        </Panel>
      </div>

      {/* Bottom Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Alert Types Bar */}
        <Panel title="Top Alert Types">
          <div className="p-4 h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={(stats?.alert_types || []).slice(0, 6)}
                margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="type" tick={{ fill: '#475569', fontSize: 9, fontFamily: 'monospace' }}
                  interval={0} angle={-20} textAnchor="end" height={40} />
                <YAxis tick={{ fill: '#475569', fontSize: 10, fontFamily: 'monospace' }} />
                <Tooltip contentStyle={{
                  background: '#0f172a', border: '1px solid #334155',
                  borderRadius: '8px', fontSize: '12px', fontFamily: 'monospace'
                }} />
                <Bar dataKey="count" fill="#06b6d4" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        {/* Latest Alerts */}
        <Panel
          title="Latest Alerts"
          action={
            <Link to="/alerts" className="text-xs font-mono text-cyan-500 hover:text-cyan-400 flex items-center gap-1">
              View all <ChevronRight size={12} />
            </Link>
          }
        >
          <div className="divide-y divide-slate-800/60">
            {latestAlerts.length === 0 ? (
              <p className="px-5 py-8 text-center text-slate-600 font-mono text-xs">Awaiting alerts…</p>
            ) : (
              latestAlerts.slice(0, 6).map((alert) => (
                <Link
                  key={alert.id}
                  to={`/alerts/${alert.id}`}
                  className="flex items-start gap-3 px-5 py-3 hover:bg-slate-800/30 transition-colors group"
                >
                  <SeverityBadge severity={alert.severity} />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-slate-200 font-mono truncate group-hover:text-white">
                      {alert.alert_type}
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono mt-0.5 truncate">{alert.host}</p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <TimeAgo timestamp={alert.timestamp} />
                    {alert.mitre_id && (
                      <p className="text-[10px] text-purple-500 font-mono mt-0.5">{alert.mitre_id}</p>
                    )}
                  </div>
                </Link>
              ))
            )}
          </div>
        </Panel>
      </div>

      {/* MITRE Breakdown */}
      {stats?.top_mitre?.length > 0 && (
        <Panel title="MITRE ATT&CK Coverage">
          <div className="p-4 flex flex-wrap gap-2">
            {stats.top_mitre.map(({ id, tactic, count }) => (
              <div key={id}
                className="flex items-center gap-2 px-3 py-1.5 bg-purple-500/5 border border-purple-500/20 rounded-lg">
                <MitreTag id={id} tactic={tactic} />
                <span className="text-xs font-mono text-slate-500">×{count}</span>
              </div>
            ))}
          </div>
        </Panel>
      )}
    </div>
  );
}
