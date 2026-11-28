/**
 * @file sarsTaxCodeCatalog.ts
 * @description Canonical South African SARS Source Code & Deduction Catalog,
 * statutory override guardrails, per-line VAT/income tax allocation helper,
 * live pre-audit evaluation bridge, and immutable categorization audit diff builder.
 */

import {
  CategorizationRule,
  RoleType,
  TaxTransaction,
  TransactionPreAuditResult,
  UserTaxProfile
} from '../types';
import { auditTransaction } from './sarsPreAuditEngine';
import { DEFAULT_TAX_RULES, TaxRulesConfig } from './taxCalculations';
import type {
  ReceiptOcrExtractionInput,
  ReceiptTaxClassificationResult,
  Vat201TargetBox
} from './receiptTaxClassifier';

export interface SarsTaxCodeDefinition {
  code: string;
  label: string;
  category: string;
  statutorySection: string;
  defaultDeductiblePercentage: number;
  vat201DefaultBox: Vat201TargetBox;
  isCapitalAllowance: boolean;
  allowsVatInputClaim: boolean;
  requiredVaultEvidence: string[];
  statutoryNotes: string;
}

export const SARS_TAX_CODE_CATALOG: readonly SarsTaxCodeDefinition[] = [
  {
    code: '4005',
    label: '4005 · Operating Expenses & Trade Supplies (§11(a))',
    category: 'Office Expenses & IT Supplies',
    statutorySection: 'Section 11(a) General Deduction Formula',
    defaultDeductiblePercentage: 100,
    vat201DefaultBox: 'BOX_15_OPERATIONAL',
    isCapitalAllowance: false,
    allowsVatInputClaim: true,
    requiredVaultEvidence: ['Valid SARS Tax Invoice (§20(4)/§20(5))'],
    statutoryNotes: 'Day-to-day revenue expenditure actually incurred in the production of trade income.'
  },
  {
    code: '4030',
    label: '4030 · Consulting, Cloud SaaS & Professional Fees (§11(a))',
    category: 'Cloud Hosting & SaaS',
    statutorySection: 'Section 11(a) Digital & Professional Services',
    defaultDeductiblePercentage: 100,
    vat201DefaultBox: 'BOX_15_OPERATIONAL',
    isCapitalAllowance: false,
    allowsVatInputClaim: true,
    requiredVaultEvidence: ['Tax Invoice & Service Contract / SLA'],
    statutoryNotes: 'Software subscriptions, legal, accounting, and technical advisory services.'
  },
  {
    code: '4031',
    label: '4031 · Staff Training & Skills Development (§11(a) / §12H)',
    category: 'Staff Training & Skills Development',
    statutorySection: 'Section 11(a) / Section 12H Learnership Allowance',
    defaultDeductiblePercentage: 100,
    vat201DefaultBox: 'BOX_15_OPERATIONAL',
    isCapitalAllowance: false,
    allowsVatInputClaim: true,
    requiredVaultEvidence: ['Training Provider Tax Invoice & Attendance / SETA Record'],
    statutoryNotes: 'Approved vocational upskilling, workshops, and registered learnership expenditure.'
  },
  {
    code: '4028',
    label: '4028 · Home Office & Dual-Use Telecoms (§23(b)/(g))',
    category: 'Mixed-Use / Telecoms & Utilities',
    statutorySection: 'Section 11(a) read with Section 23(b) & Section 23(g)',
    defaultDeductiblePercentage: 50,
    vat201DefaultBox: 'BOX_15_OPERATIONAL',
    isCapitalAllowance: false,
    allowsVatInputClaim: true,
    requiredVaultEvidence: ['Floor-Area / Usage Apportionment Schedule & Utility/Telco Invoice'],
    statutoryNotes: 'Apportioned strictly to verified business usage; private portion disallowed under §23(g).'
  },
  {
    code: '4015',
    label: '4015 · Business Travel & Fuel Allowance (§11(a) / §8(1)(b))',
    category: 'Travel & Transport',
    statutorySection: 'Section 11(a) / Section 8(1)(b) Business Travel Fuel & Mileage',
    defaultDeductiblePercentage: 75,
    vat201DefaultBox: 'NOT_CLAIMABLE',
    isCapitalAllowance: false,
    allowsVatInputClaim: false,
    requiredVaultEvidence: [
      'SARS-Compliant GPS Travel Logbook (Logbook #789)',
      'Signed Vehicle Purchase Agreement or Lease'
    ],
    statutoryNotes:
      'Requires contemporaneous logbook under TAA §102. Fuel is zero-rated (0% VAT) and passenger motor cars are blocked under VAT Act §17(2)(c).'
  },
  {
    code: '4016',
    label: '4016 · Client Entertainment & Hospitality (§11(a) / §17(2)(a))',
    category: 'Client Entertainment & Meals',
    statutorySection: 'Section 11(a) / Section 23(g) Substantiated Business Nexus',
    defaultDeductiblePercentage: 50,
    vat201DefaultBox: 'NOT_CLAIMABLE',
    isCapitalAllowance: false,
    allowsVatInputClaim: false,
    requiredVaultEvidence: ['Client Attendee Register & Business Meeting Agenda'],
    statutoryNotes: 'Input VAT is strictly prohibited under VAT Act §17(2)(a); direct business nexus required for ITA deduction.'
  },
  {
    code: 'CAP-11E-SM',
    label: 'CAP-11E-SM · Small Capital Asset Write-Off (< Threshold, IN 47)',
    category: 'Equipment',
    statutorySection: 'Section 11(e) Small Asset Write-Off (IN 47)',
    defaultDeductiblePercentage: 100,
    vat201DefaultBox: 'BOX_14_CAPITAL',
    isCapitalAllowance: true,
    allowsVatInputClaim: true,
    requiredVaultEvidence: ['Full Tax Invoice (§20(4) if > threshold) & Fixed Asset Register Entry'],
    statutoryNotes: 'Immediate 100% write-off for qualifying small assets below the SARS IN 47 threshold.'
  },
  {
    code: 'CAP-11E',
    label: 'CAP-11E · Capital Wear-and-Tear / SBC Asset (§11(e) / §12E)',
    category: 'Equipment',
    statutorySection: 'Section 11(e) / Section 12E Capital Wear-and-Tear Allowance',
    defaultDeductiblePercentage: 33.33,
    vat201DefaultBox: 'BOX_14_CAPITAL',
    isCapitalAllowance: true,
    allowsVatInputClaim: true,
    requiredVaultEvidence: ['Full Tax Invoice (§20(4)), Serial Number & Fixed Asset Register'],
    statutoryNotes: 'Depreciated over SARS IN 47 useful life (or 50/30/20% accelerated for Section 12E SBCs).'
  },
  {
    code: 'CAP-12BA',
    label: 'CAP-12BA · Solar & Renewable Energy Allowance (§12BA 125%)',
    category: 'Capital',
    statutorySection: 'Section 12BA 125% Renewable Energy Allowance (or §12B 100%)',
    defaultDeductiblePercentage: 125,
    vat201DefaultBox: 'BOX_14_CAPITAL',
    isCapitalAllowance: true,
    allowsVatInputClaim: true,
    requiredVaultEvidence: ['SANS Electrical Certificate of Compliance (CoC)', 'Full Tax Invoice (§20(4))'],
    statutoryNotes: 'Requires DoL Registered Electrician CoC and commissioning in trade.'
  },
  {
    code: '4035',
    label: '4035 · Research & Development Expenditure (§11D 150%)',
    category: 'Research & Development (150% Allowance)',
    statutorySection: 'Section 11D Scientific & Technological R&D (150%)',
    defaultDeductiblePercentage: 150,
    vat201DefaultBox: 'BOX_15_OPERATIONAL',
    isCapitalAllowance: false,
    allowsVatInputClaim: true,
    requiredVaultEvidence: ['DST / DSI Pre-Approval Reference Letter (§11D(9))'],
    statutoryNotes: '150% deduction on approved SA scientific or technological R&D operating expenditure.'
  },
  {
    code: '4011',
    label: '4011 · Approved PBO Donation (§18A / IT3(d))',
    category: 'Section 18A PBO Donation',
    statutorySection: 'Section 18A Public Benefit Donation (10% Taxable Income Cap)',
    defaultDeductiblePercentage: 100,
    vat201DefaultBox: 'NOT_CLAIMABLE',
    isCapitalAllowance: false,
    allowsVatInputClaim: false,
    requiredVaultEvidence: ['Valid Section 18A Certificate with PBO 930-series Ref & IT3(d) ID'],
    statutoryNotes: 'Deductible up to 10% of taxable income; VAT exempt disbursement.'
  },
  {
    code: 'NON-DED',
    label: 'NON-DED · Non-Deductible Penalties, Taxes & Private (§23(a)/(b)/(d))',
    category: 'Non-Deductible Taxes & Penalties',
    statutorySection: 'Section 23(a)/(b)/(d) Prohibited Statutory Deduction',
    defaultDeductiblePercentage: 0,
    vat201DefaultBox: 'NOT_CLAIMABLE',
    isCapitalAllowance: false,
    allowsVatInputClaim: false,
    requiredVaultEvidence: ['Archive Receipt Only (Excluded from Tax Claim)'],
    statutoryNotes: 'Prohibited from income tax deduction and input VAT claims.'
  }
] as const;

export type OverrideReasonCode =
  | 'BUSINESS_NEXUS_VERIFIED'
  | 'MIXED_USE_FLOOR_AREA'
  | 'CAPITAL_VS_REPAIR_RECLASS'
  | 'LINE_ITEM_SPLIT_CORRECTION'
  | 'CLIENT_SPECIFIC_RULING';

export const OVERRIDE_REASON_LABELS: Record<OverrideReasonCode, string> = {
  BUSINESS_NEXUS_VERIFIED: 'Verified Direct Trade Nexus (§11(a))',
  MIXED_USE_FLOOR_AREA: 'Verified Floor-Area / Usage Split (§23(b)/(g))',
  CAPITAL_VS_REPAIR_RECLASS: 'Capital Asset vs. Repair Reclassification (§11(d)/§11(e))',
  LINE_ITEM_SPLIT_CORRECTION: 'Mixed-Basket Line-Item VAT Correction (§8(15))',
  CLIENT_SPECIFIC_RULING: 'SARS Binding Ruling / Practitioner Determination'
};

export interface ManualCategorizationOverride {
  sarsTaxCode: string;
  category?: string;
  sarsSection?: string;
  deductiblePercentage?: number;
  reasonCode: OverrideReasonCode;
  notes: string;
  overriddenByRole: RoleType;
  overriddenByName?: string;
  overriddenAt: string;
}

export interface LineItemTaxAllocation {
  description: string;
  grossAmountZAR: number;
  netAmountZAR: number;
  vatAmountZAR: number;
  vatIndicator: '15%' | '0%' | 'Exempt';
  sarsTaxCode: string;
  sarsSection: string;
  vatClaimable: boolean;
}

export interface CategorizationAuditDiff {
  id: string;
  timestamp: string;
  invoiceNumber: string;
  supplierName: string;
  actorRole: RoleType;
  actorName: string;
  previousCode: string;
  previousSection: string;
  previousDeductiblePct: number;
  previousVatClaimableZAR: number;
  newCode: string;
  newSection: string;
  newDeductiblePct: number;
  newVatClaimableZAR: number;
  reasonCode: OverrideReasonCode;
  notes: string;
  regimeChecksum?: string;
}

export interface ExpenseCategorizationDecision {
  classification: ReceiptTaxClassificationResult;
  effectiveSarsCode: string;
  effectiveSarsCodeLabel: string;
  isOverridden: boolean;
  override?: ManualCategorizationOverride;
  overrideBlockedReason?: string;
  preAudit: TransactionPreAuditResult;
  lineItemAllocations: LineItemTaxAllocation[];
}

function round2(val: number): number {
  return Math.round((Number(val) || 0) * 100) / 100;
}

export function getSarsTaxCodeByCode(code?: string): SarsTaxCodeDefinition | undefined {
  if (!code) return undefined;
  const normalized = code.trim().toUpperCase();
  return SARS_TAX_CODE_CATALOG.find(item => item.code.toUpperCase() === normalized);
}

export function resolveDefaultSarsTaxCode(
  classification: Pick<
    ReceiptTaxClassificationResult,
    'sarsSection' | 'category' | 'isDeductible' | 'isCapitalAllowance' | 'requiresMixedUseSplit' | 'vat201Box'
  >
): SarsTaxCodeDefinition {
  const hay = `${classification.sarsSection} ${classification.category}`.toLowerCase();

  if (
    !classification.isDeductible ||
    hay.includes('23(d)') ||
    hay.includes('23(a)') ||
    hay.includes('23(m)') ||
    hay.includes('penalty') ||
    hay.includes('private / domestic')
  ) {
    return getSarsTaxCodeByCode('NON-DED')!;
  }
  if (hay.includes('12ba')) {
    return getSarsTaxCodeByCode('CAP-12BA')!;
  }
  if (hay.includes('11d')) {
    return getSarsTaxCodeByCode('4035')!;
  }
  if (hay.includes('18a') || hay.includes('pbo')) {
    return getSarsTaxCodeByCode('4011')!;
  }
  if (hay.includes('small asset') || hay.includes('in 47')) {
    return getSarsTaxCodeByCode('CAP-11E-SM')!;
  }
  if (classification.isCapitalAllowance || hay.includes('11(e)') || hay.includes('12e') || classification.vat201Box === 'BOX_14_CAPITAL') {
    return getSarsTaxCodeByCode('CAP-11E')!;
  }
  if (hay.includes('4015') || hay.includes('8(1)(b)') || hay.includes('travel') || hay.includes('fuel')) {
    return getSarsTaxCodeByCode('4015')!;
  }
  if (hay.includes('entertain') || hay.includes('17(2)(a)') || hay.includes('hospitality') || hay.includes('meal')) {
    return getSarsTaxCodeByCode('4016')!;
  }
  if (classification.requiresMixedUseSplit || hay.includes('23(g)') || hay.includes('23(b)') || hay.includes('telecom') || hay.includes('home office')) {
    return getSarsTaxCodeByCode('4028')!;
  }
  if (hay.includes('training') || hay.includes('12h') || hay.includes('skills')) {
    return getSarsTaxCodeByCode('4031')!;
  }
  if (hay.includes('saas') || hay.includes('cloud') || hay.includes('hosting') || hay.includes('consult') || hay.includes('software')) {
    return getSarsTaxCodeByCode('4030')!;
  }
  return getSarsTaxCodeByCode('4005')!;
}

export function buildLineItemAllocations(
  extraction: Pick<ReceiptOcrExtractionInput, 'lineItems' | 'supplierName' | 'description' | 'isFuelReceipt'>,
  classification: Pick<
    ReceiptTaxClassificationResult,
    'totalAmount' | 'netAmount' | 'claimableVatAmount' | 'isVatClaimable' | 'sarsSection'
  >,
  effectiveCode: SarsTaxCodeDefinition,
  taxRules?: TaxRulesConfig
): LineItemTaxAllocation[] {
  const stdRate = taxRules?.vatRate ?? DEFAULT_TAX_RULES.vatRate;
  const multiplier = 1 + stdRate;

  if (!extraction.lineItems || extraction.lineItems.length === 0) {
    const vatIndicator: '15%' | '0%' | 'Exempt' =
      classification.claimableVatAmount > 0
        ? '15%'
        : extraction.isFuelReceipt
        ? '0%'
        : effectiveCode.code === '4011'
        ? 'Exempt'
        : '15%';
    return [
      {
        description: extraction.description || extraction.supplierName || 'Primary Receipt Supply',
        grossAmountZAR: round2(classification.totalAmount),
        netAmountZAR: round2(classification.netAmount),
        vatAmountZAR: round2(classification.claimableVatAmount),
        vatIndicator,
        sarsTaxCode: effectiveCode.code,
        sarsSection: classification.sarsSection,
        vatClaimable: classification.isVatClaimable && classification.claimableVatAmount > 0
      }
    ];
  }

  return extraction.lineItems.map(li => {
    const ind: '15%' | '0%' | 'Exempt' = li.vatIndicator || (extraction.isFuelReceipt ? '0%' : '15%');
    const gross = round2(li.amount);
    const isStd = ind === '15%';
    const net = isStd ? round2(gross / multiplier) : gross;
    const vat = isStd ? round2(gross - net) : 0;
    const isVatLineClaimable = isStd && classification.isVatClaimable && effectiveCode.allowsVatInputClaim;
    const lineCode = ind === '0%' && /milk|maize|bread|food|fruit|veg/i.test(li.description)
      ? '4005'
      : effectiveCode.code;

    return {
      description: li.description,
      grossAmountZAR: gross,
      netAmountZAR: net,
      vatAmountZAR: isVatLineClaimable ? vat : 0,
      vatIndicator: ind,
      sarsTaxCode: lineCode,
      sarsSection:
        ind === '0%'
          ? 'VAT Act §11(1)(j) Zero-Rated Line Item / ITA §11(a)'
          : ind === 'Exempt'
          ? 'VAT Act §12 Exempt Supply Line Item'
          : classification.sarsSection,
      vatClaimable: isVatLineClaimable
    };
  });
}

const DEFAULT_FALLBACK_PROFILE: UserTaxProfile = {
  name: 'Active Entity',
  entityType: 'Small Business SME (Pty Ltd)',
  vatRegistered: true,
  taxBracketRate: 0.27,
  provisionalCycle: 'Cycle 1 (Aug 31)',
  medicalAidMembers: 0,
  hasRetirementAnnuity: false
};

export function evaluateCategorizationWithPreAudit(
  classification: ReceiptTaxClassificationResult,
  override: ManualCategorizationOverride | undefined,
  ctx: {
    extraction: ReceiptOcrExtractionInput;
    profile?: UserTaxProfile;
    taxRules?: TaxRulesConfig;
    vaultDocs?: string[];
  }
): ExpenseCategorizationDecision {
  const defaultDef = resolveDefaultSarsTaxCode(classification);
  const rules = ctx.taxRules || DEFAULT_TAX_RULES;
  const profile = ctx.profile || DEFAULT_FALLBACK_PROFILE;
  const effectiveTaxRate = profile.taxBracketRate ?? rules.corporateTaxRate ?? 0.27;
  const vaultDocs = ctx.vaultDocs || ['LOGBOOK_789', 'VEHICLE_PURCHASE_AGREEMENT'];

  let effectiveClassification: ReceiptTaxClassificationResult = {
    ...classification,
    sarsTaxCode: classification.sarsTaxCode || defaultDef.code,
    sarsTaxCodeLabel: classification.sarsTaxCodeLabel || defaultDef.label
  };
  let effectiveDef = defaultDef;
  let isOverridden = false;
  let overrideBlockedReason: string | undefined;

  if (override) {
    const requestedDef = getSarsTaxCodeByCode(override.sarsTaxCode) || defaultDef;
    const isHardProhibitedReceipt =
      Boolean(ctx.extraction.isPenaltyOrTax) ||
      Boolean(ctx.extraction.isPrivateOrDomestic) ||
      classification.sarsSection.toLowerCase().includes('23(d)') ||
      classification.sarsSection.toLowerCase().includes('23(a)');

    if (isHardProhibitedReceipt && requestedDef.code !== 'NON-DED') {
      overrideBlockedReason =
        'Statutory Guardrail (ITA §23(a)/(b)/(d)): Taxes, SARS penalties, and private domestic expenses cannot be overridden into a deductible expense code.';
    } else {
      isOverridden = true;
      effectiveDef = requestedDef;

      // Enforce VAT statutory prohibitions even when an auditor reclassifies the Income Tax code
      const vatProhibitedBySupply =
        Boolean(ctx.extraction.isFuelReceipt) ||
        Boolean(ctx.extraction.isEntertainment) ||
        Boolean(ctx.extraction.isMotorCar) ||
        !classification.isValidSupplierVatNumber ||
        !classification.hasFullTaxInvoiceFields ||
        !classification.isWithinFiveYearWindow ||
        classification.isDuplicate ||
        !profile.vatRegistered ||
        classification.vatAmount <= 0 ||
        classification.taxRate === 'Zero-Rated' ||
        classification.taxRate === 'Exempt';

      const nextIsVatClaimable =
        requestedDef.allowsVatInputClaim && !vatProhibitedBySupply;

      if (requestedDef.allowsVatInputClaim && vatProhibitedBySupply && override.sarsTaxCode !== defaultDef.code) {
        overrideBlockedReason =
          'Income Tax code updated, but Input VAT remains blocked under VAT Act §17(2) / §20(4) / §11(1)(h).';
      }

      const nextVatBox: Vat201TargetBox = nextIsVatClaimable
        ? requestedDef.vat201DefaultBox === 'NOT_CLAIMABLE'
          ? 'BOX_15_OPERATIONAL'
          : requestedDef.vat201DefaultBox
        : 'NOT_CLAIMABLE';

      const nextClaimableVat = nextIsVatClaimable
        ? classification.claimableVatAmount > 0
          ? classification.claimableVatAmount
          : classification.vatAmount
        : 0;

      const nextPct =
        requestedDef.code === 'NON-DED'
          ? 0
          : Math.max(
              0,
              Math.min(
                150,
                override.deductiblePercentage !== undefined
                  ? override.deductiblePercentage
                  : requestedDef.defaultDeductiblePercentage
              )
            );
      const nextIsDeductible = nextPct > 0;
      const costBaseZAR = nextIsVatClaimable ? classification.netAmount : classification.totalAmount;
      const nextDeductibleBase = nextIsDeductible ? round2(costBaseZAR * (nextPct / 100)) : 0;
      const nextTaxShield = round2(nextDeductibleBase * effectiveTaxRate);
      const nextSection = override.sarsSection || requestedDef.statutorySection;
      const nextCategory = override.category || requestedDef.category;

      effectiveClassification = {
        ...effectiveClassification,
        sarsTaxCode: requestedDef.code,
        sarsTaxCodeLabel: requestedDef.label,
        category: nextCategory,
        sarsSection: nextSection,
        isDeductible: nextIsDeductible,
        deductiblePercentage: nextPct,
        deductibleBaseZAR: nextDeductibleBase,
        estimatedTaxShieldZAR: nextTaxShield,
        isCapitalAllowance: requestedDef.isCapitalAllowance,
        isVatClaimable: nextIsVatClaimable,
        claimableVatAmount: round2(nextClaimableVat),
        vat201Box: nextVatBox,
        requiresMixedUseSplit: nextPct > 0 && nextPct < 100,
        requiredVaultEvidence: Array.from(
          new Set([...classification.requiredVaultEvidence, ...requestedDef.requiredVaultEvidence])
        ),
        explanation: `Manual Override (${override.reasonCode} by ${override.overriddenByRole}): Reclassified to [${requestedDef.code}] ${nextSection} at ${nextPct}% deductible (~R${nextTaxShield.toLocaleString('en-ZA', { minimumFractionDigits: 2 })} shield). ${override.notes}`
      };
    }
  }

  const lineItemAllocations = buildLineItemAllocations(
    ctx.extraction,
    effectiveClassification,
    effectiveDef,
    rules
  );

  effectiveClassification = {
    ...effectiveClassification,
    lineItemAllocations
  };

  const prospectiveTx: Partial<TaxTransaction> = {
    id: `OCR-PREAUDIT-${ctx.extraction.invoiceNumber || 'ITEM'}`,
    date: ctx.extraction.date || new Date().toISOString().split('T')[0],
    description: `${ctx.extraction.supplierName} ${ctx.extraction.description || ''}`.trim(),
    amount: effectiveClassification.totalAmount,
    type: effectiveClassification.isCapitalAllowance ? 'asset' : 'expense',
    category: effectiveClassification.category,
    vatIncluded: effectiveClassification.isVatClaimable,
    vatAmount: effectiveClassification.claimableVatAmount,
    sarsSection: effectiveClassification.sarsSection,
    sarsTaxCode: effectiveDef.code,
    isDeductible: effectiveClassification.isDeductible,
    deductiblePercentage: effectiveClassification.deductiblePercentage
  };

  const preAudit = auditTransaction(prospectiveTx, profile, vaultDocs, rules);

  return {
    classification: effectiveClassification,
    effectiveSarsCode: effectiveDef.code,
    effectiveSarsCodeLabel: effectiveDef.label,
    isOverridden,
    override: isOverridden ? override : undefined,
    overrideBlockedReason,
    preAudit,
    lineItemAllocations
  };
}

export function buildCategorizationAuditDiff(params: {
  extraction: ReceiptOcrExtractionInput;
  previous: ReceiptTaxClassificationResult;
  next: ExpenseCategorizationDecision;
  reasonCode: OverrideReasonCode;
  notes: string;
  actorRole: RoleType;
  actorName: string;
  regimeChecksum?: string;
}): CategorizationAuditDiff {
  const prevCode = params.previous.sarsTaxCode || resolveDefaultSarsTaxCode(params.previous).code;
  return {
    id: `DIFF-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    timestamp: new Date().toISOString(),
    invoiceNumber: params.extraction.invoiceNumber || 'UNNUMBERED',
    supplierName: params.extraction.supplierName || 'Unknown Vendor',
    actorRole: params.actorRole,
    actorName: params.actorName,
    previousCode: prevCode,
    previousSection: params.previous.sarsSection,
    previousDeductiblePct: params.previous.deductiblePercentage,
    previousVatClaimableZAR: round2(params.previous.claimableVatAmount),
    newCode: params.next.effectiveSarsCode,
    newSection: params.next.classification.sarsSection,
    newDeductiblePct: params.next.classification.deductiblePercentage,
    newVatClaimableZAR: round2(params.next.classification.claimableVatAmount),
    reasonCode: params.reasonCode,
    notes: params.notes.trim(),
    regimeChecksum: params.regimeChecksum
  };
}

export function promoteOverrideToCategorizationRule(
  supplierName: string,
  decision: ExpenseCategorizationDecision,
  existingRules: CategorizationRule[],
  notes?: string
): { rule: CategorizationRule; isUpdate: boolean } {
  const cleanSupplier = supplierName.trim();
  const normalizedPattern = cleanSupplier
    .replace(/\((?:pty|proprietary)\)\s*ltd\.?|\bcc\b|\binc\.?/gi, '')
    .trim()
    .toUpperCase();
  const pattern = normalizedPattern || cleanSupplier.toUpperCase();

  const existing = existingRules.find(
    r => r.pattern.trim().toUpperCase() === pattern
  );

  const highestPriority = existingRules.reduce((max, r) => Math.max(max, r.priority || 0), 10);
  const nowIso = new Date().toISOString();

  if (existing) {
    return {
      isUpdate: true,
      rule: {
        ...existing,
        category: decision.classification.category,
        sarsSection: decision.classification.sarsSection,
        sarsTaxCode: decision.effectiveSarsCode,
        deductiblePercentage: decision.classification.deductiblePercentage,
        type: decision.classification.isCapitalAllowance ? 'asset' : 'expense',
        enabled: true,
        priority: Math.max(existing.priority || 10, highestPriority + 1),
        notes:
          notes?.trim() ||
          `Promoted from OCR manual override (${decision.effectiveSarsCode}) on ${nowIso.slice(0, 10)}.`
      }
    };
  }

  return {
    isUpdate: false,
    rule: {
      id: `rule-ocr-${Date.now().toString(36)}`,
      name: `${pattern} (${decision.effectiveSarsCode})`,
      pattern,
      matchType: 'contains',
      category: decision.classification.category,
      sarsSection: decision.classification.sarsSection,
      sarsTaxCode: decision.effectiveSarsCode,
      type: decision.classification.isCapitalAllowance ? 'asset' : 'expense',
      deductiblePercentage: decision.classification.deductiblePercentage,
      priority: Math.min(100, highestPriority + 5),
      enabled: true,
      notes:
        notes?.trim() ||
        `Promoted from OCR manual override [${decision.effectiveSarsCode}] (${decision.override?.reasonCode || 'BUSINESS_NEXUS_VERIFIED'}).`,
      createdAt: nowIso,
      matchCount: 0
    }
  };
}
