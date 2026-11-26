import React, { useState } from 'react';
import {
  RefreshCw,
  Scale,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Sparkles,
  RotateCcw,
  ShieldCheck,
  Radio,
  Lock,
  ArrowRight,
  FileText,
  Zap,
  Globe
} from 'lucide-react';
import { RoleType } from '../types';
import { SaTaxRegimeSnapshot, TaxRegimeFieldDiff } from '../utils/taxRegimeSync';
import {
  checkLiveSarsRegimeUpdates,
  publishGazetteAmendment,
  resetBaselineTaxRegime,
} from '../services/api';

interface TaxRegimeLiveSyncHubProps {
  snapshot: SaTaxRegimeSnapshot;
  recentDiffs: TaxRegimeFieldDiff[];
  sseConnected: boolean;
  autoApplyEnabled: boolean;
  setAutoApplyEnabled: (val: boolean) => void;
  onRegimeUpdated: (nextSnapshot: SaTaxRegimeSnapshot, summary?: string) => void;
  currentUserRole: RoleType;
  addAuditLog: (action: string, details: string, severity?: 'info' | 'warn' | 'crit') => void;
  showBanner: (msg: string) => void;
  formatZAR: (val: number) => string;
}

const GAZETTE_PRESETS = [
  {
    id: 'budget-vat-step',
    label: 'Budget Speech: VAT +0.5% (15.5%) & Bracket Relief',
    text: 'National Treasury 2026/2027 Budget Amendment: Standard VAT rate adjusted to 15.5% effective immediately. Primary tax rebate increased to R17,850 and secondary tax rebate adjusted to R9,780 to mitigate fiscal drag.',
  },
  {
    id: 'sme-capex-relief',
    label: 'IN 47 Small Asset R12,000 + §20(4) R7,500',
    text: 'SARS Interpretation Note 47 & VAT Act Amendment: Small asset immediate write-off under Section 11(e) raised to R12,000. VAT Act Section 20(4) Full Tax Invoice threshold raised to R7,500 and SBC turnover cap increased to R25,000,000.',
  },
  {
    id: 'bracket-creep-index',
    label: '4.5% Inflation Bracket-Creep Indexation',
    text: 'Rates and Monetary Amounts Amendment Act: Annual inflation indexation of 4.5% applied across individual PIT brackets, primary rebates, and Section 6A medical scheme tax credits to prevent bracket creep.',
  },
];

export const TaxRegimeLiveSyncHub: React.FC<TaxRegimeLiveSyncHubProps> = ({
  snapshot,
  recentDiffs,
  sseConnected,
  autoApplyEnabled,
  setAutoApplyEnabled,
  onRegimeUpdated,
  currentUserRole,
  addAuditLog,
  showBanner,
  formatZAR,
}) => {
  const [isCheckingLive, setIsCheckingLive] = useState(false);
  const [liveCheckError, setLiveCheckError] = useState<string | null>(null);
  const [liveCheckStatus, setLiveCheckStatus] = useState<string | null>(null);
  const [gazetteText, setGazetteText] = useState<string>(GAZETTE_PRESETS[0].text);
  const [isPublishing, setIsPublishing] = useState(false);

  const canPublishAmendment = currentUserRole === 'Owner' || currentUserRole === 'Accountant';
  const rules = snapshot.rules;
  const activeDiffKeys = new Set(recentDiffs.map((d) => d.key));

  const handleCheckLiveSars = async () => {
    setIsCheckingLive(true);
    setLiveCheckError(null);
    setLiveCheckStatus(null);
    try {
      const res = await checkLiveSarsRegimeUpdates({
        autoApply: autoApplyEnabled,
      });
      if (res.snapshot) {
        onRegimeUpdated(res.snapshot, res.summary);
      }
      if (res.changed && res.applied) {
        setLiveCheckStatus(`Immediately synchronized ${res.diffs?.length || 1} live SARS statutory change(s).`);
        showBanner(`⚡ SA Tax Regime updated live from SARS & National Treasury (${res.diffs?.length || 1} rule changes applied).`);
        addAuditLog('SA_TAX_REGIME_LIVE_SYNC', `Auto-synced ${res.diffs?.length || 0} changes from grounded SARS search.`);
      } else if (res.changed && !res.applied) {
        setLiveCheckStatus(`Detected ${res.diffs?.length || 1} pending legislative change(s) awaiting manual approval.`);
        showBanner(`📢 Detected pending SARS tax law update (${res.diffs?.length || 1} changes). Enable Auto-Apply or publish below.`);
      } else {
        setLiveCheckStatus(res.summary || 'Verified against SARS & National Treasury — active parameters match current law.');
        showBanner('✅ Verified against live SARS & National Treasury sources — app ruleset is up to date.');
        addAuditLog('SA_TAX_REGIME_VERIFIED', 'Checked SARS & National Treasury via Google Search Grounding; baseline verified.');
      }
    } catch (err: any) {
      const msg =
        err?.code === 'GEMINI_QUOTA_EXHAUSTED' || err?.status === 429
          ? err?.message ||
            'Gemini API quota exceeded (429). Select a billing-enabled API key in Settings > Secrets, or apply official Gazette / Budget Speech text manually below.'
          : err?.message || 'Unable to reach live SARS grounded check.';
      setLiveCheckError(msg);
      showBanner(
        err?.code === 'GEMINI_QUOTA_EXHAUSTED' || err?.status === 429
          ? '⚠️ Live AI check paused (429 quota limit). You can still publish Gazette updates manually below.'
          : `⚠️ ${msg}`
      );
    } finally {
      setIsCheckingLive(false);
    }
  };

  const handlePublishGazette = async () => {
    if (!canPublishAmendment) {
      showBanner(`⛔ Access Denied: Role "${currentUserRole}" cannot publish statutory tax amendments.`);
      return;
    }
    if (!gazetteText.trim()) {
      showBanner('Please enter Government Gazette or National Budget amendment text first.');
      return;
    }
    setIsPublishing(true);
    setLiveCheckError(null);
    try {
      const res = await publishGazetteAmendment({
        rawLegalText: gazetteText,
        userRole: currentUserRole,
      });
      if (res.snapshot) {
        onRegimeUpdated(res.snapshot, res.snapshot.headline);
      }
      showBanner(
        res.changed
          ? `⚡ Gazette Amendment Propagated (${res.diffs?.length || 0} parameters updated across all SA tax calculators).`
          : 'Gazette text processed with no numeric rate deviation.'
      );
      addAuditLog(
        'SA_GAZETTE_AMENDMENT_PUBLISHED',
        `${currentUserRole} published SA Gazette update (${res.diffs?.length || 0} rule diffs).`
      );
    } catch (err: any) {
      setLiveCheckError(err?.message || 'Failed to apply Gazette amendment.');
    } finally {
      setIsPublishing(false);
    }
  };

  const handleResetBaseline = async () => {
    if (!canPublishAmendment) {
      showBanner(`⛔ Access Denied: Role "${currentUserRole}" cannot reset the baseline regime.`);
      return;
    }
    setIsPublishing(true);
    setLiveCheckError(null);
    try {
      const res = await resetBaselineTaxRegime(currentUserRole);
      if (res.snapshot) {
        onRegimeUpdated(res.snapshot, 'Restored SARS 2026/2027 baseline regime.');
      }
      setLiveCheckStatus('Restored SARS 2026/2027 baseline statutory ruleset.');
      showBanner('🔄 Restored SARS 2026/2027 Baseline Statutory Regime (VAT 15%, CIT 27%).');
      addAuditLog('SA_TAX_REGIME_RESET', `${currentUserRole} restored 2026/2027 SARS baseline ruleset.`);
    } catch (err: any) {
      setLiveCheckError(err?.message || 'Failed to reset baseline regime.');
    } finally {
      setIsPublishing(false);
    }
  };

  const statMatrix = [
    {
      key: 'vatRate',
      label: 'Standard VAT Rate',
      value: `${Number((rules.vatRate * 100).toFixed(2))}%`,
      ref: 'VAT Act §7(1) · Drives VAT201 & OCR',
    },
    {
      key: 'corporateTaxRate',
      label: 'Corporate Income Tax (CIT)',
      value: `${Number(((rules.corporateTaxRate ?? 0.27) * 100).toFixed(2))}%`,
      ref: 'ITA Rates Schedule · Drives Provisional & §12E',
    },
    {
      key: 'primaryRebate',
      label: 'Primary Rebate (<65 yrs)',
      value: formatZAR(rules.primaryRebate),
      ref: `ITA §6(2)(a) · Secondary ${formatZAR(rules.secondaryRebate)}`,
    },
    {
      key: 'smallAssetThresholdZAR',
      label: 'Small Asset Write-Off (§11(e))',
      value: formatZAR(rules.smallAssetThresholdZAR ?? 7000),
      ref: 'SARS IN 47 · Drives Receipt Capex Gate',
    },
    {
      key: 'fullTaxInvoiceThresholdZAR',
      label: 'Full Tax Invoice Tier (§20(4))',
      value: formatZAR(rules.fullTaxInvoiceThresholdZAR ?? 5000),
      ref: 'VAT Act §20(4)(e) · Buyer Details Gate',
    },
    {
      key: 'retirementCapPercent',
      label: '§11F Retirement Cap & Ceiling',
      value: `${Number((rules.retirementCapPercent * 100).toFixed(2))}% · ${formatZAR(rules.retirementCapMax)}`,
      ref: 'Income Tax Act §11F(2)',
    },
    {
      key: 'medicalCredits',
      label: '§6A Medical Credits (/mo)',
      value: `${formatZAR(rules.medicalCredits.principal)} / ${formatZAR(rules.medicalCredits.additional)}`,
      ref: 'Principal + 1st Dep / Additional',
    },
    {
      key: 'solarSection12BARate',
      label: '§12BA Solar Super-Allowance',
      value: `${Math.round((rules.solarSection12BARate ?? 1.25) * 100)}%`,
      ref: 'ITA §12BA Renewable Energy Write-Off',
    },
    {
      key: 'sbcTurnoverCap',
      label: '§12E SBC Turnover Cap',
      value: formatZAR(rules.sbcTurnoverCap ?? 20000000),
      ref: 'ITA §12E(4) Small Business Corp',
    },
    {
      key: 'prescribedInterestRateAnnual',
      label: 'SARS Prescribed Interest Rate',
      value: `${(rules.prescribedInterestRateAnnual ?? 11.75).toFixed(2)}% p.a.`,
      ref: 'PFMA §80 · VAT §45 & TAA §189',
    },
  ];

  return (
    <div className="space-y-6 animate-fadeIn" id="tax-regime-live-sync-hub">
      {/* HERO HEADER & LIVE GROUNDED CHECK */}
      <div className="bg-gradient-to-br from-slate-900 via-[#0D162B] to-cyan-950/30 border border-cyan-500/25 rounded-3xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/30 text-[10px] font-mono font-bold text-cyan-300">
                <Radio className={`w-3 h-3 ${sseConnected ? 'text-emerald-400 animate-pulse' : 'text-amber-400'}`} />
                {sseConnected ? 'LIVE SSE STREAM ARMED' : 'SYNC POLLING ACTIVE'}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-[10px] font-mono text-slate-300">
                Fiscal Year {snapshot.fiscalYear} · v{snapshot.version}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-[10px] font-mono text-emerald-300">
                {snapshot.checksum}
              </span>
            </div>
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <Scale className="w-5 h-5 text-cyan-400" />
              <span>South Africa Tax Law & Regime Auto-Sync Engine</span>
            </h2>
            <p className="text-xs text-slate-300 max-w-3xl leading-relaxed">
              {snapshot.headline} — Every VAT201 box calculation, OCR receipt threshold (§20(4) / §11(e)), Section 12E SBC bracket, and Provisional Tax IRP6 projection updates immediately when South African tax legislation changes.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={autoApplyEnabled}
                onChange={(e) => setAutoApplyEnabled(e.target.checked)}
                className="rounded border-white/20 text-cyan-500 focus:ring-0"
                id="auto-apply-regime-toggle"
              />
              <span>Auto-Apply on Law Change</span>
            </label>

            <button
              onClick={handleCheckLiveSars}
              disabled={isCheckingLive}
              className="px-4 py-2.5 bg-gradient-to-r from-cyan-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 text-slate-950 font-bold rounded-xl text-xs transition flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/20 cursor-pointer disabled:opacity-60"
              id="check-live-sars-btn"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isCheckingLive ? 'animate-spin' : ''}`} />
              <span>{isCheckingLive ? 'Checking SARS & Treasury...' : 'Check SARS & National Treasury Now'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/10 text-[11px] font-mono text-slate-400">
          <div>
            Active Statute Basis: <span className="text-slate-200">{snapshot.legislationRef}</span>
          </div>
          <div>
            Effective: <span className="text-cyan-300">{snapshot.effectiveDate}</span> · Last Checked:{' '}
            <span className="text-slate-200">{new Date(snapshot.lastCheckedAt).toLocaleString()}</span>
          </div>
        </div>

        {liveCheckError && (
          <div className="bg-amber-950/40 border border-amber-500/40 rounded-2xl p-3.5 text-xs text-amber-200 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <strong className="block text-amber-100">Live Grounded Check Notice</strong>
              <span>{liveCheckError}</span>
            </div>
          </div>
        )}

        {liveCheckStatus && !liveCheckError && (
          <div className="bg-emerald-950/35 border border-emerald-500/35 rounded-2xl p-3.5 text-xs text-emerald-200 flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>{liveCheckStatus}</span>
          </div>
        )}
      </div>

      {/* RECENT APPLIED DIFFS */}
      {recentDiffs.length > 0 && (
        <div className="bg-[#0D1527] border border-amber-400/30 rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-400" />
              <span>Recently Propagated Statutory Rule Changes ({recentDiffs.length})</span>
            </h3>
            <span className="text-[10px] font-mono text-amber-200/70">Active Across All Calculators</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {recentDiffs.map((diff) => (
              <div key={diff.key} className="bg-black/30 border border-amber-500/20 rounded-2xl p-3.5 space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-mono">
                  <span className="text-amber-300 font-bold">{diff.category}</span>
                  <span className="text-slate-400">{diff.statutoryRef}</span>
                </div>
                <div className="text-xs font-bold text-white">{diff.label}</div>
                <div className="flex items-center gap-2 text-xs font-mono">
                  <span className="text-slate-400 line-through">{diff.previousValue}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-cyan-400" />
                  <span className="text-emerald-300 font-bold">{diff.newValue}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ACTIVE STATUTORY PARAMETERS MATRIX */}
      <div className="bg-[#0D1527] border border-white/10 rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-cyan-400" />
            <span>Live Executed Statutory Parameters Matrix</span>
          </h3>
          <span className="text-[10px] font-mono text-emerald-400">Zero Hardcoded Drift</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {statMatrix.map((item) => {
            const changed = activeDiffKeys.has(item.key);
            return (
              <div
                key={item.key}
                className={`p-3.5 rounded-2xl border transition ${
                  changed
                    ? 'bg-cyan-950/30 border-cyan-400/50 ring-1 ring-cyan-400/20'
                    : 'bg-black/25 border-white/10'
                }`}
              >
                <div className="text-[10px] text-slate-400 font-semibold uppercase tracking-wide">{item.label}</div>
                <div className="text-base font-bold font-mono text-white mt-1">{item.value}</div>
                <div className="text-[10px] text-slate-400 font-mono mt-1">{item.ref}</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* GAZETTE PUBLISHER & OFFICIAL GROUNDED BULLETINS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* INSTANT GAZETTE / BUDGET AMENDMENT PUBLISHER */}
        <div className="bg-[#0D1527] border border-white/10 rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-emerald-400" />
                <span>Instant Government Gazette & Budget Sync</span>
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Paste an official SARS notice or National Budget announcement to immediately update all calculators.
              </p>
            </div>
            {!canPublishAmendment && (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 border border-white/10 text-[10px] text-slate-400">
                <Lock className="w-3 h-3" />
                View Only
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {GAZETTE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                onClick={() => setGazetteText(preset.text)}
                className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-cyan-500/15 border border-white/10 hover:border-cyan-400/40 text-[11px] text-slate-200 transition cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <textarea
            value={gazetteText}
            onChange={(e) => setGazetteText(e.target.value)}
            rows={4}
            placeholder="Paste South African Budget Speech, SARS Practice Note, or Government Gazette amendment text..."
            className="w-full bg-slate-950 border border-white/15 rounded-2xl p-3 text-xs text-white font-mono focus:border-cyan-500 focus:outline-none"
            id="gazette-amendment-textarea"
          />

          <div className="flex flex-wrap gap-2.5">
            <button
              onClick={handlePublishGazette}
              disabled={isPublishing || !canPublishAmendment}
              className="flex-1 py-2.5 px-4 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-xl text-xs transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              id="publish-gazette-amendment-btn"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{isPublishing ? 'Propagating...' : 'Publish & Propagate Immediately'}</span>
            </button>

            <button
              onClick={handleResetBaseline}
              disabled={isPublishing || !canPublishAmendment}
              className="py-2.5 px-4 bg-white/10 hover:bg-white/20 text-white font-semibold rounded-xl text-xs transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              id="reset-baseline-regime-btn"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restore 2026/2027 Baseline</span>
            </button>
          </div>
        </div>

        {/* LIVE LEGISLATIVE BULLETINS & GROUNDED CITATIONS */}
        <div className="bg-[#0D1527] border border-white/10 rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-2">
              <Globe className="w-4 h-4 text-cyan-400" />
              <span>Live SARS Legislative Bulletins & Verified Sources</span>
            </h3>
            <span className="text-[10px] font-mono text-slate-400">{snapshot.bulletins.length} Active Notices</span>
          </div>

          <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
            {snapshot.bulletins.map((b) => (
              <div
                key={b.id}
                className={`p-3 rounded-2xl border space-y-1 ${
                  b.isUrgentPush
                    ? 'bg-cyan-950/25 border-cyan-500/30'
                    : 'bg-black/25 border-white/10'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                  <span className="text-cyan-300 font-bold">{b.category} · {b.actReference}</span>
                  <span className="text-slate-400">{b.date}</span>
                </div>
                <div className="text-xs font-bold text-white">{b.title}</div>
                <p className="text-[11px] text-slate-300 leading-relaxed">{b.summary}</p>
                <p className="text-[10.5px] text-emerald-300/90 font-mono">{b.impactOnUser}</p>
              </div>
            ))}
          </div>

          {snapshot.groundingSources.length > 0 && (
            <div className="pt-2 border-t border-white/10 space-y-1.5">
              <div className="text-[10px] font-mono uppercase text-slate-400">Official Grounding Citations</div>
              <div className="flex flex-wrap gap-2">
                {snapshot.groundingSources.slice(0, 6).map((src, idx) => (
                  <a
                    key={`${src.uri}-${idx}`}
                    href={src.uri}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/5 hover:bg-cyan-500/15 border border-white/10 text-[11px] text-cyan-300 transition"
                  >
                    <span className="truncate max-w-[200px]">{src.title}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
