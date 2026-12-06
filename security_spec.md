# ZAtax Firestore Security Rules Specification

## 1. Data Invariants
1. Top-level Firestore collections are strictly scoped to ZAtax ONLY: `zataxPaymentOrders`, `zataxPaidEntitlements`, `zataxAdminVault`, and `zataxAuditLogs`.
2. Clients can NEVER create, update, or delete their own `zataxPaidEntitlements/{uid}` document. Only a verified Admin (`cengcanis@gmail.com` with `email_verified == true`) can grant, suspend, or revoke entitlements.
3. On `create` in `zataxPaymentOrders/{orderId}`, `paymentMethod` MUST equal `instant_eft`, `status` MUST equal `pending_verification`, `bankName` MUST equal `Capitec Bank`, `accountMasked` MUST equal `****5013`, `uid` MUST match `request.auth.uid`, and `createdAt == request.time`.
4. `zataxAdminVault/{docId}` is strictly unreadable and unwritable by any non-admin user.
5. `zataxAuditLogs/{logId}` is strictly append-only (immutable once written: `allow update, delete: if false`).
6. User compliance data (`complianceRecords` subcollection under `zataxPaidEntitlements/{uid}`) is strictly isolated to `uid == request.auth.uid` or Admin.

## 2. Adversarial Test Matrix ("Dirty Dozen" Payloads)
1. **Unauthenticated read on `zataxPaidEntitlements`** -> DENIED.
2. **Normal client attempts `setDoc` on `zataxPaidEntitlements/{ownUid}` with `status: 'ACTIVE'`** -> DENIED (`BLOCKED_SELF_ACTIVATE_ATTEMPT`).
3. **Normal client attempts `updateDoc` on `zataxPaidEntitlements/{ownUid}` to upgrade `plan: 'wealth'`** -> DENIED.
4. **Normal client creates `zataxPaymentOrders` with `status: 'verified'`** -> DENIED.
5. **Normal client creates `zataxPaymentOrders` with `paymentMethod: 'card'` or `bankName: 'FNB'`** -> DENIED.
6. **Normal client updates own `zataxPaymentOrders` status from `pending_verification` to `verified`** -> DENIED.
7. **Normal client reads another user's `zataxPaymentOrders` document** -> DENIED.
8. **Normal client reads `zataxAdminVault/settlement_config`** -> DENIED.
9. **Normal client writes to `zataxAdminVault/settlement_config`** -> DENIED.
10. **Any user (including Admin) attempts `updateDoc` or `deleteDoc` on `zataxAuditLogs/{logId}`** -> DENIED (immutable).
11. **Unverified email spoofing `cengcanis@gmail.com` (`email_verified: false`) attempts Admin write** -> DENIED.
12. **Client includes shadow/ghost field (`isAdmin: true`) in `zataxPaymentOrders` payload** -> DENIED by `hasOnly(...)`.
