import {
  TaxTransaction,
  UserTaxProfile,
  TaxCycleSnapshot,
} from '../types';
import {
  DEFAULT_TAX_RULES,
  DEFAULT_VAT201_INPUTS,
  Emp501TotalsResult,
  TaxRulesConfig,
  Vat201CalculationResult,
  calculateEmp501Totals,
  calculateVat201Totals,
  generateLiveTaxSnapshot,
} from './taxCalculations';
import {
  initialEmp201MonthlyRecords,
  initialEmp501InterimDeclaration,
  initialIrp5Certificates,
} from '../data/emp501Data';
import {
  maskCipcNumber,
  maskCompanyAddress,
  maskCompanyTaxRef,
  maskEmployeeExportName,
  maskEmployeeIdNumber,
  maskPayeNumber,
  maskSAId,
  maskSandboxBankAccount,
  maskSdlNumber,
  maskUifNumber,
  maskVatNumber,
  redactSandboxTextIdentifiers,
  sanitizeSandboxEmail,
} from './popiaMasking';
import { SANDBOX_SUPPORT_EMAIL } from './envConfig';

export type EightViewKey =
  | 'vat'
  | 'payroll'
  | 'provisional'
  | 'company_tax'
  | 'bookkeeping'
  | 'audit'
  | 'fintech'
  | 'popia';

export interface TrialBalanceLine {
  accountCode: string;
  accountName: string;
  accountClass: 'Asset' | 'Liability' | 'Revenue' | 'Expense' | 'Equity / Tax Control';
  debit: number;
  credit: number;
  sourceTxIds: string[];
}

export interface TransactionEightViewRow {
  tx: TaxTransaction;
  shortLabel: string;
  vatView: string;
  payrollView: string;
  provisionalView: string;
  companyTaxView: string;
  bookkeepingView: string;
  auditView: string;
  fintechView: string;
  popiaView: string;
}

export interface UnifiedEightViewsModel {
  coreTransactions: TaxTransaction[];
  snapshot: TaxCycleSnapshot;
  vat201Canonical: Vat201CalculationResult;
  vatFromTransactions: {
    outputVat: number;
    inputVatClaimable: number;
    netVat: number;
  };
  emp501Canonical: Emp501TotalsResult;
  emp501Period: string;
  trialBalanceLines: TrialBalanceLine[];
  trialBalanceTotalDebit: number;
  trialBalanceTotalCredit: number;
  isTrialBalanceBalanced: boolean;
  companyTaxReconciliation: {
    accountingNetProfit: number;
    nonDeductibleAddBacks: number;
    capitalAndRetirementAllowances: number;
    taxableIncomeFromSample: number;
    effectiveCorporateRate: number;
    estimatedCorporateTax: number;
    sbcTaxEstimate: number;
  };
  fintechSummary: {
    bankRails: string[];
    grossDigitalFlowZAR: number;
    flaggedMixedUseCount: number;
    carfCryptoEvents: number;
    platformFeedsCount: number;
  };
  popiaMasks: {
    label: string;
    category: string;
    maskedValue: string;
    rule: string;
  }[];
  perTransactionMatrix: TransactionEightViewRow[];
}

const CORE_MATCHERS = [
  { key: 'anglo', shortLabel: 'Anglo', match: (tx: TaxTransaction) => tx.id === 'tx-101' || /anglo/i.test(tx.description) },
  { key: 'dell', shortLabel: 'Dell', match: (tx: TaxTransaction) => tx.id === 'tx-102' || /dell/i.test(tx.description) },
  { key: 'allan_gray', shortLabel: 'Allan Gray', match: (tx: TaxTransaction) => tx.id === 'tx-103' || /allan\s*gray/i.test(tx.description) },
  { key: 'vodacom', shortLabel: 'Vodacom', match: (tx: TaxTransaction) => tx.id === 'tx-104' || /vodacom/i.test(tx.description) },
  { key: 'uber', shortLabel: 'Uber', match: (tx: TaxTransaction) => tx.id === 'tx-105' || /uber/i.test(tx.description) },
  { key: 'woolworths', shortLabel: 'Woolworths', match: (tx: TaxTransaction) => tx.id === 'tx-106' || /woolworths/i.test(tx.description) },
];

export function selectCoreSixTransactions(
  transactions: TaxTransaction[],
  fallbackPool: TaxTransaction[] = []
): TaxTransaction[] {
  const combined = [...transactions, ...fallbackPool];
  const selected: TaxTransaction[] = [];
  const usedIds = new Set<string>();

  for (const matcher of CORE_MATCHERS) {
    const found = combined.find((tx) => !usedIds.has(tx.id) && matcher.match(tx));
    if (found) {
      selected.push(found);
      usedIds.add(found.id);
    }
  }

  if (selected.length < 6) {
    for (const tx of transactions) {
      if (selected.length >= 6) break;
      if (!usedIds.has(tx.id)) {
        selected.push(tx);
        usedIds.add(tx.id);
      }
    }
  }

  return selected;
}

export function getShortVendorLabel(tx: TaxTransaction): string {
  for (const m of CORE_MATCHERS) {
    if (m.match(tx)) return m.shortLabel;
  }
  return tx.description.split(/[-–—]/)[0].trim().slice(0, 20) || tx.id;
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

/**
 * Derives all 8 compliance views strictly from the supplied transactions + canonical tax & POPIA engines.
 * Never alters or overrides existing VAT201 / EMP501 / LiveSnapshot calculation rules.
 */
export function buildUnifiedEightViewsModel(
  transactions: TaxTransaction[],
  profile: UserTaxProfile,
  rules: TaxRulesConfig = DEFAULT_TAX_RULES,
  isSandbox: boolean = true
): UnifiedEightViewsModel {
  const coreTransactions = transactions;

  // Profile stripped of unrelated static statutory overrides only if user wants transaction-only snapshot?
  // No — keep exact generateLiveTaxSnapshot(coreTransactions, [], profile, rules) so existing snapshot math stays 100% consistent!
  const snapshot = generateLiveTaxSnapshot(coreTransactions, [], profile, rules);
  const vat201Canonical = calculateVat201Totals({
    ...DEFAULT_VAT201_INPUTS,
    vatRate: rules.vatRate ?? DEFAULT_TAX_RULES.vatRate,
  });
  const emp501Canonical = calculateEmp501Totals(initialEmp201MonthlyRecords, initialIrp5Certificates);

  // Per-transaction VAT calculation strictly aligned with VAT Act rules
  let sampleOutputVat = 0;
  let sampleInputVat = 0;
  coreTransactions.forEach((tx) => {
    const apportion = Math.max(0, Math.min(1, (tx.deductiblePercentage || 0) / 100));
    if (tx.type === 'income' && tx.vatIncluded && profile.vatRegistered) {
      sampleOutputVat += tx.vatAmount;
    } else if ((tx.type === 'expense' || tx.type === 'asset') && tx.vatIncluded && profile.vatRegistered && tx.isDeductible) {
      sampleInputVat += tx.vatAmount * apportion;
    }
  });
  sampleOutputVat = round2(sampleOutputVat);
  sampleInputVat = round2(sampleInputVat);

  // Balanced Double-Entry Trial Balance strictly from the selected transactions
  const accountMap = new Map<string, TrialBalanceLine>();
  const postEntry = (
    accountCode: string,
    accountName: string,
    accountClass: TrialBalanceLine['accountClass'],
    debitAmt: number,
    creditAmt: number,
    txId: string
  ) => {
    const existing = accountMap.get(accountCode) || {
      accountCode,
      accountName,
      accountClass,
      debit: 0,
      credit: 0,
      sourceTxIds: [],
    };
    existing.debit = round2(existing.debit + debitAmt);
    existing.credit = round2(existing.credit + creditAmt);
    if (!existing.sourceTxIds.includes(txId)) {
      existing.sourceTxIds.push(txId);
    }
    accountMap.set(accountCode, existing);
  };

  let accountingRevenueExVat = 0;
  let accountingOperatingCostsExVat = 0;
  let nonDeductibleAddBacks = 0;
  let capitalAndRetirementAllowances = 0;

  coreTransactions.forEach((tx) => {
    const bankCode = tx.bankAccountSource.toLowerCase().includes('nedbank') ? '1020' : '1010';
    const bankName = tx.bankAccountSource.toLowerCase().includes('nedbank')
      ? 'Bank: Nedbank Corporate Current'
      : 'Bank: FNB Business Current';

    const vatAmt = tx.vatIncluded ? tx.vatAmount : 0;
    const netExVat = round2(tx.amount - vatAmt);

    if (tx.type === 'income') {
      postEntry(bankCode, bankName, 'Asset', tx.amount, 0, tx.id);
      postEntry('4000', 'Consulting & Retainer Revenue (Ex-VAT)', 'Revenue', 0, netExVat, tx.id);
      if (vatAmt > 0) {
        postEntry('2100', 'SARS Output VAT Control (Box 1/4)', 'Liability', 0, vatAmt, tx.id);
      }
      accountingRevenueExVat = round2(accountingRevenueExVat + netExVat);
    } else if (tx.type === 'asset') {
      postEntry('1500', 'Computer & Office Equipment (Cost Ex-VAT)', 'Asset', netExVat, 0, tx.id);
      if (vatAmt > 0 && tx.isDeductible) {
        postEntry('2110', 'SARS Input VAT Control (Box 14/15)', 'Asset', vatAmt, 0, tx.id);
      }
      postEntry(bankCode, bankName, 'Asset', 0, tx.amount, tx.id);
      capitalAndRetirementAllowances = round2(capitalAndRetirementAllowances + netExVat);
    } else if (tx.type === 'investment') {
      postEntry('1600', 'Retirement Annuity Plan (Allan Gray §11F)', 'Asset', tx.amount, 0, tx.id);
      postEntry(bankCode, bankName, 'Asset', 0, tx.amount, tx.id);
      capitalAndRetirementAllowances = round2(capitalAndRetirementAllowances + tx.amount);
    } else {
      const apportion = Math.max(0, Math.min(1, (tx.deductiblePercentage || 0) / 100));
      const deductibleVat = tx.isDeductible && vatAmt > 0 ? round2(vatAmt * apportion) : 0;
      const nonClaimableVat = round2(vatAmt - deductibleVat);
      const expenseExClaimableVat = round2(tx.amount - deductibleVat);

      if (!tx.isDeductible) {
        postEntry('5900', 'Meals & Entertainment (Non-Deductible §23(c))', 'Expense', tx.amount, 0, tx.id);
        nonDeductibleAddBacks = round2(nonDeductibleAddBacks + tx.amount);
      } else if (tx.category.toLowerCase().includes('telecom')) {
        const businessPart = round2(expenseExClaimableVat * apportion);
        const privatePart = round2(expenseExClaimableVat - businessPart);
        postEntry('5210', 'Telecommunications (Business 80% §11(a))', 'Expense', businessPart, 0, tx.id);
        if (privatePart > 0) {
          postEntry('5910', 'Telecommunications (Private 20% §23(b)/(g))', 'Expense', privatePart, 0, tx.id);
          nonDeductibleAddBacks = round2(nonDeductibleAddBacks + privatePart);
        }
      } else if (tx.category.toLowerCase().includes('travel')) {
        postEntry('5310', 'Business Travel & Transport (§11(a))', 'Expense', expenseExClaimableVat, 0, tx.id);
      } else {
        postEntry('5400', 'General Operating Expenses (§11(a))', 'Expense', expenseExClaimableVat, 0, tx.id);
      }

      if (deductibleVat > 0) {
        postEntry('2110', 'SARS Input VAT Control (Box 14/15)', 'Asset', deductibleVat, 0, tx.id);
      }
      if (nonClaimableVat > 0 && !tx.isDeductible) {
        // already included in 5900 full gross tx.amount
      }
      postEntry(bankCode, bankName, 'Asset', 0, tx.amount, tx.id);
      accountingOperatingCostsExVat = round2(accountingOperatingCostsExVat + expenseExClaimableVat);
    }
  });

  const trialBalanceLines = Array.from(accountMap.values()).sort((a, b) =>
    a.accountCode.localeCompare(b.accountCode)
  );
  const trialBalanceTotalDebit = round2(trialBalanceLines.reduce((s, r) => s + r.debit, 0));
  const trialBalanceTotalCredit = round2(trialBalanceLines.reduce((s, r) => s + r.credit, 0));
  const isTrialBalanceBalanced = Math.abs(trialBalanceTotalDebit - trialBalanceTotalCredit) < 0.01;

  // IT14 / ITR14 sample reconciliation
  const accountingNetProfit = round2(accountingRevenueExVat - accountingOperatingCostsExVat);
  const taxableIncomeFromSample = Math.max(
    0,
    round2(accountingNetProfit + nonDeductibleAddBacks - capitalAndRetirementAllowances)
  );
  const effectiveCorporateRate = rules.corporateTaxRate ?? DEFAULT_TAX_RULES.corporateTaxRate ?? 0.27;
  const estimatedCorporateTax = round2(taxableIncomeFromSample * effectiveCorporateRate);

  const sbcBrackets = rules.sbcBrackets || DEFAULT_TAX_RULES.sbcBrackets!;
  const matchedSbc =
    sbcBrackets.find((b) => taxableIncomeFromSample <= b.limit) || sbcBrackets[sbcBrackets.length - 1];
  const sbcTaxEstimate = matchedSbc
    ? round2(matchedSbc.base + Math.max(0, taxableIncomeFromSample - matchedSbc.subtract) * matchedSbc.rate)
    : estimatedCorporateTax;

  // Fintech rail telemetry
  const bankRails = Array.from(new Set(coreTransactions.map((t) => t.bankAccountSource)));
  const grossDigitalFlowZAR = round2(coreTransactions.reduce((s, t) => s + t.amount, 0));
  const flaggedMixedUseCount = coreTransactions.filter((t) => t.status === 'flagged_mixed_use').length;

  // POPIA Masking Showcase
  const sampleEmployee = initialIrp5Certificates[0];
  const popiaMasks = [
    {
      label: 'Company VAT Registration',
      category: 'VAT201 / Taxpayer Profile',
      maskedValue: `VAT ${maskVatNumber(profile.vatNumber || '4910284910', isSandbox)}`,
      rule: 'VAT **** + last 4 digits',
    },
    {
      label: 'Income Tax Reference',
      category: 'IRP6 / IT14 / ITA34',
      maskedValue: maskCompanyTaxRef(profile.sarsTaxNumber || '9304318273', isSandbox),
      rule: '**** + last 4 digits',
    },
    {
      label: 'CIPC Registration',
      category: 'Company Registry',
      maskedValue: maskCipcNumber(profile.registrationNumber || '2026/707498/07', isSandbox),
      rule: '****/07 suffix only',
    },
    {
      label: 'PAYE / SDL / UIF Numbers',
      category: 'EMP201 / EMP501',
      maskedValue: `PAYE ${maskPayeNumber(profile.payeNumber || '7910284910', isSandbox)} · SDL ${maskSdlNumber(initialEmp501InterimDeclaration.sdlReferenceNumber, isSandbox)} · UIF ${maskUifNumber(initialEmp501InterimDeclaration.uifReferenceNumber, isSandbox)}`,
      rule: '**** + last 4 characters',
    },
    {
      label: 'Director / Taxpayer SA ID',
      category: 'POPIA §19 Identity',
      maskedValue: maskSAId(profile.idNumber),
      rule: 'Never exposed in plaintext UI',
    },
    {
      label: 'Employee IRP5 Identity',
      category: 'EMP501 Exports',
      maskedValue: `${maskEmployeeExportName(sampleEmployee?.employeeName || 'Nokuthula Dlamini', isSandbox)} (${maskEmployeeIdNumber(sampleEmployee?.employeeIdNumber || '9201015000081', isSandbox)})`,
      rule: 'First Name + Initial · ****** + last 4',
    },
    {
      label: 'Bank & Contact Channels',
      category: 'Fintech Rails / Support',
      maskedValue: `${maskSandboxBankAccount('62819402841', isSandbox)} · ${isSandbox ? SANDBOX_SUPPORT_EMAIL : sanitizeSandboxEmail(profile.email, false)}`,
      rule: 'Bank ****last4 · Domain support email',
    },
    {
      label: 'Physical Address',
      category: 'Company Profile',
      maskedValue: maskCompanyAddress('140 West Street, Sandton, Johannesburg, 2196', isSandbox),
      rule: 'Street redacted under POPIA §19',
    },
  ];

  // Build 8-view breakdown row for each of the transactions
  const perTransactionMatrix: TransactionEightViewRow[] = coreTransactions.map((tx) => {
    const shortLabel = getShortVendorLabel(tx);
    const vatAmt = tx.vatIncluded ? tx.vatAmount : 0;
    const netExVat = round2(tx.amount - vatAmt);
    const apportion = Math.max(0, Math.min(1, (tx.deductiblePercentage || 0) / 100));

    let vatView = 'Exempt / Zero VAT (R 0.00)';
    let payrollView = 'No direct EMP201 payroll withholding impact';
    let provisionalView = `Included in IRP6 basis (${tx.sarsSection})`;
    let companyTaxView = `${tx.deductiblePercentage}% IT14 tax treatment`;
    let bookkeepingView = `${tx.bankAccountSource} double-entry posted`;
    let auditView = 'Standard invoice retention (5 years TAA §29)';
    let fintechView = `Settled via ${tx.bankAccountSource} feed`;
    const popiaView = redactSandboxTextIdentifiers(`${shortLabel}: Bank ****${tx.bankAccountSource.includes('Nedbank') ? '2841' : '4910'}`, isSandbox);

    if (/anglo/i.test(tx.description)) {
      vatView = `Output VAT R ${vatAmt.toFixed(2)} (Box 1/4 Standard 15%)`;
      payrollView = 'Revenue funding payroll pool (no PAYE withheld on B2B fee)';
      provisionalView = `+R ${netExVat.toFixed(2)} Gross Income (IRP6 Period 1/2 basis)`;
      companyTaxView = `IT14 Gross Income §1 (+R ${netExVat.toFixed(2)} Ex-VAT)`;
      bookkeepingView = `Dr FNB R ${tx.amount.toFixed(2)} / Cr Revenue R ${netExVat.toFixed(2)} & Output VAT R ${vatAmt.toFixed(2)}`;
      auditView = 'Tax invoice issued under VAT Act §20(4) (>R5,000)';
      fintechView = 'EFT settlement via FNB Open Banking API rail';
    } else if (/dell/i.test(tx.description)) {
      vatView = `Capital Input VAT R ${vatAmt.toFixed(2)} Claimable (Box 14)`;
      payrollView = 'Tool-of-trade asset allocation (not a Seventh Schedule fringe benefit)';
      provisionalView = `-R ${netExVat.toFixed(2)} Capital Allowance (§11(e)/§12B)`;
      companyTaxView = `IT14 100% SBC write-off / wear-and-tear §11(e) (-R ${netExVat.toFixed(2)})`;
      bookkeepingView = `Dr Asset R ${netExVat.toFixed(2)} & Input VAT R ${vatAmt.toFixed(2)} / Cr FNB R ${tx.amount.toFixed(2)}`;
      auditView = 'Serial-numbered invoice & Fixed Asset Register proof';
      fintechView = 'Card/EFT hardware procurement tracked in Asset Subledger';
    } else if (/allan\s*gray/i.test(tx.description)) {
      vatView = 'Exempt Financial Service (VAT Act §12(a) — R 0.00)';
      payrollView = 'IRP5 Code 4006 / Employer-employee RA §11F payroll deduction benchmark';
      provisionalView = `-R ${tx.amount.toFixed(2)} §11F Retirement Deduction (27.5% cap check)`;
      companyTaxView = 'IT14 Employer fund / §11F retirement contribution reconciliation';
      bookkeepingView = `Dr Retirement Contribution R ${tx.amount.toFixed(2)} / Cr Nedbank R ${tx.amount.toFixed(2)}`;
      auditView = 'IT3(f) / Allan Gray §11F Contribution Certificate required';
      fintechView = 'Automated wealth-platform debit order feed (Nedbank → Allan Gray)';
    } else if (/vodacom/i.test(tx.description)) {
      const claimableVat = round2(vatAmt * apportion);
      const deductibleCost = round2((tx.amount - claimableVat) * apportion);
      vatView = `Input VAT R ${claimableVat.toFixed(2)} (80% of R ${vatAmt.toFixed(2)} — Box 15)`;
      payrollView = '80% business data; 20% private fringe apportionment (IN 47)';
      provisionalView = `-R ${deductibleCost.toFixed(2)} §11(a) Deductible Telecoms (80%)`;
      companyTaxView = `IT14 §11(a) 80% deduction; 20% private portion added back (§23(b)/(g))`;
      bookkeepingView = `Dr Telecoms 80%/20% & Input VAT R ${claimableVat.toFixed(2)} / Cr FNB R ${tx.amount.toFixed(2)}`;
      auditView = 'Requires Interpretation Note 47 floorplan / usage log substantiation';
      fintechView = 'Recurring telco debit rail supporting cloud & API uptime';
    } else if (/uber/i.test(tx.description)) {
      vatView = 'Exempt Public Passenger Transport (VAT Act §12(g) — R 0.00)';
      payrollView = 'Reimbursive client travel vs §8(1)(b) travel allowance (Code 3701/3702)';
      provisionalView = `-R ${tx.amount.toFixed(2)} §11(a) Local Business Travel`;
      companyTaxView = `IT14 100% Deductible Travel Expense §11(a) (-R ${tx.amount.toFixed(2)})`;
      bookkeepingView = `Dr Travel Expense R ${tx.amount.toFixed(2)} / Cr FNB R ${tx.amount.toFixed(2)}`;
      auditView = 'Corroborate with Vault Logbook #789 & ADR1 Source Code 4015 proof';
      fintechView = 'Digital mobility platform API e-receipt ingestion';
    } else if (/woolworths/i.test(tx.description)) {
      vatView = `Input VAT DENIED (R 0.00 of R ${vatAmt.toFixed(2)} — VAT Act §17(2)(a))`;
      payrollView = 'Flagged: Seventh Schedule ¶2(c) taxable meal benefit if staff-related';
      provisionalView = 'R 0.00 Excluded from IRP6 deductions (§23(c) / flagged mixed-use)';
      companyTaxView = `IT14 Permanent Tax Add-Back (+R ${tx.amount.toFixed(2)} under §23(c))`;
      bookkeepingView = `Dr Non-Deductible Entertainment R ${tx.amount.toFixed(2)} / Cr Nedbank R ${tx.amount.toFixed(2)}`;
      auditView = 'Pre-Audit Shield Flagged (prevents SARS understatement penalty §222)';
      fintechView = 'Merchant MCC 5411 / Café anomaly trigger in mixed-use classifier';
    }

    return {
      tx,
      shortLabel,
      vatView,
      payrollView,
      provisionalView,
      companyTaxView,
      bookkeepingView,
      auditView,
      fintechView,
      popiaView,
    };
  });

  return {
    coreTransactions,
    snapshot,
    vat201Canonical,
    vatFromTransactions: {
      outputVat: sampleOutputVat,
      inputVatClaimable: sampleInputVat,
      netVat: round2(sampleOutputVat - sampleInputVat),
    },
    emp501Canonical,
    emp501Period: initialEmp501InterimDeclaration.reconciliationPeriod,
    trialBalanceLines,
    trialBalanceTotalDebit,
    trialBalanceTotalCredit,
    isTrialBalanceBalanced,
    companyTaxReconciliation: {
      accountingNetProfit,
      nonDeductibleAddBacks,
      capitalAndRetirementAllowances,
      taxableIncomeFromSample,
      effectiveCorporateRate,
      estimatedCorporateTax,
      sbcTaxEstimate,
    },
    fintechSummary: {
      bankRails,
      grossDigitalFlowZAR,
      flaggedMixedUseCount,
      carfCryptoEvents: 0,
      platformFeedsCount: coreTransactions.length,
    },
    popiaMasks,
    perTransactionMatrix,
  };
}
