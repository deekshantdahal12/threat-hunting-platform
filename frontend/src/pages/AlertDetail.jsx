import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Search, Terminal, Shield, CheckCircle, AlertTriangle } from 'lucide-react';
import { getAlertDetail, acknowledgeAlert } from '../services/api';
import { SeverityBadge, MitreTag, Panel, Spinner } from '../components/ui';

function InfoRow({ label, value, mono = true }) {
  if (!value) return null;
  return (
    <div className="flex items-start gap-4 py-2.5 border-b border-line last:border-0">
      <span className="text-sm text-muted w-32 flex-shrink-0 pt-0.5">{label}</span>
      <span className={`text-sm text-ink break-all ${mono ? 'font-mono' : ''}`}>{value}</span>
    </div>
  );
}

function ProcessTreeNode({ label, process, depth = 0, isLast = false }) {
  const connector = depth === 0 ? '' : isLast ? '└─ ' : '├─ ';
  return (
    <div className="text-sm" style={{ paddingLeft: depth * 20 }}>
      <div className="flex items-center gap-2 py-1">
        <span className="text-muted">{connector}</span>
        <div className={`flex items-center gap-2 px-2.5 py-1.5 rounded border ${
          depth === 0
            ? 'bg-low/10 border-low/20 text-low'
            : 'bg-high/10 border-high/20 text-high'
        }`}>
          <Terminal size={11} />
          <span>{process || label}</span>
        </div>
      </div>
    </div>
  );
}

export default function AlertDetail({ onChange }) {
  const { id } = useParams();
  const [alert, setAlert] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [ackError, setAckError] = useState('');

  useEffect(() => {
    getAlertDetail(id)
      .then(setAlert)
      .catch(() => setError('Alert not found'))
      .finally(() => setLoading(false));
  }, [id]);

  const handleAck = async () => {
    try {
      await acknowledgeAlert(id, !alert.acknowledged);
      setAlert(a => ({ ...a, acknowledged: !a.acknowledged }));
      setAckError('');
      onChange?.();
    } catch {
      setAckError('Could not update the alert. Try again.');
    }
  };

  if (loading) return (
    <div className="flex items-center justify-center h-full">
      <Spinner size="lg" />
    </div>
  );

  if (error) return (
    <div className="flex flex-col items-center justify-center h-full gap-3">
      <AlertTriangle size={32} className="text-critical opacity-70" />
      <p className="text-muted">{error}</p>
      <Link to="/alerts" className="text-accent text-sm hover:underline">← Back to Alerts</Link>
    </div>
  );

  const ts = alert.timestamp ? new Date(alert.timestamp) : null;
  const parentProc = alert.raw_log?.parent_process;
  const childProc  = alert.process;

  const SCORE_COLOR =
    alert.score >= 80 ? 'text-critical' :
    alert.score >= 60 ? 'text-high' :
    alert.score >= 30 ? 'text-medium' : 'text-low';

  return (
    <div className="page">
      {/* Back */}
      <Link to="/alerts" className="inline-flex items-center gap-2 text-sm text-muted hover:text-accent transition-colors">
        <ArrowLeft size={13} /> Back to Alerts
      </Link>

      {ackError && <p role="alert" className="text-sm text-critical">{ackError}</p>}

      {/* Title row */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
        <div className="space-y-2">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="page-title">{alert.alert_type}</h1>
            <SeverityBadge severity={alert.severity} />
            <MitreTag id={alert.mitre_id} tactic={alert.mitre_tactic} />
          </div>
          <p className="text-sm text-muted max-w-2xl">{alert.description}</p>
        </div>
        <div className="flex items-center gap-3 flex-shrink-0">
          <div className={`text-center px-4 py-2 rounded-xl border ${
            alert.score >= 80 ? 'bg-critical/10 border-critical/20' : 'bg-raised border-line'
          }`}>
            <p className="text-sm text-muted">Score</p>
            <p className={`text-2xl font-bold ${SCORE_COLOR}`}>{Math.round(alert.score)}</p>
          </div>
          <button onClick={handleAck}
            className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm transition-all ${
              alert.acknowledged
                ? 'bg-healthy/10 border-healthy/30 text-healthy hover:bg-critical/10 hover:border-critical/30 hover:text-critical'
                : 'bg-raised border-line text-muted hover:bg-healthy/10 hover:border-healthy/30 hover:text-healthy'
            }`}
          >
            <CheckCircle size={14} />
            {alert.acknowledged ? 'Acknowledged' : 'Acknowledge'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Alert Info */}
        <Panel title="Alert Details">
          <div className="px-5 py-2">
            <InfoRow label="Alert ID"   value={`#${alert.id}`} />
            <InfoRow label="Type" mono={false} value={alert.alert_type} />
            <InfoRow label="Severity" mono={false} value={alert.severity} />
            <InfoRow label="MITRE ID"   value={alert.mitre_id} />
            <InfoRow label="Tactic"     value={alert.mitre_tactic} mono={false} />
            <InfoRow label="Timestamp"  value={ts ? ts.toLocaleString() : alert.timestamp} />
            <InfoRow label="Host"       value={alert.host} />
            <InfoRow label="User"       value={alert.username} />
            <InfoRow label="Status" mono={false} value={alert.acknowledged ? 'Acknowledged' : 'Open'} />
          </div>
        </Panel>

        {/* Process Info */}
        <Panel title="Process Information">
          <div className="px-5 py-2">
            <InfoRow label="Process"    value={alert.process} />
          </div>
          {/* Process Tree */}
          {(parentProc || childProc) && (
            <div className="px-5 pb-4 border-t border-line mt-2 pt-4">
              <p className="text-sm text-muted mb-3">Process Tree</p>
              {parentProc && (
                <ProcessTreeNode depth={0} label="Parent" process={parentProc.split('\\').pop()} />
              )}
              {childProc && (
                <ProcessTreeNode depth={parentProc ? 1 : 0} label="Process"
                  process={childProc.split('\\').pop()} isLast={true} />
              )}
            </div>
          )}
        </Panel>
      </div>

      {ts && (
        <Link className="btn" to={`/hunt?${new URLSearchParams({ q: '', from: new Date(ts.getTime() - 300000).toISOString(), to: new Date(ts.getTime() + 300000).toISOString() })}`}>
          <Search size={16} aria-hidden="true" /> Hunt 5 minutes before and after
        </Link>
      )}

      {/* Command Line */}
      {alert.command_line && (
        <Panel title="Command Line">
          <div className="p-4">
            <div className="bg-ground border border-line rounded-lg p-4 text-sm font-mono text-ink break-all leading-relaxed">
              <span className="text-muted">$ </span>{alert.command_line}
            </div>
          </div>
        </Panel>
      )}

      {/* MITRE Card */}
      {alert.mitre_id && (
        <Panel title="MITRE ATT&CK Context">
          <div className="p-5 space-y-3">
            <div className="flex items-start gap-4">
              <div className="p-3 bg-accent/10 border border-accent/20 rounded-xl">
                <Shield size={24} className="text-accent" />
              </div>
              <div>
                <p className="text-sm font-bold text-ink">{alert.mitre_id}</p>
                <p className="text-sm text-accent">{alert.mitre_tactic}</p>
                <a
                  href={`https://attack.mitre.org/techniques/${alert.mitre_id.replace('.', '/')}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm text-accent hover:underline mt-1 block"
                >
                  View on MITRE ATT&CK →
                </a>
              </div>
            </div>
          </div>
        </Panel>
      )}
    </div>
  );
}
