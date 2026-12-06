import { CANONICAL_TIER_PRICES_ZAR, SubscriptionTierId } from '../data/servicePricing';
import { maskEmail, redactPiiInText } from '../lib/poipaMask';

export const ADMIN_EMAIL = 'cengcanis@gmail.com';

export const ZATAX_COLLECTIONS = {
  PAYMENT_ORDERS: 'zataxPaymentOrders',
  PAID_ENTITLEMENTS: 'zataxPaidEntitlements',
  ADMIN_VAULT: 'zataxAdminVault',
  AUDIT_LOGS: 'zataxAuditLogs',
} as const;

export const ZATAX_SETTLEMENT_DETAILS = {
  beneficiaryName: 'Siseko Cengcani Innovation',
  bankName: 'Capitec Bank',
  accountMasked: '****5013',
  branchCode: '470010',
  swiftCode: 'CABLZAKJJ',
  paymentMethod: 'instant_eft' as const,
  instruction: 'Pay from your own banking app by EFT, then upload Proof of Payment below.',
} as const;

export const ZATAX_DISCLAIMER = 'DRAFTS ONLY, NOT SARS / CIPC accredited.';

export interface ZataxPaymentOrder {
  id: string;
  uid: string;
  emailMasked: string;
  plan: SubscriptionTierId;
  planLabel: string;
  amountZar: number;
  paymentMethod: 'instant_eft';
  status: 'pending_verification' | 'verified' | 'rejected';
  beneficiaryName: string;
  bankName: 'Capitec Bank';
  accountMasked: '****5013';
  branchCode: string;
  swiftCode: string;
  reference: string;
  proofFileName: string;
  proofSummary: string;
  proofUploadedAt: string;
  reviewedByMasked?: string;
  reviewNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ZataxPaidEntitlement {
  uid: string;
  uidPrefix: string;
  emailMasked: string;
  plan: SubscriptionTierId;
  status: 'ACTIVE' | 'SUSPENDED' | 'REVOKED';
  paymentMethod: 'instant_eft' | 'admin_grant';
  amountZar: number;
  orderId: string;
  grantedBy: 'ADMIN';
  grantedAt?: unknown;
  updatedAt?: unknown;
}

export interface ZataxComplianceInputRecord {
  uid: string;
  entityName: string;
  entityType: string;
  sarsTaxNumberMasked: string;
  cipcNumberMasked: string;
  uifReferenceMasked: string;
  vatNumberMasked?: string;
  payeNumberMasked?: string;
  taxYear: string;
  grossIncomeZar: number;
  deductibleExpensesZar: number;
  payrollRemunerationZar: number;
  payeWithheldZar: number;
  uifContributionZar: number;
  sdlContributionZar: number;
  etiClaimZar: number;
  outputVatZar: number;
  inputVatZar: number;
  sarsStatus: 'COMPLIANT' | 'ATTENTION_REQUIRED' | 'PENDING_CHECK';
  cipcStatus: 'ANNUAL_RETURN_CURRENT' | 'OVERDUE' | 'PENDING_CHECK';
  uifStatus: 'UFILING_CURRENT' | 'DECLARATION_DUE' | 'PENDING_CHECK';
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ZataxAuditLogRecord {
  id: string;
  actorUid: string;
  actorUidPrefix: string;
  actorEmailMasked: string;
  actorRole: 'ADMIN' | 'CLIENT' | 'SYSTEM';
  action: string;
  details: string;
  severity: 'info' | 'warn' | 'crit';
  maskedRef: string;
  createdAt?: unknown;
}

export function maskUidPrefix(uid?: string | null): string {
  if (!uid || !uid.trim()) return 'anon...';
  const clean = uid.trim();
  return `${clean.slice(0, 4)}...`;
}

export function scrubSensitiveTextForFirestore(raw?: string | null): string {
  if (!raw) return '';
  let out = redactPiiInText(String(raw));
  // Strip CVV/PIN markers
  out = out.replace(/\b(cvv|cvc|pin)\s*[:#-]?\s*\d{3,6}\b/gi, '$1 [REDACTED]');
  // Strip standalone 8-9 digit bank account numbers not already masked
  out = out.replace(/\b\d{8,9}\b/g, '****5013');
  return out;
}

export function hasRawAccountOrCardLeak(text: string): boolean {
  if (!text) return false;
  // Detect any 10-16 digit numeric string (bank accounts / cards) or CVV patterns
  return /\b\d{10,16}\b/.test(text) || /\b(?:cvv|cvc)\s*[:#-]?\s*\d{3,4}\b/i.test(text);
}

export function isVerifiedAdminIdentity(authUser?: {
  email?: string | null;
  emailVerified?: boolean;
} | null): boolean {
  if (!authUser || !authUser.email) return false;
  return (
    authUser.emailVerified === true &&
    authUser.email.trim().toLowerCase() === ADMIN_EMAIL
  );
}

export function resolveAccessGateState(params: {
  isAuthenticated: boolean;
  emailVerified: boolean;
  email?: string | null;
  entitlement?: ZataxPaidEntitlement | null;
}): {
  mode: 'LOGGED_OUT' | 'EMAIL_UNVERIFIED' | 'ADMIN_UNLOCKED' | 'PAID_UNLOCKED' | 'PAYWALL_LOCKED';
  unlocked: boolean;
  isAdmin: boolean;
  activePlan: SubscriptionTierId | null;
} {
  if (!params.isAuthenticated) {
    return { mode: 'LOGGED_OUT', unlocked: false, isAdmin: false, activePlan: null };
  }
  if (!params.emailVerified) {
    return { mode: 'EMAIL_UNVERIFIED', unlocked: false, isAdmin: false, activePlan: null };
  }
  if (isVerifiedAdminIdentity({ email: params.email, emailVerified: params.emailVerified })) {
    return { mode: 'ADMIN_UNLOCKED', unlocked: true, isAdmin: true, activePlan: 'wealth' };
  }
  if (params.entitlement && params.entitlement.status === 'ACTIVE') {
    return {
      mode: 'PAID_UNLOCKED',
      unlocked: true,
      isAdmin: false,
      activePlan: params.entitlement.plan,
    };
  }
  return { mode: 'PAYWALL_LOCKED', unlocked: false, isAdmin: false, activePlan: null };
}

export function buildEftPaymentReference(plan: SubscriptionTierId, uid: string): string {
  const shortPlan = plan.toUpperCase();
  const uidChunk = (uid || 'USER').replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase() || 'USER';
  const randChunk = Math.floor(1000 + Math.random() * 9000);
  return `ZTX-${shortPlan}-${uidChunk}-${randChunk}`;
}

export function getZataxTierAmountZar(plan: SubscriptionTierId): number {
  return CANONICAL_TIER_PRICES_ZAR[plan];
}

export function maskOrderEmail(email?: string | null): string {
  return maskEmail(email);
}

export interface ComputedFilingPackDrafts {
  entityName: string;
  taxYear: string;
  itr12: {
    grossIncomeZar: number;
    deductibleExpensesZar: number;
    taxableIncomeZar: number;
    estimatedTaxZar: number;
    statusLabel: string;
  };
  emp201: {
    payrollRemunerationZar: number;
    payeWithheldZar: number;
    uifContributionZar: number;
    sdlContributionZar: number;
    etiClaimZar: number;
    netEmp201PayableZar: number;
  };
  vat201: {
    outputVatZar: number;
    inputVatZar: number;
    netVatPayableOrRefundZar: number;
    positionLabel: 'PAYABLE TO SARS' | 'REFUNDABLE BY SARS' | 'NIL BALANCE';
  };
  complianceSummary: {
    sarsStatus: string;
    cipcStatus: string;
    uifStatus: string;
  };
}

export function computeFilingPackFromUserInputs(
  input: ZataxComplianceInputRecord
): ComputedFilingPackDrafts {
  const gross = Math.max(0, Number(input.grossIncomeZar || 0));
  const expenses = Math.max(0, Number(input.deductibleExpensesZar || 0));
  const taxableIncome = Math.max(0, Math.round((gross - expenses) * 100) / 100);
  // 2026/2027 South African corporate/SBC conservative draft estimate (27% corporate baseline if > R550k, else SBC progressive draft)
  let estimatedTax = 0;
  if (taxableIncome > 550000) {
    estimatedTax = 59008 + (taxableIncome - 550000) * 0.27;
  } else if (taxableIncome > 365000) {
    estimatedTax = 18690 + (taxableIncome - 365000) * 0.21;
  } else if (taxableIncome > 95750) {
    estimatedTax = (taxableIncome - 95750) * 0.07;
  }
  estimatedTax = Math.round(estimatedTax * 100) / 100;

  const remuneration = Math.max(0, Number(input.payrollRemunerationZar || 0));
  const paye = Math.max(0, Number(input.payeWithheldZar || 0));
  const uif = Math.max(0, Number(input.uifContributionZar || 0));
  const sdl = Math.max(0, Number(input.sdlContributionZar || 0));
  const eti = Math.max(0, Number(input.etiClaimZar || 0));
  const netEmp201 = Math.max(0, Math.round((paye + uif + sdl - eti) * 100) / 100);

  const outputVat = Math.max(0, Number(input.outputVatZar || 0));
  const inputVat = Math.max(0, Number(input.inputVatZar || 0));
  const netVat = Math.round((outputVat - inputVat) * 100) / 100;

  return {
    entityName: input.entityName || 'Registered Taxpayer Entity',
    taxYear: input.taxYear || '2026/2027',
    itr12: {
      grossIncomeZar: gross,
      deductibleExpensesZar: expenses,
      taxableIncomeZar: taxableIncome,
      estimatedTaxZar: estimatedTax,
      statusLabel: input.sarsStatus,
    },
    emp201: {
      payrollRemunerationZar: remuneration,
      payeWithheldZar: paye,
      uifContributionZar: uif,
      sdlContributionZar: sdl,
      etiClaimZar: eti,
      netEmp201PayableZar: netEmp201,
    },
    vat201: {
      outputVatZar: outputVat,
      inputVatZar: inputVat,
      netVatPayableOrRefundZar: netVat,
      positionLabel:
        netVat > 0 ? 'PAYABLE TO SARS' : netVat < 0 ? 'REFUNDABLE BY SARS' : 'NIL BALANCE',
    },
    complianceSummary: {
      sarsStatus: input.sarsStatus,
      cipcStatus: input.cipcStatus,
      uifStatus: input.uifStatus,
    },
  };
}
