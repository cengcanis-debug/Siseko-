import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CreditCard,
  Lock,
  RefreshCw,
  Server,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import {
  AdminMetricsPricingSnapshot,
  CANONICAL_TIER_PRICES_ZAR,
  SAVED_INFRASTRUCTURE_UNIT_RATES,
  SAVED_RUNWAY_MATRIX_DEFAULTS,
  SAVED_SERVICE_PLANS,
  SubscriptionTierId,
} from '../data/servicePricing';
import { SANDBOX_SIMULATION_BADGE } from '../utils/envConfig';

interface ServicePricingPanelProps {
  currentTier: SubscriptionTierId;
  onSelectTier: (tier: SubscriptionTierId) => void;
  formatZAR: (val: number) => string;
  showBanner: (msg: string) => void;
  addAuditLog: (action: string, details: string, severity?: 'info' | 'warn' | 'crit') => void;
  onOpenAuditBilling: () => void;
  onOpenRunwayDevOps: () => void;
  eftCheckoutSlot?: React.ReactNode;
}

export const ServicePricingPanel: React.FC<ServicePricingPanelProps> = ({
  currentTier,
  onSelectTier,
  formatZAR,
  showBanner,
  addAuditLog,
  onOpenAuditBilling,
  onOpenRunwayDevOps,
  eftCheckoutSlot,
}) => {
  const [metrics, setMetrics] = useState<AdminMetricsPricingSnapshot | null>(null);
  const [livePlans, setLivePlans] = useState<Record<string, any> | null>(null);
  const [loadingMetrics, setLoadingMetrics] = useState<boolean>(true);
  const [metricsError, setMetricsError] = useState<string | null>(null);

  const loadRunwayPricing = async () => {
    setLoadingMetrics(true);
    setMetricsError(null);
    try {
      const [metricsRes, pricingRes] = await Promise.all([
        fetch('/api/v1/admin/metrics'),
        fetch('/api/v1/pricing'),
      ]);
      if (!metricsRes.ok) {
        throw new Error(`HTTP ${metricsRes.status} loading saved backend pricing metrics`);
      }
      const metricsData = await metricsRes.json();
      setMetrics(metricsData);

      if (pricingRes.ok) {
        const pricingData = await pricingRes.json();
        if (Array.isArray(pricingData?.plans)) {
          const map: Record<string, any> = {};
          pricingData.plans.forEach((p: any) => {
            if (p?.tier_id) map[p.tier_id] = p;
          });
          setLivePlans(map);
        }
      }
    } catch (err: any) {
      setMetricsError(err?.message || 'Unable to load live server pricing metrics');
    } finally {
      setLoadingMetrics(false);
    }
  };

  useEffect(() => {
    loadRunwayPricing();
  }, []);

  const sortedPlans = useMemo(
    () =>
      [...SAVED_SERVICE_PLANS]
        .map((plan) => {
          const liveRate = livePlans?.[plan.id]?.monthly_rate_zar;
          return {
            ...plan,
            monthlyRateZar:
              typeof liveRate === 'number' && Number.isFinite(liveRate)
                ? liveRate
                : plan.monthlyRateZar,
          };
        })
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [livePlans]
  );

  const handleActivateTier = (tier: SubscriptionTierId, label: string, monthlyRate: number) => {
    onSelectTier(tier);
    addAuditLog(
      'SUBSCRIPTION_TIER_SELECTED',
      `Selected service tier ${label} (ZAR ${monthlyRate.toLocaleString('en-ZA')}/month) for Capitec Instant EFT (****5013).`
    );
    showBanner(`Selected ${label} (ZAR ${monthlyRate.toLocaleString('en-ZA')} / month). Complete Capitec EFT (****5013) below.`);
  };

  const activePlan =
    sortedPlans.find((plan) => plan.id === currentTier) || sortedPlans[1];

  const matrixPrices: Record<SubscriptionTierId, number> = {
    lite: metrics?.pricing_matrix_zar?.lite ?? CANONICAL_TIER_PRICES_ZAR.lite,
    pro: metrics?.pricing_matrix_zar?.pro ?? CANONICAL_TIER_PRICES_ZAR.pro,
    wealth: metrics?.pricing_matrix_zar?.wealth ?? CANONICAL_TIER_PRICES_ZAR.wealth,
  };

  const subscriberCounts = metrics?.subscriber_counts || {
    lite: SAVED_RUNWAY_MATRIX_DEFAULTS.lite.activeSubscribers,
    pro: SAVED_RUNWAY_MATRIX_DEFAULTS.pro.activeSubscribers,
    wealth: SAVED_RUNWAY_MATRIX_DEFAULTS.wealth.activeSubscribers,
  };

  const totalRunwayMrr =
    metrics?.monthly_recurring_revenue_zar ??
    subscriberCounts.lite * matrixPrices.lite +
      subscriberCounts.pro * matrixPrices.pro +
      subscriberCounts.wealth * matrixPrices.wealth;

  return (
    <div className="space-y-8 animate-fadeIn" id="service-pricing-structure-view">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div className="space-y-1.5 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span>ZAtax Service Price List</span>
            <span aria-hidden="true">·</span>
            <span>2026/2027 Compliance Year</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-amber-300 font-semibold">{SANDBOX_SIMULATION_BADGE}</span>
          </div>
          <h2 className="text-2xl font-bold text-white tracking-tight text-balance">
            Saved Service Price List &amp; Capitec Instant EFT (****5013)
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Unified South African Rand (ZAR) monthly subscription tariffs (R149 / R499 / R1,200) powered by Capitec Instant EFT (****5013) verification and Firebase entitlements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="px-3.5 py-2 rounded-xl bg-slate-900 border border-white/10 text-xs text-slate-300 flex items-center gap-2 whitespace-nowrap shrink-0">
            <CreditCard className="w-3.5 h-3.5 text-cyan-400" />
            <span>Selected tier:</span>
            <strong className="text-white font-semibold">{activePlan.shortLabel}</strong>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="font-mono tabular-nums text-cyan-300 font-semibold">
              {formatZAR(activePlan.monthlyRateZar)}/mo
            </span>
          </div>
          <button
            onClick={onOpenAuditBilling}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/10 text-xs font-semibold text-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5"
          >
            <Sliders className="w-3.5 h-3.5 text-amber-400" />
            <span>Open Tier Gatekeeper</span>
          </button>
        </div>
      </div>

      {/* 1. Unified Sorted Subscription Tier Cards */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-white">
              01. Subscription Service Plans (Sorted by Tier)
            </h3>
            <p className="text-xs text-slate-400">
              Single source of truth synchronized across Pricing, Tier Gatekeeper, Capitec Instant EFT (****5013), and Runway DevOps.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-300 whitespace-nowrap">
            R{matrixPrices.lite.toLocaleString('en-ZA')} · R{matrixPrices.pro.toLocaleString('en-ZA')} · R{matrixPrices.wealth.toLocaleString('en-ZA')} / month
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
          {sortedPlans.map((plan) => {
            const isActive = currentTier === plan.id;
            const accentBorder =
              isActive
                ? plan.id === 'wealth'
                  ? 'border-purple-400/70 bg-purple-950/20'
                  : plan.id === 'pro'
                  ? 'border-amber-400/70 bg-amber-950/20'
                  : 'border-cyan-400/70 bg-cyan-950/20'
                : 'border-white/10 bg-[#0B0F19] hover:border-white/20';

            const priceColor =
              plan.id === 'wealth'
                ? 'text-purple-300'
                : plan.id === 'pro'
                ? 'text-amber-300'
                : 'text-cyan-300';

            const buttonClasses = isActive
              ? plan.id === 'wealth'
                ? 'bg-purple-500 text-white'
                : plan.id === 'pro'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-cyan-500 text-slate-950'
              : 'bg-white/10 text-white hover:bg-white/20';

            return (
              <div
                key={plan.id}
                id={`pricing-plan-card-${plan.id}`}
                className={`rounded-2xl border p-6 flex flex-col justify-between transition-colors ${accentBorder}`}
              >
                <div className="space-y-4">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                      <span>{plan.targetAudience}</span>
                      {isActive ? (
                        <span className="font-mono text-emerald-300 font-semibold whitespace-nowrap">
                          Selected Plan
                        </span>
                      ) : plan.recommended ? (
                        <span className="font-mono text-amber-300 font-semibold whitespace-nowrap">
                          Recommended
                        </span>
                      ) : null}
                    </div>
                    <h4 className="text-lg font-bold text-white">{plan.tierName}</h4>
                  </div>

                  <div className="pt-2 pb-3 border-y border-white/10 flex items-baseline justify-between gap-2">
                    <div>
                      <span className={`text-3xl font-bold font-mono tabular-nums ${priceColor}`}>
                        R{plan.monthlyRateZar.toLocaleString('en-ZA')}
                      </span>
                      <span className="text-xs text-slate-400 ml-1.5">/ month</span>
                    </div>
                    <span className="text-xs font-mono text-slate-400 whitespace-nowrap">
                      {plan.paymentGateways}
                    </span>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between text-slate-300 py-1 border-b border-white/5">
                      <span className="text-slate-400">Corporate entities</span>
                      <span className="font-mono tabular-nums font-semibold text-white">
                        {plan.maxCompanyAssociations === 'Unlimited'
                          ? 'Unlimited (999)'
                          : `${plan.maxCompanyAssociations}`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-300 py-1 border-b border-white/5">
                      <span className="text-slate-400">VAT-201 &amp; corporate books</span>
                      <span className="font-mono font-semibold text-white">
                        {plan.vat201Access ? 'Included' : 'Pro+ Tier'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-300 py-1 border-b border-white/5">
                      <span className="text-slate-400">HWI registry (&gt;R50m)</span>
                      <span className="font-mono font-semibold text-white">
                        {plan.hwiDisclosureRegistry ? 'Included' : 'Wealth Tier'}
                      </span>
                    </div>
                  </div>

                  <ul className="space-y-2 pt-1 text-xs text-slate-300">
                    {plan.includedServices.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-6">
                  <button
                    onClick={() =>
                      handleActivateTier(plan.id, plan.tierName, plan.monthlyRateZar)
                    }
                    className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${buttonClasses}`}
                  >
                    {isActive ? 'Selected for EFT Checkout' : `Choose ${plan.shortLabel}`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {eftCheckoutSlot}

      {/* 2. Concrete Entitlement & Feature Matrix */}
      <section className="rounded-2xl border border-white/10 bg-[#0D1527] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>02. Entitlement Limits &amp; Service Coverage Matrix</span>
            </h3>
            <p className="text-xs text-slate-400">
              Exact statutory capabilities unlocked per billing tier across all compliance modules.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-400">Header: X-Account-Tier</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/10 text-slate-400">
                <th className="py-2.5 pr-4 font-medium">Service / Statutory Capability</th>
                <th className="py-2.5 px-4 font-medium text-right font-mono tabular-nums">
                  Lite (R149/mo)
                </th>
                <th className="py-2.5 px-4 font-medium text-right font-mono tabular-nums">
                  Pro (R499/mo)
                </th>
                <th className="py-2.5 pl-4 font-medium text-right font-mono tabular-nums">
                  Wealth (R1,200/mo)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-slate-200">
              <tr className="hover:bg-white/[0.02]">
                <td className="py-3 pr-4">Associated Corporate Entities (`max_company_associations`)</td>
                <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-300">0</td>
                <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-300">1 entity</td>
                <td className="py-3 pl-4 text-right font-mono tabular-nums text-emerald-300">Unlimited (999)</td>
              </tr>
              <tr className="hover:bg-white/[0.02]">
                <td className="py-3 pr-4">Personal Tax (ITR12), IRP6, Two-Pot &amp; TAA Rule 7 Logbook</td>
                <td className="py-3 px-4 text-right font-mono text-emerald-300">Included</td>
                <td className="py-3 px-4 text-right font-mono text-emerald-300">Included</td>
                <td className="py-3 pl-4 text-right font-mono text-emerald-300">Included</td>
              </tr>
              <tr className="hover:bg-white/[0.02]">
                <td className="py-3 pr-4">VAT-201 Return Lodgement &amp; OCR Slip Scanner (`vat_201_access`)</td>
                <td className="py-3 px-4 text-right font-mono text-slate-500">—</td>
                <td className="py-3 px-4 text-right font-mono text-emerald-300">Included</td>
                <td className="py-3 pl-4 text-right font-mono text-emerald-300">Included</td>
              </tr>
              <tr className="hover:bg-white/[0.02]">
                <td className="py-3 pr-4">Corporate Data Tables, EMP501, ETI, AFS &amp; §12E SBC</td>
                <td className="py-3 px-4 text-right font-mono text-slate-500">—</td>
                <td className="py-3 px-4 text-right font-mono text-emerald-300">Included</td>
                <td className="py-3 pl-4 text-right font-mono text-emerald-300">Included</td>
              </tr>
              <tr className="hover:bg-white/[0.02]">
                <td className="py-3 pr-4">High-Wealth Asset Disclosure Registry &gt;R50m (`hwi_disclosure_registry`)</td>
                <td className="py-3 px-4 text-right font-mono text-slate-500">—</td>
                <td className="py-3 px-4 text-right font-mono text-slate-500">—</td>
                <td className="py-3 pl-4 text-right font-mono text-emerald-300">Included</td>
              </tr>
              <tr className="hover:bg-white/[0.02]">
                <td className="py-3 pr-4">Section 42–47 Group Restructuring, §240 Pro Connect &amp; SITA Sandbox</td>
                <td className="py-3 px-4 text-right font-mono text-slate-500">—</td>
                <td className="py-3 px-4 text-right font-mono text-slate-500">—</td>
                <td className="py-3 pl-4 text-right font-mono text-emerald-300">Included</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. Synchronized Backend MRR & Cloud Infrastructure Rate Schedule */}
      <section className="rounded-2xl border border-white/10 bg-[#0B0F19] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <Server className="w-4 h-4 text-indigo-400" />
              <span>03. Server MRR Breakdown &amp; Cloud Infrastructure Unit Rates</span>
            </h3>
            <p className="text-xs text-slate-400">
              Live server calculations using the exact same R149 / R499 / R1,200 tier schedule alongside Cloud SQL/Run cost rates.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={loadRunwayPricing}
              disabled={loadingMetrics}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingMetrics ? 'animate-spin' : ''}`} />
              <span>{loadingMetrics ? 'Syncing...' : 'Refresh Matrix'}</span>
            </button>
            <button
              onClick={onOpenRunwayDevOps}
              className="px-3 py-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-500/40 text-xs font-semibold text-indigo-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Open Runway DevOps
            </button>
          </div>
        </div>

        {metricsError && (
          <div className="p-3.5 rounded-xl border border-rose-500/40 bg-rose-950/30 text-xs text-rose-200 flex items-center justify-between gap-3">
            <span>
              Could not reach live backend metrics ({metricsError}). Showing saved baseline defaults.
            </span>
            <button
              onClick={loadRunwayPricing}
              className="px-3 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-100 font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {loadingMetrics && !metrics ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="h-44 rounded-xl bg-slate-900/70 border border-white/5 animate-pulse" />
            <div className="h-44 rounded-xl bg-slate-900/70 border border-white/5 animate-pulse" />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Synchronized MRR Table */}
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="font-semibold text-slate-200">
                  Monthly Recurring Revenue by Tier (`/api/v1/admin/metrics`)
                </span>
                <span className="font-mono tabular-nums text-emerald-400 font-bold">
                  Total MRR: {formatZAR(totalRunwayMrr)}
                </span>
              </div>
              <div className="overflow-x-auto border border-white/10 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-slate-400 bg-slate-900/60">
                      <th className="py-2.5 px-3.5 font-medium">Service Tier</th>
                      <th className="py-2.5 px-3.5 font-medium text-right font-mono tabular-nums">
                        Unit Price
                      </th>
                      <th className="py-2.5 px-3.5 font-medium text-right font-mono tabular-nums">
                        Accounts
                      </th>
                      <th className="py-2.5 px-3.5 font-medium text-right font-mono tabular-nums">
                        Monthly Subtotal
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-slate-200">
                    {(['lite', 'pro', 'wealth'] as SubscriptionTierId[]).map((tierId) => {
                      const rate = matrixPrices[tierId] || 0;
                      const count = subscriberCounts[tierId] || 0;
                      const subtotal = rate * count;
                      return (
                        <tr key={tierId} className="hover:bg-white/[0.02]">
                          <td className="py-2.5 px-3.5 font-medium capitalize">{tierId} Tier</td>
                          <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-cyan-300">
                            {formatZAR(rate)}/mo
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-slate-300">
                            {count}
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-emerald-300 font-semibold">
                            {formatZAR(subtotal)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Cloud Run & Cloud SQL Unit Rates */}
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="font-semibold text-slate-200">
                  Cloud Hosting Unit Rate Schedule
                </span>
                <span className="font-mono tabular-nums text-amber-300">
                  Runway Efficiency: {metrics ? `${metrics.runway_efficiency_ratio}%` : '4.94%'}
                </span>
              </div>
              <div className="overflow-x-auto border border-white/10 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-slate-400 bg-slate-900/60">
                      <th className="py-2.5 px-3.5 font-medium">Resource Meter</th>
                      <th className="py-2.5 px-3.5 font-medium">Description</th>
                      <th className="py-2.5 px-3.5 font-medium text-right font-mono tabular-nums">
                        Unit Tariff
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-slate-200">
                    {SAVED_INFRASTRUCTURE_UNIT_RATES.map((rate) => (
                      <tr key={rate.id} className="hover:bg-white/[0.02]">
                        <td className="py-2.5 px-3.5 font-medium text-white">{rate.resource}</td>
                        <td className="py-2.5 px-3.5 text-slate-400">{rate.notes}</td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-amber-300 whitespace-nowrap">
                          {rate.unitLabel}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        <div className="pt-2 border-t border-white/5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <div className="flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-amber-400" />
            <span>
              Sandbox Mode Active: DRAFTS ONLY, NOT SARS / CIPC accredited. Capitec Instant EFT (****5013) verification checks and MRR models run cleanly in sandbox simulation without automated SARS lodgement.
            </span>
          </div>
        </div>
      </section>
    </div>
  );
};
