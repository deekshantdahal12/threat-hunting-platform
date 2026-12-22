import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Terminal, Shield, CheckCircle, AlertTriangle } from 'lucide-react';
import { getAlertDetail, acknowledgeAlert } from '../services/api';
import { SeverityBadge, MitreTag, Panel, Spinner } from '../components/ui';

function InfoRow({ label, value, mono = true }) {
  if (!value) return null;
  return (
    <div className="flex items-start gap-4 py-2.5 border-b border-slate-800/40 last:border-0">
      <span className="text-xs text-slate-500 font-mono uppercase tracking-widest w-32 flex-shrink-0 pt-0.5">{label}</span>
      <span className={`text-xs text-slate-200 break-all ${mono ? 'font-mono' : ''}`}>{value}</span>
    </div>
  );
}

function ProcessTreeNode({ label, process, depth = 0, isLast = false }) {
  const connector = depth === 0 ? '' : isLast ? '└─ ' : '├─ ';
  return (
    <div className="font-mono text-xs" style={{ paddingLeft: depth * 20 }}>
      <div className="flex items-center gap-2 py-1">
        <span className="text-slate-600">{connector}</span>
        <div className={`flex items-center gap-2 px-2.5 py-1.5 rounded border ${
          depth === 0
            ? 'bg-blue-500/10 border-blue-500/20 text-blue-400'
            : 'bg-orange-500/10 border-orange-500/20 text-orange-400'
        }`}>
          <Terminal size={11} />
          <span>{process || label}</span>
        </div>
      </div>
    </div>
  );
}

export default function AlertDetail() {
  const { id } = useParams();
  const [alert, setAlert] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    getAlertDetail(id)
      .then(setAlert)
      .catch(() => setError('Alert not found'))
      .finally(() => setLoading(false));
  }, [id]);

  const handleAck = async () => {
    await acknowledgeAlert(id, !alert.acknowledged);
    setAlert(a => ({ ...a, acknowledged: !a.acknowledged }));
  };

  if (loading) return (
    <div className="flex items-center justify-center h-full">
      <Spinner size="lg" />
    </div>
  );

  if (error) return (
    <div className="flex flex-col items-center justify-center h-full gap-3">
      <AlertTriangle size={32} className="text-red-400 opacity-50" />
      <p className="text-slate-400 font-mono">{error}</p>
      <Link to="/alerts" className="text-cyan-400 text-sm font-mono hover:underline">← Back to Alerts</Link>
    </div>
  );

  const ts = alert.timestamp ? new Date(alert.timestamp) : null;
  const parentProc = alert.raw_log?.parent_process;
  const childProc  = alert.process;

  const SCORE_COLOR =
    alert.score >= 80 ? 'text-red-400' :
    alert.score >= 60 ? 'text-orange-400' :
    alert.score >= 30 ? 'text-yellow-400' : 'text-blue-400';

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-5">
      {/* Back */}
      <Link to="/alerts" className="inline-flex items-center gap-2 text-xs font-mono text-slate-500 hover:text-cyan-400 transition-colors">
        <ArrowLeft size={13} /> Back to Alerts
      </Link>

      {/* Title row */}
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-xl font-bold text-white font-mono">{alert.alert_type}</h1>
            <SeverityBadge severity={alert.severity} />
            <MitreTag id={alert.mitre_id} tactic={alert.mitre_tactic} />
          </div>
          <p className="text-sm text-slate-400 max-w-2xl">{alert.description}</p>
        </div>
        <div className="flex items-center gap-3 flex-shrink-0">
          <div className={`text-center px-4 py-2 rounded-xl border ${
            alert.score >= 80 ? 'bg-red-500/10 border-red-500/20' : 'bg-slate-800 border-slate-700'
          }`}>
            <p className="text-[10px] font-mono text-slate-500 uppercase tracking-wider">Score</p>
            <p className={`text-2xl font-bold font-mono ${SCORE_COLOR}`}>{Math.round(alert.score)}</p>
          </div>
          <button onClick={handleAck}
            className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-mono transition-all ${
              alert.acknowledged
                ? 'bg-green-500/10 border-green-500/30 text-green-400 hover:bg-red-500/10 hover:border-red-500/30 hover:text-red-400'
                : 'bg-slate-800 border-slate-700 text-slate-400 hover:bg-green-500/10 hover:border-green-500/30 hover:text-green-400'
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
            <InfoRow label="Type"       value={alert.alert_type} />
            <InfoRow label="Severity"   value={alert.severity} />
            <InfoRow label="MITRE ID"   value={alert.mitre_id} />
            <InfoRow label="Tactic"     value={alert.mitre_tactic} mono={false} />
            <InfoRow label="Timestamp"  value={ts ? ts.toLocaleString() : alert.timestamp} />
            <InfoRow label="Host"       value={alert.host} />
            <InfoRow label="User"       value={alert.username} />
            <InfoRow label="Status"     value={alert.acknowledged ? 'Acknowledged' : 'Open'} />
          </div>
        </Panel>

        {/* Process Info */}
        <Panel title="Process Information">
          <div className="px-5 py-2">
            <InfoRow label="Process"    value={alert.process} />
            <InfoRow label="Command"    value={alert.command_line} />
          </div>
          {/* Process Tree */}
          {(parentProc || childProc) && (
            <div className="px-5 pb-4 border-t border-slate-800/40 mt-2 pt-4">
              <p className="text-[10px] text-slate-500 font-mono uppercase tracking-widest mb-3">Process Tree</p>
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

      {/* Command Line */}
      {alert.command_line && (
        <Panel title="Command Line">
          <div className="p-4">
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-4 font-mono text-xs text-green-400 break-all leading-relaxed">
              <span className="text-slate-600">$ </span>{alert.command_line}
            </div>
          </div>
        </Panel>
      )}

      {/* MITRE Card */}
      {alert.mitre_id && (
        <Panel title="MITRE ATT&CK Context">
          <div className="p-5 space-y-3">
            <div className="flex items-start gap-4">
              <div className="p-3 bg-purple-500/10 border border-purple-500/20 rounded-xl">
                <Shield size={24} className="text-purple-400" />
              </div>
              <div>
                <p className="text-sm font-bold font-mono text-white">{alert.mitre_id}</p>
                <p className="text-xs text-purple-400 font-mono">{alert.mitre_tactic}</p>
                <a
                  href={`https://attack.mitre.org/techniques/${alert.mitre_id.replace('.', '/')}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs text-cyan-500 hover:underline font-mono mt-1 block"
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
