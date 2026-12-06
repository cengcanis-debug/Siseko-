import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileCheck2,
  Landmark,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { SAVED_SERVICE_PLANS, SubscriptionTierId } from '../data/servicePricing';
import {
  buildEftPaymentReference,
  ZATAX_DISCLAIMER,
  ZATAX_SETTLEMENT_DETAILS,
  ZataxPaidEntitlement,
  ZataxPaymentOrder,
} from '../services/zataxVaultHelpers';
import {
  attemptClientSelfActivateSecurityTest,
  createInstantEftOrder,
} from '../services/zataxFirebaseService';

interface ZataxEftCheckoutFlowProps {
  currentUser: User | null;
  selectedPlan: SubscriptionTierId;
  onSelectPlan: (plan: SubscriptionTierId) => void;
  entitlement: ZataxPaidEntitlement | null;
  orders: ZataxPaymentOrder[];
  isAdmin: boolean;
  onOpenAuth: () => void;
  onUnlockFilingPack: () => void;
  showBanner: (msg: string) => void;
}

export const ZataxEftCheckoutFlow: React.FC<ZataxEftCheckoutFlowProps> = ({
  currentUser,
  selectedPlan,
  onSelectPlan,
  entitlement,
  orders,
  isAdmin,
  onOpenAuth,
  onUnlockFilingPack,
  showBanner,
}) => {
  const activePlanObj =
    SAVED_SERVICE_PLANS.find((p) => p.id === selectedPlan) || SAVED_SERVICE_PLANS[1];

  const orderReference = useMemo(
    () => buildEftPaymentReference(selectedPlan, currentUser?.uid || 'GUEST'),
    [selectedPlan, currentUser?.uid]
  );

  const [proofFileName, setProofFileName] = useState<string>('');
  const [proofSummary, setProofSummary] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState<string | null>(null);
  const [securityTestResult, setSecurityTestResult] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProofFileName(file.name);
    if (!proofSummary.trim()) {
      setProofSummary(`Proof file ${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)`);
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    if (!currentUser.emailVerified) {
      showBanner('Please verify your email address before submitting an Instant EFT order.');
      onOpenAuth();
      return;
    }
    if (!proofFileName.trim()) {
      showBanner('Please attach your Proof of Payment file first.');
      return;
    }

    setSubmitting(true);
    setSubmitMessage(null);
    try {
      const orderId = await createInstantEftOrder({
        user: currentUser,
        plan: selectedPlan,
        reference: orderReference,
        proofFileName,
        proofSummary: proofSummary || `Capitec Instant EFT proof uploaded for ${activePlanObj.tierName}`,
      });
      setSubmitMessage(
        `Order ${orderId.slice(0, 8)}... submitted (instant_eft / pending_verification). Admin will verify against Capitec ****5013 to activate your entitlement.`
      );
      showBanner('Proof of Payment uploaded. Entitlement unlocks once verified by Admin.');
      setProofFileName('');
      setProofSummary('');
    } catch (err: any) {
      showBanner(`Unable to submit order: ${err?.message || 'Firestore write rejected'}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRunSelfActivateTest = async () => {
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    const res = await attemptClientSelfActivateSecurityTest(currentUser);
    setSecurityTestResult(res.message);
    showBanner(res.message);
  };

  const isEntitled = isAdmin || entitlement?.status === 'ACTIVE';

  return (
    <div
      className="rounded-2xl border border-emerald-500/30 bg-[#0B1220] p-6 space-y-6"
      id="zatax-capitec-eft-checkout"
    >
      {/* Top Status & Disclaimer */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <span className="px-2.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold">
              CAPITEC INSTANT EFT ONLY
            </span>
            <span className="px-2.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/40 font-semibold">
              {ZATAX_DISCLAIMER}
            </span>
          </div>
          <h3 className="text-lg font-bold text-white">
            Activate ZAtax Entitlement via Capitec Instant EFT (****5013)
          </h3>
          <p className="text-xs text-slate-300">
            Flow: 1. Choose Plan (R149 / R499 / R1,200) → 2. View Capitec EFT Details → 3. Upload Proof of Payment → 4. Admin Verifies → 5. Entitlement ACTIVE &amp; Filing Pack Unlocked.
          </p>
        </div>

        <div className="shrink-0">
          {isAdmin ? (
            <div className="px-4 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-xs font-bold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>ADMIN MODE · UNLOCKED (No Payment Required)</span>
            </div>
          ) : isEntitled ? (
            <button
              type="button"
              onClick={onUnlockFilingPack}
              className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold flex items-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>ACTIVE ({entitlement?.plan.toUpperCase()}) · Open Filing Pack</span>
            </button>
          ) : (
            <div className="px-4 py-2 rounded-xl bg-rose-950/50 border border-rose-500/40 text-rose-200 text-xs font-bold flex items-center gap-2">
              <Lock className="w-4 h-4 text-rose-400" />
              <span>PAYWALL LOCKED · Awaiting Verified EFT</span>
            </div>
          )}
        </div>
      </div>

      {/* Step 1 + Step 2 + Step 3 Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Step 1 & Step 2: Plan Selector & Capitec Settlement Box */}
        <div className="space-y-4">
          <div className="space-y-2">
            <span className="text-xs font-mono uppercase text-slate-400 font-bold block">
              Step 1 · Selected ZAtax Service Plan
            </span>
            <div className="grid grid-cols-3 gap-2">
              {SAVED_SERVICE_PLANS.map((plan) => {
                const selected = plan.id === selectedPlan;
                return (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => onSelectPlan(plan.id)}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-cyan-400 bg-cyan-950/40 text-white'
                        : 'border-white/10 bg-slate-900/60 text-slate-300 hover:border-white/25'
                    }`}
                    id={`eft-choose-plan-${plan.id}`}
                  >
                    <div className="text-xs font-bold">{plan.shortLabel}</div>
                    <div className="text-sm font-mono font-extrabold text-emerald-300 mt-1">
                      R{plan.monthlyRateZar.toLocaleString('en-ZA')}/mo
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div
            className="rounded-xl border border-cyan-500/30 bg-slate-950/90 p-4 space-y-3"
            id="zatax-capitec-eft-details"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-bold text-cyan-300 uppercase flex items-center gap-1.5">
                <Landmark className="w-4 h-4 text-cyan-400" />
                <span>Step 2 · Receiving Merchant Settlement Account</span>
              </span>
              <span className="text-[11px] font-mono text-emerald-300 font-bold">
                EFT ONLY
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-2.5 rounded-lg bg-white/5 border border-white/5">
                <div className="text-slate-400 text-[11px]">Beneficiary</div>
                <div className="text-white font-bold">{ZATAX_SETTLEMENT_DETAILS.beneficiaryName}</div>
              </div>
              <div className="p-2.5 rounded-lg bg-white/5 border border-white/5">
                <div className="text-slate-400 text-[11px]">Bank</div>
                <div className="text-white font-bold">{ZATAX_SETTLEMENT_DETAILS.bankName}</div>
              </div>
              <div className="p-2.5 rounded-lg bg-white/5 border border-white/5">
                <div className="text-slate-400 text-[11px]">Account Number</div>
                <div className="text-emerald-300 font-mono font-extrabold text-sm">
                  {ZATAX_SETTLEMENT_DETAILS.accountMasked}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-white/5 border border-white/5">
                <div className="text-slate-400 text-[11px]">Branch / SWIFT</div>
                <div className="text-white font-mono font-bold">
                  {ZATAX_SETTLEMENT_DETAILS.branchCode} · {ZATAX_SETTLEMENT_DETAILS.swiftCode}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-white/5 border border-white/5">
                <div className="text-slate-400 text-[11px]">Amount Due</div>
                <div className="text-cyan-300 font-mono font-extrabold">
                  R{activePlanObj.monthlyRateZar.toLocaleString('en-ZA')}.00 / mo
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-white/5 border border-white/5">
                <div className="text-slate-400 text-[11px]">Your Payment Reference</div>
                <div className="text-amber-300 font-mono font-bold">{orderReference}</div>
              </div>
            </div>

            <p className="text-xs text-cyan-200 font-semibold pt-1 border-t border-white/10">
              {ZATAX_SETTLEMENT_DETAILS.instruction}
            </p>
          </div>
        </div>

        {/* Step 3: Proof of Payment Upload & Live Order History */}
        <div className="space-y-4">
          <form
            onSubmit={handleSubmitOrder}
            className="rounded-xl border border-white/10 bg-slate-900/70 p-4 space-y-3 text-xs"
            id="zatax-proof-upload-form"
          >
            <div className="font-mono font-bold text-emerald-300 uppercase flex items-center gap-1.5">
              <Upload className="w-4 h-4" />
              <span>Step 3 · Upload Proof of Payment (zataxPaymentOrders)</span>
            </div>

            {!currentUser ? (
              <div className="p-4 rounded-xl bg-black/40 border border-amber-500/30 space-y-2.5">
                <p className="text-amber-200">
                  Sign in or create an account first so your payment order and entitlement link cleanly to your UID.
                </p>
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold cursor-pointer"
                  id="eft-signin-prompt-btn"
                >
                  Login / Sign Up to Continue
                </button>
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">
                    Proof of Payment Document (PDF / PNG / JPG)
                  </label>
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg"
                    onChange={handleFileChange}
                    className="w-full text-xs text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-emerald-500 file:text-slate-950 file:font-bold cursor-pointer bg-slate-950 border border-white/15 rounded-xl p-1.5"
                    id="eft-proof-file-input"
                  />
                  {proofFileName && (
                    <div className="text-[11px] font-mono text-emerald-300 mt-1">
                      Selected: {proofFileName}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">
                    EFT Deposit Note (do NOT enter bank/card numbers)
                  </label>
                  <input
                    type="text"
                    value={proofSummary}
                    onChange={(e) => setProofSummary(e.target.value)}
                    placeholder={`Capitec EFT ref ${orderReference} completed`}
                    className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-white focus:border-emerald-400 focus:outline-none"
                    id="eft-proof-note-input"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting || !proofFileName}
                  className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
                  id="eft-submit-order-btn"
                >
                  <FileCheck2 className="w-4 h-4" />
                  <span>
                    {submitting
                      ? 'Recording Instant EFT Order...'
                      : `Submit R${activePlanObj.monthlyRateZar.toLocaleString('en-ZA')} Proof of Payment`}
                  </span>
                </button>
              </>
            )}

            {submitMessage && (
              <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/40 text-emerald-200">
                {submitMessage}
              </div>
            )}
          </form>

          {/* Submitted Orders & Client Self-Activate Rule Test */}
          <div className="rounded-xl border border-white/10 bg-slate-950/70 p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-mono font-bold text-slate-300 uppercase flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-cyan-400" />
                <span>Your ZAtax EFT Orders ({orders.length})</span>
              </span>
              {currentUser && !isAdmin && (
                <button
                  type="button"
                  onClick={handleRunSelfActivateTest}
                  className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 text-[11px] font-mono font-semibold cursor-pointer"
                  id="test-self-activate-block-btn"
                >
                  Verify Client Rule Lock
                </button>
              )}
            </div>

            {securityTestResult && (
              <div className="p-2.5 rounded-lg bg-amber-950/40 border border-amber-500/40 text-amber-200 font-mono text-[11px] flex items-start gap-1.5">
                <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{securityTestResult}</span>
              </div>
            )}

            {orders.length === 0 ? (
              <p className="text-slate-400">
                No EFT payment orders submitted for your account yet.
              </p>
            ) : (
              <div className="space-y-2 max-h-40 overflow-y-auto">
                {orders.map((ord) => (
                  <div
                    key={ord.id}
                    className="p-2.5 rounded-lg bg-white/5 border border-white/10 flex items-center justify-between gap-2"
                  >
                    <div className="space-y-0.5">
                      <div className="font-mono font-bold text-white">
                        {ord.planLabel} · R{ord.amountZar.toLocaleString('en-ZA')} · {ord.accountMasked}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        Ref: {ord.reference} · {ord.paymentMethod}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
                        ord.status === 'verified'
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : ord.status === 'rejected'
                          ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                          : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                      }`}
                    >
                      {ord.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Warning if user has unverified email */}
      {currentUser && !currentUser.emailVerified && (
        <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-500/40 text-xs text-amber-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            Email verification is required by Firestore rules before uploading Proof of Payment. Open the Login modal to verify your email.
          </span>
        </div>
      )}
    </div>
  );
};
