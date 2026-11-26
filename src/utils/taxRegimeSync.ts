import { SarsLegislationUpdate } from '../types';
import { DEFAULT_TAX_RULES, SbcTaxBracket, TaxRulesConfig } from './taxCalculations';

export interface TaxRegimeFieldDiff {
  key: string;
  label: string;
  category: 'VAT' | 'Income Tax' | 'Corporate & SBC' | 'Allowances' | 'Administration';
  previousValue: string;
  newValue: string;
  impactDirection: 'tightening' | 'relief' | 'neutral';
  statutoryRef: string;
}

export interface GroundingSourceLink {
  title: string;
  uri: string;
}

export interface SaTaxRegimeSnapshot {
  regimeId: string;
  version: string;
  fiscalYear: string;
  effectiveDate: string;
  lastCheckedAt: string;
  lastUpdatedAt: string;
  checksum: string;
  source: 'BASELINE' | 'LIVE_SARS_GROUNDED_AI' | 'GAZETTE_AMENDMENT' | 'BUDGET_SPEECH_SYNC';
  headline: string;
  legislationRef: string;
  rules: TaxRulesConfig;
  recentDiffs: TaxRegimeFieldDiff[];
  bulletins: SarsLegislationUpdate[];
  groundingSources: GroundingSourceLink[];
}

export interface RegimeChangeEvent {
  type: 'regime_update' | 'regime_checked' | 'regime_reset';
  timestamp: string;
  changed: boolean;
  snapshot: SaTaxRegimeSnapshot;
  summary: string;
}

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

function normalizeInfinityLimit(limit: unknown): number {
  if (limit === null || limit === undefined || limit === 'Infinity') return Infinity;
  const n = Number(limit);
  if (!Number.isFinite(n) || n >= 900000000) return Infinity;
  return Math.max(0, Math.round(n));
}

export function serializeRulesForWire(rules: TaxRulesConfig): any {
  return {
    ...rules,
    taxBrackets: (rules.taxBrackets || []).map((b) => ({
      ...b,
      limit: b.limit === Infinity ? 999999999 : b.limit,
    })),
    sbcBrackets: (rules.sbcBrackets || DEFAULT_TAX_RULES.sbcBrackets || []).map((b) => ({
      ...b,
      limit: b.limit === Infinity ? 999999999 : b.limit,
    })),
  };
}

export function hydrateRulesFromWire(raw: any): TaxRulesConfig {
  return applyStructuredRegimePatch(DEFAULT_TAX_RULES, raw || {});
}

export function computeRegimeChecksum(rules: TaxRulesConfig): string {
  const canonical = JSON.stringify(serializeRulesForWire(rules));
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < canonical.length; i++) {
    const ch = canonical.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 = Math.imul(h2 ^ ch, 0x85ebca6b);
  }
  const partA = (h1 >>> 0).toString(16).padStart(8, '0').toUpperCase();
  const partB = (h2 >>> 0).toString(16).padStart(8, '0').toUpperCase();
  return `SA-REG-${partA}-${partB}`;
}

export function applyStructuredRegimePatch(
  baseRules: TaxRulesConfig,
  patch: Partial<TaxRulesConfig>
): TaxRulesConfig {
  const base = {
    ...DEFAULT_TAX_RULES,
    ...baseRules,
    medicalCredits: {
      ...DEFAULT_TAX_RULES.medicalCredits,
      ...(baseRules.medicalCredits || {}),
    },
    taxBrackets: [...(baseRules.taxBrackets || DEFAULT_TAX_RULES.taxBrackets)],
    sbcBrackets: [...(baseRules.sbcBrackets || DEFAULT_TAX_RULES.sbcBrackets || [])],
  };

  const nextVatRate =
    patch.vatRate !== undefined ? clamp(Number(patch.vatRate), 0.05, 0.30) : base.vatRate;
  const nextCorporateRate =
    patch.corporateTaxRate !== undefined
      ? clamp(Number(patch.corporateTaxRate), 0.10, 0.45)
      : base.corporateTaxRate ?? 0.27;
  const nextPrimaryRebate =
    patch.primaryRebate !== undefined
      ? Math.max(0, Math.round(Number(patch.primaryRebate)))
      : base.primaryRebate;
  const nextSecondaryRebate =
    patch.secondaryRebate !== undefined
      ? Math.max(0, Math.round(Number(patch.secondaryRebate)))
      : base.secondaryRebate;
  const nextTertiaryRebate =
    patch.tertiaryRebate !== undefined
      ? Math.max(0, Math.round(Number(patch.tertiaryRebate)))
      : base.tertiaryRebate;
  const nextRetirementPct =
    patch.retirementCapPercent !== undefined
      ? clamp(Number(patch.retirementCapPercent), 0.05, 0.50)
      : base.retirementCapPercent;
  const nextRetirementMax =
    patch.retirementCapMax !== undefined
      ? Math.max(0, Math.round(Number(patch.retirementCapMax)))
      : base.retirementCapMax;
  const nextSmallAsset =
    patch.smallAssetThresholdZAR !== undefined
      ? Math.max(0, Math.round(Number(patch.smallAssetThresholdZAR)))
      : base.smallAssetThresholdZAR ?? 7000;
  const nextFullInvoice =
    patch.fullTaxInvoiceThresholdZAR !== undefined
      ? Math.max(50, Math.round(Number(patch.fullTaxInvoiceThresholdZAR)))
      : base.fullTaxInvoiceThresholdZAR ?? 5000;
  const nextPrescribedRate =
    patch.prescribedInterestRateAnnual !== undefined
      ? clamp(Number(patch.prescribedInterestRateAnnual), 0, 40)
      : base.prescribedInterestRateAnnual ?? 11.75;
  const nextSbcCap =
    patch.sbcTurnoverCap !== undefined
      ? Math.max(1000000, Math.round(Number(patch.sbcTurnoverCap)))
      : base.sbcTurnoverCap ?? 20000000;
  const nextCgtInclusion =
    patch.cgtCorporateInclusionRate !== undefined
      ? clamp(Number(patch.cgtCorporateInclusionRate), 0.20, 1.0)
      : base.cgtCorporateInclusionRate ?? 0.80;
  const nextDividendWithholding =
    patch.dividendWithholdingRate !== undefined
      ? clamp(Number(patch.dividendWithholdingRate), 0.05, 0.35)
      : base.dividendWithholdingRate ?? 0.20;
  const nextSolar12BA =
    patch.solarSection12BARate !== undefined
      ? clamp(Number(patch.solarSection12BARate), 0.5, 2.5)
      : base.solarSection12BARate ?? 1.25;

  const nextMedicalCredits = {
    principal:
      patch.medicalCredits?.principal !== undefined
        ? Math.max(0, Math.round(Number(patch.medicalCredits.principal)))
        : base.medicalCredits.principal,
    dependent1:
      patch.medicalCredits?.dependent1 !== undefined
        ? Math.max(0, Math.round(Number(patch.medicalCredits.dependent1)))
        : base.medicalCredits.dependent1,
    additional:
      patch.medicalCredits?.additional !== undefined
        ? Math.max(0, Math.round(Number(patch.medicalCredits.additional)))
        : base.medicalCredits.additional,
  };

  let nextTaxBrackets = base.taxBrackets;
  if (Array.isArray(patch.taxBrackets) && patch.taxBrackets.length > 0) {
    nextTaxBrackets = patch.taxBrackets
      .map((b) => ({
        limit: normalizeInfinityLimit(b.limit),
        base: Math.max(0, Math.round(Number(b.base) || 0)),
        rate: clamp(Number(b.rate) || 0.18, 0.01, 0.65),
        subtract: Math.max(0, Math.round(Number(b.subtract) || 0)),
      }))
      .sort((a, b) => a.limit - b.limit);
    nextTaxBrackets[nextTaxBrackets.length - 1].limit = Infinity;
  }

  let nextSbcBrackets: SbcTaxBracket[] = base.sbcBrackets || DEFAULT_TAX_RULES.sbcBrackets!;
  if (Array.isArray(patch.sbcBrackets) && patch.sbcBrackets.length > 0) {
    nextSbcBrackets = patch.sbcBrackets
      .map((b) => ({
        limit: normalizeInfinityLimit(b.limit),
        base: Math.max(0, Math.round(Number(b.base) || 0)),
        rate: clamp(Number(b.rate) ?? 0, 0, 0.45),
        subtract: Math.max(0, Math.round(Number(b.subtract) || 0)),
      }))
      .sort((a, b) => a.limit - b.limit);
    nextSbcBrackets[nextSbcBrackets.length - 1].limit = Infinity;
  }

  return {
    ...base,
    vatRate: Number(nextVatRate.toFixed(4)),
    primaryRebate: nextPrimaryRebate,
    secondaryRebate: nextSecondaryRebate,
    tertiaryRebate: nextTertiaryRebate,
    retirementCapPercent: Number(nextRetirementPct.toFixed(4)),
    retirementCapMax: nextRetirementMax,
    taxBrackets: nextTaxBrackets,
    medicalCredits: nextMedicalCredits,
    corporateTaxRate: Number(nextCorporateRate.toFixed(4)),
    smallAssetThresholdZAR: nextSmallAsset,
    fullTaxInvoiceThresholdZAR: nextFullInvoice,
    prescribedInterestRateAnnual: Number(nextPrescribedRate.toFixed(2)),
    sbcTurnoverCap: nextSbcCap,
    sbcBrackets: nextSbcBrackets,
    cgtCorporateInclusionRate: Number(nextCgtInclusion.toFixed(4)),
    dividendWithholdingRate: Number(nextDividendWithholding.toFixed(4)),
    solarSection12BARate: Number(nextSolar12BA.toFixed(4)),
    regimeVersion: patch.regimeVersion || base.regimeVersion || DEFAULT_TAX_RULES.regimeVersion,
    fiscalYear: patch.fiscalYear || base.fiscalYear || DEFAULT_TAX_RULES.fiscalYear,
    effectiveDate: patch.effectiveDate || base.effectiveDate || DEFAULT_TAX_RULES.effectiveDate,
  };
}

function fmtPct(v: number): string {
  return `${(v * 100).toFixed(2).replace(/\.00$/, '')}%`;
}

function fmtZarSimple(v: number): string {
  return `R${Math.round(v).toLocaleString('en-ZA')}`;
}

export function computeTaxRegimeDiff(
  prevRules: TaxRulesConfig,
  nextRules: TaxRulesConfig
): TaxRegimeFieldDiff[] {
  const prev = applyStructuredRegimePatch(DEFAULT_TAX_RULES, prevRules);
  const next = applyStructuredRegimePatch(DEFAULT_TAX_RULES, nextRules);
  const diffs: TaxRegimeFieldDiff[] = [];

  if (Math.abs(prev.vatRate - next.vatRate) > 1e-5) {
    diffs.push({
      key: 'vatRate',
      label: 'Standard VAT Rate',
      category: 'VAT',
      previousValue: fmtPct(prev.vatRate),
      newValue: fmtPct(next.vatRate),
      impactDirection: next.vatRate > prev.vatRate ? 'tightening' : 'relief',
      statutoryRef: 'VAT Act 89 of 1991 §7(1)',
    });
  }

  if (Math.abs((prev.corporateTaxRate ?? 0.27) - (next.corporateTaxRate ?? 0.27)) > 1e-5) {
    const p = prev.corporateTaxRate ?? 0.27;
    const n = next.corporateTaxRate ?? 0.27;
    diffs.push({
      key: 'corporateTaxRate',
      label: 'Corporate Income Tax (CIT)',
      category: 'Corporate & SBC',
      previousValue: fmtPct(p),
      newValue: fmtPct(n),
      impactDirection: n > p ? 'tightening' : 'relief',
      statutoryRef: 'Income Tax Act Rates Schedule',
    });
  }

  if (prev.primaryRebate !== next.primaryRebate) {
    diffs.push({
      key: 'primaryRebate',
      label: 'Primary Tax Rebate (<65 yrs)',
      category: 'Income Tax',
      previousValue: fmtZarSimple(prev.primaryRebate),
      newValue: fmtZarSimple(next.primaryRebate),
      impactDirection: next.primaryRebate > prev.primaryRebate ? 'relief' : 'tightening',
      statutoryRef: 'Income Tax Act §6(2)(a)',
    });
  }

  if (prev.secondaryRebate !== next.secondaryRebate) {
    diffs.push({
      key: 'secondaryRebate',
      label: 'Secondary Tax Rebate (65–74 yrs)',
      category: 'Income Tax',
      previousValue: fmtZarSimple(prev.secondaryRebate),
      newValue: fmtZarSimple(next.secondaryRebate),
      impactDirection: next.secondaryRebate > prev.secondaryRebate ? 'relief' : 'tightening',
      statutoryRef: 'Income Tax Act §6(2)(b)',
    });
  }

  if (prev.tertiaryRebate !== next.tertiaryRebate) {
    diffs.push({
      key: 'tertiaryRebate',
      label: 'Tertiary Tax Rebate (75+ yrs)',
      category: 'Income Tax',
      previousValue: fmtZarSimple(prev.tertiaryRebate),
      newValue: fmtZarSimple(next.tertiaryRebate),
      impactDirection: next.tertiaryRebate > prev.tertiaryRebate ? 'relief' : 'tightening',
      statutoryRef: 'Income Tax Act §6(2)(c)',
    });
  }

  if (Math.abs(prev.retirementCapPercent - next.retirementCapPercent) > 1e-5) {
    diffs.push({
      key: 'retirementCapPercent',
      label: 'Section 11F Retirement Cap %',
      category: 'Allowances',
      previousValue: fmtPct(prev.retirementCapPercent),
      newValue: fmtPct(next.retirementCapPercent),
      impactDirection: next.retirementCapPercent > prev.retirementCapPercent ? 'relief' : 'tightening',
      statutoryRef: 'Income Tax Act §11F(2)',
    });
  }

  if (prev.retirementCapMax !== next.retirementCapMax) {
    diffs.push({
      key: 'retirementCapMax',
      label: 'Section 11F Annual Ceiling',
      category: 'Allowances',
      previousValue: fmtZarSimple(prev.retirementCapMax),
      newValue: fmtZarSimple(next.retirementCapMax),
      impactDirection: next.retirementCapMax > prev.retirementCapMax ? 'relief' : 'tightening',
      statutoryRef: 'Income Tax Act §11F(2)(a)',
    });
  }

  if (
    prev.medicalCredits.principal !== next.medicalCredits.principal ||
    prev.medicalCredits.additional !== next.medicalCredits.additional
  ) {
    diffs.push({
      key: 'medicalCredits',
      label: 'Section 6A Medical Tax Credits (/mo)',
      category: 'Income Tax',
      previousValue: `${fmtZarSimple(prev.medicalCredits.principal)} / ${fmtZarSimple(prev.medicalCredits.additional)}`,
      newValue: `${fmtZarSimple(next.medicalCredits.principal)} / ${fmtZarSimple(next.medicalCredits.additional)}`,
      impactDirection: next.medicalCredits.principal > prev.medicalCredits.principal ? 'relief' : 'tightening',
      statutoryRef: 'Income Tax Act §6A(2)',
    });
  }

  if ((prev.smallAssetThresholdZAR ?? 7000) !== (next.smallAssetThresholdZAR ?? 7000)) {
    const p = prev.smallAssetThresholdZAR ?? 7000;
    const n = next.smallAssetThresholdZAR ?? 7000;
    diffs.push({
      key: 'smallAssetThresholdZAR',
      label: 'Small Asset Write-Off (§11(e) IN 47)',
      category: 'Allowances',
      previousValue: fmtZarSimple(p),
      newValue: fmtZarSimple(n),
      impactDirection: n > p ? 'relief' : 'tightening',
      statutoryRef: 'Income Tax Act §11(e) & IN 47',
    });
  }

  if ((prev.fullTaxInvoiceThresholdZAR ?? 5000) !== (next.fullTaxInvoiceThresholdZAR ?? 5000)) {
    const p = prev.fullTaxInvoiceThresholdZAR ?? 5000;
    const n = next.fullTaxInvoiceThresholdZAR ?? 5000;
    diffs.push({
      key: 'fullTaxInvoiceThresholdZAR',
      label: 'Full Tax Invoice Threshold (§20(4))',
      category: 'VAT',
      previousValue: fmtZarSimple(p),
      newValue: fmtZarSimple(n),
      impactDirection: n > p ? 'relief' : 'tightening',
      statutoryRef: 'VAT Act §20(4) / §20(5)',
    });
  }

  if (Math.abs((prev.prescribedInterestRateAnnual ?? 11.75) - (next.prescribedInterestRateAnnual ?? 11.75)) > 1e-4) {
    const p = prev.prescribedInterestRateAnnual ?? 11.75;
    const n = next.prescribedInterestRateAnnual ?? 11.75;
    diffs.push({
      key: 'prescribedInterestRateAnnual',
      label: 'SARS Prescribed Interest Rate',
      category: 'Administration',
      previousValue: `${p.toFixed(2)}% p.a.`,
      newValue: `${n.toFixed(2)}% p.a.`,
      impactDirection: 'neutral',
      statutoryRef: 'PFMA §80 & TAA §189',
    });
  }

  if ((prev.sbcTurnoverCap ?? 20000000) !== (next.sbcTurnoverCap ?? 20000000)) {
    const p = prev.sbcTurnoverCap ?? 20000000;
    const n = next.sbcTurnoverCap ?? 20000000;
    diffs.push({
      key: 'sbcTurnoverCap',
      label: 'Section 12E SBC Turnover Cap',
      category: 'Corporate & SBC',
      previousValue: fmtZarSimple(p),
      newValue: fmtZarSimple(n),
      impactDirection: n > p ? 'relief' : 'tightening',
      statutoryRef: 'Income Tax Act §12E(4)(a)(i)',
    });
  }

  if (Math.abs((prev.solarSection12BARate ?? 1.25) - (next.solarSection12BARate ?? 1.25)) > 1e-4) {
    const p = prev.solarSection12BARate ?? 1.25;
    const n = next.solarSection12BARate ?? 1.25;
    diffs.push({
      key: 'solarSection12BARate',
      label: 'Renewable Energy Solar Allowance (§12BA)',
      category: 'Allowances',
      previousValue: fmtPct(p),
      newValue: fmtPct(n),
      impactDirection: n > p ? 'relief' : 'tightening',
      statutoryRef: 'Income Tax Act §12BA',
    });
  }

  if (Math.abs((prev.cgtCorporateInclusionRate ?? 0.80) - (next.cgtCorporateInclusionRate ?? 0.80)) > 1e-4) {
    const p = prev.cgtCorporateInclusionRate ?? 0.80;
    const n = next.cgtCorporateInclusionRate ?? 0.80;
    diffs.push({
      key: 'cgtCorporateInclusionRate',
      label: 'Corporate CGT Inclusion Rate',
      category: 'Corporate & SBC',
      previousValue: fmtPct(p),
      newValue: fmtPct(n),
      impactDirection: n > p ? 'tightening' : 'relief',
      statutoryRef: 'Eighth Schedule Para 10(c)',
    });
  }

  if (
    prev.taxBrackets[0]?.limit !== next.taxBrackets[0]?.limit ||
    prev.taxBrackets[0]?.rate !== next.taxBrackets[0]?.rate
  ) {
    diffs.push({
      key: 'taxBrackets',
      label: 'Individual Tax Bracket 1 Ceiling',
      category: 'Income Tax',
      previousValue: `${fmtZarSimple(prev.taxBrackets[0]?.limit || 0)} @ ${fmtPct(prev.taxBrackets[0]?.rate || 0.18)}`,
      newValue: `${fmtZarSimple(next.taxBrackets[0]?.limit || 0)} @ ${fmtPct(next.taxBrackets[0]?.rate || 0.18)}`,
      impactDirection: (next.taxBrackets[0]?.limit || 0) > (prev.taxBrackets[0]?.limit || 0) ? 'relief' : 'tightening',
      statutoryRef: 'Income Tax Act Rates of Normal Tax',
    });
  }

  return diffs;
}

function extractMoneyAfter(text: string, regex: RegExp): number | undefined {
  const m = text.match(regex);
  if (!m?.[1]) return undefined;
  const cleaned = Number(m[1].replace(/[\s,]/g, ''));
  return Number.isFinite(cleaned) ? cleaned : undefined;
}

function extractPctAfter(text: string, regex: RegExp): number | undefined {
  const m = text.match(regex);
  if (!m?.[1]) return undefined;
  const cleaned = Number(m[1].replace(/\s/g, ''));
  return Number.isFinite(cleaned) ? cleaned : undefined;
}

export interface ParsedGazetteAmendment {
  patch: Partial<TaxRulesConfig>;
  headline: string;
  actReference: string;
  category: SarsLegislationUpdate['category'];
  summary: string;
  impactOnUser: string;
  diffs: TaxRegimeFieldDiff[];
}

/**
 * Deterministic compiler for South African Budget Speech, SARS Gazette, and Tax Amendment notices.
 * Immediately translates statutory announcements into executable TaxRulesConfig patches.
 */
export function parseGazetteAmendmentText(
  rawText: string,
  currentRules: TaxRulesConfig = DEFAULT_TAX_RULES
): ParsedGazetteAmendment {
  const text = String(rawText || '').trim();
  const lower = text.toLowerCase();
  const patch: Partial<TaxRulesConfig> = {};
  let headline = 'South African Statutory Tax Regime Amendment';
  let actReference = 'Taxation Laws Amendment Act & Government Gazette';
  let category: SarsLegislationUpdate['category'] = 'Deductions';

  // 1. VAT Rate extraction (e.g. "VAT increased to 16%", "VAT rate 15.5%", "Budget 2026 VAT 16%")
  const vatExplicitPct =
    extractPctAfter(text, /(?:vat(?:\s+standard)?(?:\s+rate)?(?:\s+(?:to|at|of|=|:|increased\s+to|adjusted\s+to|reduced\s+to)))\s*(\d{1,2}(?:\.\d{1,2})?)\s*%/i) ??
    extractPctAfter(text, /(\d{1,2}(?:\.\d{1,2})?)\s*%\s*(?:standard\s+)?vat\b/i);
  if (vatExplicitPct !== undefined && vatExplicitPct >= 5 && vatExplicitPct <= 30) {
    patch.vatRate = Number((vatExplicitPct / 100).toFixed(4));
    category = 'VAT';
  }

  // 2. Corporate Income Tax Rate (CIT)
  const citExplicitPct =
    extractPctAfter(text, /(?:corporate\s+(?:income\s+)?tax(?:\s+rate)?|cit\s+rate).{0,35}?(?:to|at|of|=|:)\s*(\d{1,2}(?:\.\d{1,2})?)\s*%/i) ??
    extractPctAfter(text, /(?:corporate\s+(?:income\s+)?tax(?:\s+rate)?|cit)\s+(\d{1,2}(?:\.\d{1,2})?)\s*%/i);
  if (citExplicitPct !== undefined && citExplicitPct >= 10 && citExplicitPct <= 45) {
    patch.corporateTaxRate = Number((citExplicitPct / 100).toFixed(4));
  }

  // 3. Primary / Secondary / Tertiary Rebates
  const primaryRebateVal = extractMoneyAfter(
    text,
    /primary\s+(?:tax\s+)?rebate.{0,45}?\bR\s*(\d[\d, ]*\d(?:\.\d{1,2})?|\d+)/i
  );
  if (primaryRebateVal !== undefined && primaryRebateVal >= 1000) {
    patch.primaryRebate = Math.round(primaryRebateVal);
  }
  const secondaryRebateVal = extractMoneyAfter(
    text,
    /secondary\s+(?:tax\s+)?rebate.{0,45}?\bR\s*(\d[\d, ]*\d(?:\.\d{1,2})?|\d+)/i
  );
  if (secondaryRebateVal !== undefined && secondaryRebateVal >= 500) {
    patch.secondaryRebate = Math.round(secondaryRebateVal);
  }
  const tertiaryRebateVal = extractMoneyAfter(
    text,
    /tertiary\s+(?:tax\s+)?rebate.{0,45}?\bR\s*(\d[\d, ]*\d(?:\.\d{1,2})?|\d+)/i
  );
  if (tertiaryRebateVal !== undefined && tertiaryRebateVal >= 500) {
    patch.tertiaryRebate = Math.round(tertiaryRebateVal);
  }

  // 4. Small Asset §11(e) IN 47 Threshold
  const smallAssetVal = extractMoneyAfter(
    text,
    /(?:small\s+asset|in\s*47|immediate\s+write-?off).{0,65}?\bR\s*(\d[\d, ]*\d(?:\.\d{1,2})?|\d+)/i
  );
  if (smallAssetVal !== undefined && smallAssetVal >= 1000) {
    patch.smallAssetThresholdZAR = Math.round(smallAssetVal);
  }

  // 5. Full Tax Invoice §20(4) Threshold
  const fullInvVal = extractMoneyAfter(
    text,
    /(?:full\s+tax\s+invoice|section\s+20\(4\)|§20\(4\)|abridged\s+invoice).{0,65}?\bR\s*(\d[\d, ]*\d(?:\.\d{1,2})?|\d+)/i
  );
  if (fullInvVal !== undefined && fullInvVal >= 500) {
    patch.fullTaxInvoiceThresholdZAR = Math.round(fullInvVal);
    category = 'VAT';
  }

  // 6. Section 11F Retirement Cap % and Ceiling
  const retCapPct = extractPctAfter(
    text,
    /(?:retirement(?:\s+annuity|\s+cap)?|section\s+11f|§11f).{0,45}?(\d{1,2}(?:\.\d{1,2})?)\s*%/i
  );
  if (retCapPct !== undefined && retCapPct >= 5 && retCapPct <= 50) {
    patch.retirementCapPercent = Number((retCapPct / 100).toFixed(4));
    category = 'Retirement';
  }
  const retCapMaxVal = extractMoneyAfter(
    text,
    /(?:retirement(?:\s+annuity|\s+cap|\s+ceiling)?|section\s+11f|§11f).{0,75}?\bR\s*(\d[\d, ]{4,}(?:\.\d{1,2})?)/i
  );
  if (retCapMaxVal !== undefined && retCapMaxVal >= 100000) {
    patch.retirementCapMax = Math.round(retCapMaxVal);
    category = 'Retirement';
  }

  // 7. Section 6A Medical Tax Credits
  const medPrincipal = extractMoneyAfter(
    text,
    /(?:medical(?:\s+aid|\s+scheme|\s+tax)?\s+(?:credit|credits)|principal\s+member).{0,45}?\bR\s*(\d[\d, ]*\d|\d+)/i
  );
  const medAdditional = extractMoneyAfter(
    text,
    /(?:additional\s+dependents?).{0,35}?\bR\s*(\d[\d, ]*\d|\d+)/i
  );
  if (medPrincipal !== undefined || medAdditional !== undefined) {
    patch.medicalCredits = {
      principal: medPrincipal ?? currentRules.medicalCredits.principal,
      dependent1: medPrincipal ?? currentRules.medicalCredits.dependent1,
      additional: medAdditional ?? currentRules.medicalCredits.additional,
    };
  }

  // 8. Section 12BA Solar Renewable Allowance %
  const solarPct = extractPctAfter(
    text,
    /(?:solar|renewable\s+energy|section\s+12ba|§12ba).{0,45}?(\d{2,3}(?:\.\d{1,2})?)\s*%/i
  );
  if (solarPct !== undefined && solarPct >= 50 && solarPct <= 250) {
    patch.solarSection12BARate = Number((solarPct / 100).toFixed(4));
  }

  // 9. Prescribed Interest Rate
  const prescribedPct = extractPctAfter(
    text,
    /(?:prescribed\s+interest\s+rate|section\s+189\s+interest|official\s+interest\s+rate).{0,45}?(\d{1,2}(?:\.\d{1,2})?)\s*%/i
  );
  if (prescribedPct !== undefined && prescribedPct >= 1 && prescribedPct <= 35) {
    patch.prescribedInterestRateAnnual = Number(prescribedPct.toFixed(2));
    category = 'Provisional Tax';
  }

  // 10. Section 12E SBC Turnover Cap
  const sbcCapVal = extractMoneyAfter(
    text,
    /(?:sbc\s+turnover\s+cap|small\s+business\s+corporation(?:\s+turnover)?|section\s+12e\s+cap).{0,55}?\bR\s*(\d[\d, ]{5,})/i
  );
  if (sbcCapVal !== undefined && sbcCapVal >= 5000000) {
    patch.sbcTurnoverCap = Math.round(sbcCapVal);
  }

  // 11. Bracket-creep / inflation indexation adjustments (or preset keywords)
  if (lower.includes('budget 2026') && patch.vatRate === undefined && Object.keys(patch).length === 0) {
    patch.vatRate = 0.16;
    patch.primaryRebate = 17500;
    patch.taxBrackets = currentRules.taxBrackets.map((b, idx) =>
      idx === 0
        ? { ...b, limit: 250000 }
        : idx === 1
        ? { ...b, subtract: 250000, base: 45000 }
        : b
    );
    headline = 'National Budget 2026: VAT Rate Increase (16%) & Bracket 1 Threshold Expansion';
    actReference = 'Rates & Monetary Amounts Amendment Act (2026 Budget)';
    category = 'VAT';
  } else if (
    (lower.includes('bracket-creep') || lower.includes('inflation indexation')) &&
    Object.keys(patch).length === 0
  ) {
    const indexPct = extractPctAfter(text, /(\d(?:\.\d{1,2})?)\s*%/) ?? 4.5;
    const factor = 1 + indexPct / 100;
    let prevTop = 0;
    let cumulativeBase = 0;
    patch.taxBrackets = currentRules.taxBrackets.map((b) => {
      const nextLimit = b.limit === Infinity ? Infinity : Math.round((b.limit * factor) / 100) * 100;
      const updated = {
        limit: nextLimit,
        base: Math.round(cumulativeBase),
        rate: b.rate,
        subtract: prevTop,
      };
      if (nextLimit !== Infinity) {
        cumulativeBase += (nextLimit - prevTop) * b.rate;
        prevTop = nextLimit;
      }
      return updated;
    });
    patch.primaryRebate = Math.round(currentRules.primaryRebate * factor);
    patch.secondaryRebate = Math.round(currentRules.secondaryRebate * factor);
    patch.tertiaryRebate = Math.round(currentRules.tertiaryRebate * factor);
    patch.medicalCredits = {
      principal: Math.round(currentRules.medicalCredits.principal * factor),
      dependent1: Math.round(currentRules.medicalCredits.dependent1 * factor),
      additional: Math.round(currentRules.medicalCredits.additional * factor),
    };
    headline = `Inflation Bracket-Creep Relief (${indexPct}% Statutory Indexation)`;
    actReference = 'Income Tax Act Annual Bracket & Rebate Adjustment';
    category = 'Provisional Tax';
  }

  // Derive informative headline & statutory reference from detected diffs
  const candidateRules = applyStructuredRegimePatch(currentRules, patch);
  const diffs = computeTaxRegimeDiff(currentRules, candidateRules);

  if (headline === 'South African Statutory Tax Regime Amendment' && diffs.length > 0) {
    headline = `Immediate SA Tax Amendment: ${diffs.map((d) => `${d.label} (${d.previousValue} → ${d.newValue})`).slice(0, 2).join(' · ')}`;
    actReference = diffs.map((d) => d.statutoryRef).slice(0, 2).join(' • ');
  }

  const versionBump = `2026.${Date.now().toString().slice(-4)}`;
  patch.regimeVersion = versionBump;
  patch.effectiveDate = new Date().toISOString().split('T')[0];

  const summary =
    diffs.length > 0
      ? `Synchronized ${diffs.length} South African statutory parameter${diffs.length === 1 ? '' : 's'}: ${diffs
          .map((d) => `${d.label} ${d.previousValue} -> ${d.newValue}`)
          .join('; ')}.`
      : 'Gazette text parsed with no numeric rate deviation against the active baseline ruleset.';

  const impactOnUser =
    diffs.length > 0
      ? `Immediately updated VAT201 Output/Input calculations, Receipt OCR §11(e)/§20(4) thresholds, Section 12E SBC wizard, and Provisional Tax IRP6 projections.`
      : 'All active calculators remain aligned with current SARS statutes.';

  return {
    patch,
    headline,
    actReference,
    category,
    summary,
    impactOnUser,
    diffs,
  };
}

export function createBaselineTaxRegimeSnapshot(
  initialBulletins: SarsLegislationUpdate[] = []
): SaTaxRegimeSnapshot {
  const now = new Date().toISOString();
  const rules = applyStructuredRegimePatch(DEFAULT_TAX_RULES, {});
  return {
    regimeId: 'za-sars-2026-2027-baseline',
    version: rules.regimeVersion || '2026.1-BASELINE',
    fiscalYear: rules.fiscalYear || '2026/2027',
    effectiveDate: rules.effectiveDate || '2026-03-01',
    lastCheckedAt: now,
    lastUpdatedAt: now,
    checksum: computeRegimeChecksum(rules),
    source: 'BASELINE',
    headline: 'SARS 2026/2027 Budget Baseline Regime Active (VAT 15% · CIT 27%)',
    legislationRef: 'Income Tax Act 58 of 1962 • VAT Act 89 of 1991 • TAA 28 of 2011',
    rules,
    recentDiffs: [],
    bulletins: [...initialBulletins],
    groundingSources: [
      { title: 'South African Revenue Service (SARS) Tax Rates', uri: 'https://www.sars.gov.za/tax-rates/' },
      { title: 'National Treasury Republic of South Africa Budget', uri: 'https://www.treasury.gov.za/documents/national%20budget/' },
    ],
  };
}
