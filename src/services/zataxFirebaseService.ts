import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  Unsubscribe,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { CANONICAL_TIER_PRICES_ZAR, SAVED_SERVICE_PLANS, SubscriptionTierId } from '../data/servicePricing';
import {
  isVerifiedAdminIdentity,
  maskOrderEmail,
  maskUidPrefix,
  scrubSensitiveTextForFirestore,
  ZATAX_COLLECTIONS,
  ZATAX_SETTLEMENT_DETAILS,
  ZataxAuditLogRecord,
  ZataxComplianceInputRecord,
  ZataxPaidEntitlement,
  ZataxPaymentOrder,
} from './zataxVaultHelpers';

const SAFE_AUDIT_ACTION = (s: string) =>
  scrubSensitiveTextForFirestore(s).slice(0, 80) || 'ZATAX_EVENT';

export async function writeZataxAuditLog(params: {
  user: User;
  action: string;
  details: string;
  severity?: 'info' | 'warn' | 'crit';
  maskedRef?: string;
}): Promise<void> {
  const path = ZATAX_COLLECTIONS.AUDIT_LOGS;
  const isAdmin = isVerifiedAdminIdentity(params.user);
  const payload = {
    actorUid: params.user.uid,
    actorUidPrefix: maskUidPrefix(params.user.uid),
    actorEmailMasked: maskOrderEmail(params.user.email),
    actorRole: isAdmin ? 'ADMIN' : 'CLIENT',
    action: SAFE_AUDIT_ACTION(params.action),
    details: scrubSensitiveTextForFirestore(params.details).slice(0, 400) || 'Audit event recorded',
    severity: params.severity || 'info',
    maskedRef: scrubSensitiveTextForFirestore(params.maskedRef || 'ZATAX').slice(0, 64) || 'ZATAX',
    createdAt: serverTimestamp(),
  };

  try {
    await addDoc(collection(db, path), payload);
  } catch (error) {
    // Audit logging should still use structured error logging without breaking UI recovery
    console.warn('ZAtax audit log write blocked or failed:', error);
  }
}

export async function createInstantEftOrder(params: {
  user: User;
  plan: SubscriptionTierId;
  reference: string;
  proofFileName: string;
  proofSummary: string;
}): Promise<string> {
  const path = ZATAX_COLLECTIONS.PAYMENT_ORDERS;
  const planObj =
    SAVED_SERVICE_PLANS.find((p) => p.id === params.plan) || SAVED_SERVICE_PLANS[1];
  const amountZar = CANONICAL_TIER_PRICES_ZAR[params.plan];
  const safeRef = scrubSensitiveTextForFirestore(params.reference).slice(0, 64) || `ZTX-${params.plan.toUpperCase()}`;
  const safeFile = scrubSensitiveTextForFirestore(params.proofFileName).slice(0, 160) || 'proof_of_payment.pdf';
  const safeSummary =
    scrubSensitiveTextForFirestore(params.proofSummary).slice(0, 500) ||
    `Capitec Instant EFT proof uploaded for ${planObj.tierName} (Account ****5013)`;

  const orderDoc = {
    uid: params.user.uid,
    emailMasked: maskOrderEmail(params.user.email),
    plan: params.plan,
    planLabel: planObj.tierName,
    amountZar,
    paymentMethod: 'instant_eft' as const,
    status: 'pending_verification' as const,
    beneficiaryName: ZATAX_SETTLEMENT_DETAILS.beneficiaryName,
    bankName: ZATAX_SETTLEMENT_DETAILS.bankName,
    accountMasked: ZATAX_SETTLEMENT_DETAILS.accountMasked,
    branchCode: ZATAX_SETTLEMENT_DETAILS.branchCode,
    swiftCode: ZATAX_SETTLEMENT_DETAILS.swiftCode,
    reference: safeRef,
    proofFileName: safeFile,
    proofSummary: safeSummary,
    proofUploadedAt: new Date().toISOString(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const docRef = await addDoc(collection(db, path), orderDoc);
    await writeZataxAuditLog({
      user: params.user,
      action: 'ZATAX_EFT_ORDER_SUBMITTED',
      details: `Submitted ${planObj.tierName} (R${amountZar}) via Capitec Instant EFT (****5013) pending Admin verification.`,
      severity: 'info',
      maskedRef: safeRef,
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function attemptClientSelfActivateSecurityTest(user: User): Promise<{
  blocked: boolean;
  message: string;
}> {
  const path = `${ZATAX_COLLECTIONS.PAID_ENTITLEMENTS}/${user.uid}`;
  try {
    await setDoc(doc(db, ZATAX_COLLECTIONS.PAID_ENTITLEMENTS, user.uid), {
      uid: user.uid,
      uidPrefix: maskUidPrefix(user.uid),
      emailMasked: maskOrderEmail(user.email),
      plan: 'wealth',
      status: 'ACTIVE',
      paymentMethod: 'instant_eft',
      amountZar: 1200,
      orderId: 'self-activate-attempt',
      grantedBy: 'ADMIN',
      grantedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      blocked: false,
      message: 'Unexpectedly allowed write (Admin account bypasses client restrictions).',
    };
  } catch (error: any) {
    await writeZataxAuditLog({
      user,
      action: 'BLOCKED_SELF_ACTIVATE_ATTEMPT',
      details: `Firestore rules denied client self-activation attempt on ${maskUidPrefix(user.uid)} (${error?.code || 'permission-denied'}).`,
      severity: 'warn',
      maskedRef: maskUidPrefix(user.uid),
    });
    return {
      blocked: true,
      message: 'BLOCKED_SELF_ACTIVATE_ATTEMPT: Firestore rejected client entitlement self-activation.',
    };
  }
}

export async function adminVerifyOrderAndActivateEntitlement(params: {
  adminUser: User;
  order: ZataxPaymentOrder;
}): Promise<void> {
  if (!isVerifiedAdminIdentity(params.adminUser)) {
    throw new Error('Unauthorized: Verified Admin privileges required.');
  }
  const orderPath = `${ZATAX_COLLECTIONS.PAYMENT_ORDERS}/${params.order.id}`;
  const entPath = `${ZATAX_COLLECTIONS.PAID_ENTITLEMENTS}/${params.order.uid}`;

  try {
    await updateDoc(doc(db, ZATAX_COLLECTIONS.PAYMENT_ORDERS, params.order.id), {
      status: 'verified',
      reviewedByMasked: maskOrderEmail(params.adminUser.email),
      reviewNote: 'Verified Capitec Instant EFT settlement (****5013).',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, orderPath);
  }

  try {
    const existingEnt = await getDoc(doc(db, ZATAX_COLLECTIONS.PAID_ENTITLEMENTS, params.order.uid));
    if (existingEnt.exists()) {
      await updateDoc(doc(db, ZATAX_COLLECTIONS.PAID_ENTITLEMENTS, params.order.uid), {
        plan: params.order.plan,
        status: 'ACTIVE',
        paymentMethod: 'instant_eft',
        amountZar: params.order.amountZar,
        orderId: params.order.id,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, ZATAX_COLLECTIONS.PAID_ENTITLEMENTS, params.order.uid), {
        uid: params.order.uid,
        uidPrefix: maskUidPrefix(params.order.uid),
        emailMasked: params.order.emailMasked,
        plan: params.order.plan,
        status: 'ACTIVE',
        paymentMethod: 'instant_eft',
        amountZar: params.order.amountZar,
        orderId: params.order.id,
        grantedBy: 'ADMIN',
        grantedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await writeZataxAuditLog({
      user: params.adminUser,
      action: 'ZATAX_ENTITLEMENT_ACTIVATED',
      details: `Admin verified order ${params.order.reference} and activated ${params.order.plan} (R${params.order.amountZar}) for ${maskUidPrefix(params.order.uid)}.`,
      severity: 'info',
      maskedRef: params.order.reference,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, entPath);
  }
}

export async function adminRejectOrder(params: {
  adminUser: User;
  order: ZataxPaymentOrder;
  reason?: string;
}): Promise<void> {
  if (!isVerifiedAdminIdentity(params.adminUser)) {
    throw new Error('Unauthorized: Verified Admin privileges required.');
  }
  const orderPath = `${ZATAX_COLLECTIONS.PAYMENT_ORDERS}/${params.order.id}`;
  try {
    await updateDoc(doc(db, ZATAX_COLLECTIONS.PAYMENT_ORDERS, params.order.id), {
      status: 'rejected',
      reviewedByMasked: maskOrderEmail(params.adminUser.email),
      reviewNote: scrubSensitiveTextForFirestore(
        params.reason || 'Proof of payment could not be matched to Capitec ****5013 statement.'
      ).slice(0, 300),
      updatedAt: serverTimestamp(),
    });
    await writeZataxAuditLog({
      user: params.adminUser,
      action: 'ZATAX_EFT_ORDER_REJECTED',
      details: `Rejected order ${params.order.reference} for ${maskUidPrefix(params.order.uid)}.`,
      severity: 'warn',
      maskedRef: params.order.reference,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, orderPath);
  }
}

export async function adminUpdateEntitlementStatus(params: {
  adminUser: User;
  entitlement: ZataxPaidEntitlement;
  status: 'ACTIVE' | 'SUSPENDED' | 'REVOKED';
}): Promise<void> {
  if (!isVerifiedAdminIdentity(params.adminUser)) {
    throw new Error('Unauthorized: Verified Admin privileges required.');
  }
  const entPath = `${ZATAX_COLLECTIONS.PAID_ENTITLEMENTS}/${params.entitlement.uid}`;
  try {
    await updateDoc(doc(db, ZATAX_COLLECTIONS.PAID_ENTITLEMENTS, params.entitlement.uid), {
      status: params.status,
      updatedAt: serverTimestamp(),
    });
    await writeZataxAuditLog({
      user: params.adminUser,
      action: `ZATAX_ENTITLEMENT_${params.status}`,
      details: `Admin updated ${maskUidPrefix(params.entitlement.uid)} entitlement status to ${params.status}.`,
      severity: params.status === 'ACTIVE' ? 'info' : 'warn',
      maskedRef: maskUidPrefix(params.entitlement.uid),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, entPath);
  }
}

export async function saveAdminVaultSettlementAccount(params: {
  adminUser: User;
  fullAccountNumber: string;
}): Promise<void> {
  if (!isVerifiedAdminIdentity(params.adminUser)) {
    throw new Error('Unauthorized: zataxAdminVault is restricted to verified Admin.');
  }
  const cleanDigits = params.fullAccountNumber.replace(/\D/g, '');
  if (cleanDigits.length < 7 || !cleanDigits.endsWith('5013')) {
    throw new Error('Capitec settlement account must end in 5013.');
  }
  const vaultDocRef = doc(db, ZATAX_COLLECTIONS.ADMIN_VAULT, 'settlement_config');
  const vaultPath = `${ZATAX_COLLECTIONS.ADMIN_VAULT}/settlement_config`;

  try {
    const existing = await getDoc(vaultDocRef);
    const payload = {
      adminUid: params.adminUser.uid,
      beneficiaryName: ZATAX_SETTLEMENT_DETAILS.beneficiaryName,
      bankName: ZATAX_SETTLEMENT_DETAILS.bankName,
      branchCode: ZATAX_SETTLEMENT_DETAILS.branchCode,
      swiftCode: ZATAX_SETTLEMENT_DETAILS.swiftCode,
      accountMasked: ZATAX_SETTLEMENT_DETAILS.accountMasked,
      fullAccountSecret: cleanDigits,
      updatedAt: serverTimestamp(),
    };
    if (existing.exists()) {
      await updateDoc(vaultDocRef, payload);
    } else {
      await setDoc(vaultDocRef, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    await writeZataxAuditLog({
      user: params.adminUser,
      action: 'ADMIN_VAULT_UPDATED',
      details: 'Updated confidential settlement record in zataxAdminVault (Capitec ****5013).',
      severity: 'info',
      maskedRef: '****5013',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, vaultPath);
  }
}

export async function readAdminVaultFullAccount(adminUser: User): Promise<string | null> {
  if (!isVerifiedAdminIdentity(adminUser)) {
    throw new Error('Unauthorized: zataxAdminVault read denied.');
  }
  const vaultPath = `${ZATAX_COLLECTIONS.ADMIN_VAULT}/settlement_config`;
  try {
    const snap = await getDoc(doc(db, ZATAX_COLLECTIONS.ADMIN_VAULT, 'settlement_config'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return typeof data?.fullAccountSecret === 'string' ? data.fullAccountSecret : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, vaultPath);
  }
}

export async function saveUserComplianceInput(params: {
  user: User;
  recordId?: string;
  input: Omit<ZataxComplianceInputRecord, 'uid' | 'createdAt' | 'updatedAt'>;
}): Promise<void> {
  const recId = params.recordId || 'primary_entity';
  const colPath = `${ZATAX_COLLECTIONS.PAID_ENTITLEMENTS}/${params.user.uid}/complianceRecords`;
  const docPath = `${colPath}/${recId}`;
  const docRef = doc(db, ZATAX_COLLECTIONS.PAID_ENTITLEMENTS, params.user.uid, 'complianceRecords', recId);

  const sanitizedPayload = {
    uid: params.user.uid,
    entityName: scrubSensitiveTextForFirestore(params.input.entityName).slice(0, 120) || 'Taxpayer Entity',
    entityType: scrubSensitiveTextForFirestore(params.input.entityType).slice(0, 60) || 'Pty Ltd',
    sarsTaxNumberMasked: scrubSensitiveTextForFirestore(params.input.sarsTaxNumberMasked).slice(0, 40) || 'TAX-TOK-0000',
    cipcNumberMasked: scrubSensitiveTextForFirestore(params.input.cipcNumberMasked).slice(0, 40) || 'CIPC-TOK-0000',
    uifReferenceMasked: scrubSensitiveTextForFirestore(params.input.uifReferenceMasked).slice(0, 40) || 'UIF-TOK-0000',
    vatNumberMasked: scrubSensitiveTextForFirestore(params.input.vatNumberMasked || '').slice(0, 40),
    payeNumberMasked: scrubSensitiveTextForFirestore(params.input.payeNumberMasked || '').slice(0, 40),
    taxYear: params.input.taxYear || '2026/2027',
    grossIncomeZar: Math.max(0, Number(params.input.grossIncomeZar || 0)),
    deductibleExpensesZar: Math.max(0, Number(params.input.deductibleExpensesZar || 0)),
    payrollRemunerationZar: Math.max(0, Number(params.input.payrollRemunerationZar || 0)),
    payeWithheldZar: Math.max(0, Number(params.input.payeWithheldZar || 0)),
    uifContributionZar: Math.max(0, Number(params.input.uifContributionZar || 0)),
    sdlContributionZar: Math.max(0, Number(params.input.sdlContributionZar || 0)),
    etiClaimZar: Math.max(0, Number(params.input.etiClaimZar || 0)),
    outputVatZar: Math.max(0, Number(params.input.outputVatZar || 0)),
    inputVatZar: Math.max(0, Number(params.input.inputVatZar || 0)),
    sarsStatus: params.input.sarsStatus,
    cipcStatus: params.input.cipcStatus,
    uifStatus: params.input.uifStatus,
    notes: scrubSensitiveTextForFirestore(params.input.notes || '').slice(0, 1000),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      await updateDoc(docRef, sanitizedPayload);
    } else {
      await setDoc(docRef, {
        ...sanitizedPayload,
        createdAt: serverTimestamp(),
      });
    }
    await writeZataxAuditLog({
      user: params.user,
      action: 'ZATAX_COMPLIANCE_INPUT_SAVED',
      details: `Saved SARS/CIPC/UIF compliance record for ${sanitizedPayload.entityName} (${sanitizedPayload.taxYear}).`,
      severity: 'info',
      maskedRef: sanitizedPayload.sarsTaxNumberMasked,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export function subscribeUserEntitlement(
  uid: string,
  onData: (entitlement: ZataxPaidEntitlement | null) => void
): Unsubscribe {
  const ref = doc(db, ZATAX_COLLECTIONS.PAID_ENTITLEMENTS, uid);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
      } else {
        onData(snap.data() as ZataxPaidEntitlement);
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, `${ZATAX_COLLECTIONS.PAID_ENTITLEMENTS}/${uid}`);
    }
  );
}

export function subscribeUserOrders(
  uid: string,
  onData: (orders: ZataxPaymentOrder[]) => void
): Unsubscribe {
  const q = query(
    collection(db, ZATAX_COLLECTIONS.PAYMENT_ORDERS),
    where('uid', '==', uid),
    limit(25)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ZataxPaymentOrder, 'id'>) }));
      items.sort((a, b) => (b.proofUploadedAt || '').localeCompare(a.proofUploadedAt || ''));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, ZATAX_COLLECTIONS.PAYMENT_ORDERS);
    }
  );
}

export function subscribeAdminAllOrders(
  onData: (orders: ZataxPaymentOrder[]) => void
): Unsubscribe {
  const q = query(
    collection(db, ZATAX_COLLECTIONS.PAYMENT_ORDERS),
    orderBy('createdAt', 'desc'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ZataxPaymentOrder, 'id'>) }));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, ZATAX_COLLECTIONS.PAYMENT_ORDERS);
    }
  );
}

export function subscribeAdminAllEntitlements(
  onData: (entitlements: ZataxPaidEntitlement[]) => void
): Unsubscribe {
  const q = query(
    collection(db, ZATAX_COLLECTIONS.PAID_ENTITLEMENTS),
    orderBy('updatedAt', 'desc'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as ZataxPaidEntitlement);
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, ZATAX_COLLECTIONS.PAID_ENTITLEMENTS);
    }
  );
}

export function subscribeAuditLogsForUser(
  user: User,
  onData: (logs: ZataxAuditLogRecord[]) => void
): Unsubscribe {
  const isAdmin = isVerifiedAdminIdentity(user);
  const q = isAdmin
    ? query(collection(db, ZATAX_COLLECTIONS.AUDIT_LOGS), orderBy('createdAt', 'desc'), limit(50))
    : query(
        collection(db, ZATAX_COLLECTIONS.AUDIT_LOGS),
        where('actorUid', '==', user.uid),
        limit(30)
      );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ZataxAuditLogRecord, 'id'>),
      }));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, ZATAX_COLLECTIONS.AUDIT_LOGS);
    }
  );
}

export async function fetchUserComplianceRecord(
  uid: string,
  recordId = 'primary_entity'
): Promise<ZataxComplianceInputRecord | null> {
  const path = `${ZATAX_COLLECTIONS.PAID_ENTITLEMENTS}/${uid}/complianceRecords/${recordId}`;
  try {
    const snap = await getDoc(
      doc(db, ZATAX_COLLECTIONS.PAID_ENTITLEMENTS, uid, 'complianceRecords', recordId)
    );
    return snap.exists() ? (snap.data() as ZataxComplianceInputRecord) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function loadCloudQueueCounts(adminUser: User): Promise<{
  pendingOrdersCount: number;
  activeEntitlementsCount: number;
}> {
  if (!isVerifiedAdminIdentity(adminUser)) {
    throw new Error('Unauthorized');
  }
  const [ordersSnap, entSnap] = await Promise.all([
    getDocs(
      query(
        collection(db, ZATAX_COLLECTIONS.PAYMENT_ORDERS),
        where('status', '==', 'pending_verification'),
        limit(100)
      )
    ),
    getDocs(
      query(
        collection(db, ZATAX_COLLECTIONS.PAID_ENTITLEMENTS),
        where('status', '==', 'ACTIVE'),
        limit(100)
      )
    ),
  ]);
  return {
    pendingOrdersCount: ordersSnap.size,
    activeEntitlementsCount: entSnap.size,
  };
}
