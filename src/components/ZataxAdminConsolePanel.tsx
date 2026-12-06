import React, { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  adminRejectOrder,
  adminUpdateEntitlementStatus,
  adminVerifyOrderAndActivateEntitlement,
  loadCloudQueueCounts,
  readAdminVaultFullAccount,
  saveAdminVaultSettlementAccount,
} from '../services/zataxFirebaseService';
import {
  ZATAX_SETTLEMENT_DETAILS,
  ZataxAuditLogRecord,
  ZataxPaidEntitlement,
  ZataxPaymentOrder,
} from '../services/zataxVaultHelpers';

interface ZataxAdminConsolePanelProps {
  adminUser: User;
  orders: ZataxPaymentOrder[];
  entitlements: ZataxPaidEntitlement[];
  auditLogs: ZataxAuditLogRecord[];
  showBanner: (msg: string) => void;
}

export const ZataxAdminConsolePanel: React.FC<ZataxAdminConsolePanelProps> = ({
  adminUser,
  orders,
  entitlements,
  auditLogs,
  showBanner,
}) => {
  const [queueSummary, setQueueSummary] = useState<{
    pendingOrdersCount: number;
    activeEntitlementsCount: number;
  } | null>(null);
  const [syncingQueues, setSyncingQueues] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Admin-only vault toggle state (ephemeral React memory only; never persisted or logged)
  const [showFullAccount, setShowFullAccount] = useState(false);
  const [vaultFullAccount, setVaultFullAccount] = useState<string | null>(null);
  const [vaultAccountInput, setVaultAccountInput] = useState('');
  const [loadingVault, setLoadingVault] = useState(false);

  const pendingOrders = orders.filter((o) => o.status === 'pending_verification');
  const activeEntitlements = entitlements.filter((e) => e.status === 'ACTIVE');

  const handleSyncCloudQueues = async () => {
    setSyncingQueues(true);
    try {
      const counts = await loadCloudQueueCounts(adminUser);
      setQueueSummary(counts);
      showBanner(
        `Cloud Queues Synced: ${counts.pendingOrdersCount} Pending Orders · ${counts.activeEntitlementsCount} Active Entitlements.`
      );
    } catch (err: any) {
      showBanner(`Cloud queue sync error: ${err?.message || 'Failed'}`);
    } finally {
      setSyncingQueues(false);
    }
  };

  const handleToggleFullAccount = async () => {
    if (showFullAccount) {
      setShowFullAccount(false);
      setVaultFullAccount(null);
      return;
    }
    setLoadingVault(true);
    try {
      const secret = await readAdminVaultFullAccount(adminUser);
      if (!secret) {
        showBanner('No full Capitec account stored in zataxAdminVault yet. Enter it below to save to Firestore Vault.');
        setShowFullAccount(true);
        setVaultFullAccount(null);
      } else {
        setVaultFullAccount(secret);
        setShowFullAccount(true);
      }
    } catch (err: any) {
      showBanner(`Vault read failed: ${err?.message || 'Denied'}`);
    } finally {
      setLoadingVault(false);
    }
  };

  const handleSaveVaultAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoadingVault(true);
    try {
      await saveAdminVaultSettlementAccount({
        adminUser,
        fullAccountNumber: vaultAccountInput,
      });
      setVaultFullAccount(vaultAccountInput.replace(/\D/g, ''));
      setVaultAccountInput('');
      setShowFullAccount(true);
      showBanner('Confidential settlement account saved strictly inside Firestore zataxAdminVault.');
    } catch (err: any) {
      showBanner(err?.message || 'Could not update zataxAdminVault.');
    } finally {
      setLoadingVault(false);
    }
  };

  const handleVerifyOrder = async (order: ZataxPaymentOrder) => {
    setBusyId(order.id);
    try {
      await adminVerifyOrderAndActivateEntitlement({ adminUser, order });
      showBanner(`Verified order ${order.reference} & activated ${order.plan.toUpperCase()} entitlement.`);
    } catch (err: any) {
      showBanner(err?.message || 'Verification failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectOrder = async (order: ZataxPaymentOrder) => {
    setBusyId(order.id);
    try {
      await adminRejectOrder({ adminUser, order });
      showBanner(`Rejected order ${order.reference}.`);
    } catch (err: any) {
      showBanner(err?.message || 'Rejection failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleEntitlementStatus = async (
    ent: ZataxPaidEntitlement,
    status: 'ACTIVE' | 'SUSPENDED' | 'REVOKED'
  ) => {
    setBusyId(ent.uid);
    try {
      await adminUpdateEntitlementStatus({ adminUser, entitlement: ent, status });
      showBanner(`Entitlement for ${ent.uidPrefix} updated to ${status}.`);
    } catch (err: any) {
      showBanner(err?.message || 'Update failed');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn" id="zatax-admin-console">
      {/* Header & Cloud Queues Sync */}
      <div className="rounded-2xl border border-emerald-500/30 bg-[#0D1527] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-mono text-emerald-300">
              <ShieldCheck className="w-4 h-4" />
              <span>ADMIN MODE · UNLOCKED BYPASS ACTIVE</span>
            </div>
            <h2 className="text-xl font-bold text-white">
              ZAtax Admin Verification Console &amp; zataxAdminVault
            </h2>
            <p className="text-xs text-slate-300">
              Approve Capitec Instant EFT orders (`zataxPaymentOrders`), manage `zataxPaidEntitlements`, and access confidential settlement secrets from `zataxAdminVault`.
            </p>
          </div>

          <button
            type="button"
            onClick={handleSyncCloudQueues}
            disabled={syncingQueues}
            className="px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs flex items-center gap-2 cursor-pointer disabled:opacity-50 shrink-0"
            id="sync-cloud-queues-btn"
          >
            <RefreshCw className={`w-4 h-4 ${syncingQueues ? 'animate-spin' : ''}`} />
            <span>{syncingQueues ? 'Syncing Queues...' : 'Sync Cloud Queues'}</span>
          </button>
        </div>

        {/* Cloud Queue Metrics (Masked Only) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div className="p-4 rounded-xl bg-black/40 border border-white/10">
            <div className="text-xs text-slate-400">Pending Verification Orders</div>
            <div className="text-2xl font-mono font-extrabold text-amber-300 mt-1">
              {queueSummary ? queueSummary.pendingOrdersCount : pendingOrders.length}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-black/40 border border-white/10">
            <div className="text-xs text-slate-400">Active Paid Entitlements</div>
            <div className="text-2xl font-mono font-extrabold text-emerald-300 mt-1">
              {queueSummary ? queueSummary.activeEntitlementsCount : activeEntitlements.length}
            </div>
          </div>
        </div>
      </div>

      {/* zataxAdminVault Confidentiality Box */}
      <div
        className="rounded-2xl border border-amber-500/30 bg-[#0B0F19] p-6 space-y-4"
        id="zatax-admin-vault-box"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-amber-400" />
              <span>Confidential Settlement Vault (`zataxAdminVault`)</span>
            </h3>
            <p className="text-xs text-slate-400">
              Full Capitec account number is NEVER embedded in client code, receipts, or audit logs. Stored and retrieved strictly via Firestore `zataxAdminVault`.
            </p>
          </div>

          <button
            type="button"
            onClick={handleToggleFullAccount}
            disabled={loadingVault}
            className="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
            id="show-full-account-admin-btn"
          >
            {showFullAccount ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            <span>{showFullAccount ? 'Hide Full Account' : 'Show Full Account (Admin Only)'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-xl bg-black/40 border border-white/10 space-y-1.5">
            <div className="text-slate-400">Beneficiary / Bank</div>
            <div className="text-white font-bold">
              {ZATAX_SETTLEMENT_DETAILS.beneficiaryName} · {ZATAX_SETTLEMENT_DETAILS.bankName}
            </div>
            <div className="text-slate-400 pt-2">Settlement Account</div>
            <div className="font-mono text-base font-extrabold text-emerald-300">
              {showFullAccount
                ? vaultFullAccount || 'Not yet saved in zataxAdminVault (enter on right)'
                : ZATAX_SETTLEMENT_DETAILS.accountMasked}
            </div>
          </div>

          <form
            onSubmit={handleSaveVaultAccount}
            className="p-4 rounded-xl bg-black/40 border border-white/10 space-y-2"
          >
            <label className="block text-slate-300 font-semibold">
              Update Confidential Account in Firestore `zataxAdminVault`
            </label>
            <div className="flex gap-2">
              <input
                type="password"
                value={vaultAccountInput}
                onChange={(e) => setVaultAccountInput(e.target.value)}
                placeholder="Enter full Capitec account ending 5013"
                className="flex-1 bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-white font-mono text-xs focus:border-amber-400 focus:outline-none"
                id="vault-account-input"
              />
              <button
                type="submit"
                disabled={loadingVault || !vaultAccountInput.trim()}
                className="px-3.5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs cursor-pointer disabled:opacity-50"
                id="save-vault-account-btn"
              >
                Save to Vault
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Pending EFT Orders Queue + Entitlements */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-white/10 bg-[#0D1527] p-5 space-y-3">
          <h3 className="text-sm font-bold text-white">
            Capitec EFT Orders (`zataxPaymentOrders` · {orders.length})
          </h3>
          {orders.length === 0 ? (
            <p className="text-xs text-slate-400">No payment orders in Firestore yet.</p>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto">
              {orders.map((ord) => (
                <div
                  key={ord.id}
                  className="p-3.5 rounded-xl bg-black/40 border border-white/10 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-white">
                      {ord.emailMasked} · UID {ord.uid.slice(0, 4)}...
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
                        ord.status === 'verified'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : ord.status === 'rejected'
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {ord.status}
                    </span>
                  </div>
                  <div className="text-slate-300 font-mono">
                    {ord.planLabel} · R{ord.amountZar} · Ref {ord.reference} · {ord.accountMasked}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Proof: {ord.proofFileName} — {ord.proofSummary}
                  </div>

                  {ord.status === 'pending_verification' && (
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        disabled={busyId === ord.id}
                        onClick={() => handleVerifyOrder(ord)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Verify &amp; Activate</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === ord.id}
                        onClick={() => handleRejectOrder(ord)}
                        className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#0D1527] p-5 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-emerald-400" />
            <span>Client Entitlements (`zataxPaidEntitlements` · {entitlements.length})</span>
          </h3>
          {entitlements.length === 0 ? (
            <p className="text-xs text-slate-400">No client entitlements granted yet.</p>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto">
              {entitlements.map((ent) => (
                <div
                  key={ent.uid}
                  className="p-3.5 rounded-xl bg-black/40 border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="space-y-0.5 font-mono">
                    <div className="text-white font-bold">
                      {ent.emailMasked} · {ent.uidPrefix}
                    </div>
                    <div className="text-slate-400">
                      Plan: {ent.plan.toUpperCase()} (R{ent.amountZar}/mo) · Status:{' '}
                      <strong
                        className={
                          ent.status === 'ACTIVE' ? 'text-emerald-300' : 'text-rose-300'
                        }
                      >
                        {ent.status}
                      </strong>
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    {ent.status !== 'ACTIVE' && (
                      <button
                        type="button"
                        disabled={busyId === ent.uid}
                        onClick={() => handleEntitlementStatus(ent, 'ACTIVE')}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500 text-slate-950 font-bold cursor-pointer"
                      >
                        Activate
                      </button>
                    )}
                    {ent.status === 'ACTIVE' && (
                      <button
                        type="button"
                        disabled={busyId === ent.uid}
                        onClick={() => handleEntitlementStatus(ent, 'SUSPENDED')}
                        className="px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-200 font-bold cursor-pointer"
                      >
                        Suspend
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Immutable Audit Trail */}
      <div className="rounded-2xl border border-white/10 bg-[#0B0F19] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <FileText className="w-4 h-4 text-cyan-400" />
            <span>Immutable Cloud Audit Logs (`zataxAuditLogs` · {auditLogs.length})</span>
          </h3>
          <span className="text-[11px] font-mono text-slate-400">
            Append-only · Immutable once written
          </span>
        </div>
        <div className="space-y-1.5 max-h-60 overflow-y-auto font-mono text-xs">
          {auditLogs.map((log) => (
            <div
              key={log.id}
              className="p-2.5 rounded-lg bg-black/40 border border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div>
                <span className="text-amber-300 font-bold">{log.action}</span>{' '}
                <span className="text-slate-400">
                  by {log.actorEmailMasked} ({log.actorUidPrefix})
                </span>
                <p className="text-[11px] text-slate-300 mt-0.5">{log.details}</p>
              </div>
              <span className="text-[10px] text-slate-500 shrink-0">Ref: {log.maskedRef}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
