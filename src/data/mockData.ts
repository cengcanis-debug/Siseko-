import {
  UserTaxProfile,
  TaxTransaction,
  InvoiceRecord,
  BankAccount,
  PendingBankTransaction,
  SarsLegislationUpdate,
  ScenarioSimulation,
  CategorizationRule
} from '../types';

export const initialTaxProfile: UserTaxProfile = {
  name: 'Primary Taxpayer Workspace',
  entityType: 'Small Business SME (Pty Ltd)',
  vatRegistered: false,
  vatNumber: '',
  taxBracketRate: 0.27, // 27% South African corporate tax rate
  provisionalCycle: 'Cycle 1 (Aug 31)',
  medicalAidMembers: 0,
  hasRetirementAnnuity: false,
  idNumber: '',
  registrationNumber: '',
  sarsTaxNumber: '',
  payeNumber: '',
  email: '',
  ficaStatus: 'Pending',
  ficaProgress: 0,
  directorsList: [],
  isOtpVerified: false,
  lastIdentitySync: '',
  // Statutory Enhancement Defaults (user-configured in live mode)
  is13sexFiled: false,
  unitsCount: 0,
  unitCost: 0,
  isLowCost: false,
  is11DApplied: false,
  rdSalaries: 0,
  rdMaterials: 0,
  rdApproved: false,
  is24CClaimed: false,
  contractRevenue: 0,
  futureCosts: 0,
  isSection24JApplied: false,
  interestPrincipal: 0,
  interestRate: 0,
  isSection11gCApplied: false,
  researchEquipmentCost: 0,
  isSection10BApplied: false,
  foreignDividendsReceived: 0,
  isForeignParticipationExemption: false,
  is12BAApplied: false,
  solarSystemCost: 0,
  solarInstallationDate: '',
  hasSolarCocInVault: false,
  hasEskomGridTieApproval: false,
  is6quatApplied: false,
  foreignTaxableIncome: 0,
  foreignTaxWithheldZAR: 0,
  foreignTaxJurisdiction: '',
  hasForeignTaxVoucherInVault: false,
  isParagraph12AApplied: false,
  debtReductionAmount: 0,
  debtReductionAssetCost: 0,
  hasDebtAgreementInVault: false,
};

export const initialTransactions: TaxTransaction[] = [];

export const initialInvoices: InvoiceRecord[] = [];

export const initialBankAccounts: BankAccount[] = [];

/**
 * Validates a tax profile according to official SARS BRS and POPIA requirements
 */
export function validateTaxpayerProfileSchema(profile: Partial<UserTaxProfile>): { isValid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!profile.name || profile.name.trim().length < 2) {
    errors.push('Legal entity or taxpayer name is mandatory (minimum 2 characters).');
  }

  if (profile.sarsTaxNumber) {
    const cleaned = profile.sarsTaxNumber.replace(/[\s-]/g, '');
    if (!/^\d{10}$/.test(cleaned)) {
      errors.push('SARS Tax Reference must be exactly 10 digits.');
    }
  }

  if (profile.vatRegistered && profile.vatNumber) {
    const cleanedVat = profile.vatNumber.replace(/[\s-]/g, '');
    if (!/^4\d{9}$/.test(cleanedVat)) {
      errors.push('South African VAT numbers must be 10 digits beginning with 4.');
    }
  }

  if (profile.idNumber) {
    const cleanedId = profile.idNumber.replace(/[\s-]/g, '');
    if (cleanedId.length === 13 && !/^\d{13}$/.test(cleanedId)) {
      errors.push('South African National ID must be 13 numeric digits.');
    }
  }

  return {
    isValid: errors.length === 0,
    errors
  };
}

export const pendingMixedUseFeed: PendingBankTransaction[] = [];

export const sarsUpdatesFeed: SarsLegislationUpdate[] = [
  {
    id: 'amend-501',
    date: '2026-06-15',
    title: 'Two-Pot Retirement System - Section 12T Clarification',
    actReference: 'Revenue Laws Amendment Act 2024 (Two-Pot System)',
    category: 'Retirement',
    summary: 'Withdrawals from the Savings Component prior to retirement are taxed at the taxpayer\'s applicable marginal PAYE rate without the R27,500 exemption.',
    impactOnUser: 'Retirement annuity contributions within the Section 11F 27.5% cap remain deductible against taxable income, whereas pre-retirement savings pot withdrawals attract marginal tax.',
    isUrgentPush: true,
  },
  {
    id: 'amend-502',
    date: '2026-05-30',
    title: 'VAT Threshold & E-Billing Compliance Notice',
    actReference: 'VAT Act No. 89 of 1991 Schedule 1',
    category: 'VAT',
    summary: 'Compulsory VAT registration threshold remains R1,000,000 turnover in any consecutive 12-month period. Digital invoices must contain supplier VAT number and exact 15% breakdown.',
    impactOnUser: 'Monitor rolling 12-month taxable supplies in your live ledger against the R1,000,000 compulsory registration threshold and verify Section 20 supplier VAT numbers on all input tax claims.',
    isUrgentPush: false,
  },
  {
    id: 'amend-503',
    date: '2026-04-10',
    title: 'Home Office Deduction Rigorous Audit Rules',
    actReference: 'SARS Interpretation Note 28 (Issue 3)',
    category: 'Deductions',
    summary: 'To claim interest, municipal rates, and electricity for a home office, the room must be exclusively fitted and used for professional work (>50% of duties performed there).',
    impactOnUser: 'Ensure home-office floor area apportionment percentages and supporting municipal/fibre invoices are stored in your vault prior to year-end submission.',
    isUrgentPush: false,
  }
];

export const sampleSimulations: ScenarioSimulation[] = [];

export const technicalBlueprintNodes = [
  {
    module: 'Transaction Impact Advisor (AI Inference Layer)',
    sarsRuleMatch: 'Income Tax Act 58 of 1962 (Section 11(a) & S23)',
    apiConnection: 'Gemini 3.5 Flash JSON Schema Inference (/api/gemini/advisor)',
    dataSync: 'Real-time calculation engine updating Provisional Taxable Income after every ZAR sale or debit.',
    badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  },
  {
    module: 'Smart OCR Invoice & Cash Slip Scanner',
    sarsRuleMatch: 'VAT Act 89 of 1991 (Section 20 Tax Invoices)',
    apiConnection: 'Multimodal Vision Extraction (/api/gemini/scan-invoice)',
    dataSync: 'Auto-extracts 10-digit SARS VAT numbers and categorizes input VAT into claimable schedules for VAT201 submissions.',
    badgeColor: 'bg-blue-100 text-blue-800 border-blue-300',
  },
  {
    module: 'South African Bank Account Feed Aggregator',
    sarsRuleMatch: 'SARS Interpretation Note 47 (Apportionment)',
    apiConnection: 'Encrypted Open Banking / Live EFT Sync Engine',
    dataSync: 'Auto-tags recurring business retainers and flags mixed-use private/business transactions for SARS audit compliance justification.',
    badgeColor: 'bg-amber-100 text-amber-800 border-amber-300',
  },
  {
    module: 'Refund vs Provisional Liability Calculator',
    sarsRuleMatch: 'Fourth Schedule Paragraph 19 (Provisional Tax)',
    apiConnection: 'Local South African Tax Bracket Engine (2025/2026)',
    dataSync: 'Calculates Normal TaxPAYE less Section 6A Medical Credits & Provisional IT3(a) payments. Advises on 20% penalty prevention.',
    badgeColor: 'bg-purple-100 text-purple-800 border-purple-300',
  },
  {
    module: 'Strategic "What-If" Scenario Planner',
    sarsRuleMatch: 'Section 11F (RA Cap) & Section 12B (Solar)',
    apiConnection: 'Live Marginal Tax Impact Engine',
    dataSync: 'Models tax implications before asset capital deployment to optimize cash retention prior to August / February filing deadlines.',
    badgeColor: 'bg-indigo-100 text-indigo-800 border-indigo-300',
  },
  {
    module: 'SARS Legislation Auto-Updater Feed',
    sarsRuleMatch: 'National Treasury Revenue Laws Amendments',
    apiConnection: 'Automated RegTech Webhook Feed',
    dataSync: 'Pushes urgent tax compliance updates (e.g. Two-Pot Retirement S12T rules or VAT threshold regulations) directly to mobile cockpit.',
    badgeColor: 'bg-rose-100 text-rose-800 border-rose-300',
  }
];

export const initialCategorizationRules: CategorizationRule[] = [
  {
    id: 'rule-001',
    name: 'Business Travel Apportionment',
    pattern: 'UBER',
    matchType: 'contains',
    category: 'Travel & Transport',
    sarsSection: 'Section 11(a) Travel Expense',
    type: 'expense',
    deductiblePercentage: 100,
    priority: 10,
    enabled: true,
    notes: 'Direct client travel. Capped at 100% deduction with trip receipt retention.',
    createdAt: '2026-01-15T08:00:00Z',
    matchCount: 0
  },
  {
    id: 'rule-002',
    name: 'Medical Aid Scheme Credits',
    pattern: 'DISCOVERY',
    matchType: 'contains',
    category: 'Medical Scheme',
    sarsSection: 'Section 6A Medical Scheme Fees Tax Credit',
    type: 'expense',
    deductiblePercentage: 100,
    priority: 15,
    enabled: true,
    notes: 'Qualifies for Section 6A direct tax rebate (R364/mo main member).',
    createdAt: '2026-01-15T08:00:00Z',
    matchCount: 0
  },
  {
    id: 'rule-003',
    name: 'Computing & Office Hardware',
    pattern: 'ISTORE',
    matchType: 'contains',
    category: 'Computer & Office Equipment',
    sarsSection: 'Section 11(e) / Section 12B Small Business Asset Allowance',
    type: 'asset',
    deductiblePercentage: 100,
    priority: 20,
    enabled: true,
    notes: 'Computing gear written off over Section 11(e) 3-year schedule or Section 12E first year 100%.',
    createdAt: '2026-01-20T08:00:00Z',
    matchCount: 0
  },
  {
    id: 'rule-004',
    name: 'Telecommunications Fibre & Mobile',
    pattern: 'VODACOM',
    matchType: 'contains',
    category: 'Telecommunications',
    sarsSection: 'Section 11(a) General Business Expense',
    type: 'expense',
    deductiblePercentage: 80,
    priority: 12,
    enabled: true,
    notes: 'Apportioned 80% business use / 20% private use as per SARS IN47.',
    createdAt: '2026-02-01T08:00:00Z',
    matchCount: 0
  },
  {
    id: 'rule-005',
    name: 'Retirement Annuity Contributions',
    pattern: 'ALLAN GRAY',
    matchType: 'contains',
    category: 'Retirement Fund Contribution',
    sarsSection: 'Section 11F Retirement Funds Deduction',
    type: 'investment',
    deductiblePercentage: 100,
    priority: 18,
    enabled: true,
    notes: 'Deductible up to 27.5% of taxable income under Section 11F (annual ceiling R350,000).',
    createdAt: '2026-02-10T08:00:00Z',
    matchCount: 0
  },
  {
    id: 'rule-006',
    name: 'Cloud SaaS Infrastructure',
    pattern: 'AWS',
    matchType: 'contains',
    category: 'Software & Cloud SaaS',
    sarsSection: 'Section 11(a) General Business Expense',
    type: 'expense',
    deductiblePercentage: 100,
    priority: 10,
    enabled: true,
    notes: 'Fully deductible business operational software expense.',
    createdAt: '2026-02-15T08:00:00Z',
    matchCount: 0
  }
];
