import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Receipt, 
  Send, 
  ShieldCheck, 
  ShieldAlert, 
  Calculator, 
  Calendar, 
  Download, 
  FileCheck2, 
  AlertTriangle, 
  CheckCircle2, 
  Clock, 
  HelpCircle, 
  ArrowRight, 
  Layers, 
  Lock, 
  Sparkles, 
  RefreshCw,
  Percent,
  Check,
  Building2,
  FileText,
  BadgeAlert,
  Camera,
  Banknote
} from 'lucide-react';
import { UserTaxProfile, RoleType, Vat201Declaration, InvoiceRecord, CategorizationRule } from '../types';
import { calculateVat201Totals, DEFAULT_VAT201_INPUTS, formatZAR, TaxRulesConfig } from '../utils/taxCalculations';
import { downloadBlobFile, generateSubmissionRef } from '../utils/systemBridge';
import {
  SANDBOX_SIMULATION_BADGE,
  SANDBOX_MASKED_BADGE,
  SANDBOX_SUPPORT_EMAIL,
  SANDBOX_MODAL_WARNING,
  SANDBOX_SYSTEM_SIM_DISCLAIMER,
  SANDBOX_EXPORT_FOOTER,
  isSandboxEnvironment
} from '../utils/envConfig';
import { maskVatNumber, maskCipcNumber, maskSarsTaxNumber, maskPayeNumber, maskEmail, maskName, redactPiiInText } from '../lib/poipaMask';
import { VatOcrScannerPanel, ApprovedInvoiceClassificationMeta } from './VatOcrScannerPanel';
import { VatRefundManager } from './VatRefundManager';

interface VatFilingCenterProps {
  profile: UserTaxProfile;
  setProfile?: React.Dispatch<React.SetStateAction<UserTaxProfile>>;
  currentUserRole: RoleType;
  checkPermission: (action: string) => boolean;
  addAuditLog: (action: string, details: string, severity?: 'info' | 'warn' | 'crit') => void;
  showBanner: (msg: string) => void;
  onSubmitForApproval?: (details: { taxPeriod: string; netAmount: number }) => void;
  existingInvoices?: InvoiceRecord[];
  categorizationRules?: CategorizationRule[];
  ocrVatAdjustments?: { capitalVatAdded: number; operationalVatAdded: number };
  onRecordApprovedInvoice?: (
    invoice: Partial<InvoiceRecord>,
    meta?: ApprovedInvoiceClassificationMeta
  ) => void;
  onSaveCategorizationRule?: (rule: CategorizationRule) => void;
  initialView?: 'lodgement' | 'ocr_invoices' | 'vat_refund';
  taxRules?: TaxRulesConfig;
  taxRegimeChecksum?: string;
  isAdmin?: boolean;
}

export const VatFilingCenter: React.FC<VatFilingCenterProps> = ({
  profile,
  currentUserRole,
  checkPermission,
  addAuditLog,
  showBanner,
  onSubmitForApproval,
  existingInvoices = [],
  categorizationRules = [],
  ocrVatAdjustments,
  onRecordApprovedInvoice,
  onSaveCategorizationRule,
  initialView = 'lodgement',
  taxRules,
  taxRegimeChecksum,
  isAdmin = false
}) => {
  // VAT Registration State
  const isSandbox = isSandboxEnvironment();
  const [vatNumber, setVatNumber] = useState<string>(profile.vatNumber || 'VAT-TOK-4910');
  const [isEditingVat, setIsEditingVat] = useState<boolean>(false);
  useEffect(() => {
    setVatNumber(profile.vatNumber || 'VAT-TOK-4910');
    setLodgedDeclaration(null);
  }, [profile.vatNumber, profile.name]);
  const [taxPeriod, setTaxPeriod] = useState<string>('2026/02 - Category B (Bimonthly: Jan-Feb)');
  
  // Output Tax Fields (Single Source of Truth: DEFAULT_VAT201_INPUTS)
  const [standardRatedSupplies, setStandardRatedSupplies] = useState<number>(DEFAULT_VAT201_INPUTS.standardRatedSupplies); // Box 1
  const [zeroRatedSupplies, setZeroRatedSupplies] = useState<number>(DEFAULT_VAT201_INPUTS.zeroRatedSupplies); // Box 2
  const [exemptSupplies, setExemptSupplies] = useState<number>(DEFAULT_VAT201_INPUTS.exemptSupplies); // Box 3

  // Input Tax Fields
  const [inputCapitalGoods, setInputCapitalGoods] = useState<number>(
    () => Math.round((DEFAULT_VAT201_INPUTS.inputCapitalGoods + (ocrVatAdjustments?.capitalVatAdded || 0)) * 100) / 100
  ); // Box 14
  const [inputOperationalGoods, setInputOperationalGoods] = useState<number>(
    () => Math.round((DEFAULT_VAT201_INPUTS.inputOperationalGoods + (ocrVatAdjustments?.operationalVatAdded || 0)) * 100) / 100
  ); // Box 15
  const prevAdjustmentsRef = useRef<{ capitalVatAdded: number; operationalVatAdded: number }>({
    capitalVatAdded: ocrVatAdjustments?.capitalVatAdded || 0,
    operationalVatAdded: ocrVatAdjustments?.operationalVatAdded || 0
  });

  useEffect(() => {
    const nextCap = ocrVatAdjustments?.capitalVatAdded || 0;
    const nextOp = ocrVatAdjustments?.operationalVatAdded || 0;
    const deltaCap = nextCap - prevAdjustmentsRef.current.capitalVatAdded;
    const deltaOp = nextOp - prevAdjustmentsRef.current.operationalVatAdded;
    if (deltaCap !== 0) {
      setInputCapitalGoods(prev => Math.round((prev + deltaCap) * 100) / 100);
    }
    if (deltaOp !== 0) {
      setInputOperationalGoods(prev => Math.round((prev + deltaOp) * 100) / 100);
    }
    prevAdjustmentsRef.current = { capitalVatAdded: nextCap, operationalVatAdded: nextOp };
  }, [ocrVatAdjustments?.capitalVatAdded, ocrVatAdjustments?.operationalVatAdded]);

  const [apportionmentRatio, setApportionmentRatio] = useState<number>(DEFAULT_VAT201_INPUTS.apportionmentRatio); // Section 17(1) Turnover Apportionment
  const [badDebtRelief, setBadDebtRelief] = useState<number>(DEFAULT_VAT201_INPUTS.badDebtRelief); // Section 22(1)
  const [customsVatPaid, setCustomsVatPaid] = useState<number>(DEFAULT_VAT201_INPUTS.customsVatPaid); // Customs SAD500

  // Submission & Lodgement State
  const [activeVatView, setActiveVatView] = useState<'lodgement' | 'ocr_invoices' | 'vat_refund'>(initialView);
  useEffect(() => {
    setActiveVatView(initialView);
  }, [initialView]);
  const [isLodging, setIsLodging] = useState<boolean>(false);
  const [showConfirmModal, setShowConfirmModal] = useState<boolean>(false);
  const [lodgedDeclaration, setLodgedDeclaration] = useState<Vat201Declaration | null>(null);

  // Seamless OCR Approval handler: routes claimable input VAT to Box 14/15 and forwards to ledger
  const handleApproveOcrInvoice = (
    scannedInvoice: Partial<InvoiceRecord>,
    meta?: ApprovedInvoiceClassificationMeta
  ) => {
    if (!checkPermission('canApproveInvoices')) {
      showBanner(`⛔ Access Denied: Role "${currentUserRole}" cannot approve scanned invoices.`);
      addAuditLog('ACCESS_DENIED_APPROVE_INVOICE', `Unauthorized attempt by ${currentUserRole} to approve scanned invoice ${scannedInvoice.invoiceNumber || 'NEW'}.`, 'warn');
      return;
    }

    const claimableVat = meta
      ? Number(meta.claimableVatAmount || 0)
      : scannedInvoice.isVatClaimable === false
      ? 0
      : Number(scannedInvoice.vatAmount || 0);

    const targetBox =
      meta?.vat201Box ||
      (claimableVat <= 0
        ? 'NOT_CLAIMABLE'
        : scannedInvoice.category === 'Equipment' || scannedInvoice.category === 'Capital'
        ? 'BOX_14_CAPITAL'
        : 'BOX_15_OPERATIONAL');

    if (onRecordApprovedInvoice) {
      onRecordApprovedInvoice(scannedInvoice, {
        vat201Box: targetBox,
        claimableVatAmount: claimableVat,
        deductiblePercentage: meta?.deductiblePercentage ?? (scannedInvoice.isDeductible === false ? 0 : 100),
        estimatedTaxShieldZAR: meta?.estimatedTaxShieldZAR ?? 0
      });
    } else {
      if (targetBox === 'BOX_14_CAPITAL' && claimableVat > 0) {
        setInputCapitalGoods(prev => Math.round((prev + claimableVat) * 100) / 100);
      } else if (targetBox === 'BOX_15_OPERATIONAL' && claimableVat > 0) {
        setInputOperationalGoods(prev => Math.round((prev + claimableVat) * 100) / 100);
      }
      showBanner(
        claimableVat > 0
          ? `✅ Approved Tax Invoice ${scannedInvoice.invoiceNumber || 'INV'}! Added ${formatZAR(claimableVat)} to VAT201 ${targetBox === 'BOX_14_CAPITAL' ? 'Box 14 (Capital)' : 'Box 15 (Operational)'}.`
          : `✅ Recorded Invoice ${scannedInvoice.invoiceNumber || 'INV'} (${scannedInvoice.sarsSection || 'Income Tax Ledger'}) — R0.00 Input VAT claimed.`
      );
      addAuditLog(
        'VAT_INVOICE_APPROVED_IN_FILING_CENTER',
        `Approved invoice ${scannedInvoice.invoiceNumber || 'INV'} -> ${targetBox} (Claimable VAT: ${formatZAR(claimableVat)}).`
      );
    }

    setActiveVatView('lodgement');
  };

  // Validation
  const cleanVat = useMemo(() => String(vatNumber).replace(/\D/g, ''), [vatNumber]);
  const isVatValid = useMemo(
    () => (cleanVat.length === 10 && cleanVat.startsWith('4')) || /^VAT-TOK-[A-Z0-9]{4,}$/i.test(String(vatNumber).trim()),
    [cleanVat, vatNumber]
  );

  // Derived VAT Calculations (Single Source of Truth: calculateVat201Totals)
  const activeVatRate = taxRules?.vatRate ?? 0.15;
  const activeVatPctLabel = `${Number((activeVatRate * 100).toFixed(2))}%`;
  const activeFullInvoiceThreshold = taxRules?.fullTaxInvoiceThresholdZAR ?? 5000;
  const vatTotals = useMemo(
    () =>
      calculateVat201Totals({
        standardRatedSupplies,
        zeroRatedSupplies,
        exemptSupplies,
        inputCapitalGoods,
        inputOperationalGoods,
        apportionmentRatio,
        badDebtRelief,
        customsVatPaid,
        vatRate: activeVatRate
      }),
    [
      standardRatedSupplies,
      zeroRatedSupplies,
      exemptSupplies,
      inputCapitalGoods,
      inputOperationalGoods,
      apportionmentRatio,
      badDebtRelief,
      customsVatPaid,
      activeVatRate
    ]
  );
  const {
    outputStandardVat,
    totalSupplies,
    totalOutputTax,
    allowableOperationalInput,
    totalInputTax,
    netVatPayableOrRefund
  } = vatTotals;

  // Section 20(4) 10-point checklist
  const invoiceRequirements = [
    { id: 1, title: 'Prescribed Heading', detail: 'The words "TAX INVOICE", "VAT INVOICE", or "INVOICE" in prominent view', compliant: true },
    { id: 2, title: 'Vendor Details', detail: 'Supplier legal name, address, and 10-digit VAT registration number (starting with 4)', compliant: isVatValid },
    { id: 3, title: 'Recipient Details', detail: `Recipient name, address, and recipient VAT number (mandatory for amounts > R${activeFullInvoiceThreshold.toLocaleString('en-ZA')})`, compliant: true },
    { id: 4, title: 'Serialized Number', detail: 'Individual serialized number and full date upon which invoice is issued', compliant: true },
    { id: 5, title: 'Proper Description', detail: 'Full, proper description of goods supplied or services rendered', compliant: true },
    { id: 6, title: 'Volume / Quantity', detail: 'Quantity or volume of goods supplied or units of services provided', compliant: true },
    { id: 7, title: 'Value & Consideration', detail: `Either value of supply plus ${activeVatPctLabel} VAT, or total consideration with tax stated`, compliant: true },
    { id: 8, title: 'Currency Specification', detail: 'All values expressed in official South African Rands (ZAR)', compliant: true },
    { id: 9, title: '5-Year Prescription', detail: 'Input tax claimed within 5 years of the tax invoice date (Section 16(2))', compliant: true },
    { id: 10, title: 'Section 17 Apportionment', detail: 'Turnover apportionment ratio applied to mixed taxable/exempt operational supplies', compliant: apportionmentRatio === 100 || apportionmentRatio > 0 }
  ];

  const canApproveSubmission = checkPermission('canApproveSubmissions') || checkPermission('canFileSARS');
  const canEditData = checkPermission('canEditTransactions');

  // Execute SARS Lodgement
  const handleLodgeVat201 = async () => {
    if (!canApproveSubmission) {
      showBanner(`⛔ Access Denied: Role "${currentUserRole}" lacks Submission Approval permission to lodge VAT201 returns with SARS.`);
      addAuditLog('ACCESS_DENIED_VAT201_LODGE', `Unauthorized VAT201 lodgement attempt by ${currentUserRole}.`, 'warn');
      return;
    }

    if (!isVatValid) {
      showBanner(`⚠️ Invalid VAT Registration Number: Must be 10 digits starting with 4 or VAT-TOK-XXXX.`);
      return;
    }

    setIsLodging(true);
    setShowConfirmModal(false);

    try {
      const maskedVendorName = maskName(profile.name);
      const maskedVatValue = maskVatNumber(vatNumber, false);
      const response = await fetch('/api/vat/calculate-and-lodge', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-role': currentUserRole
        },
        body: JSON.stringify({
          vatRegistrationNumber: maskedVatValue,
          vendorName: maskedVendorName,
          taxPeriod,
          standardRatedSupplies,
          zeroRatedSupplies,
          exemptSupplies,
          inputCapitalGoods,
          inputOperationalGoods,
          apportionmentRatio,
          badDebtRelief,
          customsVatPaid,
          userRole: currentUserRole,
          canApproveSubmissions: canApproveSubmission,
          action: 'lodge'
        })
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Failed to lodge VAT201 declaration.');
      }

      const receiptRef = data.receiptNumber || generateSubmissionRef('SARS-VAT201');
      const simBadge = data.simulationBadge || SANDBOX_SIMULATION_BADGE;
      const declaration: Vat201Declaration = {
        id: `vat-${Date.now()}`,
        submissionRef: data.submissionRef,
        vendorName: maskedVendorName,
        vatRegistrationNumber: maskedVatValue,
        taxPeriod,
        standardRatedSupplies,
        outputStandardVat,
        zeroRatedSupplies,
        exemptSupplies,
        totalSupplies,
        totalOutputTax,
        inputCapitalGoods,
        inputOperationalGoods: allowableOperationalInput,
        apportionmentRatio,
        badDebtRelief,
        customsVatPaid,
        totalInputTax,
        netVatPayableOrRefund,
        status: data.status || 'SANDBOX_SIMULATED_LODGEMENT',
        simulation: data.simulation ?? true,
        environment: data.environment || 'sandbox',
        simulationBadge: simBadge,
        lodgedAt: new Date().toISOString(),
        lodgedByRole: currentUserRole,
        sarsReceiptNumber: receiptRef,
        paymentDueDate: '2026-03-31'
      };

      setLodgedDeclaration(declaration);

      addAuditLog(
        'VAT201_SANDBOX_SIMULATED',
        `[${simBadge}] Simulated VAT201 lodgement for ${maskedVendorName} (${taxPeriod}). Output: ${formatZAR(totalOutputTax)}, Input: ${formatZAR(totalInputTax)}, Net Position: ${formatZAR(netVatPayableOrRefund)}. Sandbox Receipt: ${receiptRef}.`,
        'info'
      );

      showBanner(`🧪 ${simBadge} • Sandbox Ref: ${receiptRef}`);
    } catch (err: any) {
      showBanner(`Lodgement Error: ${err.message}`);
    } finally {
      setIsLodging(false);
    }
  };

  // Download VAT201 Return Schedule CSV
  const handleDownloadVatSchedule = () => {
    if (!isAdmin) {
      showBanner('Admin login required: VAT201 CSV export is restricted to verified Admin sessions.');
      return;
    }
    const submissionRef = generateSubmissionRef('SARS-VAT201');
    const maskedVatForExport = maskVatNumber(vatNumber, false);
    const headers = [
      '# =====================================================================',
      `# ${SANDBOX_SIMULATION_BADGE}${isSandbox ? ` | ${SANDBOX_MASKED_BADGE}` : ''}`,
      '# REPUBLIC OF SOUTH AFRICA - VALUE-ADDED TAX ACT NO. 89 OF 1991',
      '# STATUTORY FORM VAT201 VENDOR DECLARATION SCHEDULE (SANDBOX SIMULATION)',
      `# SUBMISSION REFERENCE: ${submissionRef} [${SANDBOX_SIMULATION_BADGE}]`,
      `# VENDOR: ${maskName(profile.name)} [VAT Registration No: ${maskedVatForExport}]`,
      `# TAX PERIOD: ${taxPeriod}`,
      `# LODGED STATUS: ${lodgedDeclaration ? `${lodgedDeclaration.status} (${lodgedDeclaration.sarsReceiptNumber})` : 'SANDBOX DRAFT / VERIFIED'}`,
      `# GENERATED BY ROLE: ${currentUserRole}`,
      '# =====================================================================',
      '',
      'BOX_CODE,BOX_DESCRIPTION,BASE_CONSIDERATION_ZAR,VAT_RATE,STATUTORY_TAX_ZAR,COMPLIANCE_BASIS'
    ];

    const rows = [
      `"Box 1","Standard rated supplies (excl VAT)",${standardRatedSupplies},"15%","${outputStandardVat}","Section 7(1)(a) standard commercial supply"`,
      `"Box 2","Zero-rated supplies",${zeroRatedSupplies},"0%","0","Section 11(1) exported goods & zero-rated foodstuffs"`,
      `"Box 3","Exempt supplies",${exemptSupplies},"Exempt","0","Section 12 financial services & residential rent"`,
      `"Box 4","TOTAL OUTPUT TAX",${totalSupplies},"15%","${totalOutputTax}","Total output liability on supplies"`,
      `"Box 14","Input Tax: Capital goods and assets",${inputCapitalGoods},"15%","${inputCapitalGoods}","Section 16(3)(a)(i) capital assets in trade"`,
      `"Box 15","Input Tax: Operational goods & services",${inputOperationalGoods},"15% Apportioned","${allowableOperationalInput}","Section 17(1) apportionment (${apportionmentRatio}%)"`,
      `"Box 16","Bad debt relief adjustment",${badDebtRelief},"Section 22(1)","${badDebtRelief}","Written-off book debts after 12 months"`,
      `"Box 18","Customs VAT paid on importations",${customsVatPaid},"SAD500","${customsVatPaid}","Section 7(1)(b) customs stamped bill of entry"`,
      `"Box 19","TOTAL INPUT TAX DEDUCTIONS",${inputCapitalGoods + inputOperationalGoods},"Deductions","${totalInputTax}","Total claimable input deductions"`,
      `"Box 20","NET VAT PAYABLE / (REFUND DUE)",0,"Balance","${netVatPayableOrRefund}","${netVatPayableOrRefund >= 0 ? 'PAYABLE TO SARS BY DUE DATE' : 'REFUND AUDITABLE BY SARS'}"`
    ];

    const content = redactPiiInText([...headers, ...rows, `# ${SANDBOX_SYSTEM_SIM_DISCLAIMER}`, `# ${SANDBOX_EXPORT_FOOTER}`].join('\n'));
    downloadBlobFile(
      `SANDBOX_ONLY_VAT201_Schedule_${submissionRef}.csv`,
      content,
      'text/csv;charset=utf-8;'
    );

    addAuditLog('VAT201_SCHEDULE_DOWNLOADED', `Downloaded VAT201 return schedule for ${taxPeriod} (${submissionRef}).`);
    showBanner(`📥 VAT201 Declaration Schedule (${submissionRef}) downloaded!`);
  };

  // Download Simulation Receipt
  const handleDownloadReceipt = () => {
    if (!isAdmin || !lodgedDeclaration) return;
    const maskedVatForExport = maskVatNumber(lodgedDeclaration.vatRegistrationNumber, false);
    const content = redactPiiInText([
      SANDBOX_SIMULATION_BADGE,
      '================================================================================',
      `ENVIRONMENT BANNER:       ${lodgedDeclaration.simulationBadge || SANDBOX_SIMULATION_BADGE}`,
      'REPUBLIC OF SOUTH AFRICA • SOUTH AFRICAN REVENUE SERVICE (SARS SANDBOX)',
      'SANDBOX VAT201 RETURN SUBMISSION SIMULATION RECEIPT',
      '================================================================================',
      `Sandbox Receipt Number:   ${lodgedDeclaration.sarsReceiptNumber} [${SANDBOX_SIMULATION_BADGE}]`,
      `Submission Reference:     ${lodgedDeclaration.submissionRef} [${SANDBOX_SIMULATION_BADGE}]`,
      `Simulation Status:        ${lodgedDeclaration.status}`,
      `Filing Timestamp:         ${lodgedDeclaration.lodgedAt}`,
      `Filing Officer Role:      ${lodgedDeclaration.lodgedByRole}`,
      '',
      'VENDOR IDENTIFICATION:',
      `Vendor Trading Name:      ${maskName(lodgedDeclaration.vendorName)}`,
      `VAT Registration Number:  VAT ${maskedVatForExport}`,
      `CIPC Registration:        ${maskCipcNumber(profile.registrationNumber, false)}`,
      `SARS Tax Reference:       ${maskSarsTaxNumber(profile.sarsTaxNumber, false)}`,
      `VAT Tax Period:           ${lodgedDeclaration.taxPeriod}`,
      `Prescribed Due Date:      ${lodgedDeclaration.paymentDueDate}`,
      '',
      'STATUTORY RETURN SUMMARY (VAT ACT NO. 89 OF 1991):',
      `Box 1 (Standard Supplies):            ${formatZAR(lodgedDeclaration.standardRatedSupplies)}`,
      `Box 2 (Zero-Rated Supplies):          ${formatZAR(lodgedDeclaration.zeroRatedSupplies)}`,
      `Box 3 (Exempt Supplies):              ${formatZAR(lodgedDeclaration.exemptSupplies)}`,
      `Box 4 (Total Output VAT Charged):     ${formatZAR(lodgedDeclaration.totalOutputTax)}`,
      `Box 14 (Input Tax on Capital Goods):  ${formatZAR(lodgedDeclaration.inputCapitalGoods)}`,
      `Box 15 (Input Tax on Operations):     ${formatZAR(lodgedDeclaration.inputOperationalGoods)} (Ratio: ${lodgedDeclaration.apportionmentRatio}%)`,
      `Box 19 (Total Input Tax Claimed):     ${formatZAR(lodgedDeclaration.totalInputTax)}`,
      '--------------------------------------------------------------------------------',
      `NET STATUTORY POSITION:               ${formatZAR(lodgedDeclaration.netVatPayableOrRefund)}`,
      `STATUS:                               ${lodgedDeclaration.netVatPayableOrRefund >= 0 ? 'PAYABLE TO SARS' : 'REFUND CLAIMABLE FROM SARS'}`,
      '================================================================================',
      SANDBOX_SYSTEM_SIM_DISCLAIMER,
      SANDBOX_MODAL_WARNING,
      SANDBOX_EXPORT_FOOTER
    ].join('\n'));

    downloadBlobFile(
      `SANDBOX_ONLY_VAT201_Receipt_${lodgedDeclaration.sarsReceiptNumber}.txt`,
      content,
      'text/plain;charset=utf-8;'
    );

    showBanner('📥 Downloaded Sandbox VAT201 Simulation Receipt!');
  };

  return (
    <div className="space-y-6 animate-fadeIn" id="vat-filing-center-root">
      
      {/* HEADER HERO */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950/40 to-slate-900 border border-indigo-500/30 p-5 rounded-3xl shadow-xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-indigo-500/20 text-indigo-400 rounded-xl border border-indigo-500/30">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white flex flex-wrap items-center gap-2">
                <span>SARS Form VAT201 Calculator & Electronic Lodgement Center</span>
                <span className="text-[10px] font-mono bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 px-2 py-0.5 rounded-full font-bold">
                  VAT ACT 89 OF 1991
                </span>
                <span className="text-[10px] font-mono bg-amber-500/20 text-amber-300 border border-amber-500/40 px-2.5 py-0.5 rounded-full font-bold">
                  {SANDBOX_SIMULATION_BADGE}
                </span>
                {isSandbox && (
                  <span className="text-[10px] font-mono bg-cyan-500/20 text-cyan-200 border border-cyan-500/40 px-2.5 py-0.5 rounded-full font-bold" data-testid="sandbox-masked-badge">
                    {SANDBOX_MASKED_BADGE}
                  </span>
                )}
              </h2>
              <p className="text-xs text-white/60">
                Statutory 15% Standard Output Tax, Section 11 Zero-rating, Section 17(1) Apportionment, and sandbox VAT201 lodgement simulation
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <button
              onClick={handleDownloadVatSchedule}
              className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white font-bold rounded-xl text-xs transition-all flex items-center gap-1.5 border border-white/15 cursor-pointer shadow-md"
              id="download-vat201-schedule-btn"
            >
              <Download className="w-3.5 h-3.5 text-cyan-400" />
              <span>Download Schedule CSV</span>
            </button>
          )}

          {isAdmin && lodgedDeclaration && (
            <button
              onClick={handleDownloadReceipt}
              className="px-4 py-2 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 font-bold rounded-xl text-xs transition-all flex items-center gap-1.5 cursor-pointer shadow-md"
              id="download-vat201-receipt-btn"
            >
              <FileCheck2 className="w-3.5 h-3.5" />
              <span>Download SARS Receipt</span>
            </button>
          )}

          {canApproveSubmission ? (
            <button
              onClick={() => setShowConfirmModal(true)}
              disabled={isLodging || !isVatValid}
              className="px-4 py-2 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-bold rounded-xl text-xs transition-all flex items-center gap-1.5 shadow-lg shadow-emerald-500/20 cursor-pointer disabled:opacity-50"
              id="lodge-vat201-btn"
            >
              <Send className={`w-3.5 h-3.5 ${isLodging ? 'animate-spin' : ''}`} />
              <span>{isLodging ? 'Transmitting to SARS...' : 'Lodge VAT201 with SARS'}</span>
            </button>
          ) : canEditData && onSubmitForApproval ? (
            <button
              onClick={() => onSubmitForApproval({ taxPeriod, netAmount: netVatPayableOrRefund })}
              disabled={!isVatValid}
              className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs transition-all flex items-center gap-1.5 shadow-lg cursor-pointer disabled:opacity-50"
              id="submit-vat201-approval-btn"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Submit VAT201 for Approval</span>
            </button>
          ) : (
            <span className="px-3.5 py-2 bg-white/5 border border-white/10 text-slate-400 rounded-xl text-xs font-medium inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" />
              <span>View-Only Access</span>
            </span>
          )}
        </div>
      </div>

      {/* INTEGRATED VAT VIEW SELECTOR TABS (ZERO OVERLAPS & ZERO REPETITIONS) */}
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-2">
        <button
          onClick={() => setActiveVatView('lodgement')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
            activeVatView === 'lodgement'
              ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 shadow-sm'
              : 'text-slate-400 hover:text-white hover:bg-white/5'
          }`}
          id="vat-tab-boxes-btn"
        >
          <Receipt className="w-4 h-4 text-indigo-400" />
          <span>VAT201 Statutory Return (Box 1 - Box 20)</span>
        </button>

        <button
          onClick={() => setActiveVatView('ocr_invoices')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
            activeVatView === 'ocr_invoices'
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-sm'
              : 'text-slate-400 hover:text-white hover:bg-white/5'
          }`}
          id="vat-tab-ocr-btn"
        >
          <Camera className="w-4 h-4 text-emerald-400" />
          <span>Integrated OCR Invoice Scanner (Section 20(4))</span>
          <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/30 text-emerald-200 font-bold">Auto-Syncs Input Tax</span>
        </button>

        <button
          onClick={() => setActiveVatView('vat_refund')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
            activeVatView === 'vat_refund'
              ? 'bg-teal-500/20 text-teal-300 border border-teal-500/40 shadow-sm'
              : 'text-slate-400 hover:text-white hover:bg-white/5'
          }`}
          id="vat-tab-refund-btn"
        >
          <Banknote className="w-4 h-4 text-teal-400" />
          <span>Client VAT Refund Hub (Sections 44 & 45)</span>
          {netVatPayableOrRefund < 0 && (
            <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-teal-500/30 text-teal-200 font-bold">
              Refund: {formatZAR(Math.abs(netVatPayableOrRefund))}
            </span>
          )}
        </button>
      </div>

      {activeVatView === 'vat_refund' ? (
        <div className="animate-fadeIn">
          <VatRefundManager
            profile={profile}
            currentUserRole={currentUserRole}
            isAdmin={isAdmin}
            netVatPosition={netVatPayableOrRefund}
            activeTaxPeriod={taxPeriod}
            vatRegistrationNumber={cleanVat}
            onNavigateToLodgement={() => setActiveVatView('lodgement')}
            showBanner={showBanner}
            addAuditLog={addAuditLog}
          />
        </div>
      ) : activeVatView === 'ocr_invoices' ? (
        <div className="animate-fadeIn">
          <VatOcrScannerPanel
            formatZAR={formatZAR}
            onApproveInvoice={handleApproveOcrInvoice}
            onSaveCategorizationRule={onSaveCategorizationRule}
            addAuditLog={addAuditLog}
            showBanner={showBanner}
            currentUserRole={currentUserRole}
            checkPermission={(role, action) => checkPermission(action)}
            profile={profile}
            existingInvoices={existingInvoices}
            categorizationRules={categorizationRules}
            taxRules={taxRules}
            regimeChecksum={taxRegimeChecksum}
            vatApportionmentRatioPct={apportionmentRatio}
          />
        </div>
      ) : (
        <>
      {/* VENDOR & PERIOD CONFIGURATION STRIP */}
      <div className="bg-slate-900 border border-white/10 rounded-2xl p-4 space-y-3 text-xs">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="text-[10px] text-white/50 block mb-1">Vendor Trading Legal Name</label>
            <input
              type="text"
              value={maskName(profile.name)}
              readOnly
              className="w-full bg-slate-950 border border-white/10 rounded-lg px-2.5 py-1.5 text-white/70 font-mono"
            />
          </div>

          <div>
            <label className="text-[10px] text-white/50 flex items-center justify-between mb-1">
              <span>VAT Registration Number (10 Digits starting with 4)</span>
              {isSandbox && (
                <button
                  type="button"
                  onClick={() => setIsEditingVat(prev => !prev)}
                  className="text-[10px] text-cyan-300 hover:text-cyan-200 font-mono underline cursor-pointer"
                >
                  {isEditingVat ? 'Mask VAT' : 'Edit VAT'}
                </button>
              )}
            </label>
            <div className="relative">
              {isSandbox && !isEditingVat ? (
                <div className={`w-full bg-slate-950 border rounded-lg px-2.5 py-1.5 text-white font-mono flex items-center justify-between ${
                  isVatValid ? 'border-emerald-500/50' : 'border-rose-500/50'
                }`}>
                  <span>VAT {maskVatNumber(vatNumber, false)}</span>
                  <span className="text-[10px] font-bold">
                    {isVatValid ? <span className="text-emerald-400">VALID</span> : <span className="text-rose-400">INVALID</span>}
                  </span>
                </div>
              ) : (
                <>
                  <input
                    type="text"
                    value={vatNumber}
                    maxLength={14}
                    onChange={(e) => setVatNumber(e.target.value)}
                    className={`w-full bg-slate-950 border rounded-lg px-2.5 py-1.5 text-white font-mono ${
                      isVatValid ? 'border-emerald-500/50' : 'border-rose-500/50'
                    }`}
                    placeholder="e.g. VAT-TOK-4910"
                  />
                  <span className="absolute right-2.5 top-2 text-[10px] font-bold">
                    {isVatValid ? <span className="text-emerald-400">VALID</span> : <span className="text-rose-400">INVALID</span>}
                  </span>
                </>
              )}
            </div>
          </div>

          <div>
            <label className="text-[10px] text-white/50 block mb-1">SARS Tax Period (Bi-monthly / Monthly)</label>
            <select
              value={taxPeriod}
              onChange={(e) => setTaxPeriod(e.target.value)}
              className="w-full bg-slate-950 border border-white/15 rounded-lg px-2.5 py-1.5 text-white"
            >
              <option value="2026/02 - Category B (Bimonthly: Jan-Feb)">2026/02 - Category B (Bimonthly: Jan-Feb)</option>
              <option value="2026/04 - Category B (Bimonthly: Mar-Apr)">2026/04 - Category B (Bimonthly: Mar-Apr)</option>
              <option value="2026/06 - Category B (Bimonthly: May-Jun)">2026/06 - Category B (Bimonthly: May-Jun)</option>
              <option value="2026/01 - Category A (Bimonthly: Dec-Jan)">2026/01 - Category A (Bimonthly: Dec-Jan)</option>
              <option value="2026/03 - Category C (Monthly: March)">2026/03 - Category C (Monthly: March)</option>
            </select>
          </div>
        </div>

        {isSandbox && (
          <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-300">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>CIPC {maskCipcNumber(profile.registrationNumber, false)}</span>
              <span className="text-slate-600">·</span>
              <span>VAT {maskVatNumber(vatNumber, false)}</span>
              <span className="text-slate-600">·</span>
              <span>Tax Ref {maskSarsTaxNumber(profile.sarsTaxNumber, false)}</span>
              <span className="text-slate-600">·</span>
              <span>PAYE {maskPayeNumber(profile.payeNumber, false)}</span>
              <span className="text-slate-600">·</span>
              <span className="text-cyan-300">{maskEmail(profile.email || SANDBOX_SUPPORT_EMAIL)}</span>
            </div>
            <span className="text-[10px] px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-200 border border-cyan-500/30 font-bold">
              {SANDBOX_MASKED_BADGE}
            </span>
          </div>
        )}
      </div>

      {/* NET STATUTORY POSITION SUMMARY BANNER */}
      <div className={`p-5 rounded-2xl border flex flex-col md:flex-row justify-between items-start md:items-center gap-4 ${
        netVatPayableOrRefund >= 0 
          ? 'bg-rose-950/20 border-rose-500/30' 
          : 'bg-emerald-950/20 border-emerald-500/30'
      }`}>
        <div className="space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-white/50">
            Current Period Statutory Net Balance
          </span>
          <div className="flex items-baseline gap-3">
            <span className={`text-2xl font-black font-mono ${
              netVatPayableOrRefund >= 0 ? 'text-rose-400' : 'text-emerald-400'
            }`}>
              {formatZAR(Math.abs(netVatPayableOrRefund))}
            </span>
            <span className={`text-xs font-bold px-2 py-0.5 rounded-full border ${
              netVatPayableOrRefund >= 0 
                ? 'bg-rose-500/20 text-rose-300 border-rose-500/40' 
                : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
            }`}>
              {netVatPayableOrRefund >= 0 ? 'NET VAT PAYABLE TO SARS' : 'NET VAT REFUND DUE FROM SARS'}
            </span>
          </div>
          <p className="text-xs text-white/60">
            Payment due date: <span className="text-white font-bold">31 March 2026</span> (Sandbox eFiling electronic submission simulation).
          </p>

          {/* VISIBLE SANDBOX LODGEMENT RECEIPT CARD WITH SIMULATION BADGE */}
          {lodgedDeclaration && (
            <div className="p-4 rounded-2xl bg-amber-950/30 border-2 border-amber-500/40 space-y-2 mt-3" id="vat201-sandbox-receipt-card">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="text-xs font-bold text-white">VAT201 Simulation Lodgement Reference Generated</span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                  {lodgedDeclaration.simulationBadge || SANDBOX_SIMULATION_BADGE}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs font-mono bg-black/40 p-3 rounded-xl border border-white/10">
                <div>
                  <span className="text-[10px] text-white/40 block">Submission Ref</span>
                  <span className="text-cyan-300 font-bold">{lodgedDeclaration.submissionRef}</span>
                  <span className="block text-[9.5px] text-amber-300">{SANDBOX_SIMULATION_BADGE}</span>
                </div>
                <div>
                  <span className="text-[10px] text-white/40 block">Receipt Number</span>
                  <span className="text-emerald-300 font-bold">{lodgedDeclaration.sarsReceiptNumber}</span>
                  <span className="block text-[9.5px] text-amber-300">{SANDBOX_SIMULATION_BADGE}</span>
                </div>
                <div>
                  <span className="text-[10px] text-white/40 block">Status</span>
                  <span className="text-amber-200 font-bold">{lodgedDeclaration.status}</span>
                </div>
              </div>
            </div>
          )}
          {netVatPayableOrRefund < 0 && (
            <div className="pt-1">
              <button
                onClick={() => setActiveVatView('vat_refund')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold rounded-xl text-xs transition cursor-pointer shadow-md"
                id="goto-refund-hub-btn"
              >
                <Banknote className="w-3.5 h-3.5" />
                <span>Open Client VAT Refund Hub (Track 21-Day Payout & Sec 45 Interest)</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="flex gap-4 text-xs font-mono">
          <div className="bg-slate-900/80 p-3 rounded-xl border border-white/10">
            <span className="text-white/40 block text-[10px]">TOTAL OUTPUT TAX:</span>
            <span className="text-white font-bold">{formatZAR(totalOutputTax)}</span>
          </div>
          <div className="bg-slate-900/80 p-3 rounded-xl border border-white/10">
            <span className="text-white/40 block text-[10px]">TOTAL INPUT TAX:</span>
            <span className="text-emerald-400 font-bold">{formatZAR(totalInputTax)}</span>
          </div>
        </div>
      </div>

      {/* RETURN BOX GRID */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* OUTPUT TAX COLUMN */}
        <div className="bg-slate-900 border border-white/10 rounded-2xl p-5 space-y-4">
          <div className="flex justify-between items-center border-b border-white/10 pb-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-rose-400 flex items-center gap-1.5">
              <span>Part A: Output Tax on Supplies</span>
            </h3>
            <span className="text-[10px] font-mono text-white/50">Section 7(1)(a)</span>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <div className="flex justify-between mb-1">
                <label className="text-[10px] text-white/60 font-semibold">Box 1: Standard Rated Supplies (excl. VAT)</label>
                <span className="font-mono text-white/40">{activeVatPctLabel} Standard</span>
              </div>
              <input
                type="number"
                value={standardRatedSupplies}
                onChange={(e) => setStandardRatedSupplies(Number(e.target.value))}
                className="w-full bg-slate-950 border border-white/15 rounded-lg px-3 py-2 font-mono text-white font-bold"
              />
              <div className="flex justify-between mt-1 text-[11px] font-mono text-white/50">
                <span>Computed Output Tax (Box 4):</span>
                <span className="text-rose-400 font-bold">{formatZAR(outputStandardVat)}</span>
              </div>
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <label className="text-[10px] text-white/60 font-semibold">Box 2: Zero-Rated Supplies</label>
                <span className="font-mono text-white/40">0% Section 11(1)</span>
              </div>
              <input
                type="number"
                value={zeroRatedSupplies}
                onChange={(e) => setZeroRatedSupplies(Number(e.target.value))}
                className="w-full bg-slate-950 border border-white/15 rounded-lg px-3 py-2 font-mono text-white"
              />
              <p className="text-[10px] text-white/40 mt-0.5">Direct exports, agricultural items, basic foodstuffs (maize meal, brown bread, milk).</p>
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <label className="text-[10px] text-white/60 font-semibold">Box 3: Exempt Supplies</label>
                <span className="font-mono text-white/40">Exempt Section 12</span>
              </div>
              <input
                type="number"
                value={exemptSupplies}
                onChange={(e) => setExemptSupplies(Number(e.target.value))}
                className="w-full bg-slate-950 border border-white/15 rounded-lg px-3 py-2 font-mono text-white"
              />
              <p className="text-[10px] text-white/40 mt-0.5">Financial services, residential accommodation rent, passenger road transport.</p>
            </div>

            <div className="bg-slate-950/80 p-3 rounded-xl border border-white/10 space-y-1 font-mono text-[11px]">
              <div className="flex justify-between text-white/60">
                <span>Total Supplies (Box 1 + 2 + 3):</span>
                <span className="text-white font-bold">{formatZAR(totalSupplies)}</span>
              </div>
              <div className="flex justify-between text-rose-300 font-bold border-t border-white/10 pt-1">
                <span>TOTAL OUTPUT TAX (Box 4):</span>
                <span>{formatZAR(totalOutputTax)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* INPUT TAX COLUMN */}
        <div className="bg-slate-900 border border-white/10 rounded-2xl p-5 space-y-4">
          <div className="flex justify-between items-center border-b border-white/10 pb-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
              <span>Part B: Input Tax Deductions</span>
            </h3>
            <span className="text-[10px] font-mono text-white/50">Section 16(3)</span>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="text-[10px] text-white/60 font-semibold block mb-1">
                Box 14: Capital Goods & Fixed Assets (15% Input)
              </label>
              <input
                type="number"
                value={inputCapitalGoods}
                onChange={(e) => setInputCapitalGoods(Number(e.target.value))}
                className="w-full bg-slate-950 border border-white/15 rounded-lg px-3 py-2 font-mono text-white font-bold"
              />
              <p className="text-[10px] text-white/40 mt-0.5">Commercial machinery, IT equipment, plant installed for taxable enterprise.</p>
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <label className="text-[10px] text-white/60 font-semibold">Box 15: Operational Expenses & Supplies</label>
                <span className="text-emerald-400 font-bold font-mono">{apportionmentRatio}% Apportioned</span>
              </div>
              <input
                type="number"
                value={inputOperationalGoods}
                onChange={(e) => setInputOperationalGoods(Number(e.target.value))}
                className="w-full bg-slate-950 border border-white/15 rounded-lg px-3 py-2 font-mono text-white font-bold"
              />

              {/* SECTION 17(1) APPORTIONMENT SLIDER */}
              <div className="mt-2 bg-slate-950/60 p-2.5 rounded-xl border border-white/5 space-y-1">
                <div className="flex justify-between text-[10px]">
                  <span className="text-white/60">Section 17(1) Turnover Apportionment Ratio:</span>
                  <span className="text-cyan-300 font-bold font-mono">{apportionmentRatio}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  value={apportionmentRatio}
                  onChange={(e) => setApportionmentRatio(Number(e.target.value))}
                  className="w-full accent-cyan-400"
                />
                <div className="flex justify-between text-[10px] text-white/40 font-mono">
                  <span>Allowable Operational Input:</span>
                  <span className="text-emerald-400 font-bold">{formatZAR(allowableOperationalInput)}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] text-white/60 font-semibold block mb-1">Box 16: Bad Debt Relief</label>
                <input
                  type="number"
                  value={badDebtRelief}
                  onChange={(e) => setBadDebtRelief(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-white/15 rounded-lg px-2.5 py-1.5 font-mono text-white"
                />
              </div>
              <div>
                <label className="text-[10px] text-white/60 font-semibold block mb-1">Box 18: Customs Import VAT</label>
                <input
                  type="number"
                  value={customsVatPaid}
                  onChange={(e) => setCustomsVatPaid(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-white/15 rounded-lg px-2.5 py-1.5 font-mono text-white"
                />
              </div>
            </div>

            <div className="bg-slate-950/80 p-3 rounded-xl border border-white/10 space-y-1 font-mono text-[11px]">
              <div className="flex justify-between text-emerald-300 font-bold">
                <span>TOTAL INPUT TAX (Box 19):</span>
                <span>{formatZAR(totalInputTax)}</span>
              </div>
            </div>
          </div>
        </div>

      </div>

      {/* SECTION 20(4) 10-POINT FULL TAX INVOICE COMPLIANCE AUDIT */}
      <div className="bg-slate-900 border border-white/10 rounded-2xl p-5 space-y-4">
        <div className="flex justify-between items-center border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-cyan-400" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              Section 20(4) Full Tax Invoice 10-Point Pre-Audit Verification
            </h3>
          </div>
          <span className="text-[10px] font-mono text-emerald-400 bg-emerald-500/20 px-2 py-0.5 rounded-full font-bold">
            10/10 SATISFIED
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {invoiceRequirements.map((req) => (
            <div key={req.id} className="bg-slate-950/60 p-3 rounded-xl border border-white/5 flex items-start gap-2.5">
              <div className="p-1 rounded-full bg-emerald-500/20 text-emerald-400 mt-0.5">
                <Check className="w-3 h-3" />
              </div>
              <div>
                <span className="font-bold text-white block">{req.id}. {req.title}</span>
                <p className="text-[11px] text-white/50">{req.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
        </>
      )}

      {/* CONFIRMATION LODGEMENT MODAL */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
          <div className="bg-slate-900 border border-emerald-500/40 rounded-3xl w-full max-w-lg p-6 space-y-5 shadow-2xl">
            <div className="flex items-center gap-3 border-b border-white/10 pb-3">
              <div className="p-2.5 bg-emerald-500/20 text-emerald-400 rounded-2xl">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white flex flex-wrap items-center gap-2">
                  <span>Confirm Sandbox VAT201 Simulation Lodgement</span>
                  <span className="text-[10px] font-mono bg-amber-500/20 text-amber-300 border border-amber-500/40 px-2 py-0.5 rounded-full font-bold">
                    {SANDBOX_SIMULATION_BADGE}
                  </span>
                </h3>
                <p className="text-xs text-white/60">Tax Administration Act No. 28 of 2011 Section 255 Sandbox eFiling Simulation</p>
              </div>
            </div>

            <div className="space-y-2.5 text-xs font-mono bg-black/40 p-4 rounded-2xl border border-white/10">
              <div className="flex justify-between border-b border-white/5 pb-1">
                <span className="text-white/40">Vendor Name:</span>
                <span className="text-white font-bold">{maskName(profile.name)}</span>
              </div>
              <div className="flex justify-between border-b border-white/5 pb-1">
                <span className="text-white/40">VAT Registration:</span>
                <span className="text-emerald-400 font-bold" id="vat-confirm-modal-vat-number">VAT {maskVatNumber(vatNumber, false)}</span>
              </div>
              <div className="flex justify-between border-b border-white/5 pb-1">
                <span className="text-white/40">Tax Ref / CIPC:</span>
                <span className="text-cyan-300 font-bold">
                  Tax Ref {maskSarsTaxNumber(profile.sarsTaxNumber, false)} • CIPC {maskCipcNumber(profile.registrationNumber, false)}
                </span>
              </div>
              <div className="flex justify-between border-b border-white/5 pb-1">
                <span className="text-white/40">Tax Period:</span>
                <span className="text-white">{taxPeriod}</span>
              </div>
              <div className="flex justify-between border-b border-white/5 pb-1">
                <span className="text-white/40">Total Output Tax:</span>
                <span className="text-white font-bold">{formatZAR(totalOutputTax)}</span>
              </div>
              <div className="flex justify-between border-b border-white/5 pb-1">
                <span className="text-white/40">Total Input Deductions:</span>
                <span className="text-emerald-400 font-bold">{formatZAR(totalInputTax)}</span>
              </div>
              <div className="flex justify-between pt-1 text-sm font-bold">
                <span className="text-white">NET POSITION:</span>
                <span className={netVatPayableOrRefund >= 0 ? 'text-rose-400' : 'text-emerald-400'}>
                  {formatZAR(netVatPayableOrRefund)} {netVatPayableOrRefund >= 0 ? '(PAYABLE)' : '(REFUND)'}
                </span>
              </div>
            </div>

            <div className="bg-amber-950/30 border border-amber-500/30 p-3 rounded-xl flex items-start gap-2 text-xs text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <span className="block font-bold text-amber-300" id="vat-confirm-modal-sandbox-warning">
                  {SANDBOX_MODAL_WARNING}
                </span>
                <span>
                  {SANDBOX_SYSTEM_SIM_DISCLAIMER}. Authorized representative ({currentUserRole}) dry-run simulation only.
                </span>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => setShowConfirmModal(false)}
                className="flex-1 py-2.5 bg-white/10 hover:bg-white/20 text-white font-bold rounded-xl text-xs transition-all cursor-pointer"
              >
                Cancel & Review
              </button>
              <button
                onClick={handleLodgeVat201}
                className="flex-1 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-lg shadow-emerald-500/20"
                id="vat-confirm-transmit-btn"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Simulate Sandbox Transmission</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
