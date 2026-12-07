import { describe, expect, it } from 'vitest';
import {
  initialInvoices,
  initialTaxProfile,
  initialTransactions,
} from '../../data/mockData';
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

describe('SARS & State Compliance Unified Engine (One Ledger)', () => {
  it('aligns IT14, VAT201, EMP201, EMP501/IRP5, Payslip & COIDA directly with Cockpit & masks all refs as ****2914', () => {
    const liveSnapshot = generateLiveTaxSnapshot(
      initialTransactions,
      initialInvoices,
      initialTaxProfile
    );
    const canonicalVat = calculateVat201Totals(DEFAULT_VAT201_INPUTS);

    const model = buildSarsStateUnifiedModel({
      profile: initialTaxProfile,
      transactions: initialTransactions,
      invoices: initialInvoices,
      liveSnapshot,
    });

    expect(model.companyName).toBe('Ilitha Fintech Operations (Pty) Ltd');
    expect(SANDBOX_BANNER_TEXT).toBe(
      'SANDBOX SIMULATION - NOT LODGED WITH SARS - TEST DATA ONLY - REQUIRES PRACTITIONER REVIEW'
    );
    expect(Object.values(model.maskedTaxRefs).every((v) => v === CANONICAL_MASKED_TAX_REF)).toBe(
      true
    );
    expect(model.dashboardItems.length).toBe(10);

    // One App, One Ledger, Many Views: Zero alignment errors & exact matches
    expect(model.alignmentErrors).toEqual([]);
    expect(model.it14.grossIncome).toBe(liveSnapshot.grossIncome);
    expect(model.it14.taxableIncome).toBe(liveSnapshot.netTaxableIncome);
    expect(model.vat201.netVatPayableOrRefund).toBe(canonicalVat.netVatPayableOrRefund);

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
      initialTransactions,
      initialInvoices,
      initialTaxProfile
    );

    const model = buildSarsStateUnifiedModel({
      profile: initialTaxProfile,
      transactions: initialTransactions,
      invoices: initialInvoices,
      liveSnapshot,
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
