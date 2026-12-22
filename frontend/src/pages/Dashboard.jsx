import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { ArrowRight, CheckCircle, Columns, List, RefreshCw } from 'lucide-react';
import { getStats, getAlerts, acknowledgeAlert } from '../services/api';
import useSetting from '../hooks/useSetting';
import { EmptyState, MitreTag, Panel, Segmented, SeverityBadge, Spinner, TimeAgo } from '../components/ui';

const SEVERITIES = [
  { key: 'CRITICAL', name: 'Critical', color: 'rgb(var(--critical))', fill: 'bg-critical' },
  { key: 'HIGH',     name: 'High',     color: 'rgb(var(--high))',     fill: 'bg-high' },
  { key: 'MEDIUM',   name: 'Medium',   color: 'rgb(var(--medium))',   fill: 'bg-medium' },
  { key: 'LOW',      name: 'Low',      color: 'rgb(var(--low))',      fill: 'bg-low' },
];

const LAYOUTS = [
  { value: 'review', label: 'Review first', icon: List },
  { value: 'overview', label: 'Overview', icon: Columns },
];

const SOURCE_NAMES = {
  sysmon: 'Sysmon',
  security: 'Security log',
  system: 'System log',
  powershell: 'PowerShell log',
  defender: 'Microsoft Defender',
  'live activity': 'Live activity',
};

const REVIEW_LIMIT = 6;
const TICK = { fill: 'rgb(var(--muted))', fontSize: 12 };
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const rows = payload.filter(p => p.value > 0);
  return (
    <div className="rounded-lg border border-line bg-raised p-3 text-sm text-ink">
      <p className="font-mono text-xs text-muted">{label}</p>
      {rows.length === 0 && <p className="mt-1">No alerts</p>}
      {rows.map(p => (
        <p key={p.name} className="mt-1 flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          {p.name} <span className="font-mono">{p.value}</span>
        </p>
      ))}
    </div>
  );
}

function TrendChart({ data, className }) {
  return (
    <div className={`p-4 ${className}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 5, right: 5, left: -24, bottom: 0 }}>
          <CartesianGrid stroke="rgb(var(--line))" vertical={false} />
          <XAxis dataKey="date" tick={TICK} tickLine={false} axisLine={false} />
          <YAxis allowDecimals={false} tick={TICK} tickLine={false} axisLine={false} />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgb(var(--raised))' }} />
          {[...SEVERITIES].reverse().map(s => (
            <Bar key={s.key} dataKey={s.key} name={s.name} stackId="alerts" fill={s.color} maxBarSize={48} isAnimationActive={false} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function SourceHealth({ collector, online }) {
  const channels = collector?.channels || [];
  return (
    <Panel title="Data sources">
      {channels.length === 0 ? (
        <p className="px-5 py-6 text-sm text-muted">No source information yet.</p>
      ) : (
        <ul className="divide-y divide-line px-5">
          {channels.map(c => (
            <li key={c.name} className="flex min-h-[44px] items-center justify-between gap-3 py-2 text-sm">
              <span>{SOURCE_NAMES[c.name] || c.name}</span>
              <span className={`text-right ${!online ? 'text-muted' : c.ok ? 'text-healthy' : 'text-medium'}`}>
                {!online ? 'Unknown' : c.ok ? 'Working' : c.error[0].toUpperCase() + c.error.slice(1)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function AlertTypes({ types }) {
  const top = types.slice(0, 6);
  const max = Math.max(1, ...top.map(t => t.count));
  return (
    <Panel title="Top alert types">
      {top.length === 0 ? <p className="px-5 py-6 text-sm text-muted">No alerts yet.</p> : (
        <ul className="space-y-4 p-5">
          {top.map(({ type, count }) => (
            <li key={type}>
              <div className="flex justify-between gap-3 text-sm">
                <span>{type}</span>
                <span className="font-mono">{count}</span>
              </div>
              <div className="mt-1.5 h-2 rounded bg-raised">
                <div className="h-2 rounded bg-accent" style={{ width: `${(count / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function SeverityBar({ counts }) {
  const shown = SEVERITIES.filter(s => counts[s.key] > 0);
  if (shown.length === 0) return null;
  return (
    <div>
      <div className="flex h-2.5 gap-0.5 overflow-hidden rounded" aria-hidden="true">
        {shown.map(s => <div key={s.key} className={s.fill} style={{ flexGrow: counts[s.key] }} />)}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
        {shown.map(s => (
          <li key={s.key} className="flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${s.fill}`} aria-hidden="true" />
            {s.name} <span className="font-mono text-ink">{counts[s.key]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ReviewRow({ alert, onAck, busy }) {
  return (
    <li className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <SeverityBadge severity={alert.severity} />
          <Link to={`/alerts/${alert.id}`} className="font-semibold text-ink hover:text-accent hover:underline">{alert.alert_type}</Link>
          <TimeAgo timestamp={alert.timestamp} />
        </div>
        <p className="mt-1.5 line-clamp-2 break-words text-sm text-muted">{alert.description}</p>
      </div>
      <button type="button" className="btn" disabled={busy} onClick={() => onAck(alert.id)}
        aria-label={`Acknowledge ${alert.alert_type}, alert ${alert.id}`}>
        <CheckCircle size={16} aria-hidden="true" /> Acknowledge
      </button>
    </li>
  );
}

function ReviewLayout({ data, collector, online, onAck, busy }) {
  const { stats, review, counts, waiting } = data;
  return (
    <>
      <dl className="flex flex-wrap gap-x-8 gap-y-3 rounded-xl border border-line bg-surface px-5 py-4">
        {[['To review', waiting], ['Critical to review', counts.CRITICAL], ['Last 24 hours', stats.alerts_24h], ['All alerts', stats.total_alerts], ['Active hosts', stats.active_hosts]].map(([label, value]) => (
          <div key={label} className="flex items-baseline gap-2">
            <dd className={`order-1 font-mono text-lg font-semibold ${label === 'Critical to review' && value > 0 ? 'text-critical' : 'text-ink'}`}>{value ?? 0}</dd>
            <dt className="text-sm text-muted">{label}</dt>
          </div>
        ))}
      </dl>
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-3">
        <Panel title="Needs review" className="xl:col-span-2"
          action={<Link to="/alerts" className="py-2 text-sm font-medium text-accent hover:underline">View all alerts</Link>}>
          {review.length === 0 ? <EmptyState message="Every alert has been reviewed." icon={CheckCircle} /> : (
            <ul className="divide-y divide-line">
              {review.map(a => <ReviewRow key={a.id} alert={a} onAck={onAck} busy={busy === a.id} />)}
            </ul>
          )}
          {waiting > review.length && (
            <p className="border-t border-line px-5 py-3 text-sm text-muted">
              Showing the {review.length} most serious of {waiting}.
            </p>
          )}
        </Panel>
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-1">
          <SourceHealth collector={collector} online={online} />
          <AlertTypes types={stats.alert_types || []} />
        </div>
      </div>
      <Panel title="Alerts in the last 7 days">
        <TrendChart data={stats.severity_trend || []} className="h-44" />
      </Panel>
    </>
  );
}

function OverviewLayout({ data, collector, online }) {
  const { stats, latest, counts, waiting } = data;
  const headline = counts.CRITICAL > 0
    ? `${plural(counts.CRITICAL, 'critical alert')} ${counts.CRITICAL === 1 ? 'needs' : 'need'} review`
    : waiting > 0 ? `${plural(waiting, 'alert')} to review, none critical`
    : 'Every alert has been reviewed';
  return (
    <>
      <section className="flex flex-col gap-5 rounded-xl border border-line bg-surface p-5 md:p-6 lg:flex-row lg:items-center">
        <div className="flex-1">
          <h2 className="text-2xl font-bold md:text-3xl">{headline}</h2>
          <p className="mt-1 text-sm text-muted">
            {plural(waiting, 'alert')} waiting, {stats.alerts_24h ?? 0} raised in the last 24 hours on {plural(stats.active_hosts ?? 0, 'active host')}
          </p>
        </div>
        {waiting > 0 && <div className="w-full lg:w-72"><SeverityBar counts={counts} /></div>}
        <Link to="/alerts" className="btn-primary">
          {waiting > 0 ? 'Review alerts' : 'View alerts'} <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </section>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Panel title="Alerts in the last 7 days" className="xl:col-span-2">
          <TrendChart data={stats.severity_trend || []} className="h-72" />
        </Panel>
        <SourceHealth collector={collector} online={online} />
      </div>
      <Panel title="Latest alerts"
        action={<Link to="/alerts" className="py-2 text-sm font-medium text-accent hover:underline">View all alerts</Link>}>
        {latest.length === 0 ? <EmptyState message="No alerts yet." /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-muted">
                <tr className="border-b border-line">
                  {['Severity', 'Type', 'Host', 'MITRE', 'Status', 'Time'].map(h => <th key={h} scope="col" className="whitespace-nowrap px-5 py-3 font-medium">{h}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {latest.map(a => (
                  <tr key={a.id} className="transition-colors duration-150 hover:bg-raised">
                    <td className="px-5 py-3"><SeverityBadge severity={a.severity} /></td>
                    <td className="whitespace-nowrap px-5 py-3"><Link to={`/alerts/${a.id}`} className="font-medium hover:text-accent hover:underline">{a.alert_type}</Link></td>
                    <td className="whitespace-nowrap px-5 py-3 font-mono text-xs text-muted">{a.host}</td>
                    <td className="px-5 py-3"><MitreTag id={a.mitre_id} /></td>
                    <td className="whitespace-nowrap px-5 py-3 text-muted">{a.acknowledged ? 'Reviewed' : 'To review'}</td>
                    <td className="px-5 py-3"><TimeAgo timestamp={a.timestamp} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <AlertTypes types={stats.alert_types || []} />
        <Panel title="MITRE ATT&CK techniques">
          {!stats.top_mitre?.length ? <p className="px-5 py-6 text-sm text-muted">No techniques seen yet.</p> : (
            <ul className="divide-y divide-line px-5">
              {stats.top_mitre.map(({ id, tactic, count }) => (
                <li key={id} className="flex min-h-[48px] items-center justify-between gap-3 py-2 text-sm">
                  <MitreTag id={id} tactic={tactic} />
                  <span className="font-mono">{count}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}

export default function Dashboard({ collector, online, onChange }) {
  const [layout, setLayout] = useSetting('layout', ['review', 'overview']);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(null);
  const [lastRefresh, setLastRefresh] = useState(null);

  const refresh = useCallback(async () => {
    try {
      const [stats, latest, ...open] = await Promise.all([
        getStats(),
        getAlerts({ limit: REVIEW_LIMIT }),
        ...SEVERITIES.map(s => getAlerts({ limit: REVIEW_LIMIT, severity: s.key, acknowledged: false })),
      ]);
      const counts = Object.fromEntries(SEVERITIES.map((s, i) => [s.key, open[i].total || 0]));
      setData({
        stats,
        latest: latest.alerts || [],
        review: open.flatMap(o => o.alerts || []).slice(0, REVIEW_LIMIT),
        counts,
        waiting: Object.values(counts).reduce((a, b) => a + b, 0),
      });
      setLastRefresh(new Date());
      setError('');
    } catch {
      setError('Could not load the latest data. Check that the server window is still open.');
    }
  }, []);

  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, 8000);
    return () => clearInterval(interval);
  }, [refresh]);

  const acknowledge = async (id) => {
    setBusy(id);
    try {
      await acknowledgeAlert(id, true);
      await refresh();
      onChange?.();
    } catch {
      setError('Could not acknowledge the alert. Try again.');
    } finally {
      setBusy(null);
    }
  };

  const Layout = layout === 'review' ? ReviewLayout : OverviewLayout;

  return (
    <div className="page">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Dashboard</h1>
          {lastRefresh && <p className="mt-0.5 text-sm text-muted">Updated <span className="font-mono text-xs">{lastRefresh.toLocaleTimeString()}</span></p>}
        </div>
        <div className="flex flex-wrap gap-3">
          <Segmented label="Dashboard layout" options={LAYOUTS} value={layout} onChange={setLayout} />
          <button type="button" onClick={refresh} className="btn"><RefreshCw size={16} aria-hidden="true" /> Refresh</button>
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-critical">{error}</p>}
      {data ? <Layout data={data} collector={collector} online={online} onAck={acknowledge} busy={busy} />
        : !error && <div className="flex justify-center py-24"><Spinner size="lg" /></div>}
    </div>
  );
}
