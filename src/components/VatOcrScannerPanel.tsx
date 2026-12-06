import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Camera,
  Upload,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  FileText,
  Sparkles,
  Receipt,
  ShieldCheck,
  Check,
  Lock,
  Calculator,
  Scale,
  FolderArchive,
  RefreshCw,
  SlidersHorizontal,
  Download,
  Layers,
  Trash2,
  BookmarkPlus,
  History
} from 'lucide-react';
import { CategorizationRule, InvoiceRecord, RoleType, UserTaxProfile } from '../types';
import { scanInvoiceOCR } from '../services/api';
import { downloadBlobFile, generateSubmissionRef } from '../utils/systemBridge';
import { maskVatNumber, maskAddress, maskName, redactPiiInText } from '../lib/poipaMask';
import { isSandboxEnvironment } from '../utils/envConfig';
import { TaxRulesConfig } from '../utils/taxCalculations';
import {
  classifyReceiptSouthAfricanTaxLaw,
  deriveVat201BoxForInvoice,
  parseRawReceiptText,
  ReceiptOcrExtractionInput,
  Vat201TargetBox
} from '../utils/receiptTaxClassifier';
import {
  buildCategorizationAuditDiff,
  CategorizationAuditDiff,
  evaluateCategorizationWithPreAudit,
  getSarsTaxCodeByCode,
  ManualCategorizationOverride,
  OVERRIDE_REASON_LABELS,
  OverrideReasonCode,
  promoteOverrideToCategorizationRule,
  resolveDefaultSarsTaxCode,
  SARS_TAX_CODE_CATALOG
} from '../utils/sarsTaxCodeCatalog';

export interface ApprovedInvoiceClassificationMeta {
  vat201Box: Vat201TargetBox;
  claimableVatAmount: number;
  deductiblePercentage: number;
  estimatedTaxShieldZAR: number;
  sarsTaxCode?: string;
  overrideReasonCode?: OverrideReasonCode;
  overrideNotes?: string;
}

interface VatOcrScannerPanelProps {
  formatZAR: (val: number) => string;
  onApproveInvoice: (
    invoice: Partial<InvoiceRecord>,
    meta?: ApprovedInvoiceClassificationMeta
  ) => void;
  onSaveCategorizationRule?: (rule: CategorizationRule) => void;
  addAuditLog: (action: string, details: string, severity?: 'info' | 'warn' | 'crit') => void;
  showBanner: (msg: string) => void;
  currentUserRole: RoleType;
  checkPermission: (role: RoleType, action: string) => boolean;
  profile?: UserTaxProfile;
  existingInvoices?: InvoiceRecord[];
  categorizationRules?: CategorizationRule[];
  taxRules?: TaxRulesConfig;
  regimeChecksum?: string;
  vaultDocs?: string[];
  vatApportionmentRatioPct?: number;
}

interface QueuedReceiptItem {
  queueId: string;
  fileName: string;
  previewDataUrl?: string | null;
  status: 'ready' | 'error';
  errorMessage?: string;
  extraction?: ReceiptOcrExtractionInput;
  businessUsePctOverride?: number;
  attestedEvidence: string[];
}

interface ReceiptSamplePreset {
  id: string;
  label: string;
  badge: string;
  rawText: string;
  overrides?: Partial<ReceiptOcrExtractionInput>;
}

const SA_RECEIPT_PRESETS: ReceiptSamplePreset[] = [
  {
    id: 'makro-capex',
    label: 'Workstation > R5k (§20(4))',
    badge: 'Box 14 Capex',
    rawText: [
      'MAKRO COMMERCIAL SUPPLIES (PTY) LTD',
      'TAX INVOICE # MK-98214',
      'VAT Reg No: VAT-TOK-2831 | CIPC: CIPC-TOK-07',
      'Date: 2026-11-10',
      'Description: Ergonomic server room workstation & backup UPS battery equipment',
      'Bill To: Sandton Entity Operations',
      'Buyer Address: Sandton, Johannesburg',
      'Buyer VAT: VAT-TOK-4821',
      'VAT (15%): R1875.00',
      'Total Due: R14375.00'
    ].join('\n'),
    overrides: {
      isCapitalAsset: true,
      category: 'Equipment',
      netAmount: 12500.0,
      vatAmount: 1875.0,
      totalAmount: 14375.0
    }
  },
  {
    id: 'mixed-basket',
    label: 'Mixed Basket (15% + 0%)',
    badge: 'Mixed VAT',
    rawText: [
      'MAKRO WHOLESALE WAREHOUSE',
      'TAX INVOICE # MK-MIX-310',
      'VAT Reg No: VAT-TOK-2831',
      'Date: 2026-11-13',
      'Description: Office stationery reams (15% VAT) + Staff breakroom milk & maize (0% Zero-Rated)',
      'VAT (15%): R300.00',
      'Total Due: R2800.00'
    ].join('\n'),
    overrides: {
      taxRate: 'Mixed',
      netAmount: 2500.0,
      vatAmount: 300.0,
      totalAmount: 2800.0,
      lineItems: [
        { description: 'Office A4 Paper & Printer Toner (15% VAT)', amount: 2300.0, vatIndicator: '15%' },
        { description: 'Breakroom Fresh Milk & Basic Foodstuffs (0% Zero-Rated)', amount: 500.0, vatIndicator: '0%' }
      ]
    }
  },
  {
    id: 'engen-fuel',
    label: 'Engen Fuel (Zero-Rated)',
    badge: 'Logbook 4015',
    rawText: [
      'ENGEN SANDTON MOTORS (PTY) LTD',
      'TAX INVOICE # ENG-44109',
      'VAT Reg No: VAT-TOK-3847',
      'Date: 2026-11-12',
      'Description: 52.4L Dynamic Diesel 50ppm Fuel Purchase (Zero-Rated Schedule 2)',
      'VAT (15%): R0.00',
      'Total Due: R1245.50'
    ].join('\n'),
    overrides: {
      isFuelReceipt: true,
      taxRate: 'Zero-Rated',
      netAmount: 1245.5,
      vatAmount: 0,
      totalAmount: 1245.5
    }
  },
  {
    id: 'tashas-entertainment',
    label: 'Client Dining (§17(2)(a))',
    badge: 'VAT Denied',
    rawText: [
      'TASHAS ROSEBANK RESTAURANT',
      'TAX INVOICE # TSH-77201',
      'VAT Reg No: VAT-TOK-3745',
      'Date: 2026-11-11',
      'Description: Client lunch meeting & catering hospitality with prospective enterprise buyer',
      'VAT (15%): R240.00',
      'Total Due: R1840.00'
    ].join('\n'),
    overrides: {
      isEntertainment: true,
      netAmount: 1600.0,
      vatAmount: 240.0,
      totalAmount: 1840.0
    }
  },
  {
    id: 'small-asset-in47',
    label: 'Monitor < R7k (§11(e) IN 47)',
    badge: '100% Write-Off',
    rawText: [
      'INCREDIBLE CONNECTION RETAIL',
      'TAX INVOICE # IC-55920',
      'VAT Reg No: VAT-TOK-3841',
      'Date: 2026-11-09',
      'Bill To: Sandton Entity Operations',
      'Buyer Address: Sandton, Johannesburg',
      'Buyer VAT: VAT-TOK-4821',
      'Description: Office 27-inch monitor & USB-C dock hardware equipment',
      'VAT (15%): R780.00',
      'Total Due: R5980.00'
    ].join('\n'),
    overrides: {
      isCapitalAsset: true,
      netAmount: 5200.0,
      vatAmount: 780.0,
      totalAmount: 5980.0
    }
  },
  {
    id: 'sars-penalty',
    label: 'SARS Penalty (§23(d))',
    badge: 'Disallowed',
    rawText: [
      'SOUTH AFRICAN REVENUE SERVICE',
      'DOC # PEN-2026-009',
      'Date: 2026-11-05',
      'Description: SARS Administrative Late Payment Penalty Assessment',
      'VAT (15%): R0.00',
      'Total Due: R2500.00'
    ].join('\n'),
    overrides: {
      isPenaltyOrTax: true,
      taxRate: 'Exempt',
      netAmount: 2500.0,
      vatAmount: 0,
      totalAmount: 2500.0
    }
  }
];

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });
}

export const VatOcrScannerPanel: React.FC<VatOcrScannerPanelProps> = ({
  formatZAR,
  onApproveInvoice,
  onSaveCategorizationRule,
  addAuditLog,
  showBanner,
  currentUserRole,
  checkPermission,
  profile,
  existingInvoices = [],
  categorizationRules = [],
  taxRules,
  regimeChecksum,
  vaultDocs = ['LOGBOOK_789', 'VEHICLE_PURCHASE_AGREEMENT'],
  vatApportionmentRatioPct = 100
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [ingestMode, setIngestMode] = useState<'upload' | 'text'>('upload');
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgressLabel, setScanProgressLabel] = useState<string>('');
  const [rawTextInput, setRawTextInput] = useState<string>(SA_RECEIPT_PRESETS[0].rawText);

  const [queue, setQueue] = useState<QueuedReceiptItem[]>(() => [
    {
      queueId: 'initial-sample-1',
      fileName: 'Makro_Workstation_MK-98214.pdf',
      previewDataUrl: null,
      status: 'ready',
      attestedEvidence: [],
      extraction: {
        supplierName: 'Makro Commercial Supplies (Pty) Ltd',
        vatNumber: 'VAT-TOK-2831',
        merchantRegNo: 'CIPC-TOK-07',
        invoiceNumber: 'MK-98214',
        date: '2026-11-10',
        netAmount: 12500.0,
        vatAmount: 1875.0,
        totalAmount: 14375.0,
        taxRate: '15% VAT',
        accountingClassification: 'Input Tax',
        category: 'Equipment',
        description: 'Ergonomic server room workstation & backup UPS battery hardware',
        buyerCompanyName: maskName(profile?.name || 'Sandton Entity'),
        buyerAddress: maskAddress(profile?.address || 'Sandton, Johannesburg'),
        buyerVatNumber: profile?.vatNumber || 'VAT-TOK-4821',
        isCapitalAsset: true,
        confidence: 0.96
      }
    }
  ]);

  const [selectedQueueId, setSelectedQueueId] = useState<string | null>('initial-sample-1');
  const [overridesByQueueId, setOverridesByQueueId] = useState<Record<string, ManualCategorizationOverride>>({});
  const [categorizationDiffs, setCategorizationDiffs] = useState<CategorizationAuditDiff[]>([]);

  const [draftTaxCode, setDraftTaxCode] = useState<string>('4005');
  const [draftReasonCode, setDraftReasonCode] = useState<OverrideReasonCode>('BUSINESS_NEXUS_VERIFIED');
  const [draftDeductiblePct, setDraftDeductiblePct] = useState<number>(100);
  const [draftOverrideNotes, setDraftOverrideNotes] = useState<string>('');

  const canScan = checkPermission(currentUserRole, 'canScanInvoices');
  const canApprove = checkPermission(currentUserRole, 'canApproveInvoices');
  const canEditRules = checkPermission(currentUserRole, 'canEditTransactions');
  const canDownloadCSV = checkPermission(currentUserRole, 'canDownloadCSV');

  const activeItem = useMemo(
    () => queue.find(q => q.queueId === selectedQueueId) || queue[0] || null,
    [queue, selectedQueueId]
  );

  const extraction = activeItem?.extraction || null;

  const classifiedQueue = useMemo(() => {
    return queue.map(item => {
      const baseClassification = item.extraction
        ? classifyReceiptSouthAfricanTaxLaw(item.extraction, {
            profile,
            existingInvoices,
            categorizationRules,
            taxRules,
            vatApportionmentRatioPct,
            businessUsePercentage: item.businessUsePctOverride
          })
        : null;
      const itemOverride = overridesByQueueId[item.queueId];
      const decision =
        baseClassification && item.extraction
          ? evaluateCategorizationWithPreAudit(baseClassification, itemOverride, {
              extraction: item.extraction,
              profile,
              taxRules,
              vaultDocs
            })
          : null;
      return {
        item,
        baseClassification,
        decision,
        classification: decision?.classification || baseClassification
      };
    });
  }, [queue, profile, existingInvoices, categorizationRules, taxRules, vatApportionmentRatioPct, overridesByQueueId, vaultDocs]);

  const activeEntry = useMemo(() => {
    if (!activeItem) return null;
    return classifiedQueue.find(c => c.item.queueId === activeItem.queueId) || null;
  }, [activeItem, classifiedQueue]);

  const activeBaseClassification = activeEntry?.baseClassification || null;
  const activeDecision = activeEntry?.decision || null;
  const activeClassification = activeEntry?.classification || null;

  useEffect(() => {
    if (!activeItem || !activeDecision) return;
    const activeOv = overridesByQueueId[activeItem.queueId];
    setDraftTaxCode(activeOv?.sarsTaxCode || activeDecision.effectiveSarsCode);
    setDraftReasonCode(activeOv?.reasonCode || 'BUSINESS_NEXUS_VERIFIED');
    setDraftDeductiblePct(
      activeOv?.deductiblePercentage !== undefined
        ? activeOv.deductiblePercentage
        : activeDecision.classification.deductiblePercentage
    );
    setDraftOverrideNotes(activeOv?.notes || '');
  }, [activeItem?.queueId, activeBaseClassification?.sarsTaxCode]);

  const handleFilesUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files: File[] = e.target.files ? Array.from<File>(e.target.files) : [];
    if (files.length === 0) return;

    if (!canScan) {
      showBanner(`⛔ Access Denied: Role "${currentUserRole}" cannot scan or ingest tax invoices.`);
      addAuditLog('ACCESS_DENIED_SCAN_INVOICE', `Unauthorized OCR scan attempt by ${currentUserRole}.`, 'warn');
      return;
    }

    setIsScanning(true);
    const newlyQueued: QueuedReceiptItem[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setScanProgressLabel(`Scanning ${i + 1}/${files.length}: ${file.name}...`);
      const qId = `ocr-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`;

      try {
        const dataUrl = await readFileAsDataUrl(file);
        const preview = file.type.startsWith('image/') ? dataUrl : null;
        const parsed = await scanInvoiceOCR(dataUrl, file.type || 'image/jpeg');

        const nextExtraction: ReceiptOcrExtractionInput = {
          supplierName: parsed.supplierName || 'Unknown Vendor',
          vatNumber: parsed.vatNumber || '',
          merchantRegNo: parsed.merchantRegNo,
          invoiceNumber: parsed.invoiceNumber || `INV-${Date.now().toString().slice(-5)}`,
          date: parsed.date || new Date().toISOString().split('T')[0],
          totalAmount: Number(parsed.totalAmount || 0),
          netAmount: parsed.netAmount !== undefined ? Number(parsed.netAmount) : undefined,
          vatAmount: parsed.vatAmount !== undefined ? Number(parsed.vatAmount) : undefined,
          taxRate: parsed.taxRate,
          accountingClassification: parsed.accountingClassification || 'Input Tax',
          category: parsed.category,
          description: parsed.description || parsed.explanation || '',
          lineItems: parsed.lineItems,
          buyerCompanyName: parsed.buyerCompanyName,
          buyerAddress: parsed.buyerAddress,
          buyerVatNumber: parsed.buyerVatNumber,
          isFuelReceipt: parsed.isFuelReceipt,
          isEntertainment: parsed.isEntertainment,
          isMotorCar: parsed.isMotorCar,
          isCapitalAsset: parsed.isCapitalAsset,
          isSolarRenewable: parsed.isSolarRenewable,
          isDonationPbo: parsed.isDonationPbo,
          isRAndD: parsed.isRAndD,
          isPenaltyOrTax: parsed.isPenaltyOrTax,
          isPrivateOrDomestic: parsed.isPrivateOrDomestic,
          isMixedUse: parsed.isMixedUse,
          confidence: parsed.confidence ?? 0.9
        };

        const evaluated = classifyReceiptSouthAfricanTaxLaw(nextExtraction, {
          profile,
          existingInvoices,
          categorizationRules,
          vatApportionmentRatioPct
        });

        newlyQueued.push({
          queueId: qId,
          fileName: file.name,
          previewDataUrl: preview,
          status: 'ready',
          extraction: nextExtraction,
          attestedEvidence: []
        });

        addAuditLog(
          'OCR_DOCUMENT_PARSED',
          `AI OCR parsed ${file.name} from ${nextExtraction.supplierName} (${formatZAR(evaluated.totalAmount)}) -> ${evaluated.sarsSection}.`,
          evaluated.needsManualReview ? 'warn' : 'info'
        );
      } catch (err: any) {
        const msg = err?.message || 'AI OCR extraction failed.';
        newlyQueued.push({
          queueId: qId,
          fileName: file.name,
          previewDataUrl: null,
          status: 'error',
          errorMessage: msg,
          attestedEvidence: []
        });
        addAuditLog('OCR_SCAN_ERROR', `OCR service error for ${file.name}: ${msg}`, 'warn');
      }
    }

    setQueue(prev => [...newlyQueued, ...prev]);
    if (newlyQueued[0]) setSelectedQueueId(newlyQueued[0].queueId);

    const okCount = newlyQueued.filter(x => x.status === 'ready').length;
    const errCount = newlyQueued.length - okCount;
    if (errCount > 0 && okCount === 0) {
      showBanner(`⚠️ AI Vision OCR unavailable for ${errCount} file(s). Switch to Paste Text / SA Samples to run local classification.`);
    } else if (errCount > 0) {
      showBanner(`📄 Batch OCR finished: ${okCount} classified, ${errCount} failed.`);
    } else {
      showBanner(`✅ AI OCR & SA Tax Classification completed for ${okCount} receipt(s).`);
    }

    setIsScanning(false);
    setScanProgressLabel('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleRunTextParser = (
    textToParse: string,
    overrides?: Partial<ReceiptOcrExtractionInput>,
    label?: string
  ) => {
    if (!canScan) {
      showBanner(`⛔ Access Denied: Role "${currentUserRole}" cannot scan or classify receipts.`);
      addAuditLog('ACCESS_DENIED_SCAN_INVOICE', `Unauthorized receipt text classification attempt by ${currentUserRole}.`, 'warn');
      return;
    }

    const parsed = parseRawReceiptText(textToParse);
    const merged: ReceiptOcrExtractionInput = {
      ...parsed,
      ...(overrides || {})
    };
    const qId = `txt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newItem: QueuedReceiptItem = {
      queueId: qId,
      fileName: label || `${merged.supplierName.slice(0, 24)} (Text)`,
      previewDataUrl: null,
      status: 'ready',
      extraction: merged,
      attestedEvidence: []
    };

    setQueue(prev => [newItem, ...prev]);
    setSelectedQueueId(qId);

    const evaluated = classifyReceiptSouthAfricanTaxLaw(merged, {
      profile,
      existingInvoices,
      categorizationRules,
      vatApportionmentRatioPct
    });

    addAuditLog(
      'RECEIPT_TEXT_CLASSIFIED',
      `Classified receipt "${merged.supplierName}" (${formatZAR(evaluated.totalAmount)}) -> ${evaluated.sarsSection}.`,
      evaluated.needsManualReview ? 'warn' : 'info'
    );
    showBanner(`🧾 Classified "${merged.supplierName}" under ${evaluated.sarsSection}`);
  };

  const buildApprovedPayload = (
    item: QueuedReceiptItem,
    cls: NonNullable<typeof activeClassification>,
    ov?: ManualCategorizationOverride
  ): { invoice: Partial<InvoiceRecord>; meta: ApprovedInvoiceClassificationMeta } => {
    const ext = item.extraction!;
    const effectiveCode = cls.sarsTaxCode || resolveDefaultSarsTaxCode(cls).code;
    return {
      invoice: {
        id: `INV-SCAN-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 90 + 10)}`,
        supplierName: ext.supplierName,
        vatNumber: /^VAT-TOK-/i.test(String(ext.vatNumber || '')) ? String(ext.vatNumber) : maskVatNumber(ext.vatNumber, false),
        merchantRegNo: ext.merchantRegNo,
        invoiceNumber: ext.invoiceNumber || `INV-${Date.now().toString().slice(-5)}`,
        date: ext.date || new Date().toISOString().split('T')[0],
        category: cls.category,
        totalAmount: cls.totalAmount,
        vatAmount: cls.claimableVatAmount,
        netAmount: cls.netAmount,
        sarsSection: cls.sarsSection,
        sarsTaxCode: effectiveCode,
        overrideReasonCode: ov?.reasonCode,
        overrideNotes: ov?.notes,
        lastModifiedByRole: ov?.overriddenByRole || currentUserRole,
        isVatClaimable: cls.isVatClaimable,
        isDeductible: cls.isDeductible,
        taxRate: cls.taxRate,
        accountingClassification: ext.accountingClassification || 'Input Tax',
        isFullTaxInvoiceRequired: cls.invoiceTier === 'FULL_TAX_INVOICE_REQUIRED',
        hasFullTaxInvoiceFields: cls.hasFullTaxInvoiceFields,
        buyerCompanyName: ext.buyerCompanyName ? maskName(ext.buyerCompanyName) : undefined,
        buyerAddress: ext.buyerAddress ? maskAddress(ext.buyerAddress) : undefined,
        buyerVatNumber: ext.buyerVatNumber ? maskVatNumber(ext.buyerVatNumber, false) : undefined,
        isPetrolInvoice: Boolean(ext.isFuelReceipt),
        explanation: cls.explanation,
        confidence: ext.confidence ?? 0.92,
        syncedToSarsReport: true
      },
      meta: {
        vat201Box: cls.vat201Box,
        claimableVatAmount: cls.claimableVatAmount,
        deductiblePercentage: cls.deductiblePercentage,
        estimatedTaxShieldZAR: cls.estimatedTaxShieldZAR,
        sarsTaxCode: effectiveCode,
        overrideReasonCode: ov?.reasonCode,
        overrideNotes: ov?.notes
      }
    };
  };

  const handleApplyManualOverride = () => {
    if (!canEditRules && !canApprove) {
      showBanner(`⛔ Access Denied: Role "${currentUserRole}" cannot apply SARS tax code overrides.`);
      addAuditLog('ACCESS_DENIED_CATEGORIZATION_OVERRIDE', `Unauthorized override attempt by ${currentUserRole}.`, 'warn');
      return;
    }
    if (!activeItem || !activeItem.extraction || !activeBaseClassification) return;

    const baseCode = activeBaseClassification.sarsTaxCode || resolveDefaultSarsTaxCode(activeBaseClassification).code;
    const isCodeChanged = draftTaxCode !== baseCode || draftDeductiblePct !== activeBaseClassification.deductiblePercentage;
    if (isCodeChanged && draftOverrideNotes.trim().length < 6) {
      showBanner('⚠️ Please enter an auditor justification note (min 6 characters) before overriding a SARS code.');
      return;
    }

    const def = getSarsTaxCodeByCode(draftTaxCode);
    const nextOverride: ManualCategorizationOverride = {
      sarsTaxCode: draftTaxCode,
      category: def?.category,
      sarsSection: def?.statutorySection,
      deductiblePercentage: draftTaxCode === 'NON-DED' ? 0 : draftDeductiblePct,
      reasonCode: draftReasonCode,
      notes: draftOverrideNotes.trim() || `Confirmed [${draftTaxCode}] categorization under practitioner review.`,
      overriddenByRole: currentUserRole,
      overriddenByName: maskName(profile?.name || currentUserRole),
      overriddenAt: new Date().toISOString()
    };

    const nextDecision = evaluateCategorizationWithPreAudit(activeBaseClassification, nextOverride, {
      extraction: activeItem.extraction,
      profile,
      taxRules,
      vaultDocs
    });

    if (nextDecision.overrideBlockedReason && !nextDecision.isOverridden) {
      showBanner(`⛔ ${nextDecision.overrideBlockedReason}`);
      addAuditLog('CATEGORIZATION_OVERRIDE_BLOCKED', nextDecision.overrideBlockedReason, 'warn');
      return;
    }

    const diff = buildCategorizationAuditDiff({
      extraction: activeItem.extraction,
      previous: activeClassification || activeBaseClassification,
      next: nextDecision,
      reasonCode: nextOverride.reasonCode,
      notes: nextOverride.notes,
      actorRole: currentUserRole,
      actorName: maskName(profile?.name || currentUserRole),
      regimeChecksum
    });

    setOverridesByQueueId(prev => ({ ...prev, [activeItem.queueId]: nextOverride }));
    setCategorizationDiffs(prev => [diff, ...prev]);

    addAuditLog(
      'CATEGORIZATION_OVERRIDE_APPLIED',
      `[${diff.invoiceNumber}] ${diff.supplierName}: ${diff.previousCode} (${diff.previousDeductiblePct}%) -> ${diff.newCode} (${diff.newDeductiblePct}%) | Reason: ${diff.reasonCode} | "${diff.notes}"`,
      nextDecision.preAudit.overallRisk === 'CRITICAL_DISALLOWANCE' ? 'warn' : 'info'
    );
    showBanner(`✅ Applied override [${nextDecision.effectiveSarsCode}] to #${diff.invoiceNumber} and recorded immutable audit diff.`);
  };

  const handleResetManualOverride = () => {
    if (!activeItem || !overridesByQueueId[activeItem.queueId]) return;
    setOverridesByQueueId(prev => {
      const next = { ...prev };
      delete next[activeItem.queueId];
      return next;
    });
    if (activeBaseClassification) {
      setDraftTaxCode(activeBaseClassification.sarsTaxCode || resolveDefaultSarsTaxCode(activeBaseClassification).code);
      setDraftDeductiblePct(activeBaseClassification.deductiblePercentage);
      setDraftOverrideNotes('');
    }
    addAuditLog('CATEGORIZATION_OVERRIDE_RESET', `Reset ${activeItem.fileName} back to deterministic SA tax engine classification.`, 'info');
    showBanner('↩️ Restored deterministic SA tax law engine categorization.');
  };

  const handlePromoteOverrideToRule = () => {
    if (!canEditRules) {
      showBanner(`⛔ Access Denied: Role "${currentUserRole}" cannot promote overrides to firm rules.`);
      return;
    }
    if (!activeItem?.extraction || !activeDecision) return;
    if (!onSaveCategorizationRule) {
      showBanner('⚠️ Firm rule synchronization handler is not connected in this view.');
      return;
    }
    const { rule, isUpdate } = promoteOverrideToCategorizationRule(
      activeItem.extraction.supplierName,
      activeDecision,
      categorizationRules,
      draftOverrideNotes || activeDecision.override?.notes
    );
    onSaveCategorizationRule(rule);
    addAuditLog(
      'FIRM_RULE_PROMOTED',
      `${isUpdate ? 'Updated' : 'Created'} firm categorization rule "${rule.name}" (${rule.pattern} -> [${rule.sarsTaxCode}] ${rule.category}) from OCR workbench.`,
      'info'
    );
    showBanner(`📌 ${isUpdate ? 'Updated' : 'Promoted'} firm rule "${rule.name}" for future invoices!`);
  };

  const handlePostActiveToLedger = () => {
    if (!canApprove) {
      showBanner(`⛔ Access Denied: Role "${currentUserRole}" does not have authority to approve invoices.`);
      addAuditLog('ACCESS_DENIED_APPROVE_INVOICE', `Unauthorized attempt by ${currentUserRole} to approve classified invoice.`, 'warn');
      return;
    }
    if (!activeItem || !activeItem.extraction || !activeClassification) return;
    if (activeClassification.isDuplicate) {
      showBanner('⛔ Blocked: Duplicate invoice detected in entity ledger.');
      return;
    }

    const { invoice, meta } = buildApprovedPayload(
      activeItem,
      activeClassification,
      overridesByQueueId[activeItem.queueId]
    );
    onApproveInvoice(invoice, meta);
    setOverridesByQueueId(prev => {
      const next = { ...prev };
      delete next[activeItem.queueId];
      return next;
    });
    setQueue(prev => {
      const remaining = prev.filter(q => q.queueId !== activeItem.queueId);
      setSelectedQueueId(remaining[0]?.queueId || null);
      return remaining;
    });
  };

  const handleApproveAllVerified = () => {
    if (!canApprove) {
      showBanner(`⛔ Access Denied: Role "${currentUserRole}" cannot batch-approve invoices.`);
      return;
    }
    const approvable = classifiedQueue.filter(
      c => c.item.status === 'ready' && c.item.extraction && c.classification && !c.classification.isDuplicate && c.classification.mathValid
    );
    if (approvable.length === 0) {
      showBanner('⚠️ No valid non-duplicate queued receipts available to batch-approve.');
      return;
    }

    approvable.forEach(({ item, classification }) => {
      const { invoice, meta } = buildApprovedPayload(
        item,
        classification!,
        overridesByQueueId[item.queueId]
      );
      onApproveInvoice(invoice, meta);
    });

    const approvedIds = new Set(approvable.map(a => a.item.queueId));
    setQueue(prev => {
      const remaining = prev.filter(q => !approvedIds.has(q.queueId));
      setSelectedQueueId(remaining[0]?.queueId || null);
      return remaining;
    });
    showBanner(`✅ Batch-approved ${approvable.length} verified tax invoice(s) to VAT201 & Ledger!`);
  };

  const handleDownloadInvoiceScheduleCSV = () => {
    if (!canDownloadCSV) {
      showBanner(`⛔ Access Denied: Role "${currentUserRole}" cannot export classified invoice schedules.`);
      addAuditLog('ACCESS_DENIED_EXPORT_CSV', `Unauthorized invoice CSV export by ${currentUserRole}.`, 'warn');
      return;
    }

    const isSandbox = isSandboxEnvironment();
    const ref = generateSubmissionRef('SIM-INV-SCHED');
    const headers = [
      'INVOICE_ID,DATE,SUPPLIER_NAME,SUPPLIER_VAT,INVOICE_NUMBER,SARS_TAX_CODE,CATEGORY,TAX_RATE,NET_ZAR,CLAIMABLE_VAT_ZAR,TOTAL_ZAR,VAT201_BOX,INCOME_TAX_SECTION,DEDUCTIBLE,OVERRIDE_REASON'
    ];
    const rows = existingInvoices.map(inv => {
      const box = deriveVat201BoxForInvoice(inv);
      const esc = (s: string) => `"${String(s || '').replace(/"/g, '""')}"`;
      return [
        esc(inv.id),
        esc(inv.date),
        esc(inv.supplierName),
        esc(maskVatNumber(inv.vatNumber, false)),
        esc(inv.invoiceNumber),
        esc(inv.sarsTaxCode || '4005'),
        esc(inv.category),
        esc(inv.taxRate || '15% VAT'),
        inv.netAmount.toFixed(2),
        (inv.isVatClaimable ? inv.vatAmount : 0).toFixed(2),
        inv.totalAmount.toFixed(2),
        esc(box),
        esc(inv.sarsSection),
        inv.isDeductible ? 'YES' : 'NO',
        esc(inv.overrideReasonCode || 'NONE')
      ].join(',');
    });

    downloadBlobFile(
      `${isSandbox ? 'SANDBOX_ONLY_' : ''}Classified_Invoices_${ref}.csv`,
      redactPiiInText([...headers, ...rows].join('\n')),
      'text/csv;charset=utf-8;'
    );
    addAuditLog('INVOICE_SCHEDULE_EXPORTED', `Exported ${existingInvoices.length} classified invoices to CSV (${ref}).`);
    showBanner(`📥 Downloaded Classified Tax Invoice Schedule (${ref})!`);
  };

  const updateActiveExtractionField = <K extends keyof ReceiptOcrExtractionInput>(
    key: K,
    value: ReceiptOcrExtractionInput[K]
  ) => {
    if (!activeItem) return;
    setQueue(prev =>
      prev.map(q =>
        q.queueId === activeItem.queueId && q.extraction
          ? { ...q, extraction: { ...q.extraction, [key]: value } }
          : q
      )
    );
  };

  const setActiveBusinessSplit = (pct: number) => {
    if (!activeItem) return;
    setQueue(prev =>
      prev.map(q => (q.queueId === activeItem.queueId ? { ...q, businessUsePctOverride: pct } : q))
    );
  };

  const toggleEvidenceAttested = (evLabel: string) => {
    if (!activeItem) return;
    setQueue(prev =>
      prev.map(q => {
        if (q.queueId !== activeItem.queueId) return q;
        const exists = q.attestedEvidence.includes(evLabel);
        return {
          ...q,
          attestedEvidence: exists
            ? q.attestedEvidence.filter(x => x !== evLabel)
            : [...q.attestedEvidence, evLabel]
        };
      })
    );
  };

  const removeQueueItem = (qId: string) => {
    setQueue(prev => {
      const remaining = prev.filter(q => q.queueId !== qId);
      if (selectedQueueId === qId) {
        setSelectedQueueId(remaining[0]?.queueId || null);
      }
      return remaining;
    });
  };

  const vatChecklistItems = activeClassification
    ? [
        {
          label: 'Supplier 10-Digit VAT Reg (Starts with 4)',
          ok: activeClassification.isValidSupplierVatNumber,
          optional: activeClassification.taxRate === 'Exempt'
        },
        {
          label:
            activeClassification.invoiceTier === 'FULL_TAX_INVOICE_REQUIRED'
              ? 'Full Tax Invoice §20(4) Buyer Details (> R5,000)'
              : 'Invoice Value Tier Substantiation (§20(5))',
          ok: activeClassification.hasFullTaxInvoiceFields,
          optional: false
        },
        {
          label: 'Net + VAT Reconciles to Gross Total',
          ok: activeClassification.mathValid,
          optional: false
        },
        {
          label: 'Claimable Within 5-Year VAT Act §16(3) Window',
          ok: activeClassification.isWithinFiveYearWindow,
          optional: false
        },
        {
          label: 'Not Prohibited by §17(2)(a) / §17(2)(c) & Unique Invoice',
          ok:
            !activeClassification.isDuplicate &&
            !extraction?.isEntertainment &&
            !extraction?.isMotorCar &&
            !extraction?.isPenaltyOrTax,
          optional: false
        }
      ]
    : [];

  const approvableQueueCount = classifiedQueue.filter(
    c => c.item.status === 'ready' && c.classification && !c.classification.isDuplicate && c.classification.mathValid
  ).length;

  return (
    <div className="space-y-6 animate-fadeIn" id="vat-ocr-scanner-root">
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-white/10 pb-4">
        <div>
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Camera className="w-5 h-5 text-emerald-400" />
            <span>AI Receipt Scanner &amp; South African Tax Law Classifier</span>
          </h3>
          <p className="text-xs text-white/55">
            7-stage pipeline: Gemini Vision OCR → Math &amp; Mixed-Basket Check → VAT Act §17/§20 Gate → ITA §11/§12/§18A/§23 Classification → Vault Shield
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIngestMode('upload')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
              ingestMode === 'upload'
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                : 'bg-white/5 text-white/60 border-white/10 hover:text-white'
            }`}
            id="ocr-mode-upload-btn"
          >
            Batch Image / PDF Scan
          </button>
          <button
            type="button"
            onClick={() => setIngestMode('text')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
              ingestMode === 'text'
                ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                : 'bg-white/5 text-white/60 border-white/10 hover:text-white'
            }`}
            id="ocr-mode-text-btn"
          >
            Paste Text / SA Samples
          </button>
        </div>
      </div>

      {/* INGESTION + LIVE §20 CHECKLIST */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {ingestMode === 'upload' ? (
          <div className="p-5 bg-black/30 border border-dashed border-white/20 rounded-2xl flex flex-col items-center justify-center text-center space-y-3">
            {activeItem?.previewDataUrl ? (
              <img
                src={activeItem.previewDataUrl}
                alt="Uploaded receipt preview"
                className="max-h-36 rounded-xl border border-white/15 object-contain"
              />
            ) : (
              <div className="p-3 bg-emerald-500/10 rounded-2xl border border-emerald-500/20">
                <Upload className={`w-7 h-7 text-emerald-400 ${isScanning ? 'animate-spin' : ''}`} />
              </div>
            )}
            <div>
              <h4 className="text-xs font-bold text-white">
                {isScanning
                  ? scanProgressLabel || 'Extracting Receipt Data via Gemini Vision OCR...'
                  : 'Upload Single or Batch Receipts / Tax Invoices (JPEG, PNG, WebP, PDF)'}
              </h4>
              <p className="text-[11px] text-white/50 mt-0.5">
                Validates supplier VAT Reg, §20(4) &gt; R5,000 recipient details, mixed 15%/0% baskets, and ITA deductions
              </p>
            </div>

            {canScan ? (
              <label className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-xl text-xs cursor-pointer transition-all flex items-center gap-1.5 shadow-md">
                <Camera className="w-3.5 h-3.5" />
                <span>{isScanning ? 'Scanning Batch...' : 'Select Document(s) to Scan'}</span>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  onChange={handleFilesUpload}
                  disabled={isScanning}
                  className="hidden"
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                />
              </label>
            ) : (
              <span className="px-3.5 py-2 bg-white/5 border border-white/10 text-slate-400 rounded-xl text-xs inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                <span>Role &quot;{currentUserRole}&quot; has View-Only OCR access</span>
              </span>
            )}

            {activeItem?.status === 'error' && activeItem.errorMessage && (
              <div className="w-full text-left bg-rose-950/50 border border-rose-500/40 rounded-xl p-3 text-xs text-rose-200 space-y-1.5">
                <div className="font-bold flex items-center gap-1.5 text-rose-300">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>AI Vision OCR Unavailable ({activeItem.fileName})</span>
                </div>
                <p className="text-[11px] text-rose-200/85">{activeItem.errorMessage}</p>
                <button
                  type="button"
                  onClick={() => setIngestMode('text')}
                  className="text-[11px] font-bold text-cyan-300 hover:text-cyan-200 underline cursor-pointer"
                >
                  Switch to Paste Receipt Text &amp; Local SA Tax Rule Engine →
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="p-4 bg-black/30 border border-white/15 rounded-2xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-cyan-400" />
                <span>SA Receipt Text &amp; Statutory Test Scenarios</span>
              </span>
              <span className="text-[10px] font-mono text-cyan-300">Deterministic Offline Engine</span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {SA_RECEIPT_PRESETS.map(preset => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={!canScan}
                  onClick={() => {
                    setRawTextInput(preset.rawText);
                    handleRunTextParser(preset.rawText, preset.overrides, preset.label);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-cyan-500/20 border border-white/10 hover:border-cyan-500/40 text-[10px] text-white/85 font-medium transition cursor-pointer disabled:opacity-40"
                >
                  {preset.label} · <span className="text-cyan-300">{preset.badge}</span>
                </button>
              ))}
            </div>

            <textarea
              value={rawTextInput}
              onChange={e => setRawTextInput(e.target.value)}
              rows={5}
              placeholder="Paste supplier name, VAT Reg No (4xxxxxxxxx), Invoice #, Date, line description, VAT amount, and Total Due..."
              className="w-full bg-slate-950 border border-white/15 rounded-xl p-2.5 text-[11px] font-mono text-white focus:outline-none focus:border-cyan-400"
            />

            <button
              type="button"
              disabled={!canScan || !rawTextInput.trim()}
              onClick={() => handleRunTextParser(rawTextInput)}
              className="w-full py-2 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold rounded-xl text-xs transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
              id="run-local-sa-classifier-btn"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Parse &amp; Queue Under SA Tax Law</span>
            </button>
          </div>
        )}

        {/* LIVE VAT ACT §20 & INTEGRITY CHECKLIST */}
        <div className="p-5 bg-white/5 border border-white/10 rounded-2xl space-y-3">
          <div className="flex justify-between items-center">
            <h4 className="text-xs font-bold text-white uppercase tracking-wider">
              Live VAT Act §17/§20 &amp; Integrity Gates
            </h4>
            {activeClassification ? (
              <span
                className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold ${
                  activeClassification.isVatClaimable
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                }`}
              >
                {activeClassification.invoiceTier === 'FULL_TAX_INVOICE_REQUIRED'
                  ? 'FULL TAX INVOICE (>R5,000)'
                  : activeClassification.invoiceTier === 'SIMPLIFIED_UNDER_R50'
                  ? 'SIMPLIFIED (≤R50)'
                  : 'ABRIDGED (R50–R5,000)'}
              </span>
            ) : (
              <span className="text-[10px] text-white/40 font-mono">Awaiting Scan</span>
            )}
          </div>

          {activeClassification ? (
            <div className="space-y-2 text-[11px] font-mono">
              {vatChecklistItems.map((item, idx) => (
                <div key={idx} className="flex items-center gap-2 text-white/80">
                  {item.ok ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : item.optional ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  )}
                  <span className={item.ok ? 'text-white/80' : 'text-rose-200'}>{item.label}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-white/45">
              Upload one or more receipt images/PDFs or choose a South African tax scenario to inspect VAT Act §20(4)/(5), §17(2) input blocks, and Income Tax deductibility.
            </p>
          )}

          {activeClassification && (
            <div className="pt-2 border-t border-white/10 grid grid-cols-2 gap-2 text-[11px]">
              <div className="bg-black/30 p-2 rounded-xl border border-white/5">
                <span className="text-white/40 block text-[9px] uppercase">VAT201 Return Box</span>
                <span className="font-bold text-emerald-300">
                  {activeClassification.vat201Box === 'BOX_14_CAPITAL'
                    ? 'Box 14 · Capital Goods'
                    : activeClassification.vat201Box === 'BOX_15_OPERATIONAL'
                    ? 'Box 15 · Operational'
                    : 'Not Claimable (R0.00)'}
                </span>
              </div>
              <div className="bg-black/30 p-2 rounded-xl border border-white/5">
                <span className="text-white/40 block text-[9px] uppercase">Est. Income Tax Shield</span>
                <span className="font-bold text-cyan-300">{formatZAR(activeClassification.estimatedTaxShieldZAR)}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* BATCH SCAN REVIEW QUEUE STRIP */}
      {queue.length > 0 && (
        <div className="bg-slate-900/90 border border-white/10 rounded-2xl p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-white">
              <Layers className="w-4 h-4 text-emerald-400" />
              <span>Pending OCR Review Queue ({queue.length})</span>
            </div>
            {canApprove && approvableQueueCount > 1 && (
              <button
                type="button"
                onClick={handleApproveAllVerified}
                className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-xl text-[11px] transition flex items-center gap-1.5 cursor-pointer"
                id="batch-approve-ocr-btn"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Approve All Verified ({approvableQueueCount})</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {classifiedQueue.map(({ item, classification }) => {
              const isSelected = activeItem?.queueId === item.queueId;
              return (
                <div
                  key={item.queueId}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs transition ${
                    isSelected
                      ? 'bg-emerald-500/20 border-emerald-400/60 text-white'
                      : 'bg-black/30 border-white/10 text-white/70 hover:text-white'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedQueueId(item.queueId)}
                    className="flex items-center gap-2 cursor-pointer text-left"
                  >
                    <span className="font-semibold truncate max-w-[160px]">{item.fileName}</span>
                    {item.status === 'error' ? (
                      <span className="text-[10px] font-mono text-rose-400">Error</span>
                    ) : classification ? (
                      <span
                        className={`text-[10px] font-mono font-bold ${
                          classification.isDuplicate
                            ? 'text-rose-400'
                            : classification.needsManualReview
                            ? 'text-amber-300'
                            : 'text-emerald-300'
                        }`}
                      >
                        {formatZAR(classification.totalAmount)}
                      </span>
                    ) : null}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeQueueItem(item.queueId)}
                    title="Remove from queue"
                    className="text-white/40 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* CLASSIFIED RECEIPT WORKBENCH */}
      {activeItem && extraction && activeClassification && (
        <div
          className={`p-5 rounded-3xl space-y-5 shadow-xl border ${
            activeClassification.needsManualReview || !activeClassification.isDeductible
              ? 'bg-gradient-to-br from-amber-950/20 to-slate-900 border-amber-500/35'
              : 'bg-gradient-to-br from-emerald-950/20 to-slate-900 border-emerald-500/30'
          }`}
        >
          {/* TOP SUMMARY HEADER */}
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 border-b border-white/10 pb-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] text-emerald-400 font-mono uppercase">
                  7-Stage Classified Tax Record
                </span>
                {activeDecision && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-200 border border-indigo-400/40 font-bold">
                    SARS Code: {activeDecision.effectiveSarsCode}
                  </span>
                )}
                {activeDecision?.isOverridden && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-400/40 font-bold">
                    Manual Override ({activeDecision.override?.reasonCode})
                  </span>
                )}
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 text-white/80">
                  {activeClassification.taxRate}
                </span>
                {activeClassification.matchedRuleName && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
                    Rule: {activeClassification.matchedRuleName}
                  </span>
                )}
                {activeClassification.needsManualReview && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40">
                    Manual Review Triggered
                  </span>
                )}
                {activeClassification.isDuplicate && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40">
                    Duplicate Blocked
                  </span>
                )}
              </div>
              <h4 className="text-sm font-bold text-white flex items-center gap-2 mt-1">
                <Receipt className="w-4 h-4 text-emerald-400" />
                <span>
                  {extraction.supplierName} (Inv #{extraction.invoiceNumber || 'N/A'})
                </span>
              </h4>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
              {activeDecision && (
                <span
                  className={`font-bold px-3 py-1.5 rounded-xl border ${
                    activeDecision.preAudit.overallRisk === 'CRITICAL_DISALLOWANCE' ||
                    activeDecision.preAudit.overallRisk === 'HIGH_EXPOSURE'
                      ? 'text-rose-300 bg-rose-500/15 border-rose-500/35'
                      : activeDecision.preAudit.overallRisk === 'MEDIUM_RISK'
                      ? 'text-amber-200 bg-amber-500/15 border-amber-500/35'
                      : 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30'
                  }`}
                  title={`Pre-Audit Risk Score ${activeDecision.preAudit.riskScore}/100`}
                >
                  Pre-Audit: {activeDecision.preAudit.riskScore}/100 ({formatZAR(activeDecision.preAudit.totalPotentialSarsExposureZAR)} exp.)
                </span>
              )}
              <span className="font-bold text-white bg-white/10 px-3 py-1.5 rounded-xl border border-white/15">
                Gross: {formatZAR(activeClassification.totalAmount)}
              </span>
              <span
                className={`font-bold px-3 py-1.5 rounded-xl border ${
                  activeClassification.isVatClaimable
                    ? 'text-emerald-300 bg-emerald-500/20 border-emerald-500/30'
                    : 'text-rose-300 bg-rose-500/15 border-rose-500/30'
                }`}
              >
                Claimable VAT: {formatZAR(activeClassification.claimableVatAmount)}
              </span>
            </div>
          </div>

          {/* EDITABLE STATUTORY & §20(4) FIELDS */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="text-[9px] uppercase text-white/45 block mb-1">Supplier VAT Reg</label>
              <input
                type="text"
                maxLength={10}
                value={extraction.vatNumber || ''}
                onChange={e => updateActiveExtractionField('vatNumber', e.target.value)}
                placeholder="4xxxxxxxxx"
                className={`w-full bg-slate-950 border rounded-xl px-2.5 py-1.5 font-mono text-white ${
                  activeClassification.isValidSupplierVatNumber ? 'border-emerald-500/40' : 'border-rose-500/50'
                }`}
              />
            </div>

            <div>
              <label className="text-[9px] uppercase text-white/45 block mb-1">Invoice Date</label>
              <input
                type="date"
                value={extraction.date || ''}
                onChange={e => updateActiveExtractionField('date', e.target.value)}
                className="w-full bg-slate-950 border border-white/15 rounded-xl px-2.5 py-1.5 font-mono text-white"
              />
            </div>

            <div>
              <label className="text-[9px] uppercase text-white/45 block mb-1">Excl. Net Base</label>
              <div className="bg-black/35 border border-white/10 rounded-xl px-2.5 py-1.5 font-mono text-white font-bold">
                {formatZAR(activeClassification.netAmount)}
              </div>
            </div>

            <div>
              <label className="text-[9px] uppercase text-white/45 block mb-1">SA Tax Category</label>
              <div
                className="bg-black/35 border border-white/10 rounded-xl px-2.5 py-1.5 font-mono text-cyan-300 font-bold truncate"
                title={activeClassification.category}
              >
                {activeClassification.category}
              </div>
            </div>
          </div>

          {/* LINE-ITEM MIXED VAT & SARS TAX CODE ALLOCATIONS */}
          {activeDecision && activeDecision.lineItemAllocations.length > 0 && (
            <div className="bg-slate-950/70 border border-white/10 rounded-2xl p-3.5 space-y-2 text-xs">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <span className="font-bold text-white">Line-Item Tax &amp; VAT Allocations</span>
                {activeClassification.taxRate === 'Mixed' && (
                  <span className="text-[10px] font-mono text-cyan-300">
                    15% Net: {formatZAR(activeClassification.standardRatedBaseZAR || 0)} · Zero-Rated: {formatZAR(activeClassification.zeroRatedBaseZAR || 0)}
                  </span>
                )}
              </div>
              <div className="space-y-1">
                {activeDecision.lineItemAllocations.map((li, idx) => (
                  <div
                    key={idx}
                    className="flex flex-wrap justify-between items-center gap-2 bg-white/5 px-2.5 py-1.5 rounded-lg font-mono text-[11px]"
                  >
                    <span className="text-white/85 truncate max-w-[360px]">{li.description}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-200 text-[9px] font-bold">
                        {li.sarsTaxCode}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                          li.vatIndicator === '0%'
                            ? 'bg-amber-500/20 text-amber-300'
                            : li.vatIndicator === 'Exempt'
                            ? 'bg-slate-500/30 text-slate-200'
                            : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        {li.vatIndicator} · VAT {formatZAR(li.vatAmountZAR)}
                      </span>
                      <span className="text-white font-bold">{formatZAR(li.grossAmountZAR)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SARS TAX CODE CATALOG OVERRIDE & PROMOTE-TO-RULE WORKBENCH */}
          {activeDecision && (
            <div className="bg-slate-950/80 border border-indigo-500/30 rounded-2xl p-4 space-y-3" id="sars-code-override-workbench">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                <div>
                  <h5 className="text-xs font-bold text-white flex items-center gap-1.5">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-400" />
                    <span>SARS Tax Code Catalog Override &amp; Rule Promotion</span>
                  </h5>
                  <p className="text-[11px] text-white/50">
                    Reassign SARS deduction code with mandatory statutory justification, live pre-audit check, and firm rule promotion
                  </p>
                </div>
                {activeDecision.isOverridden && (
                  <button
                    type="button"
                    onClick={handleResetManualOverride}
                    className="px-2.5 py-1 bg-white/10 hover:bg-white/20 text-white/80 rounded-lg text-[11px] font-bold transition cursor-pointer"
                  >
                    Reset to Engine
                  </button>
                )}
              </div>

              {activeDecision.overrideBlockedReason && (
                <div className="p-2.5 rounded-xl bg-amber-950/40 border border-amber-500/40 text-[11px] text-amber-200 flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                  <span>{activeDecision.overrideBlockedReason}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="text-[10px] uppercase text-white/50 block mb-1">SARS Source / Deduction Code</label>
                  <select
                    value={draftTaxCode}
                    onChange={e => {
                      const code = e.target.value;
                      setDraftTaxCode(code);
                      const def = getSarsTaxCodeByCode(code);
                      if (def) setDraftDeductiblePct(def.defaultDeductiblePercentage);
                    }}
                    disabled={!canEditRules && !canApprove}
                    className="w-full bg-slate-900 border border-white/15 rounded-xl px-2.5 py-2 font-mono text-white text-[11px] focus:outline-none focus:border-indigo-400 disabled:opacity-50"
                    id="override-sars-tax-code-select"
                  >
                    {SARS_TAX_CODE_CATALOG.map(entry => (
                      <option key={entry.code} value={entry.code}>
                        {entry.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[10px] uppercase text-white/50 block mb-1">Override Reason Code</label>
                  <select
                    value={draftReasonCode}
                    onChange={e => setDraftReasonCode(e.target.value as OverrideReasonCode)}
                    disabled={!canEditRules && !canApprove}
                    className="w-full bg-slate-900 border border-white/15 rounded-xl px-2.5 py-2 text-white text-[11px] focus:outline-none focus:border-indigo-400 disabled:opacity-50"
                    id="override-reason-code-select"
                  >
                    {(Object.keys(OVERRIDE_REASON_LABELS) as OverrideReasonCode[]).map(key => (
                      <option key={key} value={key}>
                        {OVERRIDE_REASON_LABELS[key]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[10px] uppercase text-white/50 flex justify-between mb-1">
                    <span>Deductible Split %</span>
                    <span className="font-mono text-cyan-300">{draftTaxCode === 'NON-DED' ? 0 : draftDeductiblePct}%</span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={draftTaxCode === '4035' ? 150 : draftTaxCode === 'CAP-12BA' ? 125 : 100}
                    step={5}
                    value={draftTaxCode === 'NON-DED' ? 0 : draftDeductiblePct}
                    disabled={draftTaxCode === 'NON-DED' || (!canEditRules && !canApprove)}
                    onChange={e => setDraftDeductiblePct(Number(e.target.value))}
                    className="w-full accent-indigo-400 mt-1.5"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
                <input
                  type="text"
                  value={draftOverrideNotes}
                  onChange={e => setDraftOverrideNotes(e.target.value)}
                  disabled={!canEditRules && !canApprove}
                  placeholder="Required auditor justification for manual override (e.g., Floor-area verified at 60%, Logbook #789 trip confirmed)..."
                  className="flex-1 bg-slate-900 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-400 disabled:opacity-50"
                  id="override-justification-notes-input"
                />

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleApplyManualOverride}
                    disabled={!canEditRules && !canApprove}
                    className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl text-xs transition cursor-pointer disabled:opacity-40"
                    id="apply-sars-override-btn"
                  >
                    Apply Override
                  </button>

                  {onSaveCategorizationRule && (
                    <button
                      type="button"
                      onClick={handlePromoteOverrideToRule}
                      disabled={!canEditRules}
                      className="px-3.5 py-2 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-500/40 font-bold rounded-xl text-xs transition flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                      id="promote-override-rule-btn"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      <span>Promote to Firm Rule</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* FULL TAX INVOICE §20(4) BUYER DETAILS WHEN > R5,000 */}
          {activeClassification.invoiceTier === 'FULL_TAX_INVOICE_REQUIRED' && (
            <div className="bg-slate-950/70 border border-white/10 rounded-2xl p-3.5 space-y-2.5">
              <div className="flex justify-between items-center text-xs">
                <span className="font-bold text-white flex items-center gap-1.5">
                  <ShieldCheck className={`w-4 h-4 ${activeClassification.hasFullTaxInvoiceFields ? 'text-emerald-400' : 'text-amber-400'}`} />
                  <span>Section 20(4) Buyer Substantiation Required (&gt; R5,000 Threshold)</span>
                </span>
                <span className={`text-[10px] font-mono font-bold ${activeClassification.hasFullTaxInvoiceFields ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {activeClassification.hasFullTaxInvoiceFields ? 'COMPLETE' : 'INCOMPLETE — INPUT VAT BLOCKED'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                <input
                  type="text"
                  value={extraction.buyerCompanyName || ''}
                  onChange={e => updateActiveExtractionField('buyerCompanyName', e.target.value)}
                  placeholder="Buyer Legal Name"
                  className="bg-slate-900 border border-white/15 rounded-xl px-2.5 py-1.5 text-white"
                />
                <input
                  type="text"
                  value={extraction.buyerAddress || ''}
                  onChange={e => updateActiveExtractionField('buyerAddress', e.target.value)}
                  placeholder="Buyer Physical Address"
                  className="bg-slate-900 border border-white/15 rounded-xl px-2.5 py-1.5 text-white"
                />
                <input
                  type="text"
                  maxLength={10}
                  value={extraction.buyerVatNumber || ''}
                  onChange={e => updateActiveExtractionField('buyerVatNumber', e.target.value)}
                  placeholder="Buyer VAT No (4xxxxxxxxx)"
                  className="bg-slate-900 border border-white/15 rounded-xl px-2.5 py-1.5 font-mono text-white"
                />
              </div>
            </div>
          )}

          {/* MIXED-USE / LOGBOOK APPORTIONMENT SLIDER */}
          {(activeClassification.requiresMixedUseSplit || activeItem.businessUsePctOverride !== undefined) && (
            <div className="bg-slate-950/70 border border-amber-500/30 rounded-2xl p-3.5 space-y-2 text-xs">
              <div className="flex justify-between items-center">
                <span className="font-bold text-amber-200 flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400" />
                  <span>Section 23(g) Business-Use Percentage Split</span>
                </span>
                <span className="font-mono font-bold text-amber-300">
                  {activeClassification.deductiblePercentage}% Business / {Math.max(0, 100 - activeClassification.deductiblePercentage)}% Private
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={activeItem.businessUsePctOverride ?? activeClassification.deductiblePercentage}
                onChange={e => setActiveBusinessSplit(Number(e.target.value))}
                className="w-full accent-amber-400"
              />
              <p className="text-[10px] text-white/55">
                Deductible Income Tax Base: <strong className="text-white">{formatZAR(activeClassification.deductibleBaseZAR)}</strong> · Est. Tax Shield: <strong className="text-cyan-300">{formatZAR(activeClassification.estimatedTaxShieldZAR)}</strong>
              </p>
            </div>
          )}

          {/* STATUTORY TAX LAW EVALUATION & VAULT EVIDENCE ATTESTATION */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-black/35 border border-white/10 rounded-2xl p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-white flex items-center gap-1.5">
                  <Scale className="w-4 h-4 text-cyan-400" />
                  <span>Income Tax Act &amp; VAT Act Rules Applied</span>
                </span>
                <span className="text-[10px] font-mono text-cyan-300">
                  {activeClassification.deductiblePercentage}% Deductible
                </span>
              </div>
              <p className="text-[11px] font-bold text-emerald-300">{activeClassification.sarsSection}</p>
              <p className="text-[11px] text-white/70 leading-relaxed">{activeClassification.explanation}</p>

              <div className="space-y-1.5 pt-1">
                {activeClassification.flags.map(flag => (
                  <div
                    key={flag.code}
                    className={`p-2 rounded-xl border text-[11px] flex items-start gap-2 ${
                      flag.severity === 'blocked'
                        ? 'bg-rose-950/40 border-rose-500/35 text-rose-200'
                        : flag.severity === 'warning'
                        ? 'bg-amber-950/35 border-amber-500/35 text-amber-200'
                        : flag.severity === 'pass'
                        ? 'bg-emerald-950/30 border-emerald-500/30 text-emerald-200'
                        : 'bg-white/5 border-white/10 text-white/75'
                    }`}
                  >
                    <Calculator className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-80" />
                    <div>
                      <div className="font-bold">
                        {flag.title} <span className="opacity-70 font-mono text-[10px]">({flag.statutoryRef})</span>
                      </div>
                      <div className="text-[10.5px] opacity-85">{flag.detail}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-black/35 border border-white/10 rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold text-white">
                <span className="flex items-center gap-1.5">
                  <FolderArchive className="w-4 h-4 text-indigo-400" />
                  <span>Audit-Ready Vault Substantiation Checklist</span>
                </span>
                <span className="text-[10px] font-mono text-indigo-300">
                  {activeItem.attestedEvidence.length}/{activeClassification.requiredVaultEvidence.length} Verified
                </span>
              </div>
              <ul className="space-y-1.5 text-[11px] text-white/80">
                {activeClassification.requiredVaultEvidence.map((ev, i) => {
                  const checked = activeItem.attestedEvidence.includes(ev);
                  return (
                    <li key={i}>
                      <label className="flex items-start gap-2 bg-white/5 hover:bg-white/10 p-2 rounded-xl border border-white/5 cursor-pointer transition">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleEvidenceAttested(ev)}
                          className="mt-0.5 accent-emerald-400 rounded"
                        />
                        <span className={checked ? 'text-emerald-200' : 'text-white/75'}>{ev}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              <div className="text-[10px] font-mono text-white/45 pt-1">
                Confidence: {Math.round((extraction.confidence ?? 0.9) * 100)}% · Math Variance: {formatZAR(activeClassification.mathVarianceZAR)}
              </div>
            </div>
          </div>

          {/* ACTION BUTTONS */}
          <div className="flex flex-wrap justify-end gap-3 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={() => removeQueueItem(activeItem.queueId)}
              className="px-4 py-2.5 bg-white/5 hover:bg-white/10 text-white/70 font-bold rounded-xl text-xs transition-all cursor-pointer flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Discard Scan</span>
            </button>

            {canApprove ? (
              <button
                type="button"
                disabled={activeClassification.isDuplicate}
                onClick={handlePostActiveToLedger}
                className="px-6 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-xl text-xs transition-all flex items-center gap-2 cursor-pointer shadow-lg disabled:opacity-40"
                id="approve-post-ocr-invoice-btn"
              >
                <Check className="w-4 h-4" />
                <span>Approve &amp; Post to VAT201 &amp; Ledger</span>
              </button>
            ) : (
              <span className="px-4 py-2.5 bg-amber-500/15 border border-amber-500/30 text-amber-200 rounded-xl text-xs font-medium inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                <span>Approval requires Owner or Accountant role</span>
              </span>
            )}
          </div>
        </div>
      )}

      {/* ENTITY CLASSIFIED TAX INVOICES LEDGER & CSV SCHEDULE */}
      <div className="bg-slate-900/90 border border-white/10 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
          <div>
            <h4 className="text-xs font-bold text-white uppercase tracking-wider">
              Entity Classified Tax Invoices &amp; VAT201 Supporting Schedule ({existingInvoices.length})
            </h4>
            <p className="text-[11px] text-white/50">
              Synchronized receipts &amp; tax invoices mapped to Box 14 / Box 15 and Income Tax deduction schedules
            </p>
          </div>
          {canDownloadCSV && (
            <button
              type="button"
              onClick={handleDownloadInvoiceScheduleCSV}
              className="px-3.5 py-1.5 bg-white/10 hover:bg-white/20 text-white font-bold rounded-xl text-xs border border-white/15 flex items-center gap-1.5 cursor-pointer transition"
              id="export-classified-invoices-csv-btn"
            >
              <Download className="w-3.5 h-3.5 text-cyan-400" />
              <span>Export Schedule CSV</span>
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="text-[10px] font-mono uppercase text-white/45 border-b border-white/10">
                <th className="py-2 pr-3">Date</th>
                <th className="py-2 pr-3">Supplier / Inv #</th>
                <th className="py-2 pr-3">VAT201 Box</th>
                <th className="py-2 pr-3">ITA Section</th>
                <th className="py-2 pr-3 text-right">Claimable VAT</th>
                <th className="py-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {existingInvoices.slice(0, 8).map(inv => {
                const box = deriveVat201BoxForInvoice(inv);
                return (
                  <tr key={inv.id} className="hover:bg-white/5">
                    <td className="py-2 pr-3 font-mono text-white/60 whitespace-nowrap">{inv.date}</td>
                    <td className="py-2 pr-3">
                      <div className="font-semibold text-white">{inv.supplierName}</div>
                      <div className="text-[10px] font-mono text-white/45">
                        #{inv.invoiceNumber} · VAT {maskVatNumber(inv.vatNumber, false)} · Code {inv.sarsTaxCode || '4005'}
                      </div>
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap">
                      <span
                        className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold ${
                          box === 'BOX_14_CAPITAL'
                            ? 'bg-indigo-500/20 text-indigo-300'
                            : box === 'BOX_15_OPERATIONAL'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {box === 'BOX_14_CAPITAL'
                          ? 'Box 14'
                          : box === 'BOX_15_OPERATIONAL'
                          ? 'Box 15'
                          : 'No VAT'}
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-[11px] text-cyan-200 max-w-[220px] truncate" title={inv.sarsSection}>
                      {inv.sarsSection}
                    </td>
                    <td className="py-2 pr-3 text-right font-mono text-emerald-300 font-bold">
                      {formatZAR(inv.isVatClaimable ? inv.vatAmount : 0)}
                    </td>
                    <td className="py-2 text-right font-mono text-white font-bold">
                      {formatZAR(inv.totalAmount)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* CATEGORIZATION OVERRIDE AUDIT DIFF TRAIL */}
      {categorizationDiffs.length > 0 && (
        <div className="bg-slate-900/90 border border-indigo-500/25 rounded-2xl p-4 space-y-2.5" id="categorization-audit-diff-panel">
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
              <History className="w-3.5 h-3.5 text-indigo-400" />
              <span>Categorization &amp; Manual Override Audit Trail ({categorizationDiffs.length})</span>
            </h4>
            <span className="text-[10px] font-mono text-white/45">Immutable Before / After Log</span>
          </div>
          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {categorizationDiffs.map(diff => (
              <div key={diff.id} className="bg-black/35 border border-white/10 rounded-xl p-2.5 text-[11px] space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-white">
                    {diff.supplierName} (#{diff.invoiceNumber})
                  </span>
                  <span className="font-mono text-[10px] text-white/50">
                    {diff.actorRole} · {diff.timestamp.slice(0, 19).replace('T', ' ')}
                  </span>
                </div>
                <div className="font-mono text-cyan-200">
                  [{diff.previousCode} · {diff.previousDeductiblePct}% · VAT {formatZAR(diff.previousVatClaimableZAR)}] →{' '}
                  <strong className="text-emerald-300">
                    [{diff.newCode} · {diff.newDeductiblePct}% · VAT {formatZAR(diff.newVatClaimableZAR)}]
                  </strong>
                </div>
                <div className="text-white/65">
                  Reason: <span className="font-mono text-indigo-300">{diff.reasonCode}</span> — {diff.notes}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
