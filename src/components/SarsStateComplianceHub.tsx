import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileCheck2,
  FileText,
  FolderOpen,
  HardHat,
  Lock,
  Plus,
  RefreshCw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  InvoiceRecord,
  RoleType,
  TaxCycleSnapshot,
  TaxTransaction,
  UserTaxProfile,
} from '../types';
import { formatZAR, TaxRulesConfig } from '../utils/taxCalculations';
import {
  buildSarsStateUnifiedModel,
  CANONICAL_MASKED_TAX_REF,
  ComplianceDashboardItem,
  ComplianceStatusTone,
  EvidenceFileRecord,
  INITIAL_COMPLIANCE_DASHBOARD_ITEMS,
  INITIAL_EVIDENCE_FILES,
  SANDBOX_BANNER_TEXT,
  SarsStateOverrides,
} from '../utils/sarsStateComplianceEngine';
import { exportSarsAndStatePackPdf } from '../utils/sarsStatePackPdf';

export type SarsStateSubTab =
  | 'dashboard'
  | 'sars'
  | 'cipc'
  | 'labour_uif'
  | 'coida'
  | 'popia_state'
  | 'evidence_files';

interface SarsStateComplianceHubProps {
  profile: UserTaxProfile;
  transactions: TaxTransaction[];
  invoices: InvoiceRecord[];
  liveSnapshot: TaxCycleSnapshot;
  taxRules?: TaxRulesConfig;
  ocrVatAdjustments?: { capitalVatAdded: number; operationalVatAdded: number };
  currentUserRole: RoleType;
  isAdmin?: boolean;
  addAuditLog: (action: string, details: string, severity?: 'info' | 'warn' | 'crit') => void;
  showBanner: (msg: string) => void;
  onNavigateTab?: (tab: string) => void;
}

const SUB_TABS: { id: SarsStateSubTab; label: string }[] = [
  { id: 'dashboard', label: 'Compliance Dashboard' },
  { id: 'sars', label: 'SARS' },
  { id: 'cipc', label: 'CIPC' },
  { id: 'labour_uif', label: 'Labour & UIF' },
  { id: 'coida', label: 'COIDA' },
  { id: 'popia_state', label: 'POPIA & State' },
  { id: 'evidence_files', label: 'Evidence Files' },
];

export const SarsStateComplianceHub: React.FC<SarsStateComplianceHubProps> = ({
  profile,
  transactions,
  invoices,
  liveSnapshot,
  taxRules,
  ocrVatAdjustments,
  currentUserRole,
  isAdmin = false,
  addAuditLog,
  showBanner,
  onNavigateTab,
}) => {
  const [subTab, setSubTab] = useState<SarsStateSubTab>('dashboard');
  const [dashboardItems, setDashboardItems] = useState<ComplianceDashboardItem[]>(
    INITIAL_COMPLIANCE_DASHBOARD_ITEMS
  );
  const [evidenceFiles, setEvidenceFiles] = useState<EvidenceFileRecord[]>(INITIAL_EVIDENCE_FILES);
  const [overrides, setOverrides] = useState<SarsStateOverrides>({
    it14RatePct: 27,
    it14AssessedLoss: 0,
    vatCreditNotes: 0,
    irp5TestAdjustment: 0,
    selectedEmpMonthKey: '08',
  });

  // Sub-panel interactive template states (Draft Preparation)
  const [contractType, setContractType] = useState<'permanent' | 'fixed_term'>('permanent');
  const [cipcFormType, setCipcFormType] = useState<'cor39_director' | 'cor21_address'>('cor39_director');
  const [newEvidenceName, setNewEvidenceName] = useState('');
  const [newEvidenceIssuer, setNewEvidenceIssuer] =
    useState<EvidenceFileRecord['issuer']>('SARS');
  const [newEvidenceDue, setNewEvidenceDue] = useState('2026-12-31');

  const model = useMemo(
    () =>
      buildSarsStateUnifiedModel({
        profile,
        transactions,
        invoices,
        liveSnapshot,
        taxRules,
        ocrVatAdjustments,
        overrides,
        dashboardItems,
        evidenceFiles,
      }),
    [
      profile,
      transactions,
      invoices,
      liveSnapshot,
      taxRules,
      ocrVatAdjustments,
      overrides,
      dashboardItems,
      evidenceFiles,
    ]
  );

  const cycleDashboardStatus = (id: string) => {
    const order: ComplianceStatusTone[] = ['green', 'yellow', 'red'];
    const labels: Record<ComplianceStatusTone, ComplianceDashboardItem['statusLabel']> = {
      green: 'Compliant / Ready',
      yellow: 'In Progress',
      red: 'Missing / Overdue',
    };
    setDashboardItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const nextTone = order[(order.indexOf(item.status) + 1) % order.length];
        return { ...item, status: nextTone, statusLabel: labels[nextTone] };
      })
    );
  };

  const toggleEvidenceStatus = (id: string) => {
    const order: EvidenceFileRecord['status'][] = ['Complete', 'In Progress', 'Missing'];
    setEvidenceFiles((prev) =>
      prev.map((file) => {
        if (file.id !== id) return file;
        const nextStatus = order[(order.indexOf(file.status) + 1) % order.length];
        return { ...file, status: nextStatus };
      })
    );
  };

  const handleAddEvidenceRecord = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newEvidenceName.trim();
    if (!cleaned) return;
    const item: EvidenceFileRecord = {
      id: `ev-${Date.now()}`,
      fileName: cleaned,
      issuer: newEvidenceIssuer,
      dateIssued: new Date().toISOString().split('T')[0],
      expiryOrDueDate: newEvidenceDue || '2027-03-31',
      status: 'Complete',
      referenceMasked: CANONICAL_MASKED_TAX_REF,
    };
    setEvidenceFiles((prev) => [item, ...prev]);
    setNewEvidenceName('');
    addAuditLog('STATE_EVIDENCE_ADDED', `Added evidence record ${cleaned} (${newEvidenceIssuer}, Ref ${CANONICAL_MASKED_TAX_REF}).`);
    showBanner(`Added evidence file: ${cleaned}`);
  };

  const handleResetAlignment = () => {
    setOverrides({
      it14RatePct: 27,
      it14AssessedLoss: 0,
      vatCreditNotes: 0,
      irp5TestAdjustment: 0,
      selectedEmpMonthKey: '08',
    });
    showBanner('Reset overrides — All SARS & State views synchronized to Cockpit One Ledger.');
  };

  const handleExportPack = () => {
    if (!isAdmin) {
      showBanner('Admin login required: Exporting SARS & State Pack PDF is restricted to verified Admin sessions.');
      addAuditLog('ACCESS_DENIED_SARS_PACK_EXPORT', `Blocked unauthenticated/non-admin SARS Pack export attempt (${currentUserRole}).`, 'warn');
      return;
    }
    const fileName = exportSarsAndStatePackPdf(model, evidenceFiles);
    addAuditLog(
      'SARS_STATE_PACK_EXPORTED',
      `Exported ${fileName} for ${model.companyName} (${CANONICAL_MASKED_TAX_REF}) by ${currentUserRole}.`
    );
    showBanner(`Downloaded ${fileName}`);
  };

  return (
    <div id="sars-state-compliance-hub" className="space-y-5">
      {/* HEADER + ONE LEDGER CONTRACT + EXPORT BUTTON */}
      <div className="bg-[#0D1527] border border-white/10 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 font-mono">
              <span className="text-amber-300 font-semibold">One App · One Ledger · Many Views</span>
              <span aria-hidden="true">·</span>
              <span>{model.companyName}</span>
              <span aria-hidden="true">·</span>
              <span>Tax / VAT / PAYE / UIF / CIPC: {CANONICAL_MASKED_TAX_REF}</span>
              <span aria-hidden="true">·</span>
              <span className="text-rose-300 font-semibold">Not Connected to SARS eFiling</span>
            </div>
            <h2 className="text-xl font-bold text-white tracking-tight">
              SARS &amp; South African State Compliance
            </h2>
            <p className="text-xs text-slate-300 max-w-3xl">
              Statutory schedule drafts derived directly from the active Cockpit, VAT201, and EMP501 ledger. Every figure reconciles across tabs with tax identifiers masked as {CANONICAL_MASKED_TAX_REF}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab('overview')}
                className="px-3.5 py-2 rounded-lg border border-white/15 bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Compare with Cockpit
              </button>
            )}
            {isAdmin && (
              <button
                type="button"
                id="export-sars-state-pack-btn"
                onClick={handleExportPack}
                className="px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>Export SARS &amp; State Pack</span>
              </button>
            )}
          </div>
        </div>

        {/* ALIGNMENT SCANNER */}
        {model.alignmentErrors.length > 0 ? (
          <div
            id="sars-state-alignment-errors"
            className="rounded-lg border border-rose-500/50 bg-rose-950/40 p-3.5 space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-rose-300 font-bold text-xs">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Cross-Tab Ledger Alignment Alerts ({model.alignmentErrors.length})</span>
              </div>
              <button
                type="button"
                onClick={handleResetAlignment}
                className="px-2.5 py-1 rounded bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Reset to One-Ledger Sync</span>
              </button>
            </div>
            <ul className="space-y-1 text-xs font-mono text-rose-200">
              {model.alignmentErrors.map((err) => (
                <li key={err.id}>{err.message}</li>
              ))}
            </ul>
          </div>
        ) : (
          <div
            id="sars-state-alignment-ok"
            className="rounded-lg border border-emerald-500/30 bg-emerald-950/25 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <div className="flex items-center gap-2 text-emerald-300 font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Alignment Verified (0 Errors): Cockpit, IT14, VAT201, EMP201, EMP501/IRP5, Payslip &amp; COIDA ROE match.
              </span>
            </div>
            <span className="font-mono text-slate-300 tabular-nums">
              Compliance Score: {model.overallCompliancePct}% · Ref {CANONICAL_MASKED_TAX_REF}
            </span>
          </div>
        )}

        {/* 7 ORDERED SUB-TABS */}
        <div
          role="tablist"
          aria-label="SARS and State Compliance Sections"
          className="flex items-center gap-1 overflow-x-auto border-t border-white/10 pt-3"
        >
          {SUB_TABS.map((t) => {
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                id={`sars-state-subtab-${t.id}`}
                onClick={() => setSubTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
                  active
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 1. COMPLIANCE DASHBOARD */}
      {subTab === 'dashboard' && (
        <div className="bg-[#0D1527] border border-white/10 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div>
              <h3 className="text-base font-bold text-white">
                Statutory Compliance Checklist (10 Registrations &amp; Filings)
              </h3>
              <p className="text-xs text-slate-400">
                Click any item status button to update compliance progress. Tax numbers masked as {CANONICAL_MASKED_TAX_REF}.
              </p>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-400">Overall Compliance</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-emerald-400">
                {model.overallCompliancePct}%
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-slate-400 font-semibold">
                  <th className="py-2.5 pr-3">Compliance Area</th>
                  <th className="py-2.5 pr-3">Authority</th>
                  <th className="py-2.5 pr-3">Masked Ref</th>
                  <th className="py-2.5 pr-3">Next Due Date</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {model.dashboardItems.map((item) => (
                  <tr key={item.id} className="hover:bg-white/[0.02]">
                    <td className="py-3 pr-3 font-semibold text-white">{item.label}</td>
                    <td className="py-3 pr-3 text-slate-300 whitespace-nowrap">{item.authority}</td>
                    <td className="py-3 pr-3 font-mono tabular-nums text-cyan-300">{item.referenceMasked}</td>
                    <td className="py-3 pr-3 font-mono tabular-nums text-slate-300 whitespace-nowrap">{item.nextDueDate}</td>
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => cycleDashboardStatus(item.id)}
                        title="Click to cycle status (Compliant / In Progress / Missing)"
                        className={`px-2.5 py-1 rounded text-xs font-bold cursor-pointer ${
                          item.status === 'green'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : item.status === 'yellow'
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                        }`}
                      >
                        {item.statusLabel}
                      </button>
                    </td>
                    <td className="py-3 text-slate-400">{item.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. SARS SUB-TAB */}
      {subTab === 'sars' && (
        <div className="space-y-5">
          {/* a) IT14 + b) VAT201 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* a) IT14 */}
            <div className="bg-[#0D1527] border border-white/10 rounded-xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-white">a) IT14 — Corporate Income Tax Return</h3>
                  <p className="text-xs text-slate-400">
                    Matches Cockpit &amp; Bookkeeping Ledger · Tax Ref {CANONICAL_MASKED_TAX_REF} · Draft Only
                  </p>
                </div>
                <Scale className="w-4 h-4 text-amber-400 shrink-0" />
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-white/5">
                  <span className="text-slate-300">Gross Income (Cockpit Ledger)</span>
                  <span className="font-mono tabular-nums text-white font-semibold">{formatZAR(model.it14.grossIncome)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-white/5">
                  <span className="text-slate-300">Less: Allowable Deductions &amp; Allowances</span>
                  <span className="font-mono tabular-nums text-emerald-300">- {formatZAR(model.it14.allowableDeductions)}</span>
                </div>
                <div className="flex items-center justify-between py-1 border-b border-white/5 gap-3">
                  <label htmlFor="it14-assessed-loss-input" className="text-slate-300">
                    Less: Assessed Loss Brought Forward (ZAR)
                  </label>
                  <input
                    id="it14-assessed-loss-input"
                    type="number"
                    min={0}
                    value={overrides.it14AssessedLoss ?? 0}
                    onChange={(e) =>
                      setOverrides((prev) => ({
                        ...prev,
                        it14AssessedLoss: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-32 bg-[#070b13] border border-white/15 rounded px-2 py-1 text-right font-mono tabular-nums text-white"
                  />
                </div>
                <div className="flex justify-between py-1.5 border-b border-white/10 font-bold">
                  <span className="text-white">Taxable Income</span>
                  <span className="font-mono tabular-nums text-cyan-300">{formatZAR(model.it14.taxableIncome)}</span>
                </div>
                <div className="flex items-center justify-between py-1.5 gap-3">
                  <label htmlFor="it14-rate-input" className="text-slate-300">
                    Corporate Tax Rate % (27% training rate, editable)
                  </label>
                  <input
                    id="it14-rate-input"
                    type="number"
                    min={0}
                    max={45}
                    step={0.5}
                    value={overrides.it14RatePct ?? 27}
                    onChange={(e) =>
                      setOverrides((prev) => ({
                        ...prev,
                        it14RatePct: Math.max(0, Math.min(45, Number(e.target.value) || 0)),
                      }))
                    }
                    className="w-24 bg-[#070b13] border border-white/15 rounded px-2 py-1 text-right font-mono tabular-nums text-white"
                  />
                </div>
                <div className="flex justify-between pt-2 text-sm font-bold">
                  <span className="text-amber-300">Estimated IT14 Tax Payable</span>
                  <span className="font-mono tabular-nums text-amber-300">{formatZAR(model.it14.taxPayable)}</span>
                </div>
              </div>
            </div>

            {/* b) VAT201 */}
            <div className="bg-[#0D1527] border border-white/10 rounded-xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-white">b) VAT201 — Vendor Return Schedule</h3>
                  <p className="text-xs text-slate-400">
                    Matches VAT201 Tab · VAT Ref {CANONICAL_MASKED_TAX_REF} · Draft Only
                  </p>
                </div>
                {onNavigateTab && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('vat201_lodgement')}
                    className="text-xs text-cyan-300 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Open VAT201 Tab →
                  </button>
                )}
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-white/5">
                  <span className="text-slate-300">Output VAT (Standard Supplies 15%)</span>
                  <span className="font-mono tabular-nums text-white">{formatZAR(model.vat201.outputVat)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-white/5">
                  <span className="text-slate-300">Less: Input VAT (Capital + Operational)</span>
                  <span className="font-mono tabular-nums text-emerald-300">- {formatZAR(model.vat201.inputVat)}</span>
                </div>
                <div className="flex items-center justify-between py-1 border-b border-white/5 gap-3">
                  <label htmlFor="vat-credit-notes-input" className="text-slate-300">
                    Less: Credit Notes Adjustment (ZAR)
                  </label>
                  <input
                    id="vat-credit-notes-input"
                    type="number"
                    min={0}
                    value={overrides.vatCreditNotes ?? 0}
                    onChange={(e) =>
                      setOverrides((prev) => ({
                        ...prev,
                        vatCreditNotes: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-32 bg-[#070b13] border border-white/15 rounded px-2 py-1 text-right font-mono tabular-nums text-white"
                  />
                </div>
                <div className="flex justify-between py-1 border-b border-white/5">
                  <span className="text-slate-300">Less: Bad Debts Relief (§22(1))</span>
                  <span className="font-mono tabular-nums text-emerald-300">- {formatZAR(model.vat201.badDebtsRelief)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-white/5">
                  <span className="text-slate-300">Less: Import VAT Paid (SAD500 Customs)</span>
                  <span className="font-mono tabular-nums text-emerald-300">- {formatZAR(model.vat201.importVat)}</span>
                </div>
                <div className="flex justify-between pt-2 text-sm font-bold">
                  <span className="text-white">Net VAT {model.vat201.positionLabel}</span>
                  <span className="font-mono tabular-nums text-emerald-400">
                    {formatZAR(model.vat201.netVatPayableOrRefund)}
                  </span>
                </div>
              </div>

              <div
                id="vat201-section17-entertainment-block"
                className="rounded-lg border border-rose-500/40 bg-rose-950/35 p-3 text-xs space-y-1"
              >
                <div className="flex items-center justify-between font-bold text-rose-300">
                  <span>{model.vat201.entertainmentBlockedMessage}</span>
                  <span className="font-mono tabular-nums">
                    {formatZAR(model.vat201.entertainmentBlockedAmount)} (VAT Claimable: R 0.00)
                  </span>
                </div>
                <p className="text-slate-300">
                  {model.vat201.entertainmentMerchantLabel} — Entertainment Input VAT ({formatZAR(model.vat201.entertainmentBlockedVat)}) automatically denied.
                </p>
              </div>
            </div>
          </div>

          {/* c) EMP201 & d) EMP501 + IRP5 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* c) EMP201 */}
            <div className="bg-[#0D1527] border border-white/10 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-white">c) EMP201 — Monthly Employer Return</h3>
                  <p className="text-xs text-slate-400">
                    PAYE {CANONICAL_MASKED_TAX_REF} · Due by 7th · Matches Payroll &amp; EMP501 Tab
                  </p>
                </div>
                <select
                  aria-label="Select EMP201 Month"
                  value={overrides.selectedEmpMonthKey || '08'}
                  onChange={(e) =>
                    setOverrides((prev) => ({ ...prev, selectedEmpMonthKey: e.target.value }))
                  }
                  className="bg-[#070b13] border border-white/15 rounded px-2 py-1 text-xs text-white font-mono cursor-pointer"
                >
                  {model.emp501.monthlyRecords.map((m) => (
                    <option key={m.monthKey} value={m.monthKey}>
                      {m.monthLabel}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-white/5">
                  <span className="text-slate-300">PAYE Withheld</span>
                  <span className="font-mono tabular-nums text-white">{formatZAR(model.emp201.paye)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-white/5">
                  <span className="text-slate-300">SDL (1% Employer)</span>
                  <span className="font-mono tabular-nums text-white">{formatZAR(model.emp201.sdl1Pct)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-white/5">
                  <span className="text-slate-300">UIF Employee (1%)</span>
                  <span className="font-mono tabular-nums text-white">{formatZAR(model.emp201.uifEmployee1Pct)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-white/5">
                  <span className="text-slate-300">UIF Employer (1%)</span>
                  <span className="font-mono tabular-nums text-white">{formatZAR(model.emp201.uifEmployer1Pct)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-white/5">
                  <span className="text-slate-300">Less: ETI Youth Incentive</span>
                  <span className="font-mono tabular-nums text-emerald-300">- {formatZAR(model.emp201.etiClaimed)}</span>
                </div>
                <div className="flex justify-between pt-2 text-sm font-bold">
                  <span className="text-cyan-300">Amount Payable by 7th ({model.emp201.dueDateLabel})</span>
                  <span className="font-mono tabular-nums text-cyan-300">{formatZAR(model.emp201.amountPayableBy7th)}</span>
                </div>
              </div>
            </div>

            {/* d) EMP501 + IRP5 */}
            <div className="bg-[#0D1527] border border-white/10 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-white">d) EMP501 + IRP5 (6-Month Reconciliation)</h3>
                  <p className="text-xs text-slate-400">{model.emp501.period} · Matches EMP501 Tab</p>
                </div>
                <span
                  id="emp501-irp5-balance-status"
                  className={`px-2.5 py-1 rounded text-xs font-bold ${
                    model.emp501.isBalanced
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                  }`}
                >
                  {model.emp501.statusLabel}
                </span>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-white/5">
                  <span className="text-slate-300">EMP201 6-Month PAYE Total</span>
                  <span className="font-mono tabular-nums text-white">{formatZAR(model.emp501.emp201TotalPaye)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-white/5">
                  <span className="text-slate-300">IRP5 Certificates PAYE Total ({model.emp501.certificates.length} Certs)</span>
                  <span className="font-mono tabular-nums text-white">{formatZAR(model.emp501.irp5TotalPaye)}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-white/10 font-bold">
                  <span className="text-white">Difference (EMP201 − IRP5)</span>
                  <span
                    className={`font-mono tabular-nums ${
                      model.emp501.isBalanced ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {formatZAR(model.emp501.differencePaye)} ({model.emp501.statusLabel})
                  </span>
                </div>
                <div className="flex items-center justify-between pt-1 gap-3 text-slate-400">
                  <label htmlFor="irp5-variance-sim">Test Alignment Mismatch Offset (ZAR):</label>
                  <input
                    id="irp5-variance-sim"
                    type="number"
                    value={overrides.irp5TestAdjustment ?? 0}
                    onChange={(e) =>
                      setOverrides((prev) => ({
                        ...prev,
                        irp5TestAdjustment: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-28 bg-[#070b13] border border-white/15 rounded px-2 py-1 text-right font-mono tabular-nums text-white"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* e) IRP6 + f) TCS + g) SARS Audit File */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* e) IRP6 */}
            <div className="bg-[#0D1527] border border-white/10 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-white border-b border-white/10 pb-2">
                e) IRP6 — Provisional Tax (3 Periods)
              </h3>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-300">Projected Annual Tax</span>
                  <span className="font-mono tabular-nums text-white font-semibold">
                    {formatZAR(model.irp6.projectedAnnualTaxLiability)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="irp6-p1-input" className="text-slate-300">1st Provisional (Aug)</label>
                  <input
                    id="irp6-p1-input"
                    type="number"
                    min={0}
                    value={overrides.irp6FirstEstimate ?? model.irp6.firstPeriodAug}
                    onChange={(e) =>
                      setOverrides((prev) => ({ ...prev, irp6FirstEstimate: Number(e.target.value) || 0 }))
                    }
                    className="w-28 bg-[#070b13] border border-white/15 rounded px-2 py-1 text-right font-mono tabular-nums text-white"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="irp6-p2-input" className="text-slate-300">2nd Provisional (Feb)</label>
                  <input
                    id="irp6-p2-input"
                    type="number"
                    min={0}
                    value={overrides.irp6SecondEstimate ?? model.irp6.secondPeriodFeb}
                    onChange={(e) =>
                      setOverrides((prev) => ({ ...prev, irp6SecondEstimate: Number(e.target.value) || 0 }))
                    }
                    className="w-28 bg-[#070b13] border border-white/15 rounded px-2 py-1 text-right font-mono tabular-nums text-white"
                  />
                </div>
                <div className="flex justify-between pt-1 border-t border-white/10">
                  <span className="text-slate-300">3rd Top-Up (Sep)</span>
                  <span className="font-mono tabular-nums text-cyan-300 font-semibold">
                    {formatZAR(model.irp6.thirdTopUpSep)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Section 89quat 80% Floor</span>
                  <span className="font-mono tabular-nums">{formatZAR(model.irp6.eightyPercentThreshold)}</span>
                </div>
              </div>
              {model.irp6.isUnderestimatedSection89quat ? (
                <div className="rounded bg-amber-500/15 border border-amber-400/40 p-2.5 text-xs text-amber-200 font-semibold">
                  {model.irp6.underestimationWarning}
                </div>
              ) : (
                <div className="rounded bg-emerald-500/15 border border-emerald-500/30 p-2.5 text-xs text-emerald-300">
                  Section 89quat Safe: 2nd estimate meets 80% statutory threshold.
                </div>
              )}
            </div>

            {/* f) TCS */}
            <div className="bg-[#0D1527] border border-white/10 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <h3 className="text-sm font-bold text-white">f) Tax Compliance Status (TCS)</h3>
                <span
                  className={`px-2 py-0.5 rounded text-xs font-bold ${
                    model.tcs.status === 'Compliant'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-rose-500/20 text-rose-300'
                  }`}
                >
                  {model.tcs.status}
                </span>
              </div>
              <ul className="space-y-1.5 text-xs">
                {model.tcs.requirements.map((req) => (
                  <li key={req.label} className="flex items-start gap-2">
                    <span className={req.met ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                      {req.met ? 'PASS' : 'FAIL'}
                    </span>
                    <span className="text-slate-300">{req.label}</span>
                  </li>
                ))}
              </ul>
              <div className="border-t border-white/10 pt-2 space-y-1">
                <div className="text-xs font-semibold text-amber-300">PIN Request Steps (eFiling Guide)</div>
                {model.tcs.pinSteps.map((step) => (
                  <p key={step} className="text-[11px] text-slate-400">{step}</p>
                ))}
              </div>
            </div>

            {/* g) SARS Audit File */}
            <div className="bg-[#0D1527] border border-white/10 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-white border-b border-white/10 pb-2">
                g) SARS Audit File Checklist
              </h3>
              <ul className="divide-y divide-white/5 text-xs">
                {model.auditFileChecklist.map((row) => (
                  <li key={row.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-slate-200 font-medium">{row.documentType}</div>
                      <div className="text-[11px] text-slate-400">{row.sourceCount}</div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-xs font-bold shrink-0 ${
                        row.status === 'Complete'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-rose-500/20 text-rose-300'
                      }`}
                    >
                      {row.status}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* 3. CIPC SUB-TAB */}
      {subTab === 'cipc' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-[#0D1527] border border-white/10 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-white border-b border-white/10 pb-2">
              a) Company Registration Checklist &amp; b) Annual Return
            </h3>
            <ul className="space-y-2 text-xs">
              {[
                { label: 'CIPC Registration Certificate (CoR14.3)', val: `Ref ${CANONICAL_MASKED_TAX_REF} · ${profile.registrationNumber ? 'On File' : 'Pending'}` },
                { label: 'Memorandum of Incorporation (MOI)', val: 'Standard (Pty) Ltd MOI · Template Ready' },
                { label: 'Share Certificates & Securities Register', val: 'Issued Register Checklist' },
                { label: 'Director Details (POPIA Masked)', val: profile.directorsList && profile.directorsList.length > 0 ? profile.directorsList.map(d => d.fullName).join(' & ') : 'Pending Profile Entry' },
              ].map((item) => (
                <li key={item.label} className="flex justify-between items-center py-1.5 border-b border-white/5">
                  <span className="text-slate-200">{item.label}</span>
                  <span className="font-mono text-emerald-300">{item.val}</span>
                </li>
              ))}
            </ul>
            <div className="rounded-lg border border-amber-400/40 bg-amber-500/10 p-3.5 text-xs space-y-1">
              <div className="font-bold text-amber-300">Annual Return Reminder — Due 2027-01-31 (In Progress)</div>
              <p className="text-slate-300">
                Late CIPC Annual Return lodgement triggers tiered administrative penalties and eventual deregistration referral under the Companies Act 71 of 2008.
              </p>
            </div>
          </div>

          <div className="bg-[#0D1527] border border-white/10 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-white border-b border-white/10 pb-2">
              c) Beneficial Ownership Register &amp; d) Change Templates
            </h3>
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-slate-400">
                  <th className="py-2">Beneficial Owner</th>
                  <th className="py-2">ID Masked</th>
                  <th className="py-2 text-right">% Shareholding</th>
                  <th className="py-2 text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 font-mono tabular-nums">
                {profile.directorsList && profile.directorsList.length > 0 ? (
                  profile.directorsList.map((dir, idx) => (
                    <tr key={`${dir.idNumber}-${idx}`}>
                      <td className="py-2 text-white">{dir.fullName}</td>
                      <td className="py-2 text-slate-300">{dir.idNumber ? `****${dir.idNumber.slice(-4)}` : '****MASKED'}</td>
                      <td className="py-2 text-right text-emerald-300">
                        {`${(100 / Math.max(1, profile.directorsList!.length)).toFixed(2)}%`}
                      </td>
                      <td className="py-2 text-right text-slate-400">Current</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4} className="py-3 text-slate-400 text-center font-sans">
                      No directors saved yet. Add directors in your Taxpayer Profile to populate this register.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            <div className="border-t border-white/10 pt-3 space-y-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCipcFormType('cor39_director')}
                  className={`px-3 py-1 rounded text-xs font-semibold cursor-pointer ${
                    cipcFormType === 'cor39_director' ? 'bg-amber-400 text-slate-950' : 'bg-white/5 text-slate-300'
                  }`}
                >
                  CoR39 Director Change Template
                </button>
                <button
                  type="button"
                  onClick={() => setCipcFormType('cor21_address')}
                  className={`px-3 py-1 rounded text-xs font-semibold cursor-pointer ${
                    cipcFormType === 'cor21_address' ? 'bg-amber-400 text-slate-950' : 'bg-white/5 text-slate-300'
                  }`}
                >
                  CoR21 Address Change Template
                </button>
              </div>
              <div className="rounded bg-[#070b13] border border-white/10 p-3 text-xs text-slate-300 space-y-1">
                <div className="font-bold text-amber-300">
                  {cipcFormType === 'cor39_director'
                    ? 'Form CoR39 — Notice of Change of Directors (Template Only — Not Lodged)'
                    : 'Form CoR21.1 — Notice of Change of Registered Office (Template Only — Not Lodged)'}
                </div>
                <p>
                  Entity: {model.companyName} · CIPC Ref {CANONICAL_MASKED_TAX_REF} · Jurisdiction: Republic of South Africa · Status: Draft Pending Director Signatures.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. LABOUR & UIF SUB-TAB */}
      {subTab === 'labour_uif' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-[#0D1527] border border-white/10 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-white border-b border-white/10 pb-2">
              a) UIF uFiling Template &amp; c) Monthly Payslip (Aligned to Payroll)
            </h3>
            <div className="rounded bg-[#070b13] border border-white/10 p-3.5 text-xs space-y-2">
              <div className="flex justify-between font-bold text-white">
                <span>Consolidated Payslip Summary — {model.emp201.selectedMonth}</span>
                <span className="font-mono text-cyan-300">UIF Ref {CANONICAL_MASKED_TAX_REF}</span>
              </div>
              <div className="flex justify-between border-b border-white/5 py-1">
                <span className="text-slate-300">Employees Covered ({model.labour.payslipMonthly.employeeCount} IRP5 Profiles)</span>
                <span className="font-mono tabular-nums text-white">{formatZAR(model.labour.payslipMonthly.grossPay)} Gross</span>
              </div>
              <div className="flex justify-between border-b border-white/5 py-1">
                <span className="text-slate-300">Less: PAYE Income Tax (Matches EMP201)</span>
                <span className="font-mono tabular-nums text-rose-300">- {formatZAR(model.labour.payslipMonthly.paye)}</span>
              </div>
              <div className="flex justify-between border-b border-white/5 py-1">
                <span className="text-slate-300">Less: UIF Employee (1%)</span>
                <span className="font-mono tabular-nums text-rose-300">- {formatZAR(model.labour.payslipMonthly.uifEmployee)}</span>
              </div>
              <div className="flex justify-between border-b border-white/5 py-1">
                <span className="text-slate-400">Employer Statutory Add-ons (UIF 1% + SDL 1%)</span>
                <span className="font-mono tabular-nums text-slate-300">
                  {formatZAR(model.labour.payslipMonthly.uifEmployer + model.labour.payslipMonthly.sdlEmployer)}
                </span>
              </div>
              <div className="flex justify-between pt-1 text-sm font-bold text-emerald-400">
                <span>Net Pay Disbursed</span>
                <span className="font-mono tabular-nums">{formatZAR(model.labour.payslipMonthly.netPay)}</span>
              </div>
            </div>
          </div>

          <div className="bg-[#0D1527] border border-white/10 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-white border-b border-white/10 pb-2">
              b) BCEA Contract Template, d) Leave Register &amp; e) EE / BCEA Checklist
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setContractType('permanent')}
                className={`px-3 py-1 rounded text-xs font-semibold cursor-pointer ${
                  contractType === 'permanent' ? 'bg-amber-400 text-slate-950' : 'bg-white/5 text-slate-300'
                }`}
              >
                Permanent BCEA Contract
              </button>
              <button
                type="button"
                onClick={() => setContractType('fixed_term')}
                className={`px-3 py-1 rounded text-xs font-semibold cursor-pointer ${
                  contractType === 'fixed_term' ? 'bg-amber-400 text-slate-950' : 'bg-white/5 text-slate-300'
                }`}
              >
                Fixed-Term (§198B LRA)
              </button>
            </div>
            <p className="text-xs text-slate-300 bg-[#070b13] border border-white/10 rounded p-3">
              {contractType === 'permanent'
                ? 'Permanent Employment Template (Section 29 BCEA Written Particulars): Ordinary hours 45h/wk max, 1 month notice after 1 year, UIF 1% + PAYE statutory deductions, Confidentiality & POPIA consent clause.'
                : 'Fixed-Term Employment Template (Section 198B LRA): Explicit project justification, defined start & end dates, equal treatment after 3 months, statutory UIF enrollment.'}
            </p>
            <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
              <div className="bg-[#070b13] border border-white/10 rounded p-2.5">
                <div className="text-slate-400 font-sans">Annual Leave</div>
                <div className="text-white font-bold mt-0.5">15 Working Days</div>
              </div>
              <div className="bg-[#070b13] border border-white/10 rounded p-2.5">
                <div className="text-slate-400 font-sans">Sick Leave</div>
                <div className="text-white font-bold mt-0.5">30 Days / 36m</div>
              </div>
              <div className="bg-[#070b13] border border-white/10 rounded p-2.5">
                <div className="text-slate-400 font-sans">Family Resp.</div>
                <div className="text-white font-bold mt-0.5">3 Days / Year</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. COIDA SUB-TAB */}
      {subTab === 'coida' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-[#0D1527] border border-white/10 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-white border-b border-white/10 pb-2">
              a) COIDA Checklist &amp; b) Return of Earnings (ROE) From Payroll
            </h3>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-slate-300">Compensation Fund Reference</span>
                <span className="font-mono text-cyan-300">{CANONICAL_MASKED_TAX_REF}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-slate-300">Annualized Earnings (Matched to IRP5 Payroll)</span>
                <span className="font-mono tabular-nums text-white font-semibold">
                  {formatZAR(model.coida.annualizedEarningsForRoe)}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-slate-300">Tariff Assessment Rate</span>
                <span className="font-mono tabular-nums text-slate-300">{model.coida.assessmentRatePct}%</span>
              </div>
              <div className="flex justify-between pt-1 text-sm font-bold text-amber-300">
                <span>Estimated Annual ROE Assessment</span>
                <span className="font-mono tabular-nums">{formatZAR(model.coida.estimatedAnnualAssessment)}</span>
              </div>
            </div>
            <div className="rounded bg-amber-500/10 border border-amber-400/30 p-3 text-xs text-amber-200">
              W.As.8 Letter of Good Standing renewal: Pending ROE filing window (31 March).
            </div>
          </div>

          <div className="bg-[#0D1527] border border-white/10 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-white border-b border-white/10 pb-2">
              c) Injury on Duty Register &amp; d) OHSA Health &amp; Safety Policy (1 Page)
            </h3>
            <div className="text-xs bg-[#070b13] border border-white/10 rounded p-3 space-y-1">
              <div className="font-bold text-emerald-300">Injury on Duty Register &amp; W.Cl.2 Template</div>
              <p className="text-slate-300">
                2026 Incidents Recorded: 0. Employers must report qualifying workplace injuries within 7 days using Form W.Cl.2.
              </p>
            </div>
            <div className="text-xs bg-[#070b13] border border-white/10 rounded p-3 space-y-1.5 text-slate-300">
              <div className="font-bold text-white">Occupational Health &amp; Safety Policy (OHSA Act 85 of 1993)</div>
              <p>
                {model.companyName} maintains a safe working environment with designated First Aid representatives, electrical &amp; ergonomic workstation checks, hazard reporting log, and emergency evacuation procedures reviewed annually by management.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 6. POPIA & STATE SUB-TAB */}
      {subTab === 'popia_state' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="bg-[#0D1527] border border-white/10 rounded-xl p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-white border-b border-white/10 pb-2">
              a) POPIA Policy (Masking ON Default)
            </h3>
            <ul className="space-y-2 text-slate-300">
              <li>• Default PII &amp; Statutory Masking: Active ({CANONICAL_MASKED_TAX_REF}, Initial + Surname, Tokenized SA IDs).</li>
              <li>• Statutory Retention: Minimum 5 years (TAA §29 &amp; Companies Act).</li>
              <li>• Immutable Access Audit Log recorded on sensitive exports.</li>
              <li>• Explicit Taxpayer Consent Form template enforced prior to onboarding.</li>
            </ul>
          </div>

          <div className="bg-[#0D1527] border border-white/10 rounded-xl p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-white border-b border-white/10 pb-2">
              b) PAIA Section 51 Manual Template
            </h3>
            <ul className="space-y-2 text-slate-300">
              <li>• Entity: {model.companyName} (Ref {CANONICAL_MASKED_TAX_REF}).</li>
              <li>• Information Officer: Appointed Public Officer / Privacy Lead.</li>
              <li>• Statutory Records Held: CIPC Registers, IT14/VAT201/EMP501 Schedules, Employment Contracts, COIDA ROE.</li>
              <li>• Requester Form C procedure available per Promotion of Access to Information Act 2 of 2000.</li>
            </ul>
          </div>

          <div className="bg-[#0D1527] border border-white/10 rounded-xl p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-white border-b border-white/10 pb-2">
              c) Data Breach Response Plan (72-Hour SLA)
            </h3>
            <ol className="space-y-1.5 text-slate-300 list-decimal list-inside">
              <li>Contain &amp; revoke compromised tokens within 2 hours.</li>
              <li>Assess affected taxpayer identifiers &amp; preserve immutable audit trail.</li>
              <li>Notify Information Regulator &amp; affected data subjects within 72 hours (POPIA §22).</li>
              <li>Document root-cause remediation &amp; update InfoReg officer log.</li>
            </ol>
          </div>
        </div>
      )}

      {/* 7. EVIDENCE FILES SUB-TAB */}
      {subTab === 'evidence_files' && (
        <div className="bg-[#0D1527] border border-white/10 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
            <div>
              <h3 className="text-sm font-bold text-white">
                Statutory Evidence Files Checklist
              </h3>
              <p className="text-xs text-slate-400">
                Record supporting evidence entries or click status to toggle Complete / In Progress / Missing.
              </p>
            </div>
          </div>

          <form onSubmit={handleAddEvidenceRecord} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
            <input
              type="text"
              value={newEvidenceName}
              onChange={(e) => setNewEvidenceName(e.target.value)}
              placeholder="Document file name (e.g. SARS_TCS_Pin.pdf)"
              className="sm:col-span-2 bg-[#070b13] border border-white/15 rounded-lg px-3 py-2 text-white"
            />
            <select
              value={newEvidenceIssuer}
              onChange={(e) => setNewEvidenceIssuer(e.target.value as EvidenceFileRecord['issuer'])}
              className="bg-[#070b13] border border-white/15 rounded-lg px-3 py-2 text-white cursor-pointer"
            >
              <option value="SARS">SARS</option>
              <option value="CIPC">CIPC</option>
              <option value="Dept of Labour">Dept of Labour</option>
              <option value="Compensation Fund">Compensation Fund</option>
              <option value="Information Regulator">Information Regulator</option>
            </select>
            <div className="flex gap-2">
              <input
                type="text"
                value={newEvidenceDue}
                onChange={(e) => setNewEvidenceDue(e.target.value)}
                placeholder="Due YYYY-MM-DD"
                className="w-full bg-[#070b13] border border-white/15 rounded-lg px-2.5 py-2 text-white font-mono"
              />
              <button
                type="submit"
                className="px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-slate-400 font-semibold">
                  <th className="py-2.5 pr-3">File Name</th>
                  <th className="py-2.5 pr-3">Issuer</th>
                  <th className="py-2.5 pr-3">Ref</th>
                  <th className="py-2.5 pr-3">Date Issued</th>
                  <th className="py-2.5 pr-3">Expiry / Due Date</th>
                  <th className="py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {evidenceFiles.map((ev) => (
                  <tr key={ev.id} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 pr-3 font-mono text-white">{ev.fileName}</td>
                    <td className="py-2.5 pr-3 text-slate-300">{ev.issuer}</td>
                    <td className="py-2.5 pr-3 font-mono text-cyan-300">{ev.referenceMasked}</td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-300">{ev.dateIssued}</td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-300">{ev.expiryOrDueDate}</td>
                    <td className="py-2.5">
                      <button
                        type="button"
                        onClick={() => toggleEvidenceStatus(ev.id)}
                        className={`px-2.5 py-1 rounded text-xs font-bold cursor-pointer ${
                          ev.status === 'Complete'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : ev.status === 'In Progress'
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                        }`}
                      >
                        {ev.status}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* STATUTORY DRAFT NOTICE STRIP */}
      <div className="rounded-lg border border-white/10 bg-slate-900/60 px-4 py-2.5 text-center text-xs font-mono font-semibold text-slate-300">
        {SANDBOX_BANNER_TEXT}
      </div>
    </div>
  );
};
