import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Coins,
  Download,
  FileCheck2,
  FileSpreadsheet,
  Lock,
  Receipt,
  Scale,
  ShieldCheck,
  Table2,
  TrendingUp,
  Users,
} from 'lucide-react';
import { RoleType, TaxTransaction, UserTaxProfile } from '../types';
import { formatZAR, TaxRulesConfig } from '../utils/taxCalculations';
import { initialTransactions } from '../data/mockData';
import { downloadBlobFile, generateSubmissionRef } from '../utils/systemBridge';
import {
  CANONICAL_SANDBOX_HOST,
  GOVTECH_ISOLATED_TARGET,
  SANDBOX_MASKED_BADGE,
  SANDBOX_SIMULATION_BADGE,
  isSandboxEnvironment,
} from '../utils/envConfig';
import {
  maskCipcNumber,
  maskName,
  maskSarsTaxNumber,
  maskVatNumber,
  redactPiiInText,
} from '../lib/poipaMask';
import {
  buildUnifiedEightViewsModel,
  EightViewKey,
  getShortVendorLabel,
  selectCoreSixTransactions,
} from '../utils/unifiedEightViews';

interface UnifiedEightViewsHubProps {
  transactions: TaxTransaction[];
  profile: UserTaxProfile;
  taxRules: TaxRulesConfig;
  currentUserRole: RoleType;
  checkPermission: (action: string) => boolean;
  addAuditLog: (action: string, details: string, severity?: 'info' | 'warn' | 'crit') => void;
  showBanner: (msg: string) => void;
  onNavigateTab: (tabKey: string) => void;
  onOpenPopiaModal: () => void;
  initialView?: EightViewKey | 'matrix';
}

interface ViewMeta {
  key: EightViewKey;
  title: string;
  subtitle: string;
  targetTab?: string;
  targetLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

const EIGHT_VIEWS: ViewMeta[] = [
  {
    key: 'vat',
    title: 'VAT View (VAT201)',
    subtitle: 'Output 15%, Capital Input, S17(1) Apportionment & S17(2) Denials',
    targetTab: 'vat201_lodgement',
    targetLabel: 'Open VAT201 Center',
    icon: Receipt,
  },
  {
    key: 'payroll',
    title: 'Payroll View (EMP201 / EMP501)',
    subtitle: 'PAYE, ETI, S11F RA Benchmark, S8(1)(b) Travel & Fringe Benefits',
    targetTab: 'emp501_reconciliation',
    targetLabel: 'Open EMP501 Recon',
    icon: Users,
  },
  {
    key: 'provisional',
    title: 'Provisional Tax View (IRP6)',
    subtitle: 'Live Snapshot, Period 1/2 Estimates & Taxable Income Drivers',
    targetTab: 'overview',
    targetLabel: 'Open Live Ledger',
    icon: TrendingUp,
  },
  {
    key: 'company_tax',
    title: 'Company Tax View (IT14)',
    subtitle: 'Accounting Profit to Taxable Income Bridge (27% Corp / S12E SBC)',
    targetTab: 'sbc_wizard',
    targetLabel: 'Open S12E SBC & IT14',
    icon: Building2,
  },
  {
    key: 'bookkeeping',
    title: 'Bookkeeping View (Trial Balance)',
    subtitle: 'Balanced Double-Entry Accounts Derived Directly from Transactions',
    targetTab: 'afs_drafter',
    targetLabel: 'Open AFS Drafter',
    icon: FileSpreadsheet,
  },
  {
    key: 'audit',
    title: 'Audit View (SARS Letter)',
    subtitle: 'ITA34 Source Code 4015 Defence, Rule 7 ADR1 & Vault Proof',
    targetTab: 'ita34_decoder',
    targetLabel: 'Open Dispute War Room',
    icon: Scale,
  },
  {
    key: 'fintech',
    title: 'Fintech View (Crypto / Platform)',
    subtitle: 'Bank Rails, API Receipt Ingestion, CARF & Sandbox Gateway',
    targetTab: 'sandbox_hub',
    targetLabel: 'Open SARS Sandbox Hub',
    icon: Coins,
  },
  {
    key: 'popia',
    title: 'POPIA View (Masking)',
    subtitle: 'POPIA S19 Identifier Redaction Across All 6 Transactions & Exports',
    targetLabel: 'Open POPIA Governance',
    icon: Lock,
  },
];

export const UnifiedEightViewsHub: React.FC<UnifiedEightViewsHubProps> = ({
  transactions,
  profile,
  taxRules,
  currentUserRole,
  checkPermission,
  addAuditLog,
  showBanner,
  onNavigateTab,
  onOpenPopiaModal,
  initialView = 'vat',
}) => {
  const [activeView, setActiveView] = useState<EightViewKey | 'matrix'>(initialView);
  const [scopeMode, setScopeMode] = useState<'core6' | 'all'>('core6');
  const isSandbox = isSandboxEnvironment();

  const scopedTransactions = useMemo(() => {
    if (scopeMode === 'core6') {
      return selectCoreSixTransactions(transactions, initialTransactions.slice(0, 6));
    }
    return transactions;
  }, [scopeMode, transactions]);

  const model = useMemo(
    () => buildUnifiedEightViewsModel(scopedTransactions, profile, taxRules, isSandbox),
    [scopedTransactions, profile, taxRules, isSandbox]
  );

  const activeViewMeta = EIGHT_VIEWS.find((v) => v.key === activeView) || EIGHT_VIEWS[0];

  const handleExportViewCsv = () => {
    if (!checkPermission('canDownloadLedger')) {
      showBanner(`Access Denied: Role "${currentUserRole}" cannot export compliance matrices.`);
      return;
    }

    const ref = generateSubmissionRef('ZATAX-8V');
    const headers = [
      'TX_ID',
      'DATE',
      'VENDOR',
      'AMOUNT_ZAR',
      'VAT_VIEW',
      'PAYROLL_VIEW',
      'PROVISIONAL_IRP6_VIEW',
      'COMPANY_TAX_IT14_VIEW',
      'BOOKKEEPING_TRIAL_BALANCE',
      'AUDIT_SARS_LETTER_VIEW',
      'FINTECH_PLATFORM_VIEW',
      'POPIA_MASKED_VIEW',
    ];

    const rows = model.perTransactionMatrix.map((row) =>
      [
        `"${row.tx.id}"`,
        `"${row.tx.date}"`,
        `"${row.shortLabel}"`,
        row.tx.amount.toFixed(2),
        `"${row.vatView.replace(/"/g, '""')}"`,
        `"${row.payrollView.replace(/"/g, '""')}"`,
        `"${row.provisionalView.replace(/"/g, '""')}"`,
        `"${row.companyTaxView.replace(/"/g, '""')}"`,
        `"${row.bookkeepingView.replace(/"/g, '""')}"`,
        `"${row.auditView.replace(/"/g, '""')}"`,
        `"${row.fintechView.replace(/"/g, '""')}"`,
        `"${row.popiaView.replace(/"/g, '""')}"`,
      ].join(',')
    );

    const csv = redactPiiInText([
      `# ENTITY: ${maskName(profile.name)} | VAT ${maskVatNumber(profile.vatNumber || 'VAT-TOK-4910', false)} | Tax Ref ${maskSarsTaxNumber(profile.sarsTaxNumber || 'TAX-TOK-8273', false)} | CIPC ${maskCipcNumber(profile.registrationNumber || 'CIPC-TOK-7498', false)}`,
      `# SCOPE: ${scopeMode === 'core6' ? '6 Core Transactions' : `All ${scopedTransactions.length} Transactions`} | Reference: ${ref}`,
      '',
      headers.join(','),
      ...rows,
    ].join('\n'));

    downloadBlobFile(`SANDBOX_ONLY_Unified_8Views_Matrix_${ref}.csv`, csv, 'text/csv;charset=utf-8;');
    addAuditLog('UNIFIED_8VIEWS_EXPORT', `Exported 8-View matrix CSV (${model.coreTransactions.length} transactions, ${ref}).`, 'info');
    showBanner(`Downloaded SANDBOX_ONLY_Unified_8Views_Matrix_${ref}.csv`);
  };

  const handleExportTrialBalanceCsv = () => {
    if (!checkPermission('canDownloadLedger')) {
      showBanner(`Access Denied: Role "${currentUserRole}" cannot download Trial Balance CSVs.`);
      return;
    }

    const ref = generateSubmissionRef('TB');
    const header = 'ACCOUNT_CODE,ACCOUNT_NAME,CLASS,DEBIT_ZAR,CREDIT_ZAR,SOURCE_TRANSACTIONS';
    const lines = model.trialBalanceLines.map((line) =>
      [
        `"${line.accountCode}"`,
        `"${line.accountName.replace(/"/g, '""')}"`,
        `"${line.accountClass}"`,
        line.debit.toFixed(2),
        line.credit.toFixed(2),
        `"${line.sourceTxIds.join(';')}"`,
      ].join(',')
    );
    lines.push(
      `"TOTAL","Balanced Proof (${model.isTrialBalanceBalanced ? 'BALANCED' : 'UNBALANCED'})","",${model.trialBalanceTotalDebit.toFixed(2)},${model.trialBalanceTotalCredit.toFixed(2)},""`
    );

    downloadBlobFile(
      `SANDBOX_ONLY_Trial_Balance_${ref}.csv`,
      redactPiiInText([header, ...lines].join('\n')),
      'text/csv;charset=utf-8;'
    );
    addAuditLog('TRIAL_BALANCE_EXPORTED', `Exported Trial Balance CSV (${ref}) totaling R${model.trialBalanceTotalDebit.toFixed(2)}.`, 'info');
    showBanner(`Downloaded SANDBOX_ONLY_Trial_Balance_${ref}.csv`);
  };

  const handleExportAuditLetterTxt = () => {
    if (!checkPermission('canDownloadLedger')) {
      showBanner(`Access Denied: Role "${currentUserRole}" cannot export SARS verification letter drafts.`);
      return;
    }
    const ref = generateSubmissionRef('SARS-LTR');
    const body = redactPiiInText([
      'DRAFT RESPONSE TO SARS VERIFICATION / ITA34 ADJUSTMENT NOTICE',
      `Reference: ${ref}`,
      `Taxpayer: ${maskName(profile.name)} (Tax Ref ${maskSarsTaxNumber(profile.sarsTaxNumber || 'TAX-TOK-8273', false)})`,
      `Scope: ${model.coreTransactions.length} Source Transactions`,
      '',
      ...model.perTransactionMatrix.map(
        (r, i) => `${i + 1}. ${r.shortLabel} (${r.tx.date}) — ${formatZAR(r.tx.amount)}: ${r.auditView}`
      ),
      '',
      'Statutory Basis: Income Tax Act 58 of 1962 S11(a), S11(e), S11F, S23(c); VAT Act 89 of 1991 S17 & S20; TAA Rule 7.',
    ].join('\n'));

    downloadBlobFile(`SANDBOX_ONLY_SARS_Audit_Letter_Draft_${ref}.txt`, body, 'text/plain;charset=utf-8;');
    addAuditLog('SARS_AUDIT_LETTER_EXPORTED', `Exported draft SARS Verification Letter (${ref}).`, 'info');
    showBanner(`Downloaded SANDBOX_ONLY_SARS_Audit_Letter_Draft_${ref}.txt`);
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* HEADER & SINGLE-SOURCE TOP STRIP */}
      <section className="bg-[#0D1527] border border-white/10 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="text-xs text-slate-400 font-mono flex flex-wrap items-center gap-2">
              <span className="text-amber-300 font-semibold">{SANDBOX_SIMULATION_BADGE}</span>
              <span aria-hidden="true">/</span>
              <span className="text-cyan-300">{SANDBOX_MASKED_BADGE}</span>
              <span aria-hidden="true">/</span>
              <span>VAT {maskVatNumber(profile.vatNumber || 'VAT-TOK-4910', false)}</span>
              <span aria-hidden="true">·</span>
              <span>Tax Ref {maskSarsTaxNumber(profile.sarsTaxNumber || 'TAX-TOK-8273', false)}</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              Same 6 Transactions Across 8 Statutory &amp; Operational Views
            </h2>
            <p className="text-sm text-slate-300 max-w-3xl">
              One immutable ledger source derives VAT201, EMP201/EMP501, IRP6 Provisional, IT14 Company Tax,
              Trial Balance Bookkeeping, SARS Audit Defence, Fintech Rails, and POPIA Masking simultaneously.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex items-center p-1 bg-slate-900 border border-white/10 rounded-lg">
              <button
                type="button"
                onClick={() => setScopeMode('core6')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  scopeMode === 'core6' ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400 hover:text-white'
                }`}
                id="eight-views-scope-core6"
              >
                Core 6 Transactions
              </button>
              <button
                type="button"
                onClick={() => setScopeMode('all')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  scopeMode === 'all' ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400 hover:text-white'
                }`}
                id="eight-views-scope-all"
              >
                Full Entity ({transactions.length})
              </button>
            </div>

            <button
              type="button"
              onClick={handleExportViewCsv}
              className="px-4 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              id="export-8views-matrix-csv"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export 8-View CSV</span>
            </button>
          </div>
        </div>

        {/* SOURCE TRANSACTIONS STRIP */}
        <div className="border-t border-white/10 pt-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="font-semibold text-slate-200">
              Single Source Ledger ({model.coreTransactions.length} transactions)
            </span>
            <span className="font-mono tabular-nums">
              Gross Flow: {formatZAR(model.fintechSummary.grossDigitalFlowZAR)}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {model.coreTransactions.map((tx) => {
              const label = getShortVendorLabel(tx);
              const isFlagged = tx.status === 'flagged_mixed_use';
              return (
                <div
                  key={tx.id}
                  className="bg-[#070b13] border border-white/10 rounded-lg px-3 py-2.5 flex flex-col justify-between gap-1"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-white truncate">{label}</span>
                    <span
                      className={`font-mono text-[11px] ${
                        tx.type === 'income'
                          ? 'text-emerald-400'
                          : isFlagged
                          ? 'text-amber-300'
                          : 'text-slate-400'
                      }`}
                    >
                      {tx.type === 'income' ? 'Income' : isFlagged ? 'Flagged' : tx.type}
                    </span>
                  </div>
                  <div className="font-mono tabular-nums text-sm font-bold text-slate-100">
                    {formatZAR(tx.amount)}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {tx.date} · {tx.deductiblePercentage}% tax
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 8 VIEW SELECTOR TABS + FULL MATRIX */}
        <div className="border-t border-white/10 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            {EIGHT_VIEWS.map((view) => {
              const Icon = view.icon;
              const isActive = activeView === view.key;
              return (
                <button
                  key={view.key}
                  type="button"
                  onClick={() => setActiveView(view.key)}
                  id={`eight-view-tab-${view.key}`}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50'
                      : 'bg-[#070b13] text-slate-300 border-white/10 hover:text-white hover:border-white/25'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{view.title}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setActiveView('matrix')}
              id="eight-view-tab-matrix"
              className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'matrix'
                  ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                  : 'bg-[#070b13] text-slate-300 border-white/10 hover:text-white hover:border-white/25'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              <span>All 8 Views Matrix</span>
            </button>
          </div>
        </div>
      </section>

      {/* ACTIVE VIEW DETAIL PANEL */}
      {activeView !== 'matrix' && (
        <section className="bg-[#0D1527] border border-white/10 rounded-xl p-6 space-y-5" id={`eight-view-panel-${activeView}`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div>
              <h3 className="text-lg font-bold text-white">{activeViewMeta.title}</h3>
              <p className="text-xs text-slate-400 mt-0.5">{activeViewMeta.subtitle}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {activeView === 'bookkeeping' && (
                <button
                  type="button"
                  onClick={handleExportTrialBalanceCsv}
                  className="px-3.5 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  id="export-trial-balance-csv"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Trial Balance CSV</span>
                </button>
              )}
              {activeView === 'audit' && (
                <button
                  type="button"
                  onClick={handleExportAuditLetterTxt}
                  className="px-3.5 py-2 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  id="export-audit-letter-txt"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download SARS Letter Draft</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (activeView === 'popia') {
                    onOpenPopiaModal();
                  } else if (activeViewMeta.targetTab) {
                    onNavigateTab(activeViewMeta.targetTab);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                id="eight-view-launch-target"
              >
                <span>{activeViewMeta.targetLabel}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* VIEW 1: VAT201 */}
          {activeView === 'vat' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="bg-[#070b13] border border-white/10 rounded-lg p-3.5">
                  <div className="text-xs text-slate-400">Canonical VAT201 Output</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-white mt-1">
                    {formatZAR(model.vat201Canonical.totalOutputTax)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">Standard 15% Supplies</div>
                </div>
                <div className="bg-[#070b13] border border-white/10 rounded-lg p-3.5">
                  <div className="text-xs text-slate-400">Canonical VAT201 Input</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-emerald-400 mt-1">
                    {formatZAR(model.vat201Canonical.totalInputTax)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">Capital + Ops + Bad Debt + Customs</div>
                </div>
                <div className="bg-[#070b13] border border-white/10 rounded-lg p-3.5">
                  <div className="text-xs text-slate-400">Canonical Net VAT201</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-amber-300 mt-1">
                    {formatZAR(model.vat201Canonical.netVatPayableOrRefund)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{model.vat201Canonical.positionLabel} (2026/02)</div>
                </div>
                <div className="bg-[#070b13] border border-white/10 rounded-lg p-3.5">
                  <div className="text-xs text-slate-400">Selected Tx VAT Net</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-cyan-300 mt-1">
                    {formatZAR(model.vatFromTransactions.netVat)}
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono tabular-nums mt-0.5">
                    Out {formatZAR(model.vatFromTransactions.outputVat)} / In {formatZAR(model.vatFromTransactions.inputVatClaimable)}
                  </div>
                </div>
              </div>
              <TransactionLensTable rows={model.perTransactionMatrix} selector={(r) => r.vatView} columnTitle="VAT201 Box & S17 Treatment" />
            </div>
          )}

          {/* VIEW 2: PAYROLL (EMP201 / EMP501) */}
          {activeView === 'payroll' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="bg-[#070b13] border border-white/10 rounded-lg p-3.5">
                  <div className="text-xs text-slate-400">EMP501 Interim PAYE (4102)</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-white mt-1">
                    {formatZAR(model.emp501Canonical.totalPaye)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">Period {model.emp501Period}</div>
                </div>
                <div className="bg-[#070b13] border border-white/10 rounded-lg p-3.5">
                  <div className="text-xs text-slate-400">ETI Youth Offset (4118)</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-teal-400 mt-1">
                    {formatZAR(model.emp501Canonical.totalEti)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">Employment Tax Incentive</div>
                </div>
                <div className="bg-[#070b13] border border-white/10 rounded-lg p-3.5">
                  <div className="text-xs text-slate-400">Net EMP501 Liability</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-cyan-300 mt-1">
                    {formatZAR(model.emp501Canonical.netLiability)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">PAYE + SDL + UIF - ETI</div>
                </div>
                <div className="bg-[#070b13] border border-white/10 rounded-lg p-3.5">
                  <div className="text-xs text-slate-400">Reconciliation Variance</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-emerald-400 mt-1">
                    {formatZAR(model.emp501Canonical.paymentVariance)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {model.emp501Canonical.isBalanced ? 'BALANCED' : 'VARIANCE DETECTED'}
                  </div>
                </div>
              </div>
              <TransactionLensTable rows={model.perTransactionMatrix} selector={(r) => r.payrollView} columnTitle="Payroll / IRP5 / Seventh Schedule Impact" />
            </div>
          )}

          {/* VIEW 3: PROVISIONAL TAX (IRP6) */}
          {activeView === 'provisional' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="bg-[#070b13] border border-white/10 rounded-lg p-3.5">
                  <div className="text-xs text-slate-400">Gross Income (Live Snapshot)</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-white mt-1">
                    {formatZAR(model.snapshot.grossIncome)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">Ex-VAT receipts &amp; statutory</div>
                </div>
                <div className="bg-[#070b13] border border-white/10 rounded-lg p-3.5">
                  <div className="text-xs text-slate-400">Capital &amp; S11F Deductions</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-emerald-400 mt-1">
                    {formatZAR(model.snapshot.capitalAllowances + model.snapshot.retirementContributions)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">Includes Dell &amp; Allan Gray RA</div>
                </div>
                <div className="bg-[#070b13] border border-white/10 rounded-lg p-3.5">
                  <div className="text-xs text-slate-400">Net Taxable Income</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-cyan-300 mt-1">
                    {formatZAR(model.snapshot.netTaxableIncome)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">IRP6 Period 1 &amp; 2 Base</div>
                </div>
                <div className="bg-[#070b13] border border-white/10 rounded-lg p-3.5">
                  <div className="text-xs text-slate-400">Estimated Normal Tax</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-amber-300 mt-1">
                    {formatZAR(model.snapshot.estimatedNormalTax)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Cycle: {profile.provisionalCycle}
                  </div>
                </div>
              </div>
              <TransactionLensTable rows={model.perTransactionMatrix} selector={(r) => r.provisionalView} columnTitle="IRP6 Provisional Estimate Effect" />
            </div>
          )}

          {/* VIEW 4: COMPANY TAX (IT14) */}
          {activeView === 'company_tax' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="bg-[#070b13] border border-white/10 rounded-lg p-3.5">
                  <div className="text-xs text-slate-400">Accounting Profit (Sample)</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-white mt-1">
                    {formatZAR(model.companyTaxReconciliation.accountingNetProfit)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">Ex-VAT revenue less opex</div>
                </div>
                <div className="bg-[#070b13] border border-white/10 rounded-lg p-3.5">
                  <div className="text-xs text-slate-400">Non-Deductible Add-Backs</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-rose-400 mt-1">
                    +{formatZAR(model.companyTaxReconciliation.nonDeductibleAddBacks)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">Woolworths S23(c) + 20% Vodacom</div>
                </div>
                <div className="bg-[#070b13] border border-white/10 rounded-lg p-3.5">
                  <div className="text-xs text-slate-400">Capex &amp; S11F Allowances</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-emerald-400 mt-1">
                    -{formatZAR(model.companyTaxReconciliation.capitalAndRetirementAllowances)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">Dell S11(e)/12B + Allan Gray</div>
                </div>
                <div className="bg-[#070b13] border border-white/10 rounded-lg p-3.5">
                  <div className="text-xs text-slate-400">IT14 Tax (27% vs S12E SBC)</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-cyan-300 mt-1">
                    {formatZAR(model.companyTaxReconciliation.estimatedCorporateTax)}
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono tabular-nums mt-0.5">
                    SBC Bracket: {formatZAR(model.companyTaxReconciliation.sbcTaxEstimate)}
                  </div>
                </div>
              </div>
              <TransactionLensTable rows={model.perTransactionMatrix} selector={(r) => r.companyTaxView} columnTitle="IT14 / ITR14 Statutory Tax Adjustment" />
            </div>
          )}

          {/* VIEW 5: BOOKKEEPING (TRIAL BALANCE) */}
          {activeView === 'bookkeeping' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-[#070b13] border border-white/10 rounded-lg px-4 py-3 text-xs">
                <div className="flex items-center gap-2">
                  <ShieldCheck className={`w-4 h-4 ${model.isTrialBalanceBalanced ? 'text-emerald-400' : 'text-rose-400'}`} />
                  <span className="font-semibold text-white">
                    Double-Entry Trial Balance Proof: {model.isTrialBalanceBalanced ? 'BALANCED' : 'OUT OF BALANCE'}
                  </span>
                </div>
                <div className="font-mono tabular-nums text-slate-300 flex items-center gap-4">
                  <span>Total Debits: <strong className="text-white">{formatZAR(model.trialBalanceTotalDebit)}</strong></span>
                  <span>Total Credits: <strong className="text-white">{formatZAR(model.trialBalanceTotalCredit)}</strong></span>
                </div>
              </div>

              <div className="overflow-x-auto border border-white/10 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#070b13] text-slate-400 border-b border-white/10">
                    <tr>
                      <th className="py-2.5 px-3 font-semibold">Code</th>
                      <th className="py-2.5 px-3 font-semibold">General Ledger Account</th>
                      <th className="py-2.5 px-3 font-semibold">Class</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Debit (ZAR)</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Credit (ZAR)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {model.trialBalanceLines.map((line) => (
                      <tr key={line.accountCode} className="hover:bg-white/[0.02]">
                        <td className="py-2.5 px-3 font-mono text-cyan-300">{line.accountCode}</td>
                        <td className="py-2.5 px-3 text-white font-medium">{line.accountName}</td>
                        <td className="py-2.5 px-3 text-slate-400">{line.accountClass}</td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-100">
                          {line.debit > 0 ? formatZAR(line.debit) : '—'}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-100">
                          {line.credit > 0 ? formatZAR(line.credit) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-[#070b13] border-t border-white/15 font-bold">
                    <tr>
                      <td colSpan={3} className="py-2.5 px-3 text-slate-200">Trial Balance Totals</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-right text-emerald-400">
                        {formatZAR(model.trialBalanceTotalDebit)}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-right text-emerald-400">
                        {formatZAR(model.trialBalanceTotalCredit)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              <TransactionLensTable rows={model.perTransactionMatrix} selector={(r) => r.bookkeepingView} columnTitle="Journal Posting Breakdown" />
            </div>
          )}

          {/* VIEW 6: AUDIT (SARS LETTER) */}
          {activeView === 'audit' && (
            <div className="space-y-5">
              <div className="bg-[#070b13] border border-white/10 rounded-lg p-4 text-xs text-slate-300 space-y-1.5">
                <div className="font-semibold text-white flex items-center justify-between gap-2">
                  <span>SARS Verification &amp; TAA Rule 7 Objection Readiness</span>
                  <span className="font-mono text-amber-300">Source Code 4015 · 80-Business-Day Window</span>
                </div>
                <p>
                  Vault evidence links <span className="font-mono text-cyan-300">Logbook_2026.pdf (Vault #789, 12,450 km)</span> and{' '}
                  <span className="font-mono text-cyan-300">Purchase_Agreement.pdf</span> under Income Tax Act S11(a), while
                  flagging non-deductible mixed-use entries before SARS audit understatement penalties (TAA S222) arise.
                </p>
              </div>
              <TransactionLensTable rows={model.perTransactionMatrix} selector={(r) => r.auditView} columnTitle="SARS Verification Substantiation & Vault Proof" />
            </div>
          )}

          {/* VIEW 7: FINTECH (CRYPTO / PLATFORM) */}
          {activeView === 'fintech' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="bg-[#070b13] border border-white/10 rounded-lg p-3.5">
                  <div className="text-xs text-slate-400">Open Banking Rails</div>
                  <div className="text-base font-bold text-white mt-1">
                    {model.fintechSummary.bankRails.length} Connected Feeds
                  </div>
                  <div className="text-[11px] text-slate-400 truncate mt-0.5">
                    {model.fintechSummary.bankRails.join(' · ')}
                  </div>
                </div>
                <div className="bg-[#070b13] border border-white/10 rounded-lg p-3.5">
                  <div className="text-xs text-slate-400">CARF Crypto Events</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-emerald-400 mt-1">
                    {model.fintechSummary.carfCryptoEvents}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">No unallocated crypto swaps</div>
                </div>
                <div className="bg-[#070b13] border border-white/10 rounded-lg p-3.5">
                  <div className="text-xs text-slate-400">Anomaly Triggers</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-amber-300 mt-1">
                    {model.fintechSummary.flaggedMixedUseCount}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">Mixed-use MCC flagged</div>
                </div>
                <div className="bg-[#070b13] border border-white/10 rounded-lg p-3.5">
                  <div className="text-xs text-slate-400">Canonical Sandbox Host</div>
                  <div className="text-xs font-bold font-mono text-cyan-300 mt-1 break-all">
                    {CANONICAL_SANDBOX_HOST}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Isolated: {GOVTECH_ISOLATED_TARGET}
                  </div>
                </div>
              </div>
              <TransactionLensTable rows={model.perTransactionMatrix} selector={(r) => r.fintechView} columnTitle="Digital Rail, API & Platform Classification" />
            </div>
          )}

          {/* VIEW 8: POPIA (MASKING) */}
          {activeView === 'popia' && (
            <div className="space-y-5">
              <div className="overflow-x-auto border border-white/10 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#070b13] text-slate-400 border-b border-white/10">
                    <tr>
                      <th className="py-2.5 px-3 font-semibold">Protected Field</th>
                      <th className="py-2.5 px-3 font-semibold">Compliance Surface</th>
                      <th className="py-2.5 px-3 font-semibold">Active Masked Value</th>
                      <th className="py-2.5 px-3 font-semibold">Enforced Rule</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {model.popiaMasks.map((item) => (
                      <tr key={item.label} className="hover:bg-white/[0.02]">
                        <td className="py-2.5 px-3 text-white font-medium">{item.label}</td>
                        <td className="py-2.5 px-3 text-slate-400">{item.category}</td>
                        <td className="py-2.5 px-3 font-mono text-cyan-300">{item.maskedValue}</td>
                        <td className="py-2.5 px-3 text-slate-400">{item.rule}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <TransactionLensTable rows={model.perTransactionMatrix} selector={(r) => r.popiaView} columnTitle="Transaction & Export POPIA Redaction" />
            </div>
          )}
        </section>
      )}

      {/* ALL 8 VIEWS UNIFIED MATRIX */}
      {activeView === 'matrix' && (
        <section className="bg-[#0D1527] border border-white/10 rounded-xl p-6 space-y-4" id="eight-view-panel-matrix">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-bold text-white">Complete 8-View Derivation Matrix</h3>
              <p className="text-xs text-slate-400">
                Every transaction mapped horizontally across all 8 South African tax, accounting, fintech, and POPIA views.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto border border-white/10 rounded-lg">
            <table className="w-full text-left text-[11px] min-w-[1150px]">
              <thead className="bg-[#070b13] text-slate-400 border-b border-white/10">
                <tr>
                  <th className="py-2.5 px-2.5 font-semibold">Transaction</th>
                  <th className="py-2.5 px-2.5 font-semibold text-right">Amount</th>
                  <th className="py-2.5 px-2.5 font-semibold">1. VAT (VAT201)</th>
                  <th className="py-2.5 px-2.5 font-semibold">2. Payroll (EMP)</th>
                  <th className="py-2.5 px-2.5 font-semibold">3. Provisional (IRP6)</th>
                  <th className="py-2.5 px-2.5 font-semibold">4. Company Tax (IT14)</th>
                  <th className="py-2.5 px-2.5 font-semibold">5. Trial Balance</th>
                  <th className="py-2.5 px-2.5 font-semibold">6. Audit (SARS Letter)</th>
                  <th className="py-2.5 px-2.5 font-semibold">7. Fintech Rail</th>
                  <th className="py-2.5 px-2.5 font-semibold">8. POPIA Masking</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {model.perTransactionMatrix.map((row) => (
                  <tr key={row.tx.id} className="hover:bg-white/[0.02] align-top">
                    <td className="py-2.5 px-2.5 font-semibold text-white whitespace-nowrap">
                      <div>{row.shortLabel}</div>
                      <div className="text-[10px] font-mono text-slate-400">{row.tx.date}</div>
                    </td>
                    <td className="py-2.5 px-2.5 font-mono tabular-nums text-right text-slate-100 whitespace-nowrap">
                      {formatZAR(row.tx.amount)}
                    </td>
                    <td className="py-2.5 px-2.5 text-slate-300">{row.vatView}</td>
                    <td className="py-2.5 px-2.5 text-slate-300">{row.payrollView}</td>
                    <td className="py-2.5 px-2.5 text-slate-300">{row.provisionalView}</td>
                    <td className="py-2.5 px-2.5 text-slate-300">{row.companyTaxView}</td>
                    <td className="py-2.5 px-2.5 text-slate-300">{row.bookkeepingView}</td>
                    <td className="py-2.5 px-2.5 text-slate-300">{row.auditView}</td>
                    <td className="py-2.5 px-2.5 text-slate-300">{row.fintechView}</td>
                    <td className="py-2.5 px-2.5 font-mono text-cyan-300">{row.popiaView}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};

interface TransactionLensTableProps {
  rows: ReturnType<typeof buildUnifiedEightViewsModel>['perTransactionMatrix'];
  selector: (row: ReturnType<typeof buildUnifiedEightViewsModel>['perTransactionMatrix'][number]) => string;
  columnTitle: string;
}

const TransactionLensTable: React.FC<TransactionLensTableProps> = ({ rows, selector, columnTitle }) => (
  <div className="overflow-x-auto border border-white/10 rounded-lg">
    <table className="w-full text-left text-xs">
      <thead className="bg-[#070b13] text-slate-400 border-b border-white/10">
        <tr>
          <th className="py-2.5 px-3 font-semibold">Date</th>
          <th className="py-2.5 px-3 font-semibold">Transaction</th>
          <th className="py-2.5 px-3 font-semibold text-right">Amount (ZAR)</th>
          <th className="py-2.5 px-3 font-semibold">{columnTitle}</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-white/5">
        {rows.map((row) => (
          <tr key={row.tx.id} className="hover:bg-white/[0.02]">
            <td className="py-2.5 px-3 font-mono text-slate-400 whitespace-nowrap">{row.tx.date}</td>
            <td className="py-2.5 px-3">
              <div className="font-semibold text-white">{row.shortLabel}</div>
              <div className="text-[11px] text-slate-400">{row.tx.description}</div>
            </td>
            <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-100 whitespace-nowrap">
              {formatZAR(row.tx.amount)}
            </td>
            <td className="py-2.5 px-3 text-slate-200">{selector(row)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);
