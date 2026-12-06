import { CategorizationRule, InvoiceRecord, UserTaxProfile } from '../types';
import { DEFAULT_TAX_RULES, TaxRulesConfig } from './taxCalculations';
import {
  buildLineItemAllocations,
  getSarsTaxCodeByCode,
  LineItemTaxAllocation,
  resolveDefaultSarsTaxCode
} from './sarsTaxCodeCatalog';

export type Vat201TargetBox = 'BOX_14_CAPITAL' | 'BOX_15_OPERATIONAL' | 'NOT_CLAIMABLE';

export interface ReceiptOcrExtractionInput {
  supplierName: string;
  vatNumber?: string;
  merchantRegNo?: string;
  invoiceNumber?: string;
  date?: string;
  totalAmount: number;
  netAmount?: number;
  vatAmount?: number;
  taxRate?: string;
  accountingClassification?: 'Input Tax' | 'Output Tax';
  category?: string;
  description?: string;
  lineItems?: Array<{
    description: string;
    amount: number;
    vatIndicator?: '15%' | '0%' | 'Exempt';
  }>;
  buyerCompanyName?: string;
  buyerAddress?: string;
  buyerVatNumber?: string;
  isFuelReceipt?: boolean;
  isEntertainment?: boolean;
  isMotorCar?: boolean;
  isCapitalAsset?: boolean;
  isSolarRenewable?: boolean;
  isDonationPbo?: boolean;
  isRAndD?: boolean;
  isPenaltyOrTax?: boolean;
  isPrivateOrDomestic?: boolean;
  isMixedUse?: boolean;
  confidence?: number;
}

export interface ReceiptClassificationFlag {
  code: string;
  severity: 'pass' | 'info' | 'warning' | 'blocked';
  stage: 'MATH' | 'VAT_ACT' | 'INCOME_TAX' | 'VAULT' | 'DUPLICATE';
  title: string;
  detail: string;
  statutoryRef: string;
}

export interface ReceiptTaxClassificationResult {
  // Normalized financial figures
  totalAmount: number;
  netAmount: number;
  vatAmount: number;
  claimableVatAmount: number;
  taxRate: `${string} VAT` | 'Zero-Rated' | 'Exempt' | 'Mixed';

  // VAT Act No. 89 of 1991 outcome
  isValidSupplierVatNumber: boolean;
  invoiceTier: 'SIMPLIFIED_UNDER_R50' | 'ABRIDGED_50_TO_5000' | 'FULL_TAX_INVOICE_REQUIRED';
  hasFullTaxInvoiceFields: boolean;
  isVatClaimable: boolean;
  vatDenialReason?: string;
  vat201Box: Vat201TargetBox;

  // Income Tax Act No. 58 of 1962 outcome
  category: string;
  sarsSection: string;
  isDeductible: boolean;
  deductiblePercentage: number;
  deductibleBaseZAR: number;
  estimatedTaxShieldZAR: number;
  isCapitalAllowance: boolean;
  requiresMixedUseSplit: boolean;

  // Canonical SARS Tax Code Catalog mapping & per-line allocations
  sarsTaxCode?: string;
  sarsTaxCodeLabel?: string;
  lineItemAllocations?: LineItemTaxAllocation[];

  // Integrity, duplicate & vault checks
  standardRatedBaseZAR?: number;
  zeroRatedBaseZAR?: number;
  exemptBaseZAR?: number;
  matchedRuleName?: string;
  mathValid: boolean;
  mathVarianceZAR: number;
  isDuplicate: boolean;
  isWithinFiveYearWindow: boolean;
  needsManualReview: boolean;
  requiredVaultEvidence: string[];
  flags: ReceiptClassificationFlag[];
  explanation: string;
}

export interface ClassifierOptions {
  profile?: UserTaxProfile;
  existingInvoices?: InvoiceRecord[];
  categorizationRules?: CategorizationRule[];
  taxRules?: TaxRulesConfig;
  vatApportionmentRatioPct?: number; // VAT Act §17(1)
  businessUsePercentage?: number; // User override for mixed-use / logbook %
  referenceDate?: Date;
}

const VALID_SA_VAT_REGEX = /^4\d{9}$/;
const TOKENIZED_SA_VAT_REGEX = /^VAT-TOK-[A-Z0-9]{4,}$/i;

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function normalizeVatNumber(raw?: string): string {
  return String(raw || '').replace(/\D/g, '');
}

function isValidSaVatOrToken(raw?: string): boolean {
  const trimmed = String(raw || '').trim();
  if (TOKENIZED_SA_VAT_REGEX.test(trimmed)) return true;
  return VALID_SA_VAT_REGEX.test(normalizeVatNumber(trimmed));
}

function containsAny(haystack: string, keywords: string[]): boolean {
  const lower = haystack.toLowerCase();
  return keywords.some(k => lower.includes(k));
}

export function classifyReceiptSouthAfricanTaxLaw(
  input: ReceiptOcrExtractionInput,
  options: ClassifierOptions = {}
): ReceiptTaxClassificationResult {
  const profile = options.profile;
  const existingInvoices = options.existingInvoices || [];
  const rules = options.taxRules || DEFAULT_TAX_RULES;
  const standardVatRate = rules.vatRate ?? DEFAULT_TAX_RULES.vatRate;
  const vatRateMultiplier = 1 + standardVatRate;
  const vatRatePctText = `${Number((standardVatRate * 100).toFixed(2))}%`;
  const standardVatRateLabel = `${vatRatePctText} VAT` as `${string} VAT`;
  const fullTaxInvoiceThreshold = rules.fullTaxInvoiceThresholdZAR ?? DEFAULT_TAX_RULES.fullTaxInvoiceThresholdZAR ?? 5000;
  const smallAssetThreshold = rules.smallAssetThresholdZAR ?? DEFAULT_TAX_RULES.smallAssetThresholdZAR ?? 7000;
  const solarAllowancePct = Math.round((rules.solarSection12BARate ?? DEFAULT_TAX_RULES.solarSection12BARate ?? 1.25) * 100);
  const referenceDate = options.referenceDate || new Date();
  const vatApportionmentPct = Math.max(0, Math.min(100, options.vatApportionmentRatioPct ?? 100));

  const flags: ReceiptClassificationFlag[] = [];
  const requiredVaultEvidence: string[] = ['Original Receipt / Tax Invoice Scan (TAA §29 5-year retention)'];

  const totalAmount = round2(input.totalAmount);
  const cleanSupplierVat = normalizeVatNumber(input.vatNumber);
  const isValidSupplierVatNumber = isValidSaVatOrToken(input.vatNumber);

  const combinedText = [
    input.supplierName || '',
    input.category || '',
    input.description || '',
    ...(input.lineItems || []).map(l => l.description)
  ].join(' ');

  // Detect statutory expense characteristics from flags + semantic keywords
  const isFuel =
    Boolean(input.isFuelReceipt) ||
    containsAny(combinedText, ['petrol', 'diesel', 'engen', 'shell', 'caltex', 'bp ', 'sasol', 'astron', 'unleaded', 'fuel']);

  const isPenaltyOrTax =
    Boolean(input.isPenaltyOrTax) ||
    containsAny(combinedText, ['sars penalty', 'late payment penalty', 'traffic fine', 'municipal fine', 'income tax payment', 'admin penalty']);

  const isPrivateDomestic =
    Boolean(input.isPrivateOrDomestic) ||
    containsAny(combinedText, ['personal groceries', 'liquor', 'tobacco', 'gym membership', 'spa treatment', 'domestic cleaning', 'household personal']);

  const isMotorCar =
    Boolean(input.isMotorCar) ||
    containsAny(combinedText, ['passenger sedan', 'suv purchase', 'motor car lease', 'bmw ', 'mercedes', 'audi sedan', 'toyota fortuner']);

  const isEntertainment =
    Boolean(input.isEntertainment) ||
    containsAny(combinedText, ['restaurant', 'dining', 'coffee shop', 'catering', 'bar ', 'pub ', 'entertainment', 'golf day', 'hospitality', 'wine', 'lunch meeting']);

  const isDonationPbo =
    Boolean(input.isDonationPbo) ||
    containsAny(combinedText, ['section 18a', 's18a', 'pbo donation', 'public benefit organisation', 'charity donation']);

  const isSolarRenewable =
    Boolean(input.isSolarRenewable) ||
    containsAny(combinedText, ['solar', 'photovoltaic', 'pv panel', 'inverter', 'lithium battery', 'microgrid']);

  const isRAndD =
    Boolean(input.isRAndD) ||
    containsAny(combinedText, ['r&d', 'research and development', 'prototype lab', 'scientific research', 'dst approval']);

  const isCapitalAsset =
    Boolean(input.isCapitalAsset) ||
    isSolarRenewable ||
    containsAny(combinedText, [
      'laptop',
      'macbook',
      'workstation',
      'server',
      'ups battery',
      'machinery',
      'equipment',
      'printer',
      'office furniture',
      'desk',
      'chair',
      'generator'
    ]);

  const isMixedUseSignal =
    Boolean(input.isMixedUse) ||
    containsAny(combinedText, [
      'fibre',
      'telecom',
      'vodacom',
      'mtn',
      'telkom',
      'afrihost',
      'electricity',
      'city power',
      'woolworths',
      'checkers',
      'pick n pay',
      'home office'
    ]);

  const effectiveMixedUse =
    Boolean(input.isMixedUse) ||
    (isMixedUseSignal && !isCapitalAsset && !isSolarRenewable && !isRAndD);

  // -------------------------------------------------------------------------
  // STAGE 3: MATHEMATICAL, MIXED LINE-ITEM, DATE & DUPLICATE INTEGRITY CHECKS
  // -------------------------------------------------------------------------
  let standardRatedBaseZAR: number | undefined;
  let zeroRatedBaseZAR: number | undefined;
  let exemptBaseZAR: number | undefined;

  let taxRate: ReceiptTaxClassificationResult['taxRate'] = standardVatRateLabel;
  if (input.lineItems && input.lineItems.length > 0) {
    let stdGross = 0;
    let zeroAmt = 0;
    let exemptAmt = 0;
    const seenIndicators = new Set<string>();

    for (const item of input.lineItems) {
      const ind = item.vatIndicator || (isFuel ? '0%' : '15%');
      seenIndicators.add(ind);
      const amt = round2(item.amount);
      if (ind === '0%') zeroAmt += amt;
      else if (ind === 'Exempt') exemptAmt += amt;
      else stdGross += amt;
    }

    standardRatedBaseZAR = round2(stdGross / vatRateMultiplier);
    zeroRatedBaseZAR = round2(zeroAmt);
    exemptBaseZAR = round2(exemptAmt);

    if (seenIndicators.size > 1) {
      taxRate = 'Mixed';
      flags.push({
        code: 'MIXED_VAT_BASKET',
        severity: 'info',
        stage: 'MATH',
        title: 'Mixed VAT Rate Line-Item Basket Detected',
        detail: `Standard ${vatRatePctText} net (${formatSimpleZar(standardRatedBaseZAR)}), Zero-Rated (${formatSimpleZar(zeroRatedBaseZAR)}), Exempt (${formatSimpleZar(exemptBaseZAR)}). Input VAT restricted strictly to standard-rated lines.`,
        statutoryRef: 'VAT Act §8(15) & §11(1)(j)'
      });
    } else if (seenIndicators.has('0%')) {
      taxRate = 'Zero-Rated';
    } else if (seenIndicators.has('Exempt')) {
      taxRate = 'Exempt';
    }
  } else if (isFuel || input.taxRate?.toLowerCase().includes('zero')) {
    taxRate = 'Zero-Rated';
  } else if (isDonationPbo || input.taxRate?.toLowerCase().includes('exempt')) {
    taxRate = 'Exempt';
  } else if (input.taxRate?.toLowerCase().includes('mixed')) {
    taxRate = 'Mixed';
  }

  let vatAmount = input.vatAmount !== undefined ? round2(input.vatAmount) : 0;
  let netAmount = input.netAmount !== undefined ? round2(input.netAmount) : 0;

  if (taxRate === 'Mixed' && standardRatedBaseZAR !== undefined) {
    const derivedStdVat = round2((standardRatedBaseZAR * vatRateMultiplier) - standardRatedBaseZAR);
    if (input.vatAmount === undefined) vatAmount = derivedStdVat;
    if (input.netAmount === undefined) netAmount = round2(totalAmount - vatAmount);
  } else if (taxRate === 'Zero-Rated' || taxRate === 'Exempt') {
    if (input.vatAmount === undefined) vatAmount = 0;
    if (input.netAmount === undefined) netAmount = round2(totalAmount - vatAmount);
  } else if (input.vatAmount === undefined && input.netAmount === undefined) {
    netAmount = round2(totalAmount / vatRateMultiplier);
    vatAmount = round2(totalAmount - netAmount);
  } else if (input.netAmount === undefined) {
    netAmount = round2(totalAmount - vatAmount);
  } else if (input.vatAmount === undefined) {
    vatAmount = round2(totalAmount - netAmount);
  }

  const mathVarianceZAR = round2(Math.abs(netAmount + vatAmount - totalAmount));
  let mathValid = mathVarianceZAR <= 0.05 && totalAmount > 0 && netAmount >= 0 && vatAmount >= 0;

  if (taxRate === standardVatRateLabel && vatAmount > 0) {
    const expectedVat = round2(netAmount * standardVatRate);
    if (Math.abs(vatAmount - expectedVat) > Math.max(0.1, totalAmount * 0.005)) {
      mathValid = false;
      flags.push({
        code: 'VAT_RATE_MISMATCH',
        severity: 'warning',
        stage: 'MATH',
        title: `${vatRatePctText} VAT Arithmetic Variance Detected`,
        detail: `Extracted VAT (${vatAmount.toFixed(2)}) differs from ${vatRatePctText} of Net (${expectedVat.toFixed(2)}). Check for zero-rated items on till slip.`,
        statutoryRef: 'VAT Act §7(1)(a) & §20(4)(g)'
      });
    }
  }

  if (mathVarianceZAR > 0.05) {
    flags.push({
      code: 'TOTAL_SUM_VARIANCE',
      severity: 'blocked',
      stage: 'MATH',
      title: 'Net + VAT Does Not Equal Gross Total',
      detail: `Net (${netAmount.toFixed(2)}) + VAT (${vatAmount.toFixed(2)}) differs from Total (${totalAmount.toFixed(2)}) by R${mathVarianceZAR.toFixed(2)}.`,
      statutoryRef: 'TAA §29 Accurate Record Keeping'
    });
  } else {
    flags.push({
      code: 'MATH_RECONCILED',
      severity: 'pass',
      stage: 'MATH',
      title: 'Invoice Totals Reconciled',
      detail: 'Net consideration plus VAT matches gross invoice consideration within SARS rounding tolerance.',
      statutoryRef: 'VAT Act §20'
    });
  }

  // Date & 5-year prescription window check (VAT Act §16(3) proviso)
  let isWithinFiveYearWindow = true;
  if (input.date) {
    const parsedDate = new Date(input.date);
    if (!Number.isNaN(parsedDate.getTime())) {
      const fiveYearsAgo = new Date(referenceDate);
      fiveYearsAgo.setFullYear(fiveYearsAgo.getFullYear() - 5);
      const tomorrow = new Date(referenceDate);
      tomorrow.setDate(tomorrow.getDate() + 1);
      if (parsedDate < fiveYearsAgo) {
        isWithinFiveYearWindow = false;
        flags.push({
          code: 'PRESCRIPTION_EXPIRED',
          severity: 'blocked',
          stage: 'VAT_ACT',
          title: '5-Year VAT Claim Window Expired',
          detail: `Invoice date ${input.date} is older than 5 years and cannot be claimed as input tax.`,
          statutoryRef: 'VAT Act §16(3) Proviso (i)'
        });
      } else if (parsedDate > tomorrow) {
        flags.push({
          code: 'FUTURE_DATE_ANOMALY',
          severity: 'warning',
          stage: 'MATH',
          title: 'Future Invoice Date Detected',
          detail: `Extracted date ${input.date} is ahead of current processing date.`,
          statutoryRef: 'VAT Act §9 Time of Supply'
        });
      }
    }
  }

  // Duplicate invoice detection
  const normInvNo = (input.invoiceNumber || '').trim().toLowerCase();
  const isDuplicate = Boolean(
    normInvNo &&
      existingInvoices.some(inv => {
        const sameNumber = (inv.invoiceNumber || '').trim().toLowerCase() === normInvNo;
        const sameSupplier =
          (cleanSupplierVat && normalizeVatNumber(inv.vatNumber) === cleanSupplierVat) ||
          inv.supplierName.trim().toLowerCase() === (input.supplierName || '').trim().toLowerCase();
        return sameNumber && sameSupplier;
      })
  );

  if (isDuplicate) {
    flags.push({
      code: 'DUPLICATE_INVOICE',
      severity: 'blocked',
      stage: 'DUPLICATE',
      title: 'Potential Duplicate Tax Invoice',
      detail: `Invoice #${input.invoiceNumber} from ${input.supplierName} already exists in this entity's ledger.`,
      statutoryRef: 'VAT Act §16(3) Double-Claim Prevention'
    });
  }

  // -------------------------------------------------------------------------
  // STAGE 4: VAT ACT NO. 89 OF 1991 SUBSTANTIATION & INPUT TAX GATE
  // -------------------------------------------------------------------------
  let invoiceTier: ReceiptTaxClassificationResult['invoiceTier'] = 'ABRIDGED_50_TO_5000';
  if (totalAmount <= 50) {
    invoiceTier = 'SIMPLIFIED_UNDER_R50';
  } else if (totalAmount > fullTaxInvoiceThreshold) {
    invoiceTier = 'FULL_TAX_INVOICE_REQUIRED';
  }

  const buyerVatClean = normalizeVatNumber(input.buyerVatNumber);
  const hasBuyerCompany = Boolean(input.buyerCompanyName && input.buyerCompanyName.trim().length >= 2);
  const hasBuyerAddress = Boolean(input.buyerAddress && input.buyerAddress.trim().length >= 4);
  const hasBuyerVat = isValidSaVatOrToken(input.buyerVatNumber) || VALID_SA_VAT_REGEX.test(buyerVatClean);

  const hasFullTaxInvoiceFields =
    invoiceTier !== 'FULL_TAX_INVOICE_REQUIRED' ||
    (hasBuyerCompany && hasBuyerAddress && (!profile?.vatRegistered || hasBuyerVat));

  if (totalAmount > fullTaxInvoiceThreshold) {
    requiredVaultEvidence.push('Proof of Payment / Bank EFT Confirmation (High-Value Substantiation)');
  }

  const entityIsVatVendor = profile ? Boolean(profile.vatRegistered) : true;
  let isVatClaimable = true;
  let vatDenialReason: string | undefined;

  if (!entityIsVatVendor) {
    isVatClaimable = false;
    vatDenialReason = 'Active entity is not registered as a VAT vendor.';
    flags.push({
      code: 'ENTITY_NOT_VAT_REGISTERED',
      severity: 'info',
      stage: 'VAT_ACT',
      title: 'Non-VAT Vendor Entity',
      detail: 'Input VAT is not separately claimable; gross invoice total forms the Income Tax deduction cost base.',
      statutoryRef: 'VAT Act §23 & ITA §23C'
    });
  } else if (taxRate === 'Zero-Rated' || taxRate === 'Exempt' || vatAmount <= 0) {
    isVatClaimable = false;
    vatDenialReason = isFuel
      ? 'Fuel (petrol/diesel) is zero-rated under Schedule 2 Part 1; no input VAT applies.'
      : `Supply is ${taxRate} with R0.00 VAT charged.`;
    flags.push({
      code: 'NO_VAT_CHARGED',
      severity: 'info',
      stage: 'VAT_ACT',
      title: isFuel ? 'Zero-Rated Fuel Supply (0% VAT)' : `${taxRate} Supply`,
      detail: vatDenialReason,
      statutoryRef: isFuel ? 'VAT Act §11(1)(h) & Schedule 2' : 'VAT Act §11 / §12'
    });
  } else if (!isValidSupplierVatNumber) {
    isVatClaimable = false;
    vatDenialReason = 'Missing or invalid 10-digit supplier VAT registration number (must start with 4).';
    flags.push({
      code: 'INVALID_SUPPLIER_VAT',
      severity: 'blocked',
      stage: 'VAT_ACT',
      title: 'Invalid Supplier VAT Number',
      detail: vatDenialReason,
      statutoryRef: 'VAT Act §20(4)(b)'
    });
  } else if (isEntertainment) {
    isVatClaimable = false;
    vatDenialReason = 'Input VAT on entertainment, meals, and hospitality is denied under Section 17(2)(a).';
    flags.push({
      code: 'VAT_DENIED_ENTERTAINMENT',
      severity: 'blocked',
      stage: 'VAT_ACT',
      title: 'Section 17(2)(a) Denied Entertainment Input',
      detail: vatDenialReason,
      statutoryRef: 'VAT Act §17(2)(a)'
    });
  } else if (isMotorCar) {
    isVatClaimable = false;
    vatDenialReason = 'Input VAT on passenger motor cars is specifically denied under Section 17(2)(c).';
    flags.push({
      code: 'VAT_DENIED_MOTOR_CAR',
      severity: 'blocked',
      stage: 'VAT_ACT',
      title: 'Section 17(2)(c) Denied Motor Car Input',
      detail: vatDenialReason,
      statutoryRef: 'VAT Act §17(2)(c)'
    });
  } else if (isPenaltyOrTax || isPrivateDomestic) {
    isVatClaimable = false;
    vatDenialReason = 'Non-enterprise, domestic, or statutory penalty disbursements are excluded from input VAT.';
    flags.push({
      code: 'VAT_DENIED_NON_ENTERPRISE',
      severity: 'blocked',
      stage: 'VAT_ACT',
      title: 'Not Acquired in Course of Enterprise',
      detail: vatDenialReason,
      statutoryRef: 'VAT Act §17(1) Enterprise Purpose'
    });
  } else if (!isWithinFiveYearWindow || isDuplicate) {
    isVatClaimable = false;
    vatDenialReason = isDuplicate ? 'Duplicate invoice blocked from double claim.' : 'Exceeded 5-year claim window.';
  } else if (!hasFullTaxInvoiceFields) {
    isVatClaimable = false;
    vatDenialReason = `Invoice exceeds ${formatSimpleZar(fullTaxInvoiceThreshold)} (${formatSimpleZar(totalAmount)}) and requires a Full Tax Invoice (§20(4)) with recipient name, address, and VAT number.`;
    flags.push({
      code: 'SECTION_20_4_MISSING_BUYER_FIELDS',
      severity: 'blocked',
      stage: 'VAT_ACT',
      title: 'Full Tax Invoice (§20(4)) Buyer Details Missing',
      detail: vatDenialReason,
      statutoryRef: `VAT Act §20(4)(e) (> ${formatSimpleZar(fullTaxInvoiceThreshold)} Threshold)`
    });
  } else {
    flags.push({
      code: 'SECTION_20_COMPLIANT',
      severity: 'pass',
      stage: 'VAT_ACT',
      title: invoiceTier === 'FULL_TAX_INVOICE_REQUIRED' ? 'Full Tax Invoice (§20(4)) Verified' : 'Abridged / Tax Invoice (§20(5)) Verified',
      detail: 'Supplier VAT number, invoice tier thresholds, and enterprise eligibility passed.',
      statutoryRef: invoiceTier === 'FULL_TAX_INVOICE_REQUIRED' ? 'VAT Act §20(4) & §16(2)' : 'VAT Act §20(5) & §16(2)'
    });
  }

  const businessPct =
    options.businessUsePercentage !== undefined
      ? Math.max(0, Math.min(100, options.businessUsePercentage))
      : effectiveMixedUse
      ? 50
      : 100;

  const claimableVatAmount = isVatClaimable
    ? round2(vatAmount * (vatApportionmentPct / 100) * (businessPct / 100))
    : 0;

  const vat201Box: Vat201TargetBox = !isVatClaimable
    ? 'NOT_CLAIMABLE'
    : isCapitalAsset
    ? 'BOX_14_CAPITAL'
    : 'BOX_15_OPERATIONAL';

  // -------------------------------------------------------------------------
  // STAGE 5: INCOME TAX ACT NO. 58 OF 1962 DEDUCTION DECISION TREE
  // -------------------------------------------------------------------------
  // ITA §23C: if input VAT is claimable, deduct net (excl. VAT); otherwise cost includes unclaimable VAT
  const costBaseZAR = isVatClaimable ? netAmount : totalAmount;

  let category = input.category || 'Operating Expenses';
  let sarsSection = 'Section 11(a) General Deduction Formula';
  let isDeductible = true;
  let deductiblePercentage = businessPct;
  let isCapitalAllowance = false;
  let requiresMixedUseSplit = effectiveMixedUse;

  if (isPenaltyOrTax) {
    category = 'Non-Deductible Taxes & Penalties';
    sarsSection = 'Section 23(d) Prohibited Deduction (Taxes & Penalties)';
    isDeductible = false;
    deductiblePercentage = 0;
    flags.push({
      code: 'ITA_S23D_PENALTY',
      severity: 'blocked',
      stage: 'INCOME_TAX',
      title: 'Prohibited Under Section 23(d)',
      detail: 'Tax payments, SARS penalties, and statutory interest are expressly disallowed for income tax.',
      statutoryRef: 'ITA §23(d)'
    });
  } else if (isPrivateDomestic) {
    category = 'Private / Domestic Expenditure';
    sarsSection = 'Section 23(a) & 23(b) Domestic / Private Prohibition';
    isDeductible = false;
    deductiblePercentage = 0;
    flags.push({
      code: 'ITA_S23AB_PRIVATE',
      severity: 'blocked',
      stage: 'INCOME_TAX',
      title: 'Prohibited Under Section 23(a)/(b)',
      detail: 'Private or domestic living expenses are not incurred in the production of trade income.',
      statutoryRef: 'ITA §23(a) & §23(b)'
    });
  } else if (profile?.entityType === 'Individual / Salaried' && !isCapitalAsset && !isDonationPbo) {
    category = 'Salaried Employee Restriction';
    sarsSection = 'Section 23(m) Salaried Employment Limitation';
    isDeductible = false;
    deductiblePercentage = 0;
    flags.push({
      code: 'ITA_S23M_RESTRICTED',
      severity: 'warning',
      stage: 'INCOME_TAX',
      title: 'Section 23(m) Salaried Limitation',
      detail: 'Salaried taxpayers cannot claim general §11(a) expenses unless qualifying under §11(e) tools, §11F RA, or dedicated §23(b) home office.',
      statutoryRef: 'ITA §23(m)'
    });
  } else if (isDonationPbo) {
    category = 'Section 18A PBO Donation';
    sarsSection = 'Section 18A Public Benefit Donation (10% Taxable Income Cap)';
    isDeductible = true;
    deductiblePercentage = 100;
    requiredVaultEvidence.push('Valid Section 18A Certificate with PBO Reference Number');
    flags.push({
      code: 'ITA_S18A_DONATION',
      severity: 'info',
      stage: 'INCOME_TAX',
      title: 'Section 18A Donation Detected',
      detail: 'Deductible up to 10% of taxable income (excess carries forward to subsequent years).',
      statutoryRef: 'ITA §18A'
    });
  } else if (isRAndD) {
    category = 'Research & Development (150% Allowance)';
    sarsSection = 'Section 11D Scientific & Technological R&D (150%)';
    isDeductible = true;
    deductiblePercentage = 150;
    requiredVaultEvidence.push('DST / DSI Pre-Approval Reference Letter (§11D(9))');
    flags.push({
      code: 'ITA_S11D_RND',
      severity: 'pass',
      stage: 'INCOME_TAX',
      title: 'Section 11D R&D Super-Deduction Eligible',
      detail: 'Qualifying R&D operational expenditure attracts a 150% deduction subject to DST pre-approval.',
      statutoryRef: 'ITA §11D'
    });
  } else if (isSolarRenewable) {
    category = 'Capital';
    sarsSection = `Section 12BA ${solarAllowancePct}% Renewable Energy Allowance (or §12B 100%)`;
    isDeductible = true;
    isCapitalAllowance = true;
    deductiblePercentage = solarAllowancePct;
    requiredVaultEvidence.push('SANS Electrical Certificate of Compliance (CoC) & Grid-Tie Proof');
    flags.push({
      code: 'ITA_S12BA_SOLAR',
      severity: 'pass',
      stage: 'INCOME_TAX',
      title: 'Section 12BA Renewable Energy Allowance',
      detail: 'Qualifying solar PV assets receive accelerated capital deduction once brought into use with CoC.',
      statutoryRef: 'ITA §12BA / §12B'
    });
  } else if (isCapitalAsset) {
    if (costBaseZAR < smallAssetThreshold) {
      category = 'Equipment';
      sarsSection = `Section 11(e) Small Asset Write-Off (< ${formatSimpleZar(smallAssetThreshold)}, IN 47)`;
      isDeductible = true;
      isCapitalAllowance = true;
      deductiblePercentage = businessPct;
      flags.push({
        code: 'ITA_S11E_SMALL_ASSET',
        severity: 'pass',
        stage: 'INCOME_TAX',
        title: 'Small Asset 100% Immediate Write-Off',
        detail: `Asset cost (${formatSimpleZar(costBaseZAR)}) is under the ${formatSimpleZar(smallAssetThreshold)} SARS Interpretation Note 47 small-item threshold.`,
        statutoryRef: 'ITA §11(e) & IN 47 / BGR 7'
      });
    } else if (profile?.isSbcApplied) {
      category = 'Equipment';
      sarsSection = 'Section 12E(1A) SBC Accelerated Depreciation (50/30/20%)';
      isDeductible = true;
      isCapitalAllowance = true;
      deductiblePercentage = 50; // Year 1 50% write-off for non-manufacturing SBC assets
      flags.push({
        code: 'ITA_S12E_SBC',
        severity: 'pass',
        stage: 'INCOME_TAX',
        title: 'SBC Accelerated Year-1 Write-Off (50%)',
        detail: 'Small Business Corporation qualifies for 50% Year-1 allowance (or 100% if manufacturing).',
        statutoryRef: 'ITA §12E(1A)'
      });
    } else {
      category = 'Equipment';
      sarsSection = 'Section 11(e) Capital Wear-and-Tear Allowance';
      isDeductible = true;
      isCapitalAllowance = true;
      // Year-1 straight-line indicator (e.g. 33.33% on 3-year IT equipment)
      deductiblePercentage = Math.round(33.33 * (businessPct / 100) * 100) / 100;
      flags.push({
        code: 'ITA_S11E_WEAR_TEAR',
        severity: 'info',
        stage: 'INCOME_TAX',
        title: 'Capital Asset — §11(e) Wear & Tear Schedule',
        detail: `Expenditure >= ${formatSimpleZar(smallAssetThreshold)} is capital in nature (§11(a) excluded) and depreciated over SARS IN 47 useful life (33.3%/yr shown for Year 1).`,
        statutoryRef: 'ITA §11(e) & Interpretation Note 47'
      });
    }
  } else if (isFuel) {
    category = 'Travel & Transport';
    sarsSection = 'Section 11(a) / Section 8(1)(b) Business Travel Fuel';
    isDeductible = true;
    requiresMixedUseSplit = true;
    deductiblePercentage = options.businessUsePercentage !== undefined ? businessPct : 75;
    requiredVaultEvidence.push('SARS-Compliant GPS Travel Logbook (Opening/Closing Odometer & Trip Purpose)');
    flags.push({
      code: 'ITA_TRAVEL_LOGBOOK_REQUIRED',
      severity: 'warning',
      stage: 'INCOME_TAX',
      title: 'Logbook Corroboration Required (Source Code 4015)',
      detail: 'Business travel claims require a contemporaneous logbook; private travel % is disallowed under §23(g).',
      statutoryRef: 'ITA §11(a), §8(1)(b) & §23(g)'
    });
  } else if (isEntertainment) {
    category = 'Client Entertainment & Meals';
    sarsSection = 'Section 11(a) / Section 23(g) Substantiated Business Nexus';
    isDeductible = true;
    requiresMixedUseSplit = true;
    deductiblePercentage = options.businessUsePercentage !== undefined ? businessPct : 50;
    requiredVaultEvidence.push('Client Attendee Names & Business Agenda Note (Audit Nexus Proof)');
    flags.push({
      code: 'ITA_ENTERTAINMENT_NEXUS',
      severity: 'warning',
      stage: 'INCOME_TAX',
      title: 'Strict Business-Nexus Review Required',
      detail: 'While Input VAT is denied (§17(2)(a)), income tax deduction requires proving direct trade nexus; private/unsubstantiated hospitality is disallowed.',
      statutoryRef: 'ITA §11(a) & §23(g)'
    });
  } else if (effectiveMixedUse) {
    category = input.category || 'Mixed-Use / Telecoms & Utilities';
    sarsSection = 'Section 11(a) read with Section 23(g) Apportioned Trade Expense';
    isDeductible = true;
    requiresMixedUseSplit = true;
    deductiblePercentage = businessPct;
    flags.push({
      code: 'ITA_S23G_APPORTIONMENT',
      severity: 'warning',
      stage: 'INCOME_TAX',
      title: 'Dual-Purpose Expense — Business Split Applied',
      detail: `Apportioned at ${businessPct}% business / ${100 - businessPct}% private under Section 23(g). Adjust slider if floor-area or usage differs.`,
      statutoryRef: 'ITA §23(g) & §23(b)'
    });
  } else {
    category = input.category || 'Office Expenses & IT Supplies';
    sarsSection = 'Section 11(a) General Deduction Formula';
    isDeductible = true;
    deductiblePercentage = 100;
    flags.push({
      code: 'ITA_S11A_DEDUCTIBLE',
      severity: 'pass',
      stage: 'INCOME_TAX',
      title: '100% Trade Deduction Eligible (§11(a))',
      detail: 'Revenue operating expenditure incurred directly in the production of income.',
      statutoryRef: 'ITA §11(a)'
    });
  }

  // Apply custom firm categorization rule if not blocked by hard statutory prohibitions
  let matchedRuleName: string | undefined;
  let matchedRuleTaxCode: string | undefined;
  const activeRules = (options.categorizationRules || [])
    .filter(r => r.enabled && r.pattern.trim().length > 0)
    .sort((a, b) => (b.priority || 0) - (a.priority || 0));

  if (!isPenaltyOrTax && !isPrivateDomestic && activeRules.length > 0) {
    const lowerCombined = combinedText.toLowerCase();
    const matchedRule = activeRules.find(rule => {
      const pat = rule.pattern.trim();
      const lowerPat = pat.toLowerCase();
      if (rule.matchType === 'exact') {
        return input.supplierName.trim().toLowerCase() === lowerPat || lowerCombined === lowerPat;
      }
      if (rule.matchType === 'starts_with') {
        return input.supplierName.trim().toLowerCase().startsWith(lowerPat) || lowerCombined.startsWith(lowerPat);
      }
      if (rule.matchType === 'regex') {
        try {
          return new RegExp(pat, 'i').test(combinedText);
        } catch {
          return false;
        }
      }
      return lowerCombined.includes(lowerPat);
    });

    if (matchedRule) {
      matchedRuleName = matchedRule.name;
      matchedRuleTaxCode = matchedRule.sarsTaxCode;
      category = matchedRule.category;
      if (matchedRule.sarsSection) {
        sarsSection = matchedRule.sarsSection;
      }
      const rulePct = matchedRule.deductiblePercentage ?? deductiblePercentage;
      isDeductible = rulePct > 0;
      deductiblePercentage =
        options.businessUsePercentage !== undefined ? businessPct : rulePct;
      if (deductiblePercentage > 0 && deductiblePercentage < 100) {
        requiresMixedUseSplit = true;
      }
      flags.push({
        code: 'FIRM_RULE_MATCHED',
        severity: 'info',
        stage: 'INCOME_TAX',
        title: `Firm Tax Rule Applied: ${matchedRule.name}`,
        detail: `Matched entity rule mapping to ${matchedRule.category} (${sarsSection} at ${deductiblePercentage}%).`,
        statutoryRef: sarsSection
      });
    }
  }

  const effectiveTaxRate = profile?.taxBracketRate ?? (rules.corporateTaxRate ?? 0.27);
  const deductibleBaseZAR = isDeductible ? round2(costBaseZAR * (deductiblePercentage / 100)) : 0;
  const estimatedTaxShieldZAR = round2(deductibleBaseZAR * effectiveTaxRate);

  const needsManualReview =
    !mathValid ||
    isDuplicate ||
    !isWithinFiveYearWindow ||
    (input.confidence !== undefined && input.confidence < 0.85) ||
    (!hasFullTaxInvoiceFields && entityIsVatVendor && vatAmount > 0);

  const explanationParts = [
    `${sarsSection} (${isDeductible ? `${deductiblePercentage}% deductible, ~${formatSimpleZar(estimatedTaxShieldZAR)} tax shield` : '0% disallowed'}).`,
    isVatClaimable
      ? `Input VAT of ${formatSimpleZar(claimableVatAmount)} eligible for ${vat201Box === 'BOX_14_CAPITAL' ? 'VAT201 Box 14 (Capital)' : 'VAT201 Box 15 (Operational)'}.`
      : `VAT not claimable: ${vatDenialReason || 'N/A'}`
  ];

  const resolvedTaxCode =
    (matchedRuleTaxCode ? getSarsTaxCodeByCode(matchedRuleTaxCode) : undefined) ||
    resolveDefaultSarsTaxCode({
      sarsSection,
      category,
      isDeductible,
      isCapitalAllowance,
      requiresMixedUseSplit,
      vat201Box
    });

  const lineItemAllocations = buildLineItemAllocations(
    input,
    {
      totalAmount,
      netAmount,
      claimableVatAmount,
      isVatClaimable,
      sarsSection
    },
    resolvedTaxCode,
    rules
  );

  return {
    totalAmount,
    netAmount,
    vatAmount,
    claimableVatAmount,
    taxRate,
    isValidSupplierVatNumber,
    invoiceTier,
    hasFullTaxInvoiceFields,
    isVatClaimable,
    vatDenialReason,
    vat201Box,
    category,
    sarsSection,
    isDeductible,
    deductiblePercentage,
    deductibleBaseZAR,
    estimatedTaxShieldZAR,
    isCapitalAllowance,
    requiresMixedUseSplit,
    sarsTaxCode: resolvedTaxCode.code,
    sarsTaxCodeLabel: resolvedTaxCode.label,
    lineItemAllocations,
    standardRatedBaseZAR,
    zeroRatedBaseZAR,
    exemptBaseZAR,
    matchedRuleName,
    mathValid,
    mathVarianceZAR,
    isDuplicate,
    isWithinFiveYearWindow,
    needsManualReview,
    requiredVaultEvidence,
    flags,
    explanation: explanationParts.join(' ')
  };
}

export function deriveVat201BoxForInvoice(
  invoice: Pick<InvoiceRecord, 'isVatClaimable' | 'vatAmount' | 'category' | 'sarsSection'>
): Vat201TargetBox {
  if (!invoice.isVatClaimable || Number(invoice.vatAmount || 0) <= 0) {
    return 'NOT_CLAIMABLE';
  }
  const cat = `${invoice.category || ''} ${invoice.sarsSection || ''}`.toLowerCase();
  if (
    cat.includes('equipment') ||
    cat.includes('capital') ||
    cat.includes('11(e)') ||
    cat.includes('12ba') ||
    cat.includes('12e')
  ) {
    return 'BOX_14_CAPITAL';
  }
  return 'BOX_15_OPERATIONAL';
}

function formatSimpleZar(val: number): string {
  return `R${val.toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/**
 * Deterministic fallback parser for pasted or sample South African receipt text.
 */
export function parseRawReceiptText(rawText: string): ReceiptOcrExtractionInput {
  const lines = rawText
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);

  const supplierName = lines[0] || 'South African Supplier';

  const nonBuyerLines = lines
    .filter(l => !/\b(?:buyer|customer|recipient)\b/i.test(l))
    .join('\n');
  const vatMatch =
    nonBuyerLines.match(/\bvat\s*(?:reg(?:istration)?\s*(?:no\.?|number)?|no\.?|number|#)?[:\s]*?(VAT-TOK-[A-Z0-9]{4,}|4\d{9})\b/i) ||
    nonBuyerLines.match(/\b(VAT-TOK-[A-Z0-9]{4,}|4\d{9})\b/i);
  const cipcMatch = rawText.match(/\b(CIPC-TOK-\d{2}|\d{4}\/\d{6}\/\d{2})\b/i);
  const invMatch = rawText.match(/\b(?:tax\s+invoice|invoice|inv|doc(?:ument)?|receipt)\s*(?:no\.?|number|#)?[:\s#]+([A-Z0-9-]{3,20})\b/i);
  const dateMatch =
    rawText.match(/\b(20\d{2}[-/]\d{2}[-/]\d{2})\b/) ||
    rawText.match(/\b(\d{2}[-/]\d{2}[-/]20\d{2})\b/);

  const totalMatch =
    rawText.match(/(?:total(?:\s*due|\s*incl)?|grand\s*total|amount\s*due)[:\s]*R?\s*([\d,\s]+\.\d{2})/i) ||
    rawText.match(/R\s*([\d,]+\.\d{2})/i);

  const vatAmtMatch = rawText.match(/(?:vat\s*(?:\(15%\)|15%|amount)?|tax)[:\s]*R?\s*([\d,\s]+\.\d{2})/i);
  const buyerMatch = rawText.match(/(?:bill\s*to|buyer|customer|recipient)[:\s]*([^\n]+)/i);
  const buyerVatMatch = rawText.match(/(?:buyer|customer|recipient)\s*vat[:\s]*(VAT-TOK-[A-Z0-9]{4,}|4\d{9})/i);
  const buyerAddrMatch = rawText.match(/(?:buyer|customer|delivery)?\s*address[:\s]*([^\n]+)/i);

  const parseNum = (s?: string) => (s ? Number(s.replace(/[\s,]/g, '')) : undefined);
  const totalAmount = parseNum(totalMatch?.[1]) ?? 1150.0;
  const isFuel = /petrol|diesel|engen|shell|sasol|caltex|bp\b/i.test(rawText);
  const explicitVat = isFuel ? 0 : parseNum(vatAmtMatch?.[1]);

  let normalizedDate = new Date().toISOString().split('T')[0];
  if (dateMatch?.[1]) {
    const rawD = dateMatch[1].replace(/\//g, '-');
    if (/^\d{2}-\d{2}-\d{4}$/.test(rawD)) {
      const [dd, mm, yyyy] = rawD.split('-');
      normalizedDate = `${yyyy}-${mm}-${dd}`;
    } else {
      normalizedDate = rawD;
    }
  }

  return {
    supplierName,
    vatNumber: vatMatch?.[1] || '',
    merchantRegNo: cipcMatch?.[1] || undefined,
    invoiceNumber: invMatch?.[1] || `RCP-${Math.floor(10000 + Math.random() * 90000)}`,
    date: normalizedDate,
    totalAmount,
    vatAmount: explicitVat,
    taxRate: isFuel ? 'Zero-Rated' : '15% VAT',
    description: lines.slice(1, 5).join(' · '),
    buyerCompanyName: buyerMatch?.[1]?.trim(),
    buyerVatNumber: buyerVatMatch?.[1],
    buyerAddress: buyerAddrMatch?.[1]?.trim(),
    isFuelReceipt: isFuel,
    confidence: 0.91
  };
}
