import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileCheck2,
  Lock,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import { User } from 'firebase/auth';
import {
  fetchUserComplianceRecord,
  saveUserComplianceInput,
} from '../services/zataxFirebaseService';
import {
  computeFilingPackFromUserInputs,
  scrubSensitiveTextForFirestore,
  ZATAX_DISCLAIMER,
  ZataxComplianceInputRecord,
} from '../services/zataxVaultHelpers';
import {
  maskCipcNumber,
  maskPayeNumber,
  maskSarsTaxNumber,
  maskVatNumber,
} from '../lib/poipaMask';

interface ZataxRealComplianceAndFilingPanelProps {
  currentUser: User | null;
  unlocked: boolean;
  isAdmin: boolean;
  activePlanLabel: string;
  formatZAR: (val: number) => string;
  onOpenAuth: () => void;
  onOpenPricing: () => void;
  showBanner: (msg: string) => void;
}

const EMPTY_COMPLIANCE_FORM = (
  uid = ''
): Omit<ZataxComplianceInputRecord, 'createdAt' | 'updatedAt'> => ({
  uid,
  entityName: '',
  entityType: 'Private Company (Pty) Ltd',
  sarsTaxNumberMasked: '',
  cipcNumberMasked: '',
  uifReferenceMasked: '',
  vatNumberMasked: '',
  payeNumberMasked: '',
  taxYear: '2026/2027',
  grossIncomeZar: 0,
  deductibleExpensesZar: 0,
  payrollRemunerationZar: 0,
  payeWithheldZar: 0,
  uifContributionZar: 0,
  sdlContributionZar: 0,
  etiClaimZar: 0,
  outputVatZar: 0,
  inputVatZar: 0,
  sarsStatus: 'PENDING_CHECK',
  cipcStatus: 'PENDING_CHECK',
  uifStatus: 'PENDING_CHECK',
  notes: '',
});

export const ZataxRealComplianceAndFilingPanel: React.FC<
  ZataxRealComplianceAndFilingPanelProps
> = ({
  currentUser,
  unlocked,
  isAdmin,
  activePlanLabel,
  formatZAR,
  onOpenAuth,
  onOpenPricing,
  showBanner,
}) => {
  const [form, setForm] = useState(EMPTY_COMPLIANCE_FORM(currentUser?.uid || ''));
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadedFromCloud, setLoadedFromCloud] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!currentUser || !currentUser.emailVerified) {
      setForm(EMPTY_COMPLIANCE_FORM(''));
      setLoadedFromCloud(false);
      return;
    }

    setLoading(true);
    fetchUserComplianceRecord(currentUser.uid, 'primary_entity')
      .then((rec) => {
        if (cancelled) return;
        if (rec) {
          setForm({
            ...EMPTY_COMPLIANCE_FORM(currentUser.uid),
            ...rec,
            uid: currentUser.uid,
          });
          setLoadedFromCloud(true);
        } else {
          setForm(EMPTY_COMPLIANCE_FORM(currentUser.uid));
          setLoadedFromCloud(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoadedFromCloud(false);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentUser?.uid, currentUser?.emailVerified]);

  const filingDrafts = useMemo(
    () =>
      computeFilingPackFromUserInputs({
        ...form,
        uid: currentUser?.uid || 'guest',
      }),
    [form, currentUser?.uid]
  );

  const handleSaveToFirestore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    if (!currentUser.emailVerified) {
      showBanner('Please verify your email address before saving compliance records.');
      onOpenAuth();
      return;
    }
    if (!form.entityName.trim()) {
      showBanner('Enter your registered Entity / Taxpayer Name before saving.');
      return;
    }

    setSaving(true);
    try {
      const normalizedPayload = {
        entityName: form.entityName.trim(),
        entityType: form.entityType,
        sarsTaxNumberMasked: form.sarsTaxNumberMasked.trim()
          ? maskSarsTaxNumber(form.sarsTaxNumberMasked, true)
          : 'TAX-TOK-PENDING',
        cipcNumberMasked: form.cipcNumberMasked.trim()
          ? maskCipcNumber(form.cipcNumberMasked, true)
          : '••••/••••••/07',
        uifReferenceMasked: form.uifReferenceMasked.trim()
          ? `UIF-TOK-****${form.uifReferenceMasked.replace(/\D/g, '').slice(-4).padStart(4, '0')}`
          : 'UIF-TOK-PENDING',
        vatNumberMasked: form.vatNumberMasked?.trim()
          ? maskVatNumber(form.vatNumberMasked, true)
          : '',
        payeNumberMasked: form.payeNumberMasked?.trim()
          ? maskPayeNumber(form.payeNumberMasked, true)
          : '',
        taxYear: form.taxYear,
        grossIncomeZar: Math.max(0, Number(form.grossIncomeZar || 0)),
        deductibleExpensesZar: Math.max(0, Number(form.deductibleExpensesZar || 0)),
        payrollRemunerationZar: Math.max(0, Number(form.payrollRemunerationZar || 0)),
        payeWithheldZar: Math.max(0, Number(form.payeWithheldZar || 0)),
        uifContributionZar: Math.max(0, Number(form.uifContributionZar || 0)),
        sdlContributionZar: Math.max(0, Number(form.sdlContributionZar || 0)),
        etiClaimZar: Math.max(0, Number(form.etiClaimZar || 0)),
        outputVatZar: Math.max(0, Number(form.outputVatZar || 0)),
        inputVatZar: Math.max(0, Number(form.inputVatZar || 0)),
        sarsStatus: form.sarsStatus,
        cipcStatus: form.cipcStatus,
        uifStatus: form.uifStatus,
        notes: scrubSensitiveTextForFirestore(form.notes || ''),
      };

      await saveUserComplianceInput({
        user: currentUser,
        recordId: 'primary_entity',
        input: normalizedPayload,
      });

      setForm((prev) => ({
        ...prev,
        ...normalizedPayload,
      }));
      setLoadedFromCloud(true);
      showBanner('Compliance Check inputs saved to Firestore. Filing Pack drafts updated.');
    } catch (err: any) {
      showBanner(`Unable to save compliance data: ${err?.message || 'Firestore error'}`);
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadFilingPackPdf = () => {
    if (!unlocked) {
      showBanner('Paywall Locked: Activate a ZAtax plan via Capitec EFT (****5013) or log in as Admin to download the Filing Pack PDF.');
      onOpenPricing();
      return;
    }
    if (!form.entityName.trim()) {
      showBanner('Enter and save your real entity compliance inputs before generating your Filing Pack PDF.');
      return;
    }

    const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
    let y = 48;

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(14);
    pdf.text('ZATAX COMPLIANCE ADVISOR — STATUTORY FILING PACK (DRAFT)', 40, y);
    y += 18;

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9);
    pdf.setTextColor(180, 83, 9);
    pdf.text(`SANDBOX MODE ON · ${ZATAX_DISCLAIMER}`, 40, y);
    y += 16;

    pdf.setTextColor(30, 41, 59);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(10);
    pdf.text(`Entity: ${filingDrafts.entityName} (${form.entityType})`, 40, y);
    y += 14;
    pdf.text(
      `Tax Year: ${filingDrafts.taxYear} | Plan: ${activePlanLabel} | Settlement Account: ****5013`,
      40,
      y
    );
    y += 14;
    pdf.text(
      `Refs (Masked): SARS ${form.sarsTaxNumberMasked || 'N/A'} | CIPC ${form.cipcNumberMasked || 'N/A'} | UIF ${form.uifReferenceMasked || 'N/A'}`,
      40,
      y
    );
    y += 22;

    // 1. Compliance Check Summary
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(11);
    pdf.text('1. COMPLIANCE CHECK (SARS / CIPC / UIF)', 40, y);
    y += 14;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(10);
    pdf.text(`- SARS Status: ${filingDrafts.complianceSummary.sarsStatus}`, 48, y);
    y += 14;
    pdf.text(`- CIPC Status: ${filingDrafts.complianceSummary.cipcStatus}`, 48, y);
    y += 14;
    pdf.text(`- UIF Status:  ${filingDrafts.complianceSummary.uifStatus}`, 48, y);
    y += 22;

    // 2. ITR12 Draft
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(11);
    pdf.text('2. ITR12 INCOME TAX RETURN DRAFT (FROM USER INPUTS)', 40, y);
    y += 14;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(10);
    pdf.text(`Gross Income:           ${formatZAR(filingDrafts.itr12.grossIncomeZar)}`, 48, y);
    y += 14;
    pdf.text(`Deductible Expenses:    ${formatZAR(filingDrafts.itr12.deductibleExpensesZar)}`, 48, y);
    y += 14;
    pdf.text(`Net Taxable Income:     ${formatZAR(filingDrafts.itr12.taxableIncomeZar)}`, 48, y);
    y += 14;
    pdf.text(`Estimated Tax Draft:    ${formatZAR(filingDrafts.itr12.estimatedTaxZar)}`, 48, y);
    y += 22;

    // 3. EMP201 Draft
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(11);
    pdf.text('3. EMP201 MONTHLY EMPLOYER DECLARATION DRAFT', 40, y);
    y += 14;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(10);
    pdf.text(`Gross Remuneration:     ${formatZAR(filingDrafts.emp201.payrollRemunerationZar)}`, 48, y);
    y += 14;
    pdf.text(`PAYE Withheld:          ${formatZAR(filingDrafts.emp201.payeWithheldZar)}`, 48, y);
    y += 14;
    pdf.text(`UIF Contribution (2%):  ${formatZAR(filingDrafts.emp201.uifContributionZar)}`, 48, y);
    y += 14;
    pdf.text(`SDL Contribution (1%):  ${formatZAR(filingDrafts.emp201.sdlContributionZar)}`, 48, y);
    y += 14;
    pdf.text(`ETI Relief Claimed:     -${formatZAR(filingDrafts.emp201.etiClaimZar)}`, 48, y);
    y += 14;
    pdf.text(`Net EMP201 Payable:     ${formatZAR(filingDrafts.emp201.netEmp201PayableZar)}`, 48, y);
    y += 22;

    // 4. VAT201 Draft
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(11);
    pdf.text('4. VAT201 RETURN DRAFT', 40, y);
    y += 14;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(10);
    pdf.text(`Output VAT Declared:    ${formatZAR(filingDrafts.vat201.outputVatZar)}`, 48, y);
    y += 14;
    pdf.text(`Input VAT Claimed:      ${formatZAR(filingDrafts.vat201.inputVatZar)}`, 48, y);
    y += 14;
    pdf.text(
      `Net VAT Position:       ${formatZAR(Math.abs(filingDrafts.vat201.netVatPayableOrRefundZar))} (${filingDrafts.vat201.positionLabel})`,
      48,
      y
    );
    y += 28;

    pdf.setFontSize(8.5);
    pdf.setTextColor(120, 120, 120);
    pdf.text(`SANDBOX MODE ON • ${ZATAX_DISCLAIMER} • Generated ${new Date().toISOString()}`, 40, 780);

    pdf.save(`SANDBOX_ONLY_ZAtax_Filing_Pack_${filingDrafts.taxYear.replace('/', '-')}.pdf`);
    showBanner('Downloaded ZAtax Filing Pack PDF (ITR12 / EMP201 / VAT201 Drafts).');
  };

  return (
    <div className="space-y-6" id="zatax-real-compliance-filing-panel">
      <div className="rounded-2xl border border-cyan-500/30 bg-[#0D1527] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
              <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 font-bold">
                LIVE FIRESTORE WORKSPACE
              </span>
              <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/40 font-semibold">
                {ZATAX_DISCLAIMER}
              </span>
            </div>
            <h3 className="text-lg font-bold text-white">
              Compliance Check (SARS / CIPC / UIF) &amp; Real Filing Pack (ITR12 / EMP201 / VAT201)
            </h3>
            <p className="text-xs text-slate-300">
              {loadedFromCloud
                ? 'Loaded your real compliance inputs from Firestore. Edit any values below and save to update your ITR12, EMP201, and VAT201 drafts.'
                : 'Enter your entity SARS, CIPC, UIF, payroll, and VAT inputs below. Data saves directly to your private Firestore workspace.'}
            </p>
          </div>

          <button
            type="button"
            onClick={handleDownloadFilingPackPdf}
            disabled={loading}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer shrink-0 ${
              unlocked
                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                : 'bg-rose-500/20 border border-rose-500/40 text-rose-200'
            }`}
            id="download-filing-pack-pdf-btn"
          >
            {unlocked ? <Download className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            <span>
              {unlocked
                ? 'Download Filing Pack PDF (ITR12 / EMP201 / VAT201)'
                : 'Paywall Locked · Activate to Download PDF'}
            </span>
          </button>
        </div>

        {/* Real Input Form */}
        <form onSubmit={handleSaveToFirestore} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Entity / Taxpayer Name *</label>
              <input
                type="text"
                value={form.entityName}
                onChange={(e) => setForm({ ...form, entityName: e.target.value })}
                placeholder="Enter registered business name"
                className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-white"
                id="real-entity-name-input"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Entity Type</label>
              <select
                value={form.entityType}
                onChange={(e) => setForm({ ...form, entityType: e.target.value })}
                className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-white"
              >
                <option value="Private Company (Pty) Ltd">Private Company (Pty) Ltd</option>
                <option value="Sole Proprietor">Sole Proprietor</option>
                <option value="Close Corporation (CC)">Close Corporation (CC)</option>
                <option value="Non-Profit / Trust">Non-Profit / Trust</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">SARS Tax Reference</label>
              <input
                type="text"
                value={form.sarsTaxNumberMasked}
                onChange={(e) => setForm({ ...form, sarsTaxNumberMasked: e.target.value })}
                placeholder="10-digit tax ref (masked on save)"
                className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
                id="real-sars-ref-input"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">CIPC Registration</label>
              <input
                type="text"
                value={form.cipcNumberMasked}
                onChange={(e) => setForm({ ...form, cipcNumberMasked: e.target.value })}
                placeholder="YYYY/NNNNNN/07 (masked on save)"
                className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
                id="real-cipc-ref-input"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">UIF Reference</label>
              <input
                type="text"
                value={form.uifReferenceMasked}
                onChange={(e) => setForm({ ...form, uifReferenceMasked: e.target.value })}
                placeholder="UIF ref (masked on save)"
                className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
                id="real-uif-ref-input"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">SARS Compliance Status</label>
              <select
                value={form.sarsStatus}
                onChange={(e) => setForm({ ...form, sarsStatus: e.target.value as any })}
                className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-white"
              >
                <option value="PENDING_CHECK">Pending Check</option>
                <option value="COMPLIANT">Compliant (Tax Pin Active)</option>
                <option value="ATTENTION_REQUIRED">Attention Required</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">CIPC Annual Return Status</label>
              <select
                value={form.cipcStatus}
                onChange={(e) => setForm({ ...form, cipcStatus: e.target.value as any })}
                className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-white"
              >
                <option value="PENDING_CHECK">Pending Check</option>
                <option value="ANNUAL_RETURN_CURRENT">Annual Return Current</option>
                <option value="OVERDUE">Annual Return Overdue</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">UIF uFiling Status</label>
              <select
                value={form.uifStatus}
                onChange={(e) => setForm({ ...form, uifStatus: e.target.value as any })}
                className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-white"
              >
                <option value="PENDING_CHECK">Pending Check</option>
                <option value="UFILING_CURRENT">uFiling Current</option>
                <option value="DECLARATION_DUE">Declaration Due</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-2 border-t border-white/10">
            <div>
              <label className="block text-slate-400 mb-1">ITR12 Gross Income (ZAR)</label>
              <input
                type="number"
                min={0}
                value={form.grossIncomeZar}
                onChange={(e) => setForm({ ...form, grossIncomeZar: Number(e.target.value) })}
                className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">ITR12 Expenses (ZAR)</label>
              <input
                type="number"
                min={0}
                value={form.deductibleExpensesZar}
                onChange={(e) => setForm({ ...form, deductibleExpensesZar: Number(e.target.value) })}
                className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">EMP201 PAYE Withheld (ZAR)</label>
              <input
                type="number"
                min={0}
                value={form.payeWithheldZar}
                onChange={(e) => setForm({ ...form, payeWithheldZar: Number(e.target.value) })}
                className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">UIF + SDL (ZAR)</label>
              <input
                type="number"
                min={0}
                value={form.uifContributionZar}
                onChange={(e) => setForm({ ...form, uifContributionZar: Number(e.target.value) })}
                className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">VAT201 Output / Input (ZAR)</label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min={0}
                  value={form.outputVatZar}
                  onChange={(e) => setForm({ ...form, outputVatZar: Number(e.target.value) })}
                  placeholder="Out"
                  className="w-1/2 bg-slate-950 border border-white/15 rounded-xl px-2 py-2 text-white font-mono"
                />
                <input
                  type="number"
                  min={0}
                  value={form.inputVatZar}
                  onChange={(e) => setForm({ ...form, inputVatZar: Number(e.target.value) })}
                  placeholder="In"
                  className="w-1/2 bg-slate-950 border border-white/15 rounded-xl px-2 py-2 text-white font-mono"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5">
              {isAdmin ? (
                <>
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span className="text-emerald-300">Admin Bypass Active</span>
                </>
              ) : unlocked ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span className="text-emerald-300">Active Plan ({activePlanLabel})</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4 text-rose-400" />
                  <span className="text-rose-300">Paywall Locked for Filing Pack PDF</span>
                </>
              )}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              id="save-real-compliance-btn"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving to Firestore...' : 'Save Compliance Inputs to Firestore'}</span>
            </button>
          </div>
        </form>

        {/* Computed Filing Pack Preview */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-white/10 text-xs">
          <div className="p-4 rounded-xl bg-black/40 border border-white/10 space-y-1">
            <div className="font-mono text-cyan-300 font-bold flex items-center gap-1.5">
              <FileCheck2 className="w-3.5 h-3.5" />
              <span>ITR12 Draft</span>
            </div>
            <div className="text-slate-300">
              Taxable Income: <strong className="text-white font-mono">{formatZAR(filingDrafts.itr12.taxableIncomeZar)}</strong>
            </div>
            <div className="text-slate-300">
              Estimated Tax: <strong className="text-emerald-300 font-mono">{formatZAR(filingDrafts.itr12.estimatedTaxZar)}</strong>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-black/40 border border-white/10 space-y-1">
            <div className="font-mono text-indigo-300 font-bold flex items-center gap-1.5">
              <FileCheck2 className="w-3.5 h-3.5" />
              <span>EMP201 Draft</span>
            </div>
            <div className="text-slate-300">
              PAYE + UIF + SDL: <strong className="text-white font-mono">{formatZAR(filingDrafts.emp201.netEmp201PayableZar)}</strong>
            </div>
            <div className="text-slate-400 font-mono text-[11px]">
              UIF Status: {filingDrafts.complianceSummary.uifStatus}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-black/40 border border-white/10 space-y-1">
            <div className="font-mono text-amber-300 font-bold flex items-center gap-1.5">
              <FileCheck2 className="w-3.5 h-3.5" />
              <span>VAT201 Draft</span>
            </div>
            <div className="text-slate-300">
              Net Position: <strong className="text-amber-300 font-mono">{formatZAR(Math.abs(filingDrafts.vat201.netVatPayableOrRefundZar))}</strong>
            </div>
            <div className="text-slate-400 font-mono text-[11px]">
              {filingDrafts.vat201.positionLabel}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
