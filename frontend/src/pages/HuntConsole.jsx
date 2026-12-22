import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Bookmark, ChevronDown, ChevronRight, Download, Search, Trash2 } from 'lucide-react';
import { BarChart, Bar, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { getLogDetail, hunt, huntGroups } from '../services/api';
import { EVENT_NAMES, GROUP_FIELDS, HUNTS, RANGES, SYNTAX } from '../hunts';
import { EmptyState, MitreTag, Panel, Segmented, SeverityBadge, Spinner, TimeAgo } from '../components/ui';

const SAVED_KEY = 'threathunter-saved-hunts';
const ROWS = 100;
const fileName = (path) => (path || '').split('\\').pop();
const clock = (iso) => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

function loadSaved() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVED_KEY));
    return Array.isArray(saved) ? saved.filter(s => typeof s === 'string') : [];
  } catch {
    return [];
  }
}

function term(field, value) {
  const text = String(value);
  return /^[\w.:-]+$/.test(text) ? `${field}:${text}` : `${field}:"${text.replace(/"/g, '*')}"`;
}

function downloadCsv(name, header, rows) {
  const cell = (value) => {
    let text = String(value ?? '');
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`; // Stops a spreadsheet from running it as a formula.
    return `"${text.replace(/"/g, '""')}"`;
  };
  const csv = [header, ...rows].map(row => row.map(cell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function BarTip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const { time, count } = payload[0].payload;
  return (
    <div className="rounded-lg border border-line bg-raised px-3 py-2 text-sm text-ink">
      <span className="font-mono text-xs text-muted">{clock(time)}</span> {count} event{count === 1 ? '' : 's'}
    </div>
  );
}

function Pivot({ label, field, value, onFilter }) {
  if (value === null || value === undefined || value === '') return null;
  return (
    <div className="flex flex-col gap-1 border-b border-line py-2.5 sm:flex-row sm:items-center sm:gap-4">
      <dt className="w-36 flex-shrink-0 text-sm text-muted">{label}</dt>
      <dd className="min-w-0 flex-1 break-all font-mono text-xs text-ink">{value}</dd>
      <dd className="flex flex-shrink-0 gap-4 text-sm">
        <button type="button" className="py-1 text-accent hover:underline" onClick={() => onFilter(term(field, value))}
          aria-label={`Show only this ${label.toLowerCase()}`}>Only this</button>
        <button type="button" className="py-1 text-accent hover:underline" onClick={() => onFilter(`!${term(field, value)}`)}
          aria-label={`Hide this ${label.toLowerCase()}`}>Hide</button>
      </dd>
    </div>
  );
}

function EventDetail({ log, onFilter, onAround }) {
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let current = true;
    getLogDetail(log.id).then(d => current && setDetail(d)).catch(() => current && setError(true));
    return () => { current = false; };
  }, [log.id]);

  return (
    <div className="space-y-4 bg-ground p-4 md:p-5">
      <dl>
        <Pivot label="Program" field="process" value={log.process} onFilter={onFilter} />
        <Pivot label="Started by" field="parent" value={log.parent_process} onFilter={onFilter} />
        <Pivot label="User" field="user" value={log.user} onFilter={onFilter} />
        <Pivot label="Source address" field="ip" value={log.src_ip} onFilter={onFilter} />
        <Pivot label="Destination" field="ip" value={log.dst_ip} onFilter={onFilter} />
        <Pivot label="Port" field="port" value={log.dst_port} onFilter={onFilter} />
        <Pivot label="Event ID" field="event" value={log.event_id} onFilter={onFilter} />
      </dl>
      {log.command_line && (
        <div>
          <h3 className="mb-2 text-sm font-semibold">Command or script</h3>
          <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-line bg-surface p-3 font-mono text-xs">{log.command_line}</pre>
        </div>
      )}
      {detail?.alerts.length > 0 && (
        <ul className="space-y-2">
          {detail.alerts.map(a => (
            <li key={a.id} className="flex flex-wrap items-center gap-3 text-sm">
              <SeverityBadge severity={a.severity} />
              <Link to={`/alerts/${a.id}`} className="font-medium text-accent hover:underline">Raised the alert {a.alert_type}</Link>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn" onClick={() => onAround(log.timestamp)}>Show 5 minutes before and after</button>
        <span className="font-mono text-xs text-muted">{new Date(log.timestamp).toLocaleString()}</span>
      </div>
      {error ? <p className="text-sm text-critical">The raw event could not be loaded.</p> : detail && (
        <details>
          <summary className="cursor-pointer py-1 text-sm text-muted hover:text-ink">Raw event</summary>
          <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-line bg-surface p-3 font-mono text-xs">{JSON.stringify(detail.raw, null, 2)}</pre>
        </details>
      )}
    </div>
  );
}

function EventRows({ logs, onFilter, onAround }) {
  const [open, setOpen] = useState(null);
  const [shown, setShown] = useState(ROWS);
  return (
    <>
      <ul className="divide-y divide-line">
        {logs.slice(0, shown).map(log => {
          const expanded = open === log.id;
          const Icon = expanded ? ChevronDown : ChevronRight;
          const target = log.dst_ip ? `${log.dst_ip}${log.dst_port ? ` port ${log.dst_port}` : ''}` : log.command_line;
          return (
            <li key={log.id}>
              <button type="button" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : log.id)}
                className="grid w-full grid-cols-[20px_minmax(0,1fr)] items-center gap-x-3 gap-y-0.5 px-4 py-3 text-left text-sm transition-colors duration-150 hover:bg-raised md:grid-cols-[20px_84px_150px_minmax(0,190px)_minmax(0,1fr)]">
                <Icon size={16} className="text-muted" aria-hidden="true" />
                <TimeAgo timestamp={log.timestamp} />
                <span className="col-start-2 text-muted md:col-start-auto">{EVENT_NAMES[log.event_id] || `Event ${log.event_id}`}</span>
                <span className="col-start-2 truncate font-medium md:col-start-auto">{fileName(log.process) || log.user || 'Unknown'}</span>
                <span className="col-start-2 truncate font-mono text-xs text-muted md:col-start-auto">{target}</span>
              </button>
              {expanded && <EventDetail log={log} onFilter={onFilter} onAround={onAround} />}
            </li>
          );
        })}
      </ul>
      {logs.length > shown && (
        <div className="border-t border-line p-4">
          <button type="button" className="btn" onClick={() => setShown(shown + ROWS)}>Show {Math.min(ROWS, logs.length - shown)} more</button>
        </div>
      )}
    </>
  );
}

function AlertRows({ alerts }) {
  return (
    <ul className="divide-y divide-line">
      {alerts.map(a => (
        <li key={a.id} className="px-5 py-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <SeverityBadge severity={a.severity} />
            <Link to={`/alerts/${a.id}`} className="font-semibold hover:text-accent hover:underline">{a.alert_type}</Link>
            <MitreTag id={a.mitre_id} tactic={a.mitre_tactic} />
            <TimeAgo timestamp={a.timestamp} />
          </div>
          <p className="mt-1.5 line-clamp-2 break-words text-sm text-muted">{a.description}</p>
        </li>
      ))}
    </ul>
  );
}

function GroupRows({ data, onFilter }) {
  const fields = GROUP_FIELDS.find(g => g.value === data.by).fields;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-muted">
          <tr className="border-b border-line">
            {['Events', data.by === 'parent_child' ? 'Parent, then program' : 'Value', 'First seen', 'Last seen', ''].map(h => (
              <th key={h || 'action'} scope="col" className="whitespace-nowrap px-5 py-3 font-medium">{h || <span className="sr-only">Action</span>}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {data.groups.map(g => (
            <tr key={g.values.join('|')} className="hover:bg-raised">
              <td className="px-5 py-3 font-mono font-semibold">{g.count}</td>
              <td className="min-w-[260px] px-5 py-3">
                {g.values.map((v, i) => (
                  <div key={fields[i]} className={i ? 'mt-1 border-l border-line pl-3' : ''}>
                    {['process', 'parent'].includes(fields[i]) && <span className="block font-medium">{fileName(v)}</span>}
                    <span className="line-clamp-2 break-all font-mono text-xs text-muted">{v}</span>
                  </div>
                ))}
              </td>
              <td className="px-5 py-3"><TimeAgo timestamp={g.first_seen} /></td>
              <td className="px-5 py-3"><TimeAgo timestamp={g.last_seen} /></td>
              <td className="whitespace-nowrap px-5 py-3">
                <button type="button" className="py-1 text-accent hover:underline"
                  onClick={() => onFilter(g.values.map((v, i) => term(fields[i], String(v).slice(0, 300))).join(' '), 'events')}>
                  Show events
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function HuntConsole() {
  const [params, setParams] = useSearchParams();
  const active = params.has('q');
  const q = params.get('q') || '';
  const from = params.get('from');
  const to = params.get('to');
  const range = RANGES.some(r => r.value === params.get('range')) ? params.get('range') : '24';
  const view = ['events', 'alerts', 'groups'].includes(params.get('view')) ? params.get('view') : 'events';
  const by = GROUP_FIELDS.some(g => g.value === params.get('by')) ? params.get('by') : 'process';
  const order = params.get('order') === 'common' ? 'common' : 'rare';
  const guide = HUNTS.find(h => h.id === params.get('hunt'));

  const [draft, setDraft] = useState(q);
  const [run, setRun] = useState(0);
  const [results, setResults] = useState(null);
  const [groups, setGroups] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(loadSaved);
  const input = useRef(null);

  useEffect(() => { setDraft(q); }, [q]);

  // The address holds the whole hunt, so Back, Refresh and bookmarks work.
  const go = (changes, keep = true) => {
    const next = { ...(keep ? Object.fromEntries(params) : {}), ...changes };
    setParams(Object.fromEntries(Object.entries(next).filter(([, v]) => v !== null)));
    setRun(n => n + 1);
  };

  const addFilter = (text, nextView = view) => go({ q: q.includes(text) ? q : `${q} ${text}`.trim(), view: nextView, hunt: null });

  const around = (timestamp) => {
    const t = new Date(timestamp).getTime();
    go({ q: '', view: 'events', from: new Date(t - 300000).toISOString(), to: new Date(t + 300000).toISOString() }, false);
  };

  useEffect(() => {
    if (!active) {
      setResults(null);
      setError('');
      return undefined;
    }
    let current = true;
    const body = {
      query: q,
      start_time: from || new Date(Date.now() - Number(range) * 3600000).toISOString(),
      ...(to ? { end_time: to } : {}),
    };
    setLoading(true);
    Promise.all([hunt(body), view === 'groups' ? huntGroups({ ...body, by, order }) : null])
      .then(([found, grouped]) => {
        if (!current) return;
        setResults(found);
        setGroups(grouped && { ...grouped, by });
        setError('');
      })
      .catch((e) => {
        if (!current) return;
        const detail = e.response?.status === 422 && e.response.data?.detail;
        setResults(null);
        setError(typeof detail === 'string' ? detail : 'The search failed. Close the server window and start the platform again.');
      })
      .finally(() => current && setLoading(false));
    return () => { current = false; };
  }, [active, q, range, from, to, view, by, order, run]);

  const save = (list) => {
    setSaved(list);
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify(list));
    } catch {
      setError('Your browser did not allow the hunt to be saved.');
    }
  };

  const exportCsv = () => {
    const day = new Date().toISOString().slice(0, 10);
    if (view === 'groups') {
      const labels = GROUP_FIELDS.find(g => g.value === groups.by).fields;
      downloadCsv(`hunt-count-${day}.csv`, ['events', ...labels, 'first_seen', 'last_seen'],
        groups.groups.map(g => [g.count, ...g.values, g.first_seen, g.last_seen]));
    } else {
      const fields = view === 'alerts'
        ? ['timestamp', 'severity', 'alert_type', 'mitre_id', 'description', 'host', 'username', 'process', 'command_line']
        : ['timestamp', 'source', 'event_id', 'hostname', 'user', 'process', 'parent_process', 'command_line', 'src_ip', 'dst_ip', 'dst_port'];
      downloadCsv(`hunt-${view}-${day}.csv`, fields, results[view === 'alerts' ? 'alerts' : 'logs'].map(row => fields.map(f => row[f])));
    }
  };

  const shown = !results ? 0 : view === 'groups' ? groups?.groups.length || 0 : results[view === 'alerts' ? 'alerts' : 'logs'].length;
  const total = !results ? 0 : view === 'groups' ? groups?.total || 0 : results[view === 'alerts' ? 'total_alerts' : 'total_logs'];
  const text = draft.trim();

  return (
    <div className="page">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">Hunt Console</h1>
        {active && <button type="button" className="btn" onClick={() => { setParams({}); setDraft(''); }}>All guided hunts</button>}
      </div>

      <Panel>
        <form className="space-y-3 p-4 md:p-5" onSubmit={(e) => { e.preventDefault(); go({ q: text, hunt: text === q ? params.get('hunt') : null }); }}>
          <div className="flex flex-col gap-3 md:flex-row">
            <input ref={input} type="text" value={draft} onChange={e => setDraft(e.target.value)} spellCheck="false" autoComplete="off"
              aria-label="Hunt query" placeholder="process:powershell.exe !parent:explorer.exe" className="field min-w-0 flex-shrink-0 font-mono md:flex-1 md:flex-shrink" />
            <select aria-label="Time range" className="field" value={from ? 'custom' : range}
              onChange={e => (active ? go({ range: e.target.value, from: null, to: null }) : setParams({ range: e.target.value }))}>
              {from && <option value="custom" disabled>{clock(from)} to {to ? clock(to) : 'now'}</option>}
              {RANGES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
            <button type="submit" className="btn-primary" disabled={loading}><Search size={16} aria-hidden="true" /> Hunt</button>
            <button type="button" className="btn" disabled={!text || saved.includes(text)} onClick={() => save([text, ...saved].slice(0, 20))}>
              <Bookmark size={16} aria-hidden="true" /> {text && saved.includes(text) ? 'Saved' : 'Save'}
            </button>
          </div>
          <details>
            <summary className="cursor-pointer py-1 text-sm text-muted hover:text-ink">How to write a query</summary>
            <p className="mt-2 text-sm text-muted">Words are searched everywhere, and all of them must match. Click a field to add it.</p>
            <ul className="mt-3 grid gap-x-8 gap-y-1 md:grid-cols-2 xl:grid-cols-3">
              {SYNTAX.map(s => (
                <li key={s.insert}>
                  <button type="button" className="w-full py-1.5 text-left hover:underline"
                    onClick={() => { setDraft(d => `${d.trimEnd()} ${s.insert}`.trimStart()); input.current.focus(); }}>
                    <span className="block font-mono text-sm text-accent">{s.example}</span>
                    <span className="block text-sm text-muted">{s.text}</span>
                  </button>
                </li>
              ))}
            </ul>
          </details>
        </form>
      </Panel>

      {error && <p role="alert" className="text-sm text-critical">{error}</p>}

      {!active && (
        <>
          {saved.length > 0 && (
            <Panel title="Saved hunts">
              <ul className="divide-y divide-line px-5">
                {saved.map(s => (
                  <li key={s} className="flex items-center gap-3 py-1.5">
                    <button type="button" className="min-w-0 flex-1 truncate py-2 text-left font-mono text-sm text-accent hover:underline" onClick={() => go({ q: s })}>{s}</button>
                    <button type="button" aria-label={`Delete saved hunt ${s}`} className="flex h-10 w-10 items-center justify-center rounded-lg text-muted hover:text-critical"
                      onClick={() => save(saved.filter(x => x !== s))}><Trash2 size={16} /></button>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          <section>
            <h2 className="text-lg font-semibold">Guided hunts</h2>
            <p className="mt-1 text-sm text-muted">Pick a question. Each hunt searches your events and tells you what to look for.</p>
            <ul className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {HUNTS.map(h => (
                <li key={h.id}>
                  <button type="button" onClick={() => go({ q: h.query, view: h.view, by: h.by || null, order: null, hunt: h.id })}
                    className="flex h-full w-full flex-col rounded-xl border border-line bg-surface p-5 text-left transition-colors duration-150 hover:border-accent active:bg-raised">
                    <span className="font-semibold text-ink">{h.title}</span>
                    <span className="mt-1 flex-1 text-sm text-muted">{h.question}</span>
                    <span className="mt-4"><MitreTag id={h.mitre} /></span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      {active && guide && (
        <section className="rounded-xl border border-line bg-surface p-5">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-semibold">{guide.question}</h2>
            <a href={`https://attack.mitre.org/techniques/${guide.mitre.replace('.', '/')}`} target="_blank" rel="noreferrer" aria-label={`${guide.mitre} on MITRE ATT&CK`}>
              <MitreTag id={guide.mitre} />
            </a>
          </div>
          <p className="mt-2 max-w-3xl text-sm text-muted">{guide.look}</p>
        </section>
      )}

      {active && !results && loading && <div className="flex justify-center py-16"><Spinner size="lg" /></div>}

      {active && results && (
        <Panel className={loading ? 'opacity-70' : ''}>
          {results.histogram?.length > 0 && (
            <div className="h-28 border-b border-line px-4 pt-3" role="img" aria-label="Matching events over time">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={results.histogram} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
                  <XAxis dataKey="time" tickFormatter={clock} tick={{ fill: 'rgb(var(--muted))', fontSize: 12 }} tickLine={false} axisLine={false} minTickGap={60} />
                  <Tooltip content={<BarTip />} cursor={{ fill: 'rgb(var(--raised))' }} />
                  <Bar dataKey="count" fill="rgb(var(--accent))" isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
            <Segmented label="Results" value={view} onChange={v => go({ view: v })} options={[
              { value: 'events', label: `Events ${results.total_logs}` },
              { value: 'alerts', label: `Alerts ${results.total_alerts}` },
              { value: 'groups', label: 'Count' },
            ]} />
            {view === 'groups' && (
              <>
                <select aria-label="Count by" className="field" value={by} onChange={e => go({ by: e.target.value })}>
                  {GROUP_FIELDS.map(g => <option key={g.value} value={g.value}>{g.label}</option>)}
                </select>
                <select aria-label="Order" className="field" value={order} onChange={e => go({ order: e.target.value })}>
                  <option value="rare">Rarest first</option>
                  <option value="common">Most common first</option>
                </select>
              </>
            )}
            <span className="flex-1 text-sm text-muted">{total > shown && shown > 0 ? `First ${shown} of ${total}` : ''}</span>
            <button type="button" className="btn" disabled={!shown} onClick={exportCsv}><Download size={16} aria-hidden="true" /> Export CSV</button>
          </div>
          {shown === 0 ? (!loading && <EmptyState message="Nothing matched. For a hunt that is often good news. Try a longer time range to be sure." icon={Search} />)
            : view === 'groups' ? <GroupRows data={groups} onFilter={addFilter} />
            : view === 'alerts' ? <AlertRows alerts={results.alerts} />
            : <EventRows key={`${q}|${from}|${range}|${run}`} logs={results.logs} onFilter={addFilter} onAround={around} />}
        </Panel>
      )}
    </div>
  );
}
