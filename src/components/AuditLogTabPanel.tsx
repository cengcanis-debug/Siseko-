import React, { useMemo, useState } from 'react';
import { FileText, Lock, Search, ShieldCheck } from 'lucide-react';
import { AuditLogEntry } from '../types';
import { ZataxAuditLogRecord } from '../services/zataxVaultHelpers';
import { maskName, redactPiiInText } from '../lib/poipaMask';

interface AuditLogTabPanelProps {
  isAuthenticated: boolean;
  isAdmin: boolean;
  firebaseAuditLogs: ZataxAuditLogRecord[];
  sessionAuditLogs: AuditLogEntry[];
  onOpenAuth: () => void;
}

type LogCategoryFilter = 'ALL' | 'SECURITY' | 'COMPLIANCE' | 'PAYMENTS' | 'BACKUP';

function classifyAction(action: string): LogCategoryFilter {
  const upper = action.toUpperCase();
  if (upper.includes('BACKUP') || upper.includes('INVITE')) return 'BACKUP';
  if (upper.includes('ORDER') || upper.includes('ENTITLEMENT') || upper.includes('EFT')) return 'PAYMENTS';
  if (
    upper.includes('BLOCKED') ||
    upper.includes('DENIED') ||
    upper.includes('TOKEN') ||
    upper.includes('SESSION') ||
    upper.includes('VAULT') ||
    upper.includes('ROLE')
  ) {
    return 'SECURITY';
  }
  return 'COMPLIANCE';
}

export const AuditLogTabPanel: React.FC<AuditLogTabPanelProps> = ({
  isAuthenticated,
  isAdmin,
  firebaseAuditLogs,
  sessionAuditLogs,
  onOpenAuth,
}) => {
  const [filter, setFilter] = useState<LogCategoryFilter>('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  const rows = useMemo(() => {
    const cloudRows = firebaseAuditLogs.map((log) => ({
      id: `cloud-${log.id}`,
      source: 'CLOUD' as const,
      action: log.action,
      actorLabel: `${log.actorEmailMasked} (${log.actorUidPrefix}) · ${log.actorRole}`,
      details: redactPiiInText(log.details || ''),
      maskedRef: log.maskedRef || '••••••',
      timestamp: typeof log.createdAt === 'string' ? log.createdAt : 'Cloud Event',
      category: classifyAction(log.action),
    }));

    const localRows = sessionAuditLogs.map((log) => ({
      id: `session-${log.id}`,
      source: 'SESSION' as const,
      action: log.action,
      actorLabel: `${maskName(log.userName)} · ${log.userRole}`,
      details: redactPiiInText(log.details || ''),
      maskedRef: '••••••',
      timestamp: log.timestamp,
      category: classifyAction(log.action),
    }));

    const combined = [...cloudRows, ...localRows];
    return combined.filter((item) => {
      if (filter !== 'ALL' && item.category !== filter) return false;
      if (!searchTerm.trim()) return true;
      const q = searchTerm.trim().toLowerCase();
      return (
        item.action.toLowerCase().includes(q) ||
        item.details.toLowerCase().includes(q) ||
        item.actorLabel.toLowerCase().includes(q)
      );
    });
  }, [firebaseAuditLogs, sessionAuditLogs, filter, searchTerm]);

  return (
    <div id="audit-log-tab-panel" className="space-y-5 animate-fadeIn">
      <div className="bg-[#0D1527] border border-white/10 rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-mono text-amber-300">
              <FileText className="w-4 h-4" />
              <span>IMMUTABLE AUDIT STREAM · POPIA REDACTED · ZERO SECRETS</span>
            </div>
            <h2 className="text-xl font-bold text-white">Security &amp; Compliance Audit Log</h2>
            <p className="text-xs text-slate-300">
              Chronological record of Admin verifications, backups, role checks, blocked self-activations, and statutory ledger events. Tokens and account numbers remain hidden (`••••••`).
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isAdmin ? (
              <span className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-mono font-bold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                <span>Admin Stream Active</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{isAuthenticated ? 'Admin Verification Required' : 'Sign In for Cloud Logs'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5 text-xs">
            {(['ALL', 'SECURITY', 'PAYMENTS', 'COMPLIANCE', 'BACKUP'] as LogCategoryFilter[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilter(cat)}
                className={`px-3 py-1.5 rounded-lg font-mono font-bold transition cursor-pointer ${
                  filter === cat
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter action or masked reference..."
              className="w-full bg-slate-950 border border-white/15 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none"
              id="audit-log-search-input"
            />
          </div>
        </div>

        {!isAdmin && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-3.5 text-xs text-amber-200 flex items-center gap-2">
            <Lock className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              Viewing redacted preview. Cloud `zataxAuditLogs` and full security telemetry require verified Admin login. Tokens and keys are masked as `••••••`.
            </span>
          </div>
        )}

        <div className="divide-y divide-white/5 max-h-[520px] overflow-y-auto font-mono text-xs bg-black/30 rounded-xl border border-white/10">
          {rows.length === 0 ? (
            <div className="p-6 text-center text-slate-400">
              No matching audit log events recorded.
            </div>
          ) : (
            rows.map((row) => (
              <div key={row.id} className="p-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] text-cyan-300 font-bold">
                      {row.source}
                    </span>
                    <span className="text-amber-300 font-bold">{row.action}</span>
                    <span className="text-[11px] text-slate-400">{row.actorLabel}</span>
                  </div>
                  <p className="text-[11px] text-slate-300">{row.details}</p>
                </div>
                <div className="text-right shrink-0 space-y-0.5">
                  <div className="text-[10px] text-slate-400">Ref: {row.maskedRef}</div>
                  <div className="text-[10px] text-slate-500">{row.timestamp}</div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
