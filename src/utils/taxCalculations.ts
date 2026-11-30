import { TaxTransaction, InvoiceRecord, UserTaxProfile, TaxCycleSnapshot } from '../types';

export interface SbcTaxBracket {
  limit: number;
  base: number;
  rate: number;
  subtract: number;
}

export interface TaxRulesConfig {
  vatRate: number; // e.g. 0.15
  primaryRebate: number; // e.g. 17235
  secondaryRebate: number; // e.g. 9444 (Age 65-74)
  tertiaryRebate: number; // e.g. 3145 (Age 75+)
  retirementCapPercent: number; // e.g. 0.275
  retirementCapMax: number; // e.g. 350000
  taxBrackets: { limit: number; base: number; rate: number; subtract: number }[];
  medicalCredits: { principal: number; dependent1: number; additional: number };
  // Extended South African statutory regime parameters
  regimeVersion?: string;
  fiscalYear?: string;
  effectiveDate?: string;
  corporateTaxRate?: number; // e.g. 0.27
  smallAssetThresholdZAR?: number; // e.g. 7000 (§11(e) IN 47)
  fullTaxInvoiceThresholdZAR?: number; // e.g. 5000 (VAT Act §20(4))
  prescribedInterestRateAnnual?: number; // e.g. 11.75 (SARS prescribed rate %)
  sbcTurnoverCap?: number; // e.g. 20000000 (§12E)
  sbcBrackets?: SbcTaxBracket[];
  cgtCorporateInclusionRate?: number; // e.g. 0.80
  dividendWithholdingRate?: number; // e.g. 0.20 (§64E)
  solarSection12BARate?: number; // e.g. 1.25 (125%)
}

export const DEFAULT_TAX_RULES: TaxRulesConfig = {
  vatRate: 0.15,
  primaryRebate: 17235,
  secondaryRebate: 9444,
  tertiaryRebate: 3145,
  retirementCapPercent: 0.275,
  retirementCapMax: 350000,
  taxBrackets: [
    { limit: 237100, base: 0, rate: 0.18, subtract: 0 },
    { limit: 370500, base: 42678, rate: 0.26, subtract: 237100 },
    { limit: 512800, base: 77362, rate: 0.31, subtract: 370500 },
    { limit: 673000, base: 121475, rate: 0.36, subtract: 512800 },
    { limit: 857900, base: 179147, rate: 0.39, subtract: 673000 },
    { limit: 1817000, base: 251258, rate: 0.41, subtract: 857900 },
    { limit: Infinity, base: 644489, rate: 0.45, subtract: 1817000 },
  ],
  medicalCredits: { principal: 364, dependent1: 364, additional: 246 },
  regimeVersion: '2026.1-BASELINE',
  fiscalYear: '2026/2027',
  effectiveDate: '2026-03-01',
  corporateTaxRate: 0.27,
  smallAssetThresholdZAR: 7000,
  fullTaxInvoiceThresholdZAR: 5000,
  prescribedInterestRateAnnual: 11.75,
  sbcTurnoverCap: 20000000,
  sbcBrackets: [
    { limit: 95750, base: 0, rate: 0.0, subtract: 0 },
    { limit: 365000, base: 0, rate: 0.07, subtract: 95750 },
    { limit: 550000, base: 18848, rate: 0.21, subtract: 365000 },
    { limit: Infinity, base: 57698, rate: 0.27, subtract: 550000 },
  ],
  cgtCorporateInclusionRate: 0.80,
  dividendWithholdingRate: 0.20,
  solarSection12BARate: 1.25,
};

/**
 * South African Normal Tax Brackets (2026/2027 Fiscal Guidelines)
 * Primary Rebate: R17,235 (Tax Threshold: R95,750)
 * Secondary Rebate (65-74): R9,444 (Tax Threshold: R148,217)
 * Tertiary Rebate (75+): R3,145 (Tax Threshold: R165,689)
 */
export function calculateSANormalTax(taxableIncome: number, customRules?: TaxRulesConfig, age: number = 35): number {
  if (taxableIncome <= 0) return 0;

  const rules = customRules || DEFAULT_TAX_RULES;
  let grossTax = 0;
  
  // Find correct bracket
  const bracket = rules.taxBrackets.find((b) => taxableIncome <= b.limit) || rules.taxBrackets[rules.taxBrackets.length - 1];
  if (bracket) {
    grossTax = bracket.base + (taxableIncome - bracket.subtract) * bracket.rate;
  }

  // Calculate age-appropriate total rebate
  let totalRebate = rules.primaryRebate;
  if (age >= 65) {
    totalRebate += (rules.secondaryRebate ?? 9444);
  }
  if (age >= 75) {
    totalRebate += (rules.tertiaryRebate ?? 3145);
  }

  // Less standard South African rebates
  const netTax = Math.max(0, grossTax - totalRebate);
  return Number(netTax.toFixed(2));
}

/**
 * Section 6A Medical Tax Credits Calculation
 * Principal: R364/mo
 * First Dependent: R364/mo
 * Additional Dependents: R246/mo
 */
export function calculateMedicalTaxCreditsAnnual(members: number, customRules?: TaxRulesConfig): number {
  if (members <= 0) return 0;
  const rules = customRules || DEFAULT_TAX_RULES;
  let monthlyCredit = 0;
  if (members === 1) {
    monthlyCredit = rules.medicalCredits.principal;
  } else if (members === 2) {
    monthlyCredit = rules.medicalCredits.principal + rules.medicalCredits.dependent1;
  } else {
    monthlyCredit = rules.medicalCredits.principal + rules.medicalCredits.dependent1 + (members - 2) * rules.medicalCredits.additional;
  }
  return monthlyCredit * 12;
}

export function generateLiveTaxSnapshot(
  transactions: TaxTransaction[],
  invoices: InvoiceRecord[],
  profile: UserTaxProfile,
  customRules?: TaxRulesConfig
): TaxCycleSnapshot {
  const rules = customRules || DEFAULT_TAX_RULES;
  const effectiveVatRate = rules.vatRate ?? DEFAULT_TAX_RULES.vatRate;
  const isVatRegimeAmended = Math.abs(effectiveVatRate - DEFAULT_TAX_RULES.vatRate) > 1e-6;
  const corporateRate = rules.corporateTaxRate ?? DEFAULT_TAX_RULES.corporateTaxRate ?? 0.27;
  const sbcCap = rules.sbcTurnoverCap ?? DEFAULT_TAX_RULES.sbcTurnoverCap ?? 20000000;
  const sbcBrackets = (rules.sbcBrackets && rules.sbcBrackets.length > 0)
    ? rules.sbcBrackets
    : DEFAULT_TAX_RULES.sbcBrackets!;
  const cgtInclusion = rules.cgtCorporateInclusionRate ?? DEFAULT_TAX_RULES.cgtCorporateInclusionRate ?? 0.80;
  const solarRate = rules.solarSection12BARate ?? DEFAULT_TAX_RULES.solarSection12BARate ?? 1.25;

  let grossIncome = 0;
  let operatingExpenses = 0;
  let retirementContributions = 0;
  let capitalAllowances = 0;
  let outputVatCollected = 0;

  // Process transactions
  transactions.forEach((tx) => {
    if (tx.status === 'flagged_mixed_use') return; // Skip unverified mixed use

    if (tx.type === 'income') {
      const netIncoming = tx.vatIncluded ? tx.amount - tx.vatAmount : tx.amount;
      grossIncome += netIncoming;
      if (tx.vatIncluded && profile.vatRegistered) {
        outputVatCollected += isVatRegimeAmended && tx.vatAmount > 0
          ? Number((netIncoming * effectiveVatRate).toFixed(2))
          : tx.vatAmount;
      }
    } else if (tx.type === 'expense') {
      const deductibleAmt = (tx.amount * (tx.deductiblePercentage / 100));
      const netExpense = tx.vatIncluded ? deductibleAmt - tx.vatAmount : deductibleAmt;
      operatingExpenses += netExpense;
    } else if (tx.type === 'investment') {
      retirementContributions += tx.amount;
    } else if (tx.type === 'asset') {
      const netAsset = tx.vatIncluded ? tx.amount - tx.vatAmount : tx.amount;
      capitalAllowances += netAsset;
    }
  });

  // Calculate input VAT claimable from scanned verified invoices
  let inputVatClaimable = 0;
  invoices.forEach((inv) => {
    if (inv.isVatClaimable && profile.vatRegistered) {
      inputVatClaimable += isVatRegimeAmended && inv.vatAmount > 0
        ? Number(((inv.netAmount || (inv.totalAmount - inv.vatAmount)) * effectiveVatRate).toFixed(2))
        : inv.vatAmount;
    }
  });

  // Include transaction input VAT claimable
  transactions.forEach((tx) => {
    if (tx.type === 'expense' || tx.type === 'asset') {
      if (tx.vatIncluded && profile.vatRegistered && tx.isDeductible) {
        const netTx = tx.amount - tx.vatAmount;
        inputVatClaimable += isVatRegimeAmended && tx.vatAmount > 0
          ? Number((netTx * effectiveVatRate).toFixed(2))
          : tx.vatAmount;
      }
    }
  });

  // Section 11F Capped Retirement Deduction (27.5% cap calculation)
  const maxRetirementCap = Math.min(rules.retirementCapMax, grossIncome * rules.retirementCapPercent);
  const allowedRetirementDeduction = Math.min(retirementContributions, maxRetirementCap);

  // Next Four Statutory Enhancements Calculations:
  // 1. Section 13sex property capital allowance
  let section13sexAllowance = 0;
  if (profile.is13sexFiled && profile.unitsCount && profile.unitCost && profile.unitsCount >= 5) {
    const rate = profile.isLowCost ? 0.10 : 0.05;
    section13sexAllowance = profile.unitsCount * profile.unitCost * rate;
  }

  // 2. Section 11D Scientific or Technological Research & Development (R&D) 150% super-deduction
  let section11dSuperDeduction = 0;
  if (profile.is11DApplied && profile.rdApproved) {
    const totalExpenses = (profile.rdSalaries || 0) + (profile.rdMaterials || 0);
    section11dSuperDeduction = totalExpenses * 0.5; // Additional 50% deduction
  }

  // 3. Section 24C Contractual Future Expenditure Provision
  let section24cDeduction = 0;
  if (profile.is24CClaimed && profile.contractRevenue && profile.futureCosts) {
    section24cDeduction = Math.min(profile.contractRevenue, profile.futureCosts * 0.65);
  }

  // Phase 12: Inbound Foreign Dividends Gross Up
  if (profile.foreignDividendsReceived) {
    grossIncome += profile.foreignDividendsReceived;
  }

  // Phase 12: Paragraph 12A / Section 19 Debt Reduction recoupment
  let paragraph12aRecoupment = 0;
  if (profile.isParagraph12AApplied && profile.debtReductionAmount && profile.debtReductionAssetCost) {
    const excess = profile.debtReductionAmount - profile.debtReductionAssetCost;
    if (excess > 0) {
      paragraph12aRecoupment = excess * cgtInclusion; // dynamic corporate capital gain inclusion rate
      grossIncome += paragraph12aRecoupment;
    }
  }

  // Phase 12: Section 10B Foreign Dividends Exemption (25/45 ratio or 100% participation exemption)
  let section10bExemption = 0;
  if (profile.isSection10BApplied && profile.foreignDividendsReceived) {
    if (profile.isForeignParticipationExemption) {
      section10bExemption = profile.foreignDividendsReceived; // 100% exemption
    } else {
      section10bExemption = profile.foreignDividendsReceived * (25 / 45); // Ratio-based exemption
    }
  }

  // Phase 12: Section 24J YTM Interest finance cost deduction
  let section24jDeduction = 0;
  if (profile.isSection24JApplied && profile.interestPrincipal && profile.interestRate) {
    section24jDeduction = profile.interestPrincipal * (profile.interestRate / 100);
  }

  // Phase 12: Section 11(gC) accelerated research physical asset write-off (50% Year 1)
  let section11gCAllowance = 0;
  if (profile.isSection11gCApplied && profile.researchEquipmentCost) {
    section11gCAllowance = profile.researchEquipmentCost * 0.50;
  }

  // Section 12BA: Renewable Energy Super-Allowance (Solar/Wind Generation)
  let section12BAAllowance = 0;
  if (profile.is12BAApplied && profile.solarSystemCost && profile.hasSolarCocInVault) {
    section12BAAllowance = profile.solarSystemCost * solarRate;
  }

  // Section 12H: Additional Learnership Allowance (SETA registered skills training)
  let section12HAllowance = 0;
  if (profile.is12HApplied && profile.hasSetaRegistrationInVault) {
    const isNqf1to6 = profile.learnershipNqfLevel !== 'NQF 7-10';
    const baseAllowance = isNqf1to6 ? 40000 : 20000;
    const disabilityAllowance = isNqf1to6 ? 60000 : 50000;

    const normalLearners = Math.max(0, (profile.learnersCount || 0) - (profile.disabledLearnersCount || 0));
    const disabledLearners = Math.min(profile.learnersCount || 0, profile.disabledLearnersCount || 0);

    // Annual training allowance
    const annualDeduction = (normalLearners * baseAllowance) + (disabledLearners * disabilityAllowance);
    // Completion allowance if successfully completed in current tax year
    const completionDeduction = profile.isLearnershipCompletedInYear
      ? (normalLearners * baseAllowance) + (disabledLearners * disabilityAllowance)
      : 0;

    section12HAllowance = annualDeduction + completionDeduction;
  }

  // Net Taxable Income (including S13sex, S11D, S24C, S24J, S11(gC), S12BA, S12H, and S10B)
  const finalCapitalAllowances = capitalAllowances + section13sexAllowance + section11gCAllowance + section12BAAllowance;
  const finalOperatingExpenses = operatingExpenses + section11dSuperDeduction + section24cDeduction + section24jDeduction + section10bExemption + section12HAllowance;

  const totalDeductions = finalOperatingExpenses + allowedRetirementDeduction + finalCapitalAllowances;
  const netTaxableIncome = Math.max(0, grossIncome - totalDeductions);

  // Normal Tax Engine (Checks if corporate entity & if SBC rules are active)
  let estimatedNormalTax = 0;
  const isCorporateSme = profile.entityType === 'Small Business SME (Pty Ltd)';
  
  if (isCorporateSme) {
    if (profile.isSbcApplied && profile.isSbcNaturalShareholding && profile.isSbcActiveIncome && (profile.sbcGrossIncome || grossIncome) <= sbcCap) {
      // Dynamic Section 12E SBC Progressive Rates
      const sbcBracket = sbcBrackets.find(b => netTaxableIncome <= b.limit) || sbcBrackets[sbcBrackets.length - 1];
      estimatedNormalTax = sbcBracket
        ? sbcBracket.base + Math.max(0, netTaxableIncome - sbcBracket.subtract) * sbcBracket.rate
        : netTaxableIncome * corporateRate;
    } else {
      // Dynamic Corporate Tax Rate
      estimatedNormalTax = netTaxableIncome * corporateRate;
    }
  } else {
    // Standard normal individual tax
    estimatedNormalTax = calculateSANormalTax(netTaxableIncome, rules);
  }

  // Medical Credits
  const medicalTaxCredits = calculateMedicalTaxCreditsAnnual(profile.medicalAidMembers, rules);

  // Section 6quat Foreign Tax Rebate (Limitation: (Foreign Income / Total Taxable Income) * Normal Tax)
  let section6quatRebate = 0;
  if (profile.is6quatApplied && profile.foreignTaxWithheldZAR && netTaxableIncome > 0 && estimatedNormalTax > 0) {
    const foreignIncome = profile.foreignTaxableIncome || profile.foreignDividendsReceived || 0;
    const max6quatRebate = (foreignIncome / Math.max(1, netTaxableIncome)) * estimatedNormalTax;
    section6quatRebate = Math.min(profile.foreignTaxWithheldZAR, max6quatRebate);
  }

  // Provisional Tax Already Paid (Simulated provisional 1st cycle advance)
  const provisionalTaxAlreadyPaid = grossIncome > 50000 ? 5000 : 0;

  // Net Tax Liability (Positive owe SARS, Negative safe refund expected)
  const netNormalTaxAfterCredits = isCorporateSme 
    ? Math.max(0, estimatedNormalTax - section6quatRebate)
    : Math.max(0, estimatedNormalTax - medicalTaxCredits - section6quatRebate);
  const netTaxLiabilityOrRefund = netNormalTaxAfterCredits - provisionalTaxAlreadyPaid;

  // Net VAT position
  const netVatDueOrRefund = outputVatCollected - inputVatClaimable;

  let projectionStatus: TaxCycleSnapshot['projectionStatus'] = 'On Track - Minor Liability';
  if (netTaxLiabilityOrRefund < 0 && netVatDueOrRefund < 0) {
    projectionStatus = 'Heading for Safe Refund';
  } else if (netTaxLiabilityOrRefund > 15000) {
    projectionStatus = 'Urgent Cash Flow Warning';
  }

  return {
    grossIncome: Number(grossIncome.toFixed(2)),
    operatingExpenses: Number(finalOperatingExpenses.toFixed(2)),
    retirementContributions: Number(allowedRetirementDeduction.toFixed(2)),
    capitalAllowances: Number(finalCapitalAllowances.toFixed(2)),
    netTaxableIncome: Number(netTaxableIncome.toFixed(2)),
    estimatedNormalTax: Number(estimatedNormalTax.toFixed(2)),
    medicalTaxCredits: Number(medicalTaxCredits.toFixed(2)),
    provisionalTaxAlreadyPaid: Number(provisionalTaxAlreadyPaid.toFixed(2)),
    netTaxLiabilityOrRefund: Number(netTaxLiabilityOrRefund.toFixed(2)),
    outputVatCollected: Number(outputVatCollected.toFixed(2)),
    inputVatClaimable: Number(inputVatClaimable.toFixed(2)),
    netVatDueOrRefund: Number(netVatDueOrRefund.toFixed(2)),
    projectionStatus,
  };
}

export function formatZAR(amount: number): string {
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString('en-ZA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return amount < 0 ? `-R ${formatted}` : `R ${formatted}`;
}

/**
 * SINGLE SOURCE OF TRUTH: Canonical VAT201 Calculation Engine (VAT Act 89 of 1991)
 * Used across Dashboard, VatFilingCenter, AutomatedIntegratedSystemHub, Server, and Exports.
 */
export interface Vat201CalculationInput {
  standardRatedSupplies: number;
  zeroRatedSupplies: number;
  exemptSupplies: number;
  inputCapitalGoods: number;
  inputOperationalGoods: number;
  apportionmentRatio: number; // 0..100
  badDebtRelief: number;
  customsVatPaid: number;
  vatRate?: number; // defaults to DEFAULT_TAX_RULES.vatRate (0.15)
}

export interface Vat201CalculationResult {
  standardRatedSupplies: number;
  zeroRatedSupplies: number;
  exemptSupplies: number;
  totalSupplies: number;
  outputStandardVat: number;
  totalOutputTax: number;
  inputCapitalGoods: number;
  inputOperationalGoods: number;
  allowableOperationalInput: number;
  badDebtRelief: number;
  customsVatPaid: number;
  totalInputTax: number;
  netVatPayableOrRefund: number;
  position: 'PAYABLE_TO_SARS' | 'REFUND_DUE_FROM_SARS';
  positionLabel: 'PAYABLE' | 'REFUND';
  vatRate: number;
}

export const DEFAULT_VAT201_INPUTS: Vat201CalculationInput = {
  standardRatedSupplies: 850000,
  zeroRatedSupplies: 120000,
  exemptSupplies: 45000,
  inputCapitalGoods: 18500,
  inputOperationalGoods: 64200,
  apportionmentRatio: 100,
  badDebtRelief: 3450,
  customsVatPaid: 7800,
  vatRate: DEFAULT_TAX_RULES.vatRate,
};

export function calculateVat201Totals(input: Partial<Vat201CalculationInput> = {}): Vat201CalculationResult {
  const merged = { ...DEFAULT_VAT201_INPUTS, ...input };
  const vatRate = merged.vatRate ?? DEFAULT_TAX_RULES.vatRate;
  const standardRatedSupplies = Number(merged.standardRatedSupplies) || 0;
  const zeroRatedSupplies = Number(merged.zeroRatedSupplies) || 0;
  const exemptSupplies = Number(merged.exemptSupplies) || 0;
  const inputCapitalGoods = Number(merged.inputCapitalGoods) || 0;
  const inputOperationalGoods = Number(merged.inputOperationalGoods) || 0;
  const badDebtRelief = Number(merged.badDebtRelief) || 0;
  const customsVatPaid = Number(merged.customsVatPaid) || 0;
  const clampedApportionment = Math.max(0, Math.min(100, Number(merged.apportionmentRatio ?? 100))) / 100;

  const totalSupplies = Math.round((standardRatedSupplies + zeroRatedSupplies + exemptSupplies) * 100) / 100;
  const outputStandardVat = Math.round(standardRatedSupplies * vatRate * 100) / 100;
  const totalOutputTax = outputStandardVat;
  const allowableOperationalInput = Math.round(inputOperationalGoods * clampedApportionment * 100) / 100;
  const totalInputTax = Math.round((inputCapitalGoods + allowableOperationalInput + badDebtRelief + customsVatPaid) * 100) / 100;
  const netVatPayableOrRefund = Math.round((totalOutputTax - totalInputTax) * 100) / 100;

  return {
    standardRatedSupplies,
    zeroRatedSupplies,
    exemptSupplies,
    totalSupplies,
    outputStandardVat,
    totalOutputTax,
    inputCapitalGoods,
    inputOperationalGoods,
    allowableOperationalInput,
    badDebtRelief,
    customsVatPaid,
    totalInputTax,
    netVatPayableOrRefund,
    position: netVatPayableOrRefund >= 0 ? 'PAYABLE_TO_SARS' : 'REFUND_DUE_FROM_SARS',
    positionLabel: netVatPayableOrRefund >= 0 ? 'PAYABLE' : 'REFUND',
    vatRate,
  };
}

/**
 * SINGLE SOURCE OF TRUTH: Canonical EMP501 Interim Reconciliation Engine (Period 202608)
 */
export interface Emp501MonthlyRecordInput {
  payeDeclared: number;
  sdlDeclared: number;
  uifDeclared: number;
  etiClaimed: number;
  paymentMade: number;
}

export interface Emp501CertificateInput {
  grossRemuneration?: number;
  payeWithheld: number;
  etiAmount?: number;
}

export interface Emp501TotalsResult {
  totalPaye: number;
  totalSdl: number;
  totalUif: number;
  totalEti: number;
  netLiability: number;
  totalPayments: number;
  paymentVariance: number;
  totalCertTax: number;
  totalCertGross: number;
  certVariance: number;
  isBalanced: boolean;
  isCertAligned: boolean;
}

export function calculateEmp501Totals(
  monthlyRecords: Emp501MonthlyRecordInput[] = [],
  certificates: Emp501CertificateInput[] = []
): Emp501TotalsResult {
  const round2 = (n: number) => Math.round(n * 100) / 100;
  const totalPaye = round2(monthlyRecords.reduce((acc, m) => acc + (Number(m.payeDeclared) || 0), 0));
  const totalSdl = round2(monthlyRecords.reduce((acc, m) => acc + (Number(m.sdlDeclared) || 0), 0));
  const totalUif = round2(monthlyRecords.reduce((acc, m) => acc + (Number(m.uifDeclared) || 0), 0));
  const totalEti = round2(monthlyRecords.reduce((acc, m) => acc + (Number(m.etiClaimed) || 0), 0));
  const netLiability = round2(totalPaye + totalSdl + totalUif - totalEti);
  const totalPayments = round2(monthlyRecords.reduce((acc, m) => acc + (Number(m.paymentMade) || 0), 0));
  const paymentVariance = round2(netLiability - totalPayments);

  const totalCertTax = round2(certificates.reduce((acc, c) => acc + (Number(c.payeWithheld) || 0), 0));
  const totalCertGross = round2(certificates.reduce((acc, c) => acc + (Number(c.grossRemuneration) || 0), 0));
  const certVariance = round2(totalPaye - totalCertTax);

  return {
    totalPaye,
    totalSdl,
    totalUif,
    totalEti,
    netLiability,
    totalPayments,
    paymentVariance,
    totalCertTax,
    totalCertGross,
    certVariance,
    isBalanced: Math.abs(paymentVariance) < 0.01,
    isCertAligned: Math.abs(certVariance) < 0.01,
  };
}
