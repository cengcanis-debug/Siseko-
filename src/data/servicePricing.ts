export type SubscriptionTierId = 'lite' | 'pro' | 'wealth';

export interface SavedServicePlan {
  id: SubscriptionTierId;
  sortOrder: number;
  tierName: string;
  shortLabel: string;
  targetAudience: string;
  monthlyRateZar: number;
  billingIntervalLabel: string;
  paymentGateways: string;
  vat201Access: boolean;
  corporateDataTables: boolean;
  maxCompanyAssociations: number | 'Unlimited';
  maxCompanyLimitCode: number;
  hwiDisclosureRegistry: boolean;
  recommended?: boolean;
  includedServices: string[];
}

export interface InfrastructureUnitRate {
  id: string;
  resource: string;
  unitRateZar: number;
  unitLabel: string;
  notes: string;
}

export interface AdminMetricsPricingSnapshot {
  timestamp: string;
  subscriber_counts: Record<SubscriptionTierId, number>;
  pricing_matrix_zar: Record<SubscriptionTierId, number>;
  monthly_recurring_revenue_zar: number;
  estimated_server_processing_cost_zar: number;
  runway_efficiency_ratio: number;
  warning_flag_active: boolean;
  resource_metrics: {
    db_connections: number;
    storage_bytes: number;
    cpu_usage_pct: number;
    memory_used_mb: number;
  };
}

/**
 * Single canonical sorted ZAR price list across ZAtax UI, Express server, and FastAPI billing engine:
 *   1. Lite Personal Compliance: ZAR 149 / month
 *   2. Pro Business Compliance:  ZAR 499 / month
 *   3. Wealth Advisory Suite:    ZAR 1,200 / month
 */
export const CANONICAL_TIER_PRICES_ZAR: Record<SubscriptionTierId, number> = {
  lite: 149,
  pro: 499,
  wealth: 1200,
};

export const SAVED_SERVICE_PLANS: SavedServicePlan[] = [
  {
    id: 'lite',
    sortOrder: 1,
    tierName: 'Lite Personal Compliance',
    shortLabel: 'Lite Personal',
    targetAudience: 'Individuals & basic sole proprietors',
    monthlyRateZar: CANONICAL_TIER_PRICES_ZAR.lite,
    billingIntervalLabel: 'ZAR 149 / month',
    paymentGateways: 'Instant EFT · Capitec ****5013',
    vat201Access: false,
    corporateDataTables: false,
    maxCompanyAssociations: 0,
    maxCompanyLimitCode: 0,
    hwiDisclosureRegistry: false,
    includedServices: [
      'Personal Tax Ledger (ITR12) & Provisional Estimator (IRP6)',
      'TAA Rule 7 Travel Logbook & Mileage Calculator (§8(1)(b))',
      'Two-Pot Retirement Simulator & Tax Literacy Hub',
      'POPIA §18/19 AES-256 Data Vault & Scrubber',
    ],
  },
  {
    id: 'pro',
    sortOrder: 2,
    tierName: 'Pro Business Compliance',
    shortLabel: 'Pro SME Business',
    targetAudience: '(Pty) Ltd corporations & active consultants',
    monthlyRateZar: CANONICAL_TIER_PRICES_ZAR.pro,
    billingIntervalLabel: 'ZAR 499 / month',
    paymentGateways: 'Instant EFT · Capitec ****5013',
    vat201Access: true,
    corporateDataTables: true,
    maxCompanyAssociations: 1,
    maxCompanyLimitCode: 1,
    hwiDisclosureRegistry: false,
    recommended: true,
    includedServices: [
      'Everything in Lite Personal Compliance',
      'Corporate Books, Trial Balance & AFS Statements Drafter',
      'VAT-201 Bi-Monthly Return & AI OCR Slip Scanner',
      'Interim EMP501 Recon, ETI Calculator & §12E SBC Wizard (1 Entity)',
      'ITA34 Assessment Decoder & Rule 7 ADR1 Objection Packs',
    ],
  },
  {
    id: 'wealth',
    sortOrder: 3,
    tierName: 'Wealth Advisory Suite',
    shortLabel: 'Wealth Advisory Suite',
    targetAudience: 'Family offices, corporate groups & HWI entities',
    monthlyRateZar: CANONICAL_TIER_PRICES_ZAR.wealth,
    billingIntervalLabel: 'ZAR 1,200 / month',
    paymentGateways: 'Instant EFT · Capitec ****5013',
    vat201Access: true,
    corporateDataTables: true,
    maxCompanyAssociations: 'Unlimited',
    maxCompanyLimitCode: 999,
    hwiDisclosureRegistry: true,
    includedServices: [
      'Everything in Pro Business Compliance',
      'Unlimited Multi-Company Consolidation (up to 999 entities)',
      'SARS High-Wealth Asset Registry (>R50m cost basis)',
      'Section 42 / 44 / 45 / 46 / 47 Group Restructuring Suite',
      'Tax Professional Connect (§240) & Dedicated SITA Sandbox',
    ],
  },
];

/**
 * Saved backend Cloud Run / Cloud SQL unit cost rates from `server.ts` & `runway_monitor.py`.
 */
export const SAVED_INFRASTRUCTURE_UNIT_RATES: InfrastructureUnitRate[] = [
  {
    id: 'base-container',
    resource: 'Baseline Cloud Container',
    unitRateZar: 450,
    unitLabel: 'ZAR 450.00 / month',
    notes: 'Base Cloud Run application runtime reservation',
  },
  {
    id: 'db-connection',
    resource: 'PostgreSQL Pool Channel',
    unitRateZar: 35,
    unitLabel: 'ZAR 35.00 / active connection',
    notes: 'Cloud SQL pool connection overhead',
  },
  {
    id: 'db-storage',
    resource: 'Database Disk Volume',
    unitRateZar: 4.5,
    unitLabel: 'ZAR 4.50 / GB',
    notes: 'Encrypted Cloud SQL SSD volume',
  },
  {
    id: 'cpu-compute',
    resource: 'CPU Compute Utilization',
    unitRateZar: 15,
    unitLabel: 'ZAR 15.00 / % CPU',
    notes: 'Dynamic container CPU overage metering',
  },
];

/**
 * Saved backend subscriber baseline synced with canonical tier tariffs.
 */
export const SAVED_RUNWAY_MATRIX_DEFAULTS: Record<
  SubscriptionTierId,
  { weightZar: number; activeSubscribers: number }
> = {
  lite: { weightZar: CANONICAL_TIER_PRICES_ZAR.lite, activeSubscribers: 42 },
  pro: { weightZar: CANONICAL_TIER_PRICES_ZAR.pro, activeSubscribers: 18 },
  wealth: { weightZar: CANONICAL_TIER_PRICES_ZAR.wealth, activeSubscribers: 5 },
};
