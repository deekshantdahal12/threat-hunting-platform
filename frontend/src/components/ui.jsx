import React from 'react';

const SEVERITY_STYLES = {
  CRITICAL: 'bg-critical/10 text-critical border-critical/40',
  HIGH:     'bg-high/10 text-high border-high/40',
  MEDIUM:   'bg-medium/10 text-medium border-medium/40',
  LOW:      'bg-low/10 text-low border-low/40',
};

export function SeverityBadge({ severity }) {
  const s = (severity || 'LOW').toUpperCase();
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${SEVERITY_STYLES[s] || SEVERITY_STYLES.LOW}`}>
      {s[0] + s.slice(1).toLowerCase()}
    </span>
  );
}

export function Segmented({ label, options, value, onChange }) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-lg border border-line bg-raised p-0.5">
      {options.map(({ value: v, label: text, icon: Icon }) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}
          className={`inline-flex h-9 items-center gap-2 rounded-md px-3 text-sm font-medium transition-colors duration-150 ${
            value === v ? 'bg-accent text-onaccent' : 'text-muted hover:text-ink'
          }`}>
          {Icon && <Icon size={16} aria-hidden="true" />}
          {text}
        </button>
      ))}
    </div>
  );
}

export function Spinner({ size = 'md' }) {
  const sz = size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-10 w-10' : 'h-6 w-6';
  return <div role="status" aria-label="Loading" className={`${sz} animate-spin rounded-full border-2 border-line border-t-accent`} />;
}

export function EmptyState({ message = 'No data found', icon: Icon }) {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-16 text-center text-muted">
      {Icon && <Icon size={32} className="mb-3" aria-hidden="true" />}
      <p className="text-sm">{message}</p>
    </div>
  );
}

export function Panel({ title, children, className = '', action }) {
  return (
    <section className={`min-w-0 rounded-xl border border-line bg-surface ${className}`}>
      {title && (
        <div className="flex min-h-[52px] items-center justify-between gap-3 border-b border-line px-5 py-2">
          <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function MitreTag({ id, tactic }) {
  if (!id) return null;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-line bg-raised px-2 py-0.5 text-xs text-muted">
      <span className="font-mono text-accent">{id}</span>
      {tactic && <span>{tactic}</span>}
    </span>
  );
}

export function TimeAgo({ timestamp }) {
  if (!timestamp) return <span className="text-muted">None</span>;
  const d = new Date(timestamp);
  const mins = Math.floor((Date.now() - d.getTime()) / 60000);
  const hrs = Math.floor(mins / 60);
  const text = mins < 1 ? 'just now' : mins < 60 ? `${mins}m ago` : hrs < 24 ? `${hrs}h ago` : d.toLocaleDateString();
  return <time dateTime={d.toISOString()} title={d.toLocaleString()} className="whitespace-nowrap font-mono text-xs text-muted">{text}</time>;
}
