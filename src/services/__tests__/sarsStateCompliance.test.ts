import { describe, expect, it } from 'vitest';
import {
  initialInvoices,
  initialTaxProfile,
  initialTransactions,
} from '../../data/mockData';
import {
  Emp201MonthlyRecord,
  InvoiceRecord,
  Irp5CertificateRecord,
  TaxTransaction,
  UserTaxProfile,
} from '../../types';
import {
  calculateVat201Totals,
  DEFAULT_VAT201_INPUTS,
  generateLiveTaxSnapshot,
} from '../../utils/taxCalculations';
import {
  buildSarsStateUnifiedModel,
  CANONICAL_MASKED_TAX_REF,
  SANDBOX_BANNER_TEXT,
} from '../../utils/sarsStateComplianceEngine';

const TEST_PROFILE: UserTaxProfile = {
  ...initialTaxProfile,
  name: 'Apex Precision (Pty) Ltd',
  sarsTaxNumber: '9012342914',
  vatRegistered: true,
  vatNumber: '4012342914',
  payeNumber: '7012342914',
  registrationNumber: '2026/001234/07',
  taxBracketRate: 0.27,
  ficaStatus: 'Verified',
};

const TEST_TRANSACTIONS: TaxTransaction[] = [
  {
    id: 'tx-rev-1',
    date: '2026-05-01',
    description: 'Consulting Services Revenue',
    amount: 500000,
    type: 'income',
    category: 'Operations',
    vatIncluded: true,
    vatAmount: 65217.39,
    sarsSection: 'Section 1 Gross Income',
    isDeductible: false,
    deductiblePercentage: 0,
    taxPositionImpactZAR: 135000,
    explanation: 'Taxable revenue under Section 1.',
    status: 'classified',
  },
  {
    id: 'tx-ent-1',
    date: '2026-05-12',
    description: 'Woolworths Client Hospitality Lunch',
    amount: 1450,
    type: 'expense',
    category: 'Entertainment',
    vatIncluded: true,
    vatAmount: 189.13,
    sarsSection: 'Section 11(a)',
    isDeductible: true,
    deductiblePercentage: 100,
    taxPositionImpactZAR: -391.5,
    explanation: 'Entertainment VAT input blocked per Section 17(2).',
    status: 'classified',
  },
];

const TEST_INVOICES: InvoiceRecord[] = [
  {
    id: 'inv-1',
    supplierName: 'Apex Precision (Pty) Ltd',
    vatNumber: '4012342914',
    invoiceNumber: 'INV-2026-001',
    date: '2026-05-01',
    category: 'Operations',
    totalAmount: 115000,
    vatAmount: 15000,
    netAmount: 100000,
    sarsSection: 'Section 16(3)',
    isVatClaimable: true,
    isDeductible: true,
    explanation: 'Standard-rated supplier tax invoice',
    confidence: 0.99,
    syncedToSarsReport: true,
  },
];

const TEST_EMP201: Emp201MonthlyRecord[] = [
  {
    monthKey: '08',
    monthLabel: 'August 2026',
    payeDeclared: 20000,
    sdlDeclared: 1000,
    uifDeclared: 2000,
    etiClaimed: 0,
    netLiability: 23000,
    paymentMade: 23000,
    paymentDate: '2026-09-04',
    paymentReferenceNumber: 'PRN-202608-001',
    variance: 0,
    status: 'BALANCED',
  },
];

const TEST_IRP5: Irp5CertificateRecord[] = [
  {
    id: 'irp5-1',
    certificateNumber: 'IRP5-2026-001',
    employeeName: 'A. Taxpayer',
    employeeIdNumber: 'TOK_RSA_ID_XXXXXX_XXX_001',
    taxNumber: '****2914',
    employmentPeriod: '2026/03/01 - 2026/08/31',
    grossRemuneration: 100000,
    payeWithheld: 20000,
    uifContribution: 2000,
    etiClaimed: 0,
    certificateType: 'IRP5',
    isValidated: true,
  },
];

describe('SARS & State Compliance Unified Engine (One Ledger)', () => {
  it('starts with an empty live workspace ledger and zero demo test data', () => {
    expect(initialTransactions).toEqual([]);
    expect(initialInvoices).toEqual([]);
    expect(initialTaxProfile.name).toBe('Primary Taxpayer Workspace');

    const emptySnapshot = generateLiveTaxSnapshot(
      initialTransactions,
      initialInvoices,
      initialTaxProfile
    );
    expect(emptySnapshot.grossIncome).toBe(0);
    expect(emptySnapshot.netTaxableIncome).toBe(0);
  });

  it('aligns IT14, VAT201, EMP201, EMP501/IRP5, Payslip & COIDA directly with Cockpit & masks all refs as ****2914', () => {
    const liveSnapshot = generateLiveTaxSnapshot(
      TEST_TRANSACTIONS,
      TEST_INVOICES,
      TEST_PROFILE
    );
    const vatRate = DEFAULT_VAT201_INPUTS.vatRate;
    const expectedVat = calculateVat201Totals({
      standardRatedSupplies: Math.round((liveSnapshot.outputVatCollected / vatRate) * 100) / 100,
      zeroRatedSupplies: 0,
      exemptSupplies: 0,
      inputCapitalGoods: 0,
      inputOperationalGoods: liveSnapshot.inputVatClaimable,
      apportionmentRatio: 100,
      badDebtRelief: 0,
      customsVatPaid: 0,
      vatRate,
    });

    const model = buildSarsStateUnifiedModel({
      profile: TEST_PROFILE,
      transactions: TEST_TRANSACTIONS,
      invoices: TEST_INVOICES,
      liveSnapshot,
      emp201Records: TEST_EMP201,
      irp5Certificates: TEST_IRP5,
    });

    expect(model.companyName).toBe('Apex Precision (Pty) Ltd');
    expect(SANDBOX_BANNER_TEXT).toBe('DRAFTS ONLY, NOT SARS / CIPC accredited.');
    expect(Object.values(model.maskedTaxRefs).every((v) => v === CANONICAL_MASKED_TAX_REF)).toBe(
      true
    );
    expect(model.dashboardItems.length).toBe(10);

    // One App, One Ledger, Many Views: Zero alignment errors & exact matches
    expect(model.alignmentErrors).toEqual([]);
    expect(model.it14.grossIncome).toBe(liveSnapshot.grossIncome);
    expect(model.it14.taxableIncome).toBe(liveSnapshot.netTaxableIncome);
    expect(model.vat201.netVatPayableOrRefund).toBe(expectedVat.netVatPayableOrRefund);

    // Woolworths R1,450 Section 17(2) entertainment block enforced
    expect(model.vat201.entertainmentBlockedAmount).toBe(1450);
    expect(model.vat201.entertainmentBlockedMessage).toBe('Blocked: Section 17(2)');

    // EMP501 vs IRP5 reconciliation must balance (0 difference)
    expect(model.emp501.differencePaye).toBe(0);
    expect(model.emp501.statusLabel).toBe('Balanced');
    expect(model.emp501.isBalanced).toBe(true);
  });

  it('flags red ALIGNMENT ERROR and Section 89quat warnings on discrepancies', () => {
    const liveSnapshot = generateLiveTaxSnapshot(
      TEST_TRANSACTIONS,
      TEST_INVOICES,
      TEST_PROFILE
    );

    const model = buildSarsStateUnifiedModel({
      profile: TEST_PROFILE,
      transactions: TEST_TRANSACTIONS,
      invoices: TEST_INVOICES,
      liveSnapshot,
      emp201Records: TEST_EMP201,
      irp5Certificates: TEST_IRP5,
      overrides: {
        irp5TestAdjustment: -2500,
        irp6FirstEstimate: 100,
        irp6SecondEstimate: 100,
      },
    });

    expect(model.emp501.isBalanced).toBe(false);
    expect(model.emp501.statusLabel).toBe('Does not balance');
    expect(model.alignmentErrors.some((e) => e.message.includes('ALIGNMENT ERROR:'))).toBe(true);
    if (model.irp6.projectedAnnualTaxLiability > 300) {
      expect(model.irp6.isUnderestimatedSection89quat).toBe(true);
      expect(model.irp6.underestimationWarning).toContain('Section 89quat');
    }
  });
});
