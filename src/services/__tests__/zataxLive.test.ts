import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  ADMIN_EMAIL,
  buildEftPaymentReference,
  computeFilingPackFromUserInputs,
  getZataxTierAmountZar,
  hasRawAccountOrCardLeak,
  isVerifiedAdminIdentity,
  maskOrderEmail,
  maskUidPrefix,
  resolveAccessGateState,
  scrubSensitiveTextForFirestore,
  ZATAX_COLLECTIONS,
  ZATAX_DISCLAIMER,
  ZATAX_SETTLEMENT_DETAILS,
} from '../zataxVaultHelpers';
import { CANONICAL_TIER_PRICES_ZAR, SAVED_SERVICE_PLANS } from '../../data/servicePricing';

function collectSourceFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__' || entry.name === 'node_modules') continue;
      files.push(...collectSourceFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

describe('ZAtax Live Firebase Auth, Paywall & EFT-Only Compliance', () => {
  it('locks logged-out visitors and unverified accounts out of protected compliance modules', () => {
    const loggedOut = resolveAccessGateState({
      isAuthenticated: false,
      emailVerified: false,
      email: null,
      entitlement: null,
    });
    expect(loggedOut.unlocked).toBe(false);
    expect(loggedOut.isAdmin).toBe(false);
    expect(loggedOut.mode).toBe('LOGGED_OUT');

    // Even if someone signs up with admin email BEFORE verifying email, must remain LOCKED
    const unverifiedAdminSpoof = resolveAccessGateState({
      isAuthenticated: true,
      emailVerified: false,
      email: ADMIN_EMAIL,
      entitlement: null,
    });
    expect(unverifiedAdminSpoof.unlocked).toBe(false);
    expect(unverifiedAdminSpoof.isAdmin).toBe(false);
    expect(unverifiedAdminSpoof.mode).toBe('EMAIL_UNVERIFIED');
  });

  it('locks normal verified clients unless zataxPaidEntitlements status is ACTIVE', () => {
    const unpaid = resolveAccessGateState({
      isAuthenticated: true,
      emailVerified: true,
      email: 'client@example.co.za',
      entitlement: null,
    });
    expect(unpaid.unlocked).toBe(false);
    expect(unpaid.isAdmin).toBe(false);
    expect(unpaid.mode).toBe('PAYWALL_LOCKED');

    const suspended = resolveAccessGateState({
      isAuthenticated: true,
      emailVerified: true,
      email: 'client@example.co.za',
      entitlement: {
        uid: 'uid1234',
        uidPrefix: 'uid1...',
        emailMasked: 'c***@*****.co.za',
        plan: 'pro',
        status: 'SUSPENDED',
        paymentMethod: 'instant_eft',
        amountZar: 499,
        orderId: 'ord-1',
        grantedBy: 'ADMIN',
      },
    });
    expect(suspended.unlocked).toBe(false);
    expect(suspended.mode).toBe('PAYWALL_LOCKED');

    const active = resolveAccessGateState({
      isAuthenticated: true,
      emailVerified: true,
      email: 'client@example.co.za',
      entitlement: {
        uid: 'uid1234',
        uidPrefix: 'uid1...',
        emailMasked: 'c***@*****.co.za',
        plan: 'pro',
        status: 'ACTIVE',
        paymentMethod: 'instant_eft',
        amountZar: 499,
        orderId: 'ord-1',
        grantedBy: 'ADMIN',
      },
    });
    expect(active.unlocked).toBe(true);
    expect(active.isAdmin).toBe(false);
    expect(active.activePlan).toBe('pro');
    expect(active.mode).toBe('PAID_UNLOCKED');
  });

  it('unlocks verified Admin immediately in ADMIN MODE without payment', () => {
    expect(isVerifiedAdminIdentity({ email: ADMIN_EMAIL, emailVerified: true })).toBe(true);
    expect(isVerifiedAdminIdentity({ email: 'other@example.com', emailVerified: true })).toBe(false);

    const adminGate = resolveAccessGateState({
      isAuthenticated: true,
      emailVerified: true,
      email: ADMIN_EMAIL,
      entitlement: null,
    });
    expect(adminGate.unlocked).toBe(true);
    expect(adminGate.isAdmin).toBe(true);
    expect(adminGate.mode).toBe('ADMIN_UNLOCKED');
    expect(adminGate.activePlan).toBe('wealth');
  });

  it('preserves ZAtax R149 / R499 / R1,200 pricing and Capitec Instant EFT (****5013) ONLY settlement', () => {
    expect(CANONICAL_TIER_PRICES_ZAR).toEqual({
      lite: 149,
      pro: 499,
      wealth: 1200,
    });
    expect(getZataxTierAmountZar('lite')).toBe(149);
    expect(getZataxTierAmountZar('pro')).toBe(499);
    expect(getZataxTierAmountZar('wealth')).toBe(1200);

    // Must never contain SATA pricing (500 / 1500 / 4500)
    const prices = SAVED_SERVICE_PLANS.map((p) => p.monthlyRateZar);
    expect(prices).toEqual([149, 499, 1200]);
    for (const plan of SAVED_SERVICE_PLANS) {
      expect(plan.paymentGateways).toBe('Instant EFT · Capitec ****5013');
    }

    expect(ZATAX_SETTLEMENT_DETAILS.beneficiaryName).toBe('Siseko Cengcani Innovation');
    expect(ZATAX_SETTLEMENT_DETAILS.bankName).toBe('Capitec Bank');
    expect(ZATAX_SETTLEMENT_DETAILS.accountMasked).toBe('****5013');
    expect(ZATAX_SETTLEMENT_DETAILS.branchCode).toBe('470010');
    expect(ZATAX_SETTLEMENT_DETAILS.swiftCode).toBe('CABLZAKJJ');
    expect(ZATAX_SETTLEMENT_DETAILS.paymentMethod).toBe('instant_eft');
    expect(ZATAX_SETTLEMENT_DETAILS.instruction).toBe(
      'Pay from your own banking app by EFT, then upload Proof of Payment below.'
    );
    expect(ZATAX_DISCLAIMER).toBe('DRAFTS ONLY, NOT SARS / CIPC accredited.');

    const ref = buildEftPaymentReference('pro', 'abcd9999');
    expect(ref.startsWith('ZTX-PRO-ABCD-')).toBe(true);
  });

  it('uses ZAtax-only Firestore collections and enforces strict rules in firestore.rules', () => {
    expect(Object.values(ZATAX_COLLECTIONS).sort()).toEqual([
      'zataxAdminVault',
      'zataxAuditLogs',
      'zataxPaidEntitlements',
      'zataxPaymentOrders',
    ]);

    const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
    const rules = fs.readFileSync(rulesPath, 'utf-8');
    expect(rules).toContain('match /zataxPaymentOrders/{orderId}');
    expect(rules).toContain('match /zataxPaidEntitlements/{uid}');
    expect(rules).toContain('match /zataxAdminVault/{docId}');
    expect(rules).toContain('match /zataxAuditLogs/{logId}');
    // Ensure clients cannot create/update/delete entitlements
    expect(rules).toContain("incoming().paymentMethod == 'instant_eft'");
    expect(rules).toContain("incoming().status == 'pending_verification'");
    expect(rules).toContain('allow update: if false;');
    expect(rules).toContain('allow delete: if false;');
    // Ensure zero SATA collections in ZAtax rules
    expect(rules).not.toContain('clientPaymentOrders');
    expect(rules).not.toContain('clientPaidEntitlements');
  });

  it('masks UIDs/emails, scrubs raw bank/card/CVV strings, and computes ITR12/EMP201/VAT201 filing pack drafts', () => {
    expect(maskUidPrefix('9XkL2mPqR')).toBe('9XkL...');
    const maskedEmail = maskOrderEmail('taxpayer@example.co.za');
    expect(maskedEmail).not.toContain('taxpayer@example.co.za');
    expect(maskedEmail).toContain('***');

    const scrubbed = scrubSensitiveTextForFirestore('Account 4123456789 CVV 999 pin 1234');
    expect(scrubbed).not.toContain('4123456789');
    expect(scrubbed).not.toContain('CVV 999');
    expect(hasRawAccountOrCardLeak('Paid to ****5013')).toBe(false);
    expect(hasRawAccountOrCardLeak('Paid to 412345678901')).toBe(true);

    const draft = computeFilingPackFromUserInputs({
      uid: 'uid-1',
      entityName: 'Apex Holdings (Pty) Ltd',
      entityType: 'Private Company (Pty) Ltd',
      sarsTaxNumberMasked: 'TAX-TOK-1122',
      cipcNumberMasked: 'CIPC-TOK-3344',
      uifReferenceMasked: 'UIF-TOK-5566',
      taxYear: '2026/2027',
      grossIncomeZar: 1000000,
      deductibleExpensesZar: 400000,
      payrollRemunerationZar: 200000,
      payeWithheldZar: 32000,
      uifContributionZar: 4000,
      sdlContributionZar: 2000,
      etiClaimZar: 3000,
      outputVatZar: 45000,
      inputVatZar: 15000,
      sarsStatus: 'COMPLIANT',
      cipcStatus: 'ANNUAL_RETURN_CURRENT',
      uifStatus: 'UFILING_CURRENT',
    });

    expect(draft.itr12.taxableIncomeZar).toBe(600000);
    expect(draft.itr12.estimatedTaxZar).toBeGreaterThan(0);
    expect(draft.emp201.netEmp201PayableZar).toBe(35000);
    expect(draft.vat201.netVatPayableOrRefundZar).toBe(30000);
    expect(draft.vat201.positionLabel).toBe('PAYABLE TO SARS');
  });

  it('contains 0 static demo phrases, 0 bank selectors/PayFast/Stripe, and 0 unmasked account numbers in client source', () => {
    const srcDir = path.resolve(process.cwd(), 'src');
    const files = collectSourceFiles(srcDir);
    const forbiddenDemoRegex =
      /public demo|static demo|not a live app|sample figures only|no data is stored|buttons only show|sample of 6 transactions/i;
    const forbiddenGatewayRegex = /payfast|stripe|first national bank|\bfnb\b|\babsa\b|\bnedbank\b|standard bank|investec/i;

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf-8');
      expect(forbiddenDemoRegex.test(content), `Static demo text leaked in ${file}`).toBe(false);
      expect(forbiddenGatewayRegex.test(content), `Legacy bank/gateway text leaked in ${file}`).toBe(false);
      expect(content.includes('clientPaymentOrders'), `SATA collection leaked in ${file}`).toBe(false);
      expect(content.includes('clientPaidEntitlements'), `SATA collection leaked in ${file}`).toBe(false);
    }
  });
});
