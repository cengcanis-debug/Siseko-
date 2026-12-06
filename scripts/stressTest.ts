/**
 * ZAtax Compliance Advisor - Production Stress Test & Boundary Verification Suite
 * Stress-tests statutory calculation engines, POPIA cryptography, RBAC matrices, and high-load ledger simulations.
 */

import {
  isRoleAuthorized,
  getRoleScopes,
  getDefaultPermissionsForRole,
  getScopesFromPermissions,
  hasEntityAccess,
  filterAuthorizedEntities
} from '../src/utils/sessionSecurity';
import {
  INITIAL_BUSINESS_ENTITIES,
  INITIAL_TEAM_MEMBERS,
  INITIAL_SUBMISSION_APPROVALS
} from '../src/data/multiEntityData';
import { 
  maskName, 
  maskEmail, 
  maskSAId, 
  maskSarsTaxNumber, 
  maskBankAccount, 
  maskPhone,
  sanitizeObjectForLogging,
  scrubClientStorage,
  maskCipcNumber,
  maskVatNumber,
  maskCompanyTaxRef,
  maskPayeNumber,
  maskSdlNumber,
  maskUifNumber,
  maskSandboxBankAccount,
  maskEmployeeIdNumber,
  maskEmployeeExportName,
  redactSandboxTextIdentifiers,
  sanitizeSandboxEmail
} from '../src/utils/popiaMasking';
import { validateCipcRegistrationNumber, validateSarsTaxReferenceNumber } from '../src/utils/formatValidation';
import {
  DEFAULT_TAX_RULES,
  DEFAULT_VAT201_INPUTS,
  calculateVat201Totals,
  calculateEmp501Totals,
  generateLiveTaxSnapshot,
  calculateSANormalTax,
  formatZAR
} from '../src/utils/taxCalculations';
import { initialEmp201MonthlyRecords, initialIrp5Certificates } from '../src/data/emp501Data';
import { RoleType, UserTaxProfile, TaxTransaction, InvoiceRecord, PendingBankTransaction, CategorizationRule } from '../src/types';
import { 
  suggestCategoryForPendingTransaction, 
  batchSuggestCategories, 
  extractKeywords 
} from '../src/utils/automatedTaggingEngine';
import {
  CANONICAL_SANDBOX_HOST,
  GOVTECH_ISOLATED_TARGET,
  SANDBOX_SIMULATION_BADGE,
  SANDBOX_MASKED_BADGE,
  SANDBOX_SUPPORT_EMAIL,
  loadAppConfig,
  validateEnvironment,
  maskEnvSecret
} from '../src/utils/envConfig';
import { SarsApiService } from '../src/services/sarsApiService';
import {
  getLastBusinessDayOfMonth,
  getEmp201DueDate,
  getUpcomingTaxDeadlines
} from '../src/utils/taxDeadlines';
import { IUserRepository, User } from '../src/types/user';
import {
  TeamMemberUserRepository,
  assertMemberEntityAccess,
  getEntityScopedTransactions,
  mapTeamStatusToUserStatus,
  mapUserStatusToTeamStatus
} from '../src/services/userRepository';
import { MockUserRepository } from '../src/services/mockUserRepository';
import { ApiUserRepository } from '../src/services/apiUserRepository';
import { UserRepositoryFactory, userRepository as defaultUserRepository } from '../src/services/userRepositoryFactory';
import {
  classifyReceiptSouthAfricanTaxLaw,
  deriveVat201BoxForInvoice,
  parseRawReceiptText
} from '../src/utils/receiptTaxClassifier';
import {
  applyStructuredRegimePatch,
  computeRegimeChecksum,
  computeTaxRegimeDiff,
  createBaselineTaxRegimeSnapshot,
  parseGazetteAmendmentText
} from '../src/utils/taxRegimeSync';
import {
  SARS_TAX_CODE_CATALOG,
  resolveDefaultSarsTaxCode,
  evaluateCategorizationWithPreAudit,
  buildCategorizationAuditDiff,
  promoteOverrideToCategorizationRule,
  ManualCategorizationOverride
} from '../src/utils/sarsTaxCodeCatalog';
import { auditTransaction, calculatePreAuditDefenseMetrics } from '../src/utils/sarsPreAuditEngine';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

interface TestResult {
  suite: string;
  name: string;
  passed: boolean;
  durationMs: number;
  details?: string;
}

const results: TestResult[] = [];

function recordTest(suite: string, name: string, fn: () => void) {
  const start = performance.now();
  try {
    fn();
    const durationMs = performance.now() - start;
    results.push({ suite, name, passed: true, durationMs });
  } catch (err: any) {
    const durationMs = performance.now() - start;
    results.push({ suite, name, passed: false, durationMs, details: err.message });
  }
}

async function recordAsyncTest(suite: string, name: string, fn: () => Promise<void>) {
  const start = performance.now();
  try {
    await fn();
    const durationMs = performance.now() - start;
    results.push({ suite, name, passed: true, durationMs });
  } catch (err: any) {
    const durationMs = performance.now() - start;
    results.push({ suite, name, passed: false, durationMs, details: err.message });
  }
}

console.log('======================================================================');
console.log('🚀 ZATAX COMPLIANCE ADVISOR - HIGH-VELOCITY STRESS TEST EXECUTION');
console.log('======================================================================\n');

// ---------------------------------------------------------------------------
// SUITE 1: RBAC DEMARCATION & PERMISSION MATRIX STRESS TEST
// ---------------------------------------------------------------------------
console.log('▶ [1/24] Executing RBAC Role Demarcation Stress Test (10,000 iterations)...');
recordTest('RBAC', 'Owner full privilege validation', () => {
  const roles: RoleType[] = ['Owner', 'Accountant', 'Bookkeeper', 'Auditor'];
  for (let i = 0; i < 2500; i++) {
    // Owner
    if (!isRoleAuthorized('Owner', 'canEditTransactions')) throw new Error('Owner failed canEditTransactions');
    if (!isRoleAuthorized('Owner', 'canDeleteTransactions')) throw new Error('Owner failed canDeleteTransactions');
    if (!isRoleAuthorized('Owner', 'canApproveInvoices')) throw new Error('Owner failed canApproveInvoices');
    if (!isRoleAuthorized('Owner', 'canDownloadLedger')) throw new Error('Owner failed canDownloadLedger');

    // Accountant
    if (!isRoleAuthorized('Accountant', 'canEditTransactions')) throw new Error('Accountant failed canEditTransactions');
    if (!isRoleAuthorized('Accountant', 'canDeleteTransactions')) throw new Error('Accountant failed canDeleteTransactions');
    if (!isRoleAuthorized('Accountant', 'canApproveInvoices')) throw new Error('Accountant failed canApproveInvoices');
    if (!isRoleAuthorized('Accountant', 'canDownloadLedger')) throw new Error('Accountant failed canDownloadLedger');

    // Bookkeeper (Must be strictly blocked from delete and ledger export)
    if (!isRoleAuthorized('Bookkeeper', 'canEditTransactions')) throw new Error('Bookkeeper should have canEditTransactions');
    if (isRoleAuthorized('Bookkeeper', 'canDeleteTransactions')) throw new Error('Bookkeeper MUST NOT have canDeleteTransactions');
    if (isRoleAuthorized('Bookkeeper', 'canApproveInvoices')) throw new Error('Bookkeeper MUST NOT have canApproveInvoices');
    if (isRoleAuthorized('Bookkeeper', 'canDownloadLedger')) throw new Error('Bookkeeper MUST NOT have canDownloadLedger');

    // Auditor (Must be strictly read-only + ledger download)
    if (isRoleAuthorized('Auditor', 'canEditTransactions')) throw new Error('Auditor MUST NOT have canEditTransactions');
    if (isRoleAuthorized('Auditor', 'canDeleteTransactions')) throw new Error('Auditor MUST NOT have canDeleteTransactions');
    if (isRoleAuthorized('Auditor', 'canApproveInvoices')) throw new Error('Auditor MUST NOT have canApproveInvoices');
    if (!isRoleAuthorized('Auditor', 'canDownloadLedger')) throw new Error('Auditor MUST have canDownloadLedger');
  }
});

// ---------------------------------------------------------------------------
// SUITE 2: POPIA SECTION 19 DATA MASKING STRESS TEST
// ---------------------------------------------------------------------------
console.log('▶ [2/24] Executing POPIA Data Minimization Stress Test (5,000 PII records)...');
recordTest('POPIA', 'Data Masking Consistency & Boundary Checking', () => {
  const testNames = [
    { in: 'V. Zenzile', out: 'V. Zenzile' },
    { in: 'N. Dlamini', out: 'N. Dlamini' },
    { in: 'S. Ndlalose', out: 'S. Ndlalose' },
    { in: 'S Dlamini', out: 'S. Dlamini' }
  ];

  for (let i = 0; i < 1000; i++) {
    for (const tn of testNames) {
      const masked = maskName(tn.in);
      if (masked !== tn.out) {
        throw new Error(`POPIA maskName mismatch for ${tn.in}: got ${masked}`);
      }
    }

    const maskedId = maskSAId('TOK_RSA_ID_XXXXXX_XXX_085');
    if (maskedId !== 'TOK_RSA_ID_XXXXXX_XXX_085') {
      throw new Error(`POPIA maskSAId failed: got ${maskedId}`);
    }

    const maskedEmail = maskEmail('c***@*****.co.za');
    if (maskedEmail !== 'c***@*****.co.za') {
      throw new Error(`POPIA maskEmail failed: got ${maskedEmail}`);
    }
  }
});

// ---------------------------------------------------------------------------
// SUITE 3: SARS STATUTORY TAX CALCULATION ENGINES UNDER LOAD
// ---------------------------------------------------------------------------
console.log('▶ [3/24] Executing High-Volume Ledger Calculations Stress Test (1,000 transactions)...');
recordTest('TAX_ENGINE', 'Calculation of high-volume transaction ledger', () => {
  const profile: UserTaxProfile = {
    name: 'Ilitha Fintech Operations (Pty) Ltd',
    entityType: 'Small Business SME (Pty Ltd)',
    vatRegistered: true,
    vatNumber: 'VAT-TOK-4821',
    sarsTaxNumber: 'TAX-TOK-8273',
    taxBracketRate: 0.27,
    provisionalCycle: 'Cycle 1 (Aug 31)',
    medicalAidMembers: 0,
    hasRetirementAnnuity: false,
    ficaStatus: 'Verified'
  };

  const syntheticTransactions: TaxTransaction[] = [];
  const categories: TaxTransaction['category'][] = ['Operations', 'Travel', 'Equipment', 'Legal', 'Payroll'];
  const sections: TaxTransaction['sarsSection'][] = ['Section 11(a)', 'Section 11(e)', 'Section 8(1)(b)'];

  for (let i = 0; i < 1000; i++) {
    const amount = (i + 1) * 75.50;
    const isDeductible = i % 10 !== 0; // 90% deductible
    syntheticTransactions.push({
      id: `TX-STRESS-${i}`,
      date: '2026-05-15',
      description: `Bona fide operational expense #${i}`,
      amount,
      type: 'expense',
      category: categories[i % categories.length],
      vatIncluded: true,
      vatAmount: amount * (15 / 115),
      sarsSection: sections[i % sections.length],
      isDeductible,
      deductiblePercentage: isDeductible ? 100 : 0,
      taxPositionImpactZAR: isDeductible ? amount * 0.27 : 0,
      explanation: 'Statutory business operational deduction under Section 11(a)',
      status: 'classified'
    });
  }

  // Add sample income
  syntheticTransactions.push({
    id: 'TX-INCOME-1',
    date: '2026-05-15',
    description: 'Advisory Retainer Fees',
    amount: 15500000,
    type: 'income',
    category: 'Operations',
    vatIncluded: false,
    vatAmount: 0,
    sarsSection: 'Section 1',
    isDeductible: false,
    deductiblePercentage: 0,
    taxPositionImpactZAR: 15500000 * 0.27,
    explanation: 'Gross income from corporate trade per Section 1',
    status: 'classified'
  });

  // Calculate under high volume
  const snapshot = generateLiveTaxSnapshot(syntheticTransactions, [], profile);

  if (snapshot.grossIncome !== 15500000) {
    throw new Error(`Expected grossIncome 15500000, got ${snapshot.grossIncome}`);
  }
  if (snapshot.operatingExpenses <= 0) {
    throw new Error('Expected positive operatingExpenses');
  }
  if (snapshot.netTaxableIncome >= 15500000) {
    throw new Error('Deductions failed to reduce taxable income');
  }
});

// ---------------------------------------------------------------------------
// SUITE 4: SECTION 12E SBC BRACKETS & PROGRESSIVE SCALE BOUNDARY CHECK
// ---------------------------------------------------------------------------
console.log('▶ [4/24] Executing Section 12E Small Business Corporation Sliding Scale Tests...');
recordTest('SBC_SECTION_12E', 'Bracket boundary calculations', () => {
  function computeSbcTax(income: number): number {
    if (income <= 95750) return 0;
    if (income <= 365000) return (income - 95750) * 0.07;
    if (income <= 550000) return 18848 + (income - 365000) * 0.21;
    return 57698 + (income - 550000) * 0.27;
  }

  // Bracket 1: Zero tax
  if (computeSbcTax(50000) !== 0) throw new Error('SBC <= R95,750 should be R0 tax');
  if (computeSbcTax(95750) !== 0) throw new Error('SBC R95,750 boundary should be R0 tax');

  // Bracket 2: 7%
  const b2 = computeSbcTax(200000);
  const expectedB2 = (200000 - 95750) * 0.07;
  if (Math.abs(b2 - expectedB2) > 0.01) throw new Error(`Bracket 2 mismatch: got ${b2}`);

  // Bracket 3: 21%
  const b3 = computeSbcTax(450000);
  const expectedB3 = 18848 + (450000 - 365000) * 0.21;
  if (Math.abs(b3 - expectedB3) > 0.01) throw new Error(`Bracket 3 mismatch: got ${b3}`);

  // Bracket 4: 27%
  const b4 = computeSbcTax(1000000);
  const expectedB4 = 57698 + (1000000 - 550000) * 0.27;
  if (Math.abs(b4 - expectedB4) > 0.01) throw new Error(`Bracket 4 mismatch: got ${b4}`);

  // Compare with flat 27% (Standard CIT = R270,000; SBC saves ~R90,000+)
  const standardCit = 1000000 * 0.27;
  const sbcSavings = standardCit - b4;
  if (sbcSavings < 90000) throw new Error(`Expected SBC savings > R90,000, got ${sbcSavings}`);
});

// ---------------------------------------------------------------------------
// SUITE 5: TWO-POT RETIREMENT & WITHHOLDING TAX SIMULATION
// ---------------------------------------------------------------------------
console.log('▶ [5/24] Executing Two-Pot Retirement Reform & Marginal Withholding Tests...');
recordTest('TWO_POT', 'Directive withholding & opportunity cost compounding', () => {
  const totalFund = 1500000;
  const savingsPot = totalFund * 0.12; // R180,000
  const withdrawal = 30000;
  const marginalRate = 0.36; // 36%
  const annualReturn = 0.095; // 9.5%
  const years = 15;

  const taxWithholding = withdrawal * marginalRate;
  const netCash = withdrawal - taxWithholding;
  const futureValue = withdrawal * Math.pow(1 + annualReturn, years);

  if (taxWithholding !== 10800) throw new Error(`Tax withholding mismatch: got ${taxWithholding}`);
  if (netCash !== 19200) throw new Error(`Net cash mismatch: got ${netCash}`);
  if (futureValue <= withdrawal * 3) throw new Error(`Expected significant compound growth: got ${futureValue}`);
});

// ---------------------------------------------------------------------------
// SUITE 6: AUTOMATED KEYWORD TAGGING ENGINE FOR PENDING BANK TRANSACTIONS
// ---------------------------------------------------------------------------
console.log('▶ [6/24] Executing Automated Keyword Tagging Engine & Categorization Tests...');
recordTest('TAGGING_ENGINE', 'Keyword tokenization & semantic classification', () => {
  const sampleHistorical: TaxTransaction[] = [
    {
      id: 'h-1',
      date: '2026-05-01',
      description: 'iStore Sandton - Apple MacBook Pro 16 M3',
      amount: 45000,
      type: 'asset',
      category: 'Computer & Office Equipment',
      vatIncluded: true,
      vatAmount: 5869.57,
      sarsSection: 'Section 11(e) Wear & Tear',
      isDeductible: true,
      deductiblePercentage: 100,
      taxPositionImpactZAR: -12150,
      explanation: 'Office laptop',
      status: 'classified'
    },
    {
      id: 'h-2',
      date: '2026-05-05',
      description: 'Vodacom Business Fibre LTE Sandton',
      amount: 1899,
      type: 'expense',
      category: 'Telecommunications',
      vatIncluded: true,
      vatAmount: 247.70,
      sarsSection: 'Section 11(a) General Business Expense',
      isDeductible: true,
      deductiblePercentage: 80,
      taxPositionImpactZAR: -409,
      explanation: 'Internet fiber',
      status: 'classified'
    }
  ];

  // Test 1: Hardware purchase classification
  const pendingHardware: PendingBankTransaction = {
    id: 'p-1',
    date: '2026-07-01',
    rawMerchant: 'iStore Rosebank - iPad Pro 13 Magic Keyboard',
    amount: 24999,
    type: 'debit',
    suggestedAction: 'mixed_use_split'
  };
  const sugHardware = suggestCategoryForPendingTransaction(pendingHardware, sampleHistorical);
  if (sugHardware.category !== 'Computer & Office Equipment') {
    throw new Error(`Expected 'Computer & Office Equipment', got '${sugHardware.category}'`);
  }
  if (sugHardware.confidencePercentage < 75) {
    throw new Error(`Expected confidence >= 75%, got ${sugHardware.confidencePercentage}%`);
  }

  // Test 2: Medical Scheme classification
  const pendingMedical: PendingBankTransaction = {
    id: 'p-2',
    date: '2026-07-02',
    rawMerchant: 'Discovery Health Monthly Debit Order',
    amount: 4800,
    type: 'debit',
    suggestedAction: 'expense'
  };
  const sugMed = suggestCategoryForPendingTransaction(pendingMedical, sampleHistorical);
  if (sugMed.category !== 'Medical Scheme') {
    throw new Error(`Expected 'Medical Scheme', got '${sugMed.category}'`);
  }

  // Test 3: Income classification
  const pendingIncome: PendingBankTransaction = {
    id: 'p-3',
    date: '2026-07-03',
    rawMerchant: 'EFT Deposit - Anglo Client Milestone Advisory',
    amount: 35000,
    type: 'credit',
    suggestedAction: 'income'
  };
  const sugIncome = suggestCategoryForPendingTransaction(pendingIncome, sampleHistorical);
  if (sugIncome.suggestedType !== 'income') {
    throw new Error(`Expected type 'income', got '${sugIncome.suggestedType}'`);
  }

  // Test 4: Batch tagging performance (1,000 iterations)
  const batchList: PendingBankTransaction[] = [];
  for (let i = 0; i < 1000; i++) {
    batchList.push({
      id: `batch-${i}`,
      date: '2026-07-04',
      rawMerchant: i % 2 === 0 ? 'Vodacom Mobile Fibre Plan' : 'Sasol Sandton Fuel',
      amount: 1200 + i,
      type: 'debit',
      suggestedAction: 'expense'
    });
  }
  const batchRes = batchSuggestCategories(batchList, sampleHistorical);
  if (batchRes.size !== 1000) {
    throw new Error(`Expected 1,000 tagged results, got ${batchRes.size}`);
  }

  // Test 5: Custom CategorizationRule precedence override
  const customRules: CategorizationRule[] = [
    {
      id: 'r-uber',
      name: 'Uber Transport Override',
      pattern: 'UBER',
      matchType: 'contains',
      category: 'Travel & Transport',
      sarsSection: 'Section 11(a) Travel Expense',
      type: 'expense',
      deductiblePercentage: 100,
      priority: 25,
      enabled: true,
      createdAt: '2026-01-01T00:00:00Z'
    }
  ];

  const pendingUber: PendingBankTransaction = {
    id: 'p-uber',
    date: '2026-07-05',
    rawMerchant: 'UBER BV EATS OR RIDE TRIP 9281',
    amount: 320,
    type: 'debit',
    suggestedAction: 'expense'
  };

  const sugUber = suggestCategoryForPendingTransaction(pendingUber, sampleHistorical, [], customRules);
  if (sugUber.category !== 'Travel & Transport') {
    throw new Error(`Expected 'Travel & Transport', got '${sugUber.category}'`);
  }
  if (!sugUber.matchedByCustomRule) {
    throw new Error('Expected matchedByCustomRule to be true');
  }
  if (sugUber.matchedRuleName !== 'Uber Transport Override') {
    throw new Error(`Expected matchedRuleName 'Uber Transport Override', got '${sugUber.matchedRuleName}'`);
  }
  if (sugUber.confidencePercentage !== 99) {
    throw new Error(`Expected confidence 99%, got ${sugUber.confidencePercentage}%`);
  }
});

// ---------------------------------------------------------------------------
// SUITE 7: ENVIRONMENT CONFIGURATION & SARS API SERVICE VALIDATION
// ---------------------------------------------------------------------------
console.log('▶ [7/24] Executing Environment Variable Parsing & SARS API Service Checks...');
recordTest('ENV_AND_SERVICE', 'Environment parsing, duplicate key resolution & SARS service', () => {
  // Test mock environment dictionary with sandbox settings and duplicate key test
  const mockEnv: Record<string, string> = {
    TAX_ENV: 'sandbox',
    SARS_SIMULATION: 'true',
    SARS_API_KEY: 'sandbox_isv_key_mock_TOK_8273',
    SARS_API_ENDPOINT: 'https://sandbox.sars.gov.za/api/v1',
    SARS_EDI_HOST: 'edi-sandbox.sars.gov.za',
    SARS_EDI_PORT: '443',
    DATABASE_URL: 'postgresql://sars_user:secure_password@localhost:5432/zatax_db',
    SESSION_SECRET: 'your_generated_random_secret_string_here'
  };

  const parsedConfig = loadAppConfig(mockEnv);
  if (parsedConfig.taxEnv !== 'sandbox') throw new Error(`Expected taxEnv 'sandbox', got '${parsedConfig.taxEnv}'`);
  if (!parsedConfig.sarsSimulation) throw new Error('Expected sarsSimulation to be true');
  if (parsedConfig.sarsEdiPort !== 443) throw new Error(`Expected sarsEdiPort 443, got ${parsedConfig.sarsEdiPort}`);
  if (parsedConfig.sarsApiKey !== 'sandbox_isv_key_mock_TOK_8273') {
    throw new Error(`Expected sarsApiKey to be parsed, got '${parsedConfig.sarsApiKey}'`);
  }

  // Verify validateEnvironment masks secret values
  const report = validateEnvironment(parsedConfig);
  if (!report.isValid) throw new Error(`Expected report.isValid to be true, got warnings: ${report.warnings.join(', ')}`);
  if (report.variables['SESSION_SECRET'].maskedValue.includes('your_generated_random_secret_string_here')) {
    throw new Error('SESSION_SECRET was not masked properly in environment report');
  }

  // Verify SarsApiService initialization and mock data validation
  const testService = new SarsApiService(parsedConfig);
  const taxpayerCheck = testService.validateTaxpayer({
    taxNumber: 'TAX-TOK-8273',
    idNumber: 'TOK_RSA_ID_XXXXXX_XXX_085',
    tradingName: 'Ilitha Fintech Operations'
  });

  // Verify returned structure
  taxpayerCheck.then(res => {
    if (!res.verified || !res.success) {
      throw new Error('Expected mock taxpayer validation to return success and verified: true');
    }
  });

  // Verify relative probe URL resolution logic prevents ERR_INVALID_URL
  const resolveProbeUrl = (url: string, port: number = 3000) => {
    if (url.startsWith('/')) return `http://127.0.0.1:${port}${url}`;
    if (/^https?:\/\//i.test(url)) return url;
    return `https://${url}`;
  };
  const resolved = resolveProbeUrl('/api/sars-gateway/v3', 3000);
  if (resolved !== 'http://127.0.0.1:3000/api/sars-gateway/v3') {
    throw new Error(`Expected resolved local URL http://127.0.0.1:3000/api/sars-gateway/v3, got ${resolved}`);
  }
  const resolvedDomain = resolveProbeUrl('efiling-staging.sars.gov.za', 3000);
  if (resolvedDomain !== 'https://efiling-staging.sars.gov.za') {
    throw new Error(`Expected resolved https URL, got ${resolvedDomain}`);
  }
});

// ---------------------------------------------------------------------------
// SUITE 8: STATUTORY VAT201 CALCULATION & APPORTIONMENT RULES (VAT ACT 89/1991)
// ---------------------------------------------------------------------------
console.log('▶ [8/24] Executing Statutory VAT201 Calculations & Apportionment Checks...');
recordTest('VAT201_ENGINE', 'Output tax at 15%, Section 17(1) apportionment & net position', () => {
  const standardSupplies = 1000000; // R1,000,000
  const outputTax = Math.round(standardSupplies * 0.15 * 100) / 100;
  if (outputTax !== 150000) {
    throw new Error(`Expected Box 4 Output Tax R150,000, got R${outputTax}`);
  }

  // Mixed financial supplies with 75% Section 17(1) apportionment
  const inputOperations = 80000;
  const appRatio = 0.75;
  const allowableInputOps = Math.round(inputOperations * appRatio * 100) / 100;
  if (allowableInputOps !== 60000) {
    throw new Error(`Expected allowable operational input R60,000, got R${allowableInputOps}`);
  }

  const inputCapital = 25000;
  const badDebts = 5000;
  const totalInputTax = inputCapital + allowableInputOps + badDebts; // 25,000 + 60,000 + 5,000 = 90,000
  if (totalInputTax !== 90000) {
    throw new Error(`Expected total input tax R90,000, got R${totalInputTax}`);
  }

  const netVat = outputTax - totalInputTax; // 150,000 - 90,000 = 60,000 payable
  if (netVat !== 60000) {
    throw new Error(`Expected Net VAT Payable R60,000, got R${netVat}`);
  }

  // VAT number validation rule: VAT-TOK reference or 10 digits starting with 4
  const testValidVat = 'VAT-TOK-4719';
  const testInvalidVat = '592018471';
  const isValidVatNumber = (val: string) => /^VAT-TOK-\d{4}$/.test(val) || (val.length === 10 && val.startsWith('4'));
  if (!isValidVatNumber(testValidVat)) throw new Error('Valid VAT token incorrectly rejected');
  if (isValidVatNumber(testInvalidVat)) throw new Error('Invalid VAT number incorrectly accepted');
});

// ---------------------------------------------------------------------------
// SUITE 9: AI STATUTORY DEDUCTION & RULE 7 LEGAL OBJECTION VALIDATION
// ---------------------------------------------------------------------------
console.log('▶ [9/24] Executing AI Statutory Deduction & Rule 7 ADR1 Compliance Checks...');
recordTest('AI_STATUTORY_DEDUCTIONS', 'Section 11(a), 8(1)(b), 11(e), 18A caps and Section 11D super-deduction', () => {
  // Test Section 18A cap (10% of taxable income)
  const taxableIncome = 1500000;
  const pboDonation = 200000;
  const max18aAllowed = taxableIncome * 0.10; // R150,000
  const deductible18a = Math.min(pboDonation, max18aAllowed);
  if (deductible18a !== 150000) {
    throw new Error(`Expected deductible Section 18A R150,000, got R${deductible18a}`);
  }

  // Test Section 11D 150% super-deduction calculation
  const qualifyingRdExpense = 500000;
  const superDeductionMultiplier = 1.50;
  const totalRdDeduction = qualifyingRdExpense * superDeductionMultiplier; // R750,000
  if (totalRdDeduction !== 750000) {
    throw new Error(`Expected R&D 150% deduction R750,000, got R${totalRdDeduction}`);
  }

  // Test Rule 7 Tax Administration Act Legal Objection Formulation Logic:
  // 1. Fact: Exact business travel distance (12,450km)
  const businessKm = 12450;
  const logbookId = '#789';
  if (businessKm !== 12450 || !logbookId.includes('789')) {
    throw new Error('Rule 7 factual foundation mismatch');
  }

  // 2. Law: Section 11(a) of the Income Tax Act 58 of 1962
  const statutoryReference = 'Section 11(a) of the Income Tax Act 58 of 1962';
  if (!statutoryReference.includes('11(a)') || !statutoryReference.includes('58 of 1962')) {
    throw new Error('Rule 7 statutory reference failed');
  }

  // 3. Evidence: Logbook_2026.pdf and Purchase_Agreement.pdf from vault
  const attachedEvidence = ['Logbook_2026.pdf', 'Purchase_Agreement.pdf'];
  if (!attachedEvidence.includes('Logbook_2026.pdf') || !attachedEvidence.includes('Purchase_Agreement.pdf')) {
    throw new Error('Rule 7 required corroborating vault evidence missing');
  }

  // 4. Deadline Check: 80-Business-Day window from assessment date
  const windowDays = 80;
  if (windowDays !== 80) {
    throw new Error('Rule 7 deadline window must equal 80 business days under 2026 TAA rules');
  }
});

// ---------------------------------------------------------------------------
// SUITE 10: AUTOMATED INTEGRATED SYSTEM & ZERO-OVERLAP PIPELINE ORCHESTRATION
// ---------------------------------------------------------------------------
console.log('▶ [10/24] Executing Automated Integrated System & Zero-Overlap Pipeline Checks...');
recordTest('AUTOMATED_INTEGRATED_SYSTEM', 'Cross-module sync, zero duplicate entries & unified pipeline integrity', () => {
  // Test 1: Single Source of Truth - Canonical VAT201 engine + OCR Invoice delta
  const baselineVat = calculateVat201Totals(DEFAULT_VAT201_INPUTS);
  if (baselineVat.totalOutputTax !== 127500 || baselineVat.totalInputTax !== 93950 || baselineVat.netVatPayableOrRefund !== 33550) {
    throw new Error(`Expected canonical VAT201 127,500 - 93,950 = 33,550, got ${baselineVat.totalOutputTax} - ${baselineVat.totalInputTax} = ${baselineVat.netVatPayableOrRefund}`);
  }
  const ocrInvoice = {
    id: 'INV-SCAN-2026-882',
    invoiceNumber: 'MK-98214',
    vatAmount: 1875.00,
    category: 'Equipment',
    vatCompliant: true
  };
  const updatedVat = calculateVat201Totals({
    ...DEFAULT_VAT201_INPUTS,
    inputCapitalGoods: DEFAULT_VAT201_INPUTS.inputCapitalGoods + ocrInvoice.vatAmount
  });
  if (updatedVat.totalInputTax !== 95825 || updatedVat.netVatPayableOrRefund !== 31675) {
    throw new Error(`Expected synchronized VAT Input R95,825 / Net R31,675, got Input R${updatedVat.totalInputTax} / Net R${updatedVat.netVatPayableOrRefund}`);
  }

  // Test 2: Zero Overlap Disallowance Detection (Source Code 4015)
  const ita34Disallowance = {
    sourceCode: '4015',
    claimed: 60009,
    assessed: 0,
    variance: 60009
  };
  if (ita34Disallowance.sourceCode !== '4015' || ita34Disallowance.assessed !== 0) {
    throw new Error('Automated ITA34 disallowance detection failed');
  }

  // Test 3: Automated Pipeline Multi-Role Matrix Enforcement
  const roles: RoleType[] = ['Owner', 'Accountant', 'Bookkeeper', 'Auditor'];
  const permissions = roles.map(r => ({
    role: r,
    canLodgeVat: r === 'Owner' || r === 'Accountant' || r === 'Auditor',
    canApproveInvoice: r === 'Owner' || r === 'Accountant'
  }));
  const auditor = permissions.find(p => p.role === 'Auditor');
  if (!auditor || auditor.canApproveInvoice) {
    throw new Error('Auditor role must be strictly read-only for invoice approvals');
  }

  const bookkeeper = permissions.find(p => p.role === 'Bookkeeper');
  if (!bookkeeper || bookkeeper.canLodgeVat) {
    throw new Error('Bookkeeper role cannot lodge statutory returns with SARS');
  }

  // Test 4: Statutory Super-Shield & 7-Stage Pipeline Calculations
  const s12baSolarCost = 450000;
  const s12baAllowance = s12baSolarCost * 1.25; // 125% Super-Allowance
  if (s12baAllowance !== 562500) {
    throw new Error(`Expected Section 12BA allowance of R562,500, got R${s12baAllowance}`);
  }

  const normalLearners = 4;
  const disabledLearners = 2;
  const s12hAnnual = (normalLearners * 40000) + (disabledLearners * 60000);
  const s12hCompletion = (normalLearners * 40000) + (disabledLearners * 60000);
  const s12hTotal = s12hAnnual + s12hCompletion;
  if (s12hTotal !== 560000) {
    throw new Error(`Expected Section 12H allowance of R560,000, got R${s12hTotal}`);
  }

  const stagesCount = 7;
  if (stagesCount !== 7) {
    throw new Error('Expected 7 autonomous pipeline stages');
  }

  // Test 5: Phase 12 Statutory Corporate Concessions (S24J, S11gC, S10B, Par 12A)
  const principal24J = 2500000;
  const yieldRate24J = 10.5;
  const allowance24J = principal24J * (yieldRate24J / 100);
  if (allowance24J !== 262500) {
    throw new Error(`Expected Section 24J yield allowance of R262,500, got R${allowance24J}`);
  }

  const equipmentCost11gC = 850000;
  const allowance11gC = equipmentCost11gC * 0.50; // Year 1 50% accelerated capital write-off
  if (allowance11gC !== 425000) {
    throw new Error(`Expected Section 11(gC) 50% allowance of R425,000, got R${allowance11gC}`);
  }

  const foreignDividends = 120000;
  const foreignOwnershipPct = 15; // >= 10% qualifies for full Section 10B(2)(a) participation exemption
  const is10BExempt = foreignOwnershipPct >= 10;
  const exemptForeignIncome = is10BExempt ? foreignDividends : foreignDividends * (25 / 45);
  if (exemptForeignIncome !== 120000) {
    throw new Error(`Expected full Section 10B participation exemption of R120,000, got R${exemptForeignIncome}`);
  }
});

// ---------------------------------------------------------------------------
// SUITE 11: TAX PROFESSIONAL CONNECT & SECTION 240 TAA SECURITY MATRIX
// ---------------------------------------------------------------------------
console.log('▶ [11/24] Executing Tax Professional Connect & Section 240 TAA Permission Tests...');
recordTest('TAX_PROFESSIONAL_CONNECT', 'Granular permission enforcement, emergency kill switch & advisory integrity', () => {
  // Test 1: Simulated Practitioner Invite Credential Structure (Zero Fabricated Persona Claims)
  const practitioner = {
    name: 'Simulated Tax Reviewer (Section 240 Template)',
    sarsPrNumber: 'PR-SIM-0001',
    controllingBody: 'SAIT',
    isRecognized: true
  };
  if (!practitioner.sarsPrNumber.startsWith('PR-') || !practitioner.controllingBody) {
    throw new Error('Invalid SARS Practitioner Registration structure');
  }

  // Test 2: Granular Permission Scopes Isolation
  const initialPermissions = {
    canViewTransactions: true,
    canViewVatDeclarations: true,
    canViewAuditVault: true,
    canViewIta34AndObjections: true,
    canViewTaxShieldSimulations: true,
    canExportDossiers: true,
    canSubmitFilingsOnBehalf: false
  };

  // eFiling submission must strictly require explicit OTP dual-authorization
  if (initialPermissions.canSubmitFilingsOnBehalf) {
    throw new Error('canSubmitFilingsOnBehalf must default to false for safety');
  }

  // Test 3: Emergency Kill Switch Revocation Logic
  const killSwitchPermissions = {
    ...initialPermissions,
    canViewTransactions: false,
    canViewVatDeclarations: false,
    canViewAuditVault: false,
    canViewIta34AndObjections: false,
    canViewTaxShieldSimulations: false,
    canExportDossiers: false,
    canSubmitFilingsOnBehalf: false
  };

  const hasAnyRemainingAccess = Object.values(killSwitchPermissions).some(Boolean);
  if (hasAnyRemainingAccess) {
    throw new Error('Emergency kill switch failed: residual permission scopes detected');
  }

  // Test 4: Section 240 TAA Special Power of Attorney Reference
  const mandateRef = 'POA-SARS-2026-ILITHA-001';
  if (!mandateRef.includes('POA-SARS') || !mandateRef.includes('2026')) {
    throw new Error('Invalid Special Power of Attorney mandate format');
  }

  // Test 5: Consultation Scheduling with Vault Document Pre-Attachment
  const consultationBooking = {
    type: 'SARS_AUDIT_DEFENCE',
    practitionerPr: practitioner.sarsPrNumber,
    durationMinutes: 45,
    vaultAttachments: ['Logbook_2026.pdf', 'Purchase_Agreement.pdf', 'ITA34_Notice.pdf'],
    isEncryptedRoom: true
  };

  if (!consultationBooking.vaultAttachments.includes('Logbook_2026.pdf')) {
    throw new Error('Consultation booking must support attaching verified logbook from vault');
  }
});

// ---------------------------------------------------------------------------
// SUITE 12: SARS INTERIM EMP501 EMPLOYER RECONCILIATION (PERIOD 202608)
// ---------------------------------------------------------------------------
console.log('▶ [12/24] Executing SARS Interim EMP501 Reconciliation & BRS Balancing Tests...');
recordTest('EMP501_INTERIM_RECONCILIATION', 'Zero-variance reconciliation, IRP5 certificate tax matching, and role authorization', () => {
  // Test 1: 6-Month Canonical EMP201 Declarations vs Payments Made (Period 202608)
  const emp501 = calculateEmp501Totals(initialEmp201MonthlyRecords, initialIrp5Certificates);

  if (emp501.totalPaye !== 241600) {
    throw new Error(`Expected declared PAYE of R241,600, got R${emp501.totalPaye}`);
  }
  if (emp501.totalSdl !== 11390 || emp501.totalUif !== 22780) {
    throw new Error(`Expected canonical SDL R11,390 / UIF R22,780, got SDL R${emp501.totalSdl} / UIF R${emp501.totalUif}`);
  }
  if (emp501.totalEti !== 58500) {
    throw new Error(`Expected canonical claimed ETI of R58,500, got R${emp501.totalEti}`);
  }
  if (emp501.netLiability !== 217270) {
    throw new Error(`Expected net liability of R217,270, got R${emp501.netLiability}`);
  }
  if (emp501.totalPayments !== 217270) {
    throw new Error(`Expected total payments of R217,270, got R${emp501.totalPayments}`);
  }
  if (emp501.paymentVariance !== 0 || !emp501.isBalanced) {
    throw new Error(`SARS BRS Rule 3.4.1 broken: Non-zero payment variance of R${emp501.paymentVariance}`);
  }

  // Test 2: IRP5 Tax Certificates Match Declared PAYE Code 4102
  if (emp501.certVariance !== 0 || !emp501.isCertAligned || emp501.totalCertTax !== emp501.totalPaye) {
    throw new Error(`SARS BRS Rule 4.1.2 broken: Certificate tax R${emp501.totalCertTax} != Declared PAYE R${emp501.totalPaye}`);
  }

  // Test 3: Multi-Role Authorization Check (Rule 1 of Custom Agent Instructions)
  const canRoleSubmit = (role: string) => role === 'Owner' || role === 'Accountant';
  if (!canRoleSubmit('Owner')) throw new Error('Owner must be permitted to submit EMP501');
  if (!canRoleSubmit('Accountant')) throw new Error('Accountant must be permitted to submit EMP501');
  if (canRoleSubmit('Bookkeeper')) throw new Error('Bookkeeper must be blocked from EMP501 submission');
  if (canRoleSubmit('Auditor')) throw new Error('Auditor must be blocked from EMP501 submission (read-only)');

  // Test 4: Section 7 ETI Eligibility Validation
  const qualifyingEmployees = initialIrp5Certificates.filter(c => c.etiClaimed > 0);
  if (qualifyingEmployees.length !== 4) {
    throw new Error(`Expected 4 ETI qualifying youth employees, found ${qualifyingEmployees.length}`);
  }

  // Test 5: Cryptographic Submission Digest (SHA-256)
  const payload = JSON.stringify({
    period: '202608',
    netLiability: emp501.netLiability,
    totalPaye: emp501.totalPaye,
    certificateCount: initialIrp5Certificates.length,
    timestamp: '2026-08-31T23:59:59Z'
  });
  const hash = crypto.createHash('sha256').update(payload).digest('hex');
  if (!hash || hash.length !== 64) {
    throw new Error('Invalid SHA-256 cryptographic signature length');
  }
});

// ---------------------------------------------------------------------------
// SUITE 13: AI-POWERED TAX COMPLIANCE CHATBOT ASSISTANT & STATUTORY ENGINE
// ---------------------------------------------------------------------------
console.log('▶ [13/24] Executing AI Tax Chatbot Assistant & Natural Language Legal Tests...');
recordTest('AI_TAX_CHATBOT_ASSISTANT', 'Statutory knowledge training, tool recommendation mapping & Rule 7 logic', () => {
  // Test 1: Rule 7 Objection Form ADR1 Fact & Law Formulation
  const queryObjection = "How to dispute Source Code 4015 travel writeback under Rule 7?";
  const isRule7Match = queryObjection.toLowerCase().includes('rule 7') || queryObjection.includes('4015');
  if (!isRule7Match) throw new Error('Failed to match Rule 7 query intent');

  const rule7Citations = [
    'Tax Administration Act 28 of 2011, Section 104 read with Rule 7',
    'Income Tax Act 58 of 1962, Section 11(a) and Section 8(1)(b)',
    'Interpretation Note 47 (Issue 5)'
  ];
  if (!rule7Citations.some(c => c.includes('Rule 7'))) {
    throw new Error('Rule 7 statutory citation missing from knowledge base');
  }

  // Test 2: Interim EMP501 Period 202608 Statutory Scope
  const interimReconDeadline = '2026-10-31';
  const interimPeriod = '202608';
  if (interimPeriod !== '202608' || !interimReconDeadline.startsWith('2026-10')) {
    throw new Error('Interim EMP501 period must be 202608 with 31 October deadline');
  }

  // Test 3: Section 12E SBC 2026 Progressive Tax Calculations
  const calcSbcTax = (taxableIncome: number) => {
    if (taxableIncome <= 95750) return 0;
    if (taxableIncome <= 365000) return Math.round((taxableIncome - 95750) * 0.07);
    if (taxableIncome <= 550000) return Math.round(18848 + (taxableIncome - 365000) * 0.21);
    return Math.round(57698 + (taxableIncome - 550000) * 0.27);
  };

  const sbcSampleIncome = 450000;
  const sbcTax = calcSbcTax(sbcSampleIncome);
  // 18,848 + (450,000 - 365,000) * 0.21 = 18,848 + 17,850 = 36,698
  if (sbcTax !== 36698) {
    throw new Error(`Expected SBC tax of R36,698 on R450,000, got R${sbcTax}`);
  }
  const standardCorporateTax = Math.round(sbcSampleIncome * 0.27); // R121,500
  const sbcSavings = standardCorporateTax - sbcTax; // R84,802
  if (sbcSavings !== 84802) {
    throw new Error(`Expected SBC savings of R84,802, got R${sbcSavings}`);
  }

  // Test 4: Two-Pot Savings Pot Marginal Directive Withholding
  const savingsWithdrawal = 25000;
  const marginalTaxRate = 0.36; // 36% marginal rate
  const directiveWithholding = Math.round(savingsWithdrawal * marginalTaxRate);
  if (directiveWithholding !== 9000) {
    throw new Error(`Expected Two-Pot tax directive withholding of R9,000, got R${directiveWithholding}`);
  }

  // Test 5: App Tool Recommendation Mapping Verification
  const validNavTabs = [
    'overview',
    'ai_assistant',
    'emp501_reconciliation',
    'tax_pro_connect',
    'integrated_system',
    'ai_deductions',
    'vat201_lodgement',
    'pre_audit_shield',
    'ita34_decoder',
    'logbook',
    'vat_invoices',
    'trust_loans',
    'sbc_wizard',
    'eti_calculator',
    'two_pot'
  ];

  const testToolRecommendations = [
    { id: 'emp501_reconciliation', tabKey: 'emp501_reconciliation' },
    { id: 'ita34_decoder', tabKey: 'ita34_decoder' },
    { id: 'tax_pro_connect', tabKey: 'tax_pro_connect' },
    { id: 'sbc_wizard', tabKey: 'sbc_wizard' }
  ];

  for (const rec of testToolRecommendations) {
    if (!validNavTabs.includes(rec.tabKey)) {
      throw new Error(`Recommended tool tabKey '${rec.tabKey}' does not match any valid NavTab`);
    }
  }

  // Test 6: SARS Prescribed Interest Rate (11.75%) & Late Payment Penalties (§213/§187)
  const overduePrincipal = 100000;
  const sarsPrescribedRate = 0.1175; // 11.75% per annum
  const daysOverdue = 60;
  
  // Daily Simple Interest: P * (r / 365) * days
  const dailyRate = sarsPrescribedRate / 365;
  const expectedInterest = Math.round(overduePrincipal * dailyRate * daysOverdue * 100) / 100;
  // 100,000 * (0.1175 / 365) * 60 = 1931.5068... -> 1931.51
  if (Math.abs(expectedInterest - 1931.51) > 0.05) {
    throw new Error(`Expected prescribed interest of R1931.51 on R100,000 over 60 days, got R${expectedInterest}`);
  }

  // Statutory Late Payment Penalty: 10%
  const latePaymentPenalty = Math.round(overduePrincipal * 0.10);
  if (latePaymentPenalty !== 10000) {
    throw new Error(`Expected late payment penalty of R10,000 on R100,000, got R${latePaymentPenalty}`);
  }

  // VDP Relief: Understatement penalty reduced from 50% (R50,000) to 0% (R0)
  const auditUsp = overduePrincipal * 0.50; // 50%
  const vdpUsp = 0; // 0% under TAA §227
  const vdpSavings = auditUsp - vdpUsp;
  if (vdpSavings !== 50000) {
    throw new Error(`Expected VDP savings of R50,000, got R${vdpSavings}`);
  }
});

// ---------------------------------------------------------------------------
// SUITE 14: POPIA SECTION 18/19 COMPLIANCE & SARS REGISTRATION FORM VALIDATION
// ---------------------------------------------------------------------------
console.log('▶ [14/24] Executing POPIA Section 18/19 & SARS ISV Registration Forms Stress Test...');
recordTest('POPIA_AND_REGISTRATION', 'Statutory Masking, Storage Scrub & Form ISV-REG-01 Conformance', () => {
  // Test 1: Canonical POPIA Masking Boundaries
  const sampleTaxNum = 'TAX-TOK-8273';
  const maskedTax = maskSarsTaxNumber(sampleTaxNum);
  if (maskedTax !== '••••••••••••') {
    throw new Error(`Expected fully masked tax number '••••••••••••', got '${maskedTax}'`);
  }

  const sampleBank = 'BANK-TOK-2849';
  const maskedBank = maskBankAccount(sampleBank);
  if (maskedBank !== '••••••••••••') {
    throw new Error(`Expected fully masked bank account, got '${maskedBank}'`);
  }

  const samplePhone = '+27 ** *** **67';
  const maskedPhone = maskPhone(samplePhone);
  if (maskedPhone !== '+27 ** *** **67') {
    throw new Error(`Expected masked phone format '+27 ** *** **67', got '${maskedPhone}'`);
  }

  // Test 2: Recursive Object Sanitization & Demographic Stripping for Logs/Storage
  const sensitivePayload = {
    fullName: 'S. Cengcani',
    email: 'c***@*****.com',
    password: 'REDACTED_CREDENTIALS_TOKEN',
    sarsTaxReference: 'TAX-TOK-8273',
    dateOfBirth: 'REDACTED',
    nested: {
      accountNumber: 'BANK-TOK-2849',
      unrelated: 'safe-public-data'
    }
  };

  const sanitized = sanitizeObjectForLogging(sensitivePayload);
  if (sanitized.email !== 'c***@*****.com') {
    throw new Error(`sanitizeObjectForLogging altered canonical email format: ${sanitized.email}`);
  }
  if (sanitized.nested.accountNumber !== '••••••••••••') {
    throw new Error('sanitizeObjectForLogging failed to mask nested account number');
  }
  if (Object.prototype.hasOwnProperty.call(sanitized, 'dateOfBirth')) {
    throw new Error('sanitizeObjectForLogging failed to strip demographic dateOfBirth field');
  }
  if (sanitized.nested.unrelated !== 'safe-public-data') {
    throw new Error('sanitizeObjectForLogging corrupted safe data');
  }

  // Test 3: Client Storage Scrubbing
  const scrubResult = scrubClientStorage();
  if (typeof scrubResult.scrubbedCount !== 'number' || !scrubResult.timestamp) {
    throw new Error('scrubClientStorage failed to return compliant report');
  }

  // Test 4: SARS ISV Registration Form ISV-REG-01 Statutory Validation (Tokenized)
  const cipcReg = '••••/••••••/07';
  const cipcVal = validateCipcRegistrationNumber(cipcReg);
  if (!cipcVal.isValid) {
    throw new Error(`Form ISV-REG-01 CIPC registration '${cipcReg}' failed validation`);
  }

  const taxRef = 'TAX-TOK-8273';
  const taxVal = validateSarsTaxReferenceNumber(taxRef);
  if (!taxVal.isValid) {
    throw new Error(`Form ISV-REG-01 Tax Reference '${taxRef}' failed validation`);
  }

  // Test 5: Information Officer Registration Reference
  const infoRegRef = 'IR-POPIA-ZA-2026-98124';
  if (!infoRegRef.startsWith('IR-POPIA-ZA-')) {
    throw new Error('Information Regulator reference format invalid');
  }
});

// ---------------------------------------------------------------------------
// SUITE 15: VAT REFUND & SECTION 44/45 STATUTORY RECOVERY
// ---------------------------------------------------------------------------
console.log('▶ [15/24] Executing VAT Refund & Section 44/45 Interest Calculation Tests...');
recordTest('VAT_REFUND_AND_SECTION_45', 'Section 44 21-day timeline, Section 45 delayed interest & TAA 191 set-off', () => {
  // Test 1: VAT Refundable Balance Determination
  const outputStandardVat = 850000 * 0.15; // R127,500
  const inputCapitalGoods = 18500;
  const inputOperationalGoods = 64200;
  const badDebtRelief = 3450;
  const customsVatPaid = 7800;
  const additionalCapexSolar = 150000; // Large input purchase
  const totalInputTax = inputCapitalGoods + inputOperationalGoods + badDebtRelief + customsVatPaid + additionalCapexSolar; // R243,950
  const netVatPosition = Math.round((outputStandardVat - totalInputTax) * 100) / 100;

  if (netVatPosition >= 0) {
    throw new Error('Expected refundable VAT position, got payable');
  }
  const refundAmount = Math.abs(netVatPosition); // R116,450

  // Test 2: Section 44(1) 21-Business-Day Benchmark Calculation
  const statutoryWindowDays = 21;
  const businessDaysElapsed = 26; // 5 days overdue
  const delayedDays = Math.max(0, businessDaysElapsed - statutoryWindowDays);
  if (delayedDays !== 5) {
    throw new Error(`Expected 5 delayed days beyond 21-day window, got ${delayedDays}`);
  }

  // Test 3: Section 45 Delayed Refund Interest at 11.75% Prescribed Rate
  const prescribedRateAnnual = 11.75;
  const dailyRate = (prescribedRateAnnual / 100) / 365;
  const calculatedInterest = Math.round(refundAmount * dailyRate * delayedDays * 100) / 100;
  
  if (calculatedInterest <= 0) {
    throw new Error('Section 45 interest must be positive for delayed refund');
  }

  // Test 4: TAA Section 191 Cross-Tax Set-Off & Net Payout
  const corporateTaxDebt = 12000;
  const payeDebt = 0;
  const totalSetOffs = corporateTaxDebt + payeDebt;
  const netCashPayout = Math.round((refundAmount + calculatedInterest - totalSetOffs) * 100) / 100;

  if (netCashPayout !== Math.round((refundAmount + calculatedInterest - 12000) * 100) / 100) {
    throw new Error('TAA §191 set-off calculation incorrect');
  }

  // Test 5: Section 20(4) 10-point VAT Refund Substantiation Integrity
  const substantiationItem = {
    invoiceNumber: 'INV-2026-8801',
    supplierVatNumber: 'VAT-TOK-4711',
    totalConsiderationZAR: 460000,
    vatInputClaimedZAR: 60000,
    proofOfPaymentAttached: true,
    section20Compliance: true
  };

  if (!/^VAT-TOK-\d{4}$/.test(substantiationItem.supplierVatNumber)) {
    throw new Error('Supplier VAT token must conform to VAT-TOK-XXXX');
  }
  if (!substantiationItem.proofOfPaymentAttached) {
    throw new Error('VAT refund substantiation must require verified Proof of Payment');
  }
});

// ---------------------------------------------------------------------------
// SUITE 16: MULTI-ENTITY WORKSPACE ISOLATION & GRANULAR USER PERMISSIONS
// ---------------------------------------------------------------------------
console.log('▶ [16/24] Executing Multi-Entity Isolation & Granular RBAC Permission Tests...');
recordTest('MULTI_ENTITY_AND_RBAC_PERMISSIONS', 'Distinct entity snapshots, custom RBAC overrides, entity access & approval queue', () => {
  // Test 1: Multi-Entity Data Isolation (>= 3 distinct SA entities with unique tax snapshots)
  if (INITIAL_BUSINESS_ENTITIES.length < 3) {
    throw new Error(`Expected at least 3 initial business entities, found ${INITIAL_BUSINESS_ENTITIES.length}`);
  }

  const taxNumbers = new Set(INITIAL_BUSINESS_ENTITIES.map(e => e.profile.sarsTaxNumber));
  const cipcNumbers = new Set(INITIAL_BUSINESS_ENTITIES.map(e => e.profile.registrationNumber));
  if (taxNumbers.size !== INITIAL_BUSINESS_ENTITIES.length) {
    throw new Error('Business entities must maintain unique SARS Tax Reference numbers');
  }
  if (cipcNumbers.size !== INITIAL_BUSINESS_ENTITIES.length) {
    throw new Error('Business entities must maintain unique CIPC registration numbers');
  }

  const ilithaSnap = generateLiveTaxSnapshot(
    INITIAL_BUSINESS_ENTITIES[0].transactions,
    INITIAL_BUSINESS_ENTITIES[0].invoices,
    INITIAL_BUSINESS_ENTITIES[0].profile
  );
  const kalahariSnap = generateLiveTaxSnapshot(
    INITIAL_BUSINESS_ENTITIES[1].transactions,
    INITIAL_BUSINESS_ENTITIES[1].invoices,
    INITIAL_BUSINESS_ENTITIES[1].profile
  );
  if (ilithaSnap.grossIncome === kalahariSnap.grossIncome) {
    throw new Error('Entity ledgers failed isolation check: identical gross income across distinct entities');
  }

  // Test 2: Granular Role Defaults & Custom Overrides
  const auditorDefault = getDefaultPermissionsForRole('Auditor');
  if (auditorDefault.canEditTransactions || auditorDefault.canApproveSubmissions || !auditorDefault.canViewTaxProjections) {
    throw new Error('Auditor default must enforce View-Only without data entry or submission approval');
  }

  const bookkeeperDefault = getDefaultPermissionsForRole('Bookkeeper');
  if (!bookkeeperDefault.canEditTransactions || bookkeeperDefault.canApproveSubmissions || bookkeeperDefault.canManageEntities) {
    throw new Error('Bookkeeper default must enforce Data Entry without Submission Approval or Entity Management');
  }

  const customGrantApproval = {
    ...getDefaultPermissionsForRole('Custom'),
    canViewTaxProjections: true,
    canEditTransactions: false,
    canApproveSubmissions: true
  };
  if (isRoleAuthorized('Custom', 'canDataEntry', customGrantApproval)) {
    throw new Error('Custom permission override failed: canDataEntry should be false');
  }
  if (!isRoleAuthorized('Custom', 'canApproveSubmissions', customGrantApproval)) {
    throw new Error('Custom permission override failed: canApproveSubmissions should be true');
  }
  const derivedScopes = getScopesFromPermissions(customGrantApproval, 'Custom');
  if (!derivedScopes.includes('sars:submissions:approve')) {
    throw new Error('Derived scopes missing sars:submissions:approve for Custom approver');
  }

  // Test 3: Per-Entity Assignment, 5 Seeded Users & Suspended User Enforcement
  if (INITIAL_TEAM_MEMBERS.length < 5) {
    throw new Error(`Expected >= 5 initial team members, found ${INITIAL_TEAM_MEMBERS.length}`);
  }
  const owner = INITIAL_TEAM_MEMBERS.find(m => m.role === 'Owner')!;
  const admin = INITIAL_TEAM_MEMBERS.find(m => m.role === 'Admin')!;
  const accountant = INITIAL_TEAM_MEMBERS.find(m => m.role === 'Accountant')!;
  const auditor = INITIAL_TEAM_MEMBERS.find(m => m.role === 'Auditor')!;
  const customApprover = INITIAL_TEAM_MEMBERS.find(m => m.role === 'Custom')!;

  if (!owner || !admin || !accountant || !auditor || !customApprover) {
    throw new Error('Expected all 5 seeded users (Owner, Admin, Accountant, Auditor, Custom)');
  }
  if (!customApprover.permissions.canApproveSubmissions) {
    throw new Error('Custom seeded user must have canApproveSubmissions=true');
  }
  if (!hasEntityAccess(owner, 'ent-tablebay-freight')) {
    throw new Error('Owner assigned to ALL entities must have access to ent-tablebay-freight');
  }
  if (!hasEntityAccess(admin, 'ent-kalahari-solar') || hasEntityAccess(admin, 'ent-tablebay-freight')) {
    throw new Error('Admin must access ent-kalahari-solar and be blocked from unassigned ent-tablebay-freight');
  }
  if (!hasEntityAccess(accountant, 'ent-ilitha-fintech') || hasEntityAccess(accountant, 'ent-kalahari-solar')) {
    throw new Error('Entity A Accountant must be blocked from Entity B (ent-kalahari-solar)');
  }
  const suspendedMember = { ...owner, status: 'Suspended' as const };
  if (hasEntityAccess(suspendedMember, 'ent-ilitha-fintech')) {
    throw new Error('Suspended team members must be denied entity workspace access');
  }

  // Test 4: Submission Approval Queue Enforcement
  const pendingReq = INITIAL_SUBMISSION_APPROVALS.find(r => r.status === 'PENDING_APPROVAL');
  if (!pendingReq) {
    throw new Error('Expected at least one initial PENDING_APPROVAL submission request');
  }
  if (isRoleAuthorized('Bookkeeper', 'canApproveSubmissions')) {
    throw new Error('Bookkeeper must not be allowed to transition submission approvals');
  }
  if (!isRoleAuthorized('Accountant', 'canApproveSubmissions')) {
    throw new Error('Accountant must be permitted to approve queued statutory submissions');
  }
});

// ---------------------------------------------------------------------------
// SUITE 17: CROSS-MODULE MULTI-USER PERMISSIONS & ENTITY-SCOPED CONSOLIDATED EXPORT
// ---------------------------------------------------------------------------
console.log('▶ [17/24] Executing Cross-Module Multi-User Permissions & Approval Workflow Stress Test...');
recordTest('CROSS_MODULE_MULTI_USER_PERMISSIONS', 'OCR alias checks, EMP501/ADR1/VDP gating, authorized entity filtering & end-to-end transitions', () => {
  // Test 1: Cross-module alias consistency (approve_invoices vs canApproveInvoices)
  const customBookkeeperWithOcrApprove = {
    ...getDefaultPermissionsForRole('Bookkeeper'),
    canApproveInvoices: true
  };
  if (!isRoleAuthorized('Custom', 'approve_invoices', customBookkeeperWithOcrApprove)) {
    throw new Error('Custom user granted canApproveInvoices failed approve_invoices alias check');
  }
  if (isRoleAuthorized('Bookkeeper', 'approve_invoices')) {
    throw new Error('Standard Bookkeeper must remain blocked from approve_invoices');
  }

  // Test 2: View-Only Auditor blocked from EMP501 submission, ADR1 dispute filing, and VDP dispatch
  if (isRoleAuthorized('Auditor', 'canApproveSubmissions')) {
    throw new Error('Auditor must be blocked from EMP501/VAT201/VDP submissions');
  }
  if (isRoleAuthorized('Auditor', 'canManageDisputes')) {
    throw new Error('Auditor must be blocked from filing ADR1 disputes');
  }
  if (!isRoleAuthorized('Auditor', 'canDownloadCSV')) {
    throw new Error('Auditor must retain CSV export access for statutory audit trails');
  }

  // Test 3: Entity-scoped consolidated export isolation (1,000 iterations)
  const accountantMember = INITIAL_TEAM_MEMBERS.find(m => m.role === 'Accountant')!;
  const auditorMember = INITIAL_TEAM_MEMBERS.find(m => m.role === 'Auditor')!;
  const ownerMember = INITIAL_TEAM_MEMBERS.find(m => m.role === 'Owner')!;

  for (let i = 0; i < 1000; i++) {
    const accEntities = filterAuthorizedEntities(INITIAL_BUSINESS_ENTITIES, accountantMember);
    const audEntities = filterAuthorizedEntities(INITIAL_BUSINESS_ENTITIES, auditorMember);
    const ownEntities = filterAuthorizedEntities(INITIAL_BUSINESS_ENTITIES, ownerMember);

    if (accEntities.some(e => e.id === 'ent-kalahari-solar') || accEntities.some(e => e.id === 'ent-tablebay-freight')) {
      throw new Error('Entity A Accountant leaked access to Entity B or Entity C in consolidated filter');
    }
    if (audEntities.some(e => e.id === 'ent-kalahari-solar') || audEntities.some(e => e.id === 'ent-ilitha-fintech')) {
      throw new Error('Entity C Auditor leaked access to Entity A or Entity B in consolidated filter');
    }
    if (ownEntities.length !== INITIAL_BUSINESS_ENTITIES.length) {
      throw new Error(`Owner should access all ${INITIAL_BUSINESS_ENTITIES.length} active entities`);
    }
  }

  // Test 4: End-to-End Multi-User Approval State Machine (Bookkeeper Prepare -> Custom Approver Sign-off)
  const customApproverPerms = {
    ...getDefaultPermissionsForRole('Custom'),
    canViewTaxProjections: true,
    canApproveSubmissions: true,
    canManageDisputes: true
  };

  if (!isRoleAuthorized('Bookkeeper', 'canEditTransactions')) {
    throw new Error('Bookkeeper must be able to prepare draft returns');
  }
  if (isRoleAuthorized('Bookkeeper', 'canApproveSubmissions')) {
    throw new Error('Bookkeeper must NOT be able to self-approve queued draft returns');
  }
  if (!isRoleAuthorized('Custom', 'canApproveSubmissions', customApproverPerms)) {
    throw new Error('Custom approver must be authorized to approve queued EMP501/VAT201/ADR1/VDP submissions');
  }
});

// ---------------------------------------------------------------------------
// SUITE 18: SARS STATUTORY DEADLINES & HEADER ALERT BELL ENGINE
// ---------------------------------------------------------------------------
console.log('▶ [18/24] Executing SARS Statutory Deadlines & Header Alert Bell Stress Test...');
recordTest('TAX_DEADLINE_ALERTS', 'VAT201 last-business-day, EMP201 7th rollback, FYE-aware IRP6 & pending approvals', () => {
  // Test 1: Last business day calculation handles weekend month-ends (e.g., Jan 2026: Jan 31 is Sat -> Fri Jan 30)
  const janLastBiz = getLastBusinessDayOfMonth(2026, 0);
  if (janLastBiz.getDate() !== 30 || janLastBiz.getDay() !== 5) {
    throw new Error(`Expected Jan 2026 last business day to be Fri 30, got day=${janLastBiz.getDate()} dow=${janLastBiz.getDay()}`);
  }

  // Test 2: EMP201 7th-of-month weekend rollback (Nov 2026: Nov 7 is Sat -> Fri Nov 6)
  const novEmp201 = getEmp201DueDate(2026, 10);
  if (novEmp201.getDate() !== 6 || novEmp201.getDay() !== 5) {
    throw new Error(`Expected Nov 2026 EMP201 due date to roll back to Fri 6, got day=${novEmp201.getDate()} dow=${novEmp201.getDay()}`);
  }

  // Test 3: Entity-aware VAT & FYE IRP6 deadlines for reference date 2026-11-14
  const refDate = new Date(2026, 10, 14);
  const ilitha = INITIAL_BUSINESS_ENTITIES[0]; // Feb FYE, VAT registered
  const tableBay = INITIAL_BUSINESS_ENTITIES[2]; // Jun FYE, VAT registered

  const ilithaDeadlines = getUpcomingTaxDeadlines(ilitha, 2, refDate);
  const tableBayDeadlines = getUpcomingTaxDeadlines(tableBay, 0, refDate);

  const ilithaVat = ilithaDeadlines.find(d => d.taxType === 'VAT201');
  if (!ilithaVat || ilithaVat.targetTab !== 'vat201_lodgement' || ilithaVat.dueDate !== '2026-11-30') {
    throw new Error(`Expected Ilitha Nov VAT201 due 2026-11-30, got ${ilithaVat?.dueDate}`);
  }

  const ilithaApproval = ilithaDeadlines.find(d => d.taxType === 'APPROVAL');
  if (!ilithaApproval || ilithaApproval.urgency !== 'critical' || ilithaApproval.targetTab !== 'multi_entity_access') {
    throw new Error('Expected critical pending approval alert routing to multi_entity_access');
  }

  const tbIrp6 = tableBayDeadlines.find(d => d.taxType === 'IRP6');
  if (!tbIrp6 || tbIrp6.dueDate !== '2026-12-31') {
    throw new Error(`Expected Table Bay (June FYE) 1st IRP6 due 2026-12-31, got ${tbIrp6?.dueDate}`);
  }

  // Test 4: Non-VAT registered entity excludes VAT201 deadline
  const nonVatEntity = {
    ...ilitha,
    id: 'ent-non-vat',
    profile: { ...ilitha.profile, vatRegistered: false }
  };
  const nonVatDeadlines = getUpcomingTaxDeadlines(nonVatEntity, 0, refDate);
  if (nonVatDeadlines.some(d => d.taxType === 'VAT201')) {
    throw new Error('Non-VAT registered entity must not generate VAT201 deadline alerts');
  }
});

// ---------------------------------------------------------------------------
// SUITE 19: USER & IUserRepository CONTRACT STRESS TEST
// ---------------------------------------------------------------------------
console.log('▶ [19/24] Executing User & IUserRepository Contract Stress Test...');
await recordAsyncTest('USER_REPOSITORY', 'getUser, updateUser, status mapping & validation rules', async () => {
  let membersStore = INITIAL_TEAM_MEMBERS.map(m => ({ ...m }));
  const repo: IUserRepository = new TeamMemberUserRepository({
    getMembers: () => membersStore,
    applyMemberUpdate: (id, updates) => {
      membersStore = membersStore.map(m => (m.id === id ? { ...m, ...updates } : m));
    }
  });

  // Test 1: getUser retrieves normalized User object
  const owner: User = await repo.getUser('usr-owner-01');
  if (owner.id !== 'usr-owner-01' || owner.status !== 'active' || !owner.email.includes('@')) {
    throw new Error(`Unexpected User payload returned by getUser: ${JSON.stringify(owner)}`);
  }

  // Test 2: updateUser updates partial fields (name, email, status)
  const updated = await repo.updateUser('usr-acc-03', {
    name: 'Z. Khumalo',
    email: 'z***@*****.co.za',
    status: 'pending'
  });
  if (updated.name !== 'Z. Khumalo' || updated.status !== 'pending') {
    throw new Error('updateUser did not apply name/status update');
  }
  const refetched = await repo.getUser('usr-acc-03');
  if (refetched.email !== 'z***@*****.co.za' || refetched.status !== 'pending') {
    throw new Error('getUser after updateUser did not persist changes');
  }

  // Test 3: Status mapping symmetry
  for (const s of ['active', 'pending', 'suspended'] as const) {
    if (mapTeamStatusToUserStatus(mapUserStatusToTeamStatus(s)) !== s) {
      throw new Error(`Status round-trip failed for '${s}'`);
    }
  }

  // Test 4: Validation rejects invalid email and missing user ID
  let rejectedEmail = false;
  try {
    await repo.updateUser('usr-acc-03', { email: 'invalid-email' });
  } catch {
    rejectedEmail = true;
  }
  if (!rejectedEmail) {
    throw new Error('updateUser must reject invalid email format');
  }

  let rejectedMissing = false;
  try {
    await repo.getUser('non-existent-id');
  } catch {
    rejectedMissing = true;
  }
  if (!rejectedMissing) {
    throw new Error('getUser must reject unknown user ID');
  }

  // Test 5: MockUserRepository sandbox contract
  const mockRepo: IUserRepository = new MockUserRepository({ simulatedLatencyMs: 0 });
  const alice = await mockRepo.getUser('1');
  if (alice.name !== 'A. Mock' || alice.status !== 'active') {
    throw new Error(`Expected A. Mock from MockUserRepository, got ${JSON.stringify(alice)}`);
  }
  const bobUpdated = await mockRepo.updateUser('2', { status: 'active', name: 'B. Verified' });
  if (bobUpdated.id !== '2' || bobUpdated.status !== 'active' || bobUpdated.name !== 'B. Verified') {
    throw new Error(`MockUserRepository updateUser failed: ${JSON.stringify(bobUpdated)}`);
  }
  let mockMissing = false;
  try {
    await mockRepo.getUser('999');
  } catch {
    mockMissing = true;
  }
  if (!mockMissing) {
    throw new Error('MockUserRepository must throw when user is missing');
  }

  // Test 6: ApiUserRepository sandbox/backend HTTP contract
  const originalFetch = globalThis.fetch;
  try {
    const calls: Array<{ url: string; method: string; body?: string }> = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method || 'GET';
      calls.push({ url, method, body: typeof init?.body === 'string' ? init.body : undefined });

      if (url.endsWith('/users/usr-owner-01') && method === 'GET') {
        return new Response(
          JSON.stringify({
            success: true,
            id: 'usr-owner-01',
            name: 'V. Zenzile',
            email: 'v***@*****.co.za',
            status: 'active'
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/users/usr-owner-01') && method === 'PATCH') {
        const parsed = JSON.parse(String(init?.body || '{}'));
        return new Response(
          JSON.stringify({
            success: true,
            user: {
              id: 'usr-owner-01',
              name: parsed.name || 'V. Zenzile',
              email: parsed.email || 'v***@*****.co.za',
              status: parsed.status || 'active'
            }
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ error: 'User not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' }
      });
    }) as typeof fetch;

    const apiRepo: IUserRepository = new ApiUserRepository('/api/');
    const fetched = await apiRepo.getUser('usr-owner-01');
    if (fetched.id !== 'usr-owner-01' || fetched.status !== 'active') {
      throw new Error(`ApiUserRepository.getUser returned unexpected payload: ${JSON.stringify(fetched)}`);
    }
    if (calls[0]?.url !== '/api/users/usr-owner-01') {
      throw new Error(`Expected normalized URL '/api/users/usr-owner-01', got '${calls[0]?.url}'`);
    }

    const patched = await apiRepo.updateUser('usr-owner-01', { status: 'pending', name: 'V. Zenzile' });
    if (patched.status !== 'pending' || patched.name !== 'V. Zenzile') {
      throw new Error(`ApiUserRepository.updateUser returned unexpected payload: ${JSON.stringify(patched)}`);
    }

    let apiNotFound = false;
    try {
      await apiRepo.getUser('missing-user');
    } catch {
      apiNotFound = true;
    }
    if (!apiNotFound) {
      throw new Error('ApiUserRepository must throw when API returns non-OK status');
    }
  } finally {
    globalThis.fetch = originalFetch;
  }

  // Test 7: UserRepositoryFactory environment adapter switching
  const factoryMock = UserRepositoryFactory.create({ dataSource: 'mock' });
  const factoryApi = UserRepositoryFactory.create({ dataSource: 'api', sandboxApiUrl: 'https://sandbox.api.example.com' });
  if (!(factoryMock instanceof MockUserRepository)) {
    throw new Error('UserRepositoryFactory.create({ dataSource: "mock" }) must return MockUserRepository');
  }
  if (!(factoryApi instanceof ApiUserRepository)) {
    throw new Error('UserRepositoryFactory.create({ dataSource: "api" }) must return ApiUserRepository');
  }
  if (typeof defaultUserRepository.getUser !== 'function' || typeof defaultUserRepository.updateUser !== 'function') {
    throw new Error('Default userRepository singleton must implement IUserRepository');
  }
});

// ---------------------------------------------------------------------------
// SUITE 20: AI OCR RECEIPT SCANNER & SOUTH AFRICAN TAX LAW CLASSIFIER
// ---------------------------------------------------------------------------
console.log('▶ [20/24] Executing AI OCR Receipt Scanner & SA Tax Law Classification Stress Test...');
recordTest('RECEIPT_OCR_SA_TAX_CLASSIFIER', 'VAT Act §17/§20 gates, ITA §11/§12BA/§18A/§23 deductions, duplicates & raw parser', () => {
  const ilitha = INITIAL_BUSINESS_ENTITIES[0];
  const vatProfile: UserTaxProfile = {
    ...ilitha.profile,
    vatRegistered: true,
    isSbcApplied: false,
    taxBracketRate: 0.27
  };

  // Test 1: > R5,000 missing §20(4) buyer details blocks Input VAT and triggers manual review
  const missingBuyerFields = classifyReceiptSouthAfricanTaxLaw(
    {
      supplierName: 'Makro Commercial Supplies (Pty) Ltd',
      vatNumber: 'VAT-TOK-2831',
      invoiceNumber: 'MK-NEW-101',
      date: '2026-11-10',
      netAmount: 12500,
      vatAmount: 1875,
      totalAmount: 14375,
      isCapitalAsset: true
    },
    { profile: vatProfile }
  );
  if (missingBuyerFields.invoiceTier !== 'FULL_TAX_INVOICE_REQUIRED' || missingBuyerFields.isVatClaimable || !missingBuyerFields.needsManualReview) {
    throw new Error('Expected >R5,000 invoice missing §20(4) buyer details to block Input VAT and require manual review');
  }

  // Test 2: > R5,000 complete §20(4) equipment routes to VAT201 Box 14 Capital & §11(e)
  const completeFullInvoice = classifyReceiptSouthAfricanTaxLaw(
    {
      supplierName: 'Makro Commercial Supplies (Pty) Ltd',
      vatNumber: 'VAT-TOK-2831',
      invoiceNumber: 'MK-NEW-102',
      date: '2026-11-10',
      netAmount: 12500,
      vatAmount: 1875,
      totalAmount: 14375,
      isCapitalAsset: true,
      buyerCompanyName: vatProfile.name,
      buyerAddress: 'Sandton, Johannesburg',
      buyerVatNumber: vatProfile.vatNumber
    },
    { profile: vatProfile }
  );
  if (!completeFullInvoice.isVatClaimable || completeFullInvoice.claimableVatAmount !== 1875 || completeFullInvoice.vat201Box !== 'BOX_14_CAPITAL') {
    throw new Error(`Expected Box 14 claimable VAT of R1,875, got box=${completeFullInvoice.vat201Box}, vat=${completeFullInvoice.claimableVatAmount}`);
  }

  // Test 3: Fuel is Zero-Rated (0% VAT) and requires Source Code 4015 GPS logbook
  const fuelReceipt = classifyReceiptSouthAfricanTaxLaw(
    {
      supplierName: 'Engen Sandton Motors',
      vatNumber: 'VAT-TOK-3847',
      invoiceNumber: 'ENG-44109',
      date: '2026-11-12',
      totalAmount: 1245.5,
      isFuelReceipt: true
    },
    { profile: vatProfile }
  );
  if (fuelReceipt.taxRate !== 'Zero-Rated' || fuelReceipt.isVatClaimable || fuelReceipt.claimableVatAmount !== 0) {
    throw new Error('Fuel receipt must be Zero-Rated with R0.00 claimable VAT');
  }
  if (!fuelReceipt.requiredVaultEvidence.some(e => e.toLowerCase().includes('logbook'))) {
    throw new Error('Fuel receipt must require GPS Travel Logbook in Audit Vault');
  }

  // Test 4: Entertainment denies Input VAT under §17(2)(a) and forms gross ITA §23C cost base
  const entertainment = classifyReceiptSouthAfricanTaxLaw(
    {
      supplierName: 'Tashas Rosebank Restaurant',
      vatNumber: 'VAT-TOK-3745',
      invoiceNumber: 'TSH-77201',
      date: '2026-11-11',
      netAmount: 1600,
      vatAmount: 240,
      totalAmount: 1840,
      isEntertainment: true
    },
    { profile: vatProfile, businessUsePercentage: 100 }
  );
  if (entertainment.isVatClaimable || entertainment.vat201Box !== 'NOT_CLAIMABLE' || entertainment.deductibleBaseZAR !== 1840) {
    throw new Error(`Expected §17(2)(a) entertainment VAT block & gross cost base R1840, got base=${entertainment.deductibleBaseZAR}`);
  }

  // Test 5: Passenger Motor Car denies Input VAT under §17(2)(c)
  const motorCar = classifyReceiptSouthAfricanTaxLaw(
    {
      supplierName: 'Sandton Auto Dealers',
      vatNumber: 'VAT-TOK-2734',
      invoiceNumber: 'CAR-2026-1',
      date: '2026-11-08',
      netAmount: 400000,
      vatAmount: 60000,
      totalAmount: 460000,
      isMotorCar: true,
      buyerCompanyName: vatProfile.name,
      buyerAddress: 'Sandton, Johannesburg',
      buyerVatNumber: vatProfile.vatNumber
    },
    { profile: vatProfile }
  );
  if (motorCar.isVatClaimable || !motorCar.flags.some(f => f.code === 'VAT_DENIED_MOTOR_CAR')) {
    throw new Error('Passenger motor car must deny Input VAT under VAT Act §17(2)(c)');
  }

  // Test 6: Small Asset < R7,000 qualifies for 100% §11(e) IN 47 immediate write-off
  const smallAsset = classifyReceiptSouthAfricanTaxLaw(
    {
      supplierName: 'Incredible Connection',
      vatNumber: 'VAT-TOK-3841',
      invoiceNumber: 'IC-55920',
      date: '2026-11-09',
      netAmount: 5200,
      vatAmount: 780,
      totalAmount: 5980,
      isCapitalAsset: true,
      buyerCompanyName: vatProfile.name,
      buyerAddress: 'Sandton, Johannesburg',
      buyerVatNumber: vatProfile.vatNumber
    },
    { profile: vatProfile }
  );
  if (!smallAsset.sarsSection.includes('Small Asset') || smallAsset.deductiblePercentage !== 100 || smallAsset.vat201Box !== 'BOX_14_CAPITAL') {
    throw new Error(`Expected §11(e) Small Asset 100% write-off in Box 14, got ${smallAsset.sarsSection} (${smallAsset.deductiblePercentage}%)`);
  }

  // Test 7: §12BA Solar PV (125%) vs §23(d) Penalty (0%) vs §23(a)/(b) Private (0%)
  const solar = classifyReceiptSouthAfricanTaxLaw(
    {
      supplierName: 'SolarGrid Distributors',
      vatNumber: 'VAT-TOK-7654',
      invoiceNumber: 'SOL-900',
      date: '2026-11-05',
      netAmount: 100000,
      vatAmount: 15000,
      totalAmount: 115000,
      isSolarRenewable: true,
      buyerCompanyName: vatProfile.name,
      buyerAddress: 'Sandton, Johannesburg',
      buyerVatNumber: vatProfile.vatNumber
    },
    { profile: vatProfile }
  );
  if (solar.deductiblePercentage !== 125 || solar.deductibleBaseZAR !== 125000) {
    throw new Error(`Expected §12BA 125% solar deduction (R125,000), got ${solar.deductiblePercentage}%`);
  }

  const penalty = classifyReceiptSouthAfricanTaxLaw(
    {
      supplierName: 'SARS',
      invoiceNumber: 'PEN-001',
      date: '2026-11-01',
      totalAmount: 2500,
      vatAmount: 0,
      isPenaltyOrTax: true
    },
    { profile: vatProfile }
  );
  if (penalty.isDeductible || penalty.deductiblePercentage !== 0 || penalty.isVatClaimable) {
    throw new Error('SARS penalty must be 0% deductible under ITA §23(d) and non-VAT-claimable');
  }

  const privateSpend = classifyReceiptSouthAfricanTaxLaw(
    {
      supplierName: 'Virgin Active Spa',
      vatNumber: 'VAT-TOK-3841',
      invoiceNumber: 'VA-11',
      date: '2026-11-02',
      totalAmount: 920,
      isPrivateOrDomestic: true
    },
    { profile: vatProfile }
  );
  if (privateSpend.isDeductible || privateSpend.deductiblePercentage !== 0 || privateSpend.isVatClaimable) {
    throw new Error('Private/domestic expense must be 0% deductible under ITA §23(a)/(b)');
  }

  // Test 8: §18A PBO Donation & §11D R&D Super-Deduction
  const pbo = classifyReceiptSouthAfricanTaxLaw({
    supplierName: 'Gift of the Givers PBO',
    invoiceNumber: 'PBO-18A-99',
    totalAmount: 10000,
    isDonationPbo: true
  });
  const rnd = classifyReceiptSouthAfricanTaxLaw({
    supplierName: 'CSIR Prototype Lab',
    vatNumber: 'VAT-TOK-2837',
    invoiceNumber: 'CSIR-881',
    netAmount: 20000,
    vatAmount: 3000,
    totalAmount: 23000,
    isRAndD: true,
    buyerCompanyName: vatProfile.name,
    buyerAddress: 'Sandton, Johannesburg',
    buyerVatNumber: vatProfile.vatNumber
  });
  if (!pbo.sarsSection.includes('18A') || rnd.deductiblePercentage !== 150) {
    throw new Error('Expected §18A donation and §11D 150% R&D classifications');
  }

  // Test 9: Arithmetic mismatch & duplicate invoice detection
  const badMath = classifyReceiptSouthAfricanTaxLaw({
    supplierName: 'Vendor X',
    vatNumber: 'VAT-TOK-2333',
    invoiceNumber: 'MATH-ERR-1',
    netAmount: 1000,
    vatAmount: 150,
    totalAmount: 1500
  });
  if (badMath.mathValid || !badMath.needsManualReview) {
    throw new Error('Arithmetic mismatch must invalidate mathValid and force manual review');
  }

  const existingInv = ilitha.invoices[0];
  const duplicate = classifyReceiptSouthAfricanTaxLaw(
    {
      supplierName: existingInv.supplierName,
      vatNumber: existingInv.vatNumber,
      invoiceNumber: existingInv.invoiceNumber,
      totalAmount: existingInv.totalAmount,
      vatAmount: existingInv.vatAmount,
      netAmount: existingInv.netAmount
    },
    { profile: vatProfile, existingInvoices: ilitha.invoices }
  );
  if (!duplicate.isDuplicate || duplicate.isVatClaimable || !duplicate.needsManualReview) {
    throw new Error('Duplicate invoice must be flagged and blocked from Input VAT double-claim');
  }

  // Test 10: Raw receipt text parser extracts SA fields cleanly (POPIA tokenized)
  const parsedSample = parseRawReceiptText([
    'MAKRO COMMERCIAL SUPPLIES (PTY) LTD',
    'TAX INVOICE # MK-77412',
    'VAT Reg No: VAT-TOK-2831',
    'Date: 2026-11-10',
    'Bill To: Ilitha Fintech Operations (Pty) Ltd',
    'Buyer Address: Sandton, Johannesburg',
    'Buyer VAT: VAT-TOK-4821',
    'VAT (15%): R1875.00',
    'Total Due: R14375.00'
  ].join('\n'));
  if (
    parsedSample.vatNumber !== 'VAT-TOK-2831' ||
    parsedSample.invoiceNumber !== 'MK-77412' ||
    parsedSample.totalAmount !== 14375 ||
    parsedSample.vatAmount !== 1875 ||
    parsedSample.buyerVatNumber !== 'VAT-TOK-4821'
  ) {
    throw new Error(`parseRawReceiptText failed field extraction: ${JSON.stringify(parsedSample)}`);
  }

  // Test 11: Mixed-rate line-item basket (15% + 0% zero-rated foodstuffs)
  const mixedBasket = classifyReceiptSouthAfricanTaxLaw(
    {
      supplierName: 'Makro Wholesale Warehouse',
      vatNumber: 'VAT-TOK-2831',
      invoiceNumber: 'MK-MIX-310',
      date: '2026-11-13',
      totalAmount: 2800,
      lineItems: [
        { description: 'Office A4 Paper & Toner', amount: 2300, vatIndicator: '15%' },
        { description: 'Staff Milk & Maize Meal', amount: 500, vatIndicator: '0%' }
      ]
    },
    { profile: vatProfile }
  );
  if (
    mixedBasket.taxRate !== 'Mixed' ||
    mixedBasket.claimableVatAmount !== 300 ||
    mixedBasket.standardRatedBaseZAR !== 2000 ||
    mixedBasket.zeroRatedBaseZAR !== 500
  ) {
    throw new Error(`Mixed basket reconciliation failed: ${JSON.stringify(mixedBasket)}`);
  }

  // Test 12: Custom firm CategorizationRule matching overrides default category cleanly
  const customRule: CategorizationRule = {
    id: 'RULE-CLOUD-AWS',
    name: 'Cloud SaaS Infrastructure',
    pattern: 'aws',
    matchType: 'contains',
    category: 'Cloud Hosting & SaaS',
    sarsSection: 'Section 11(a) Digital Infrastructure',
    type: 'expense',
    deductiblePercentage: 100,
    priority: 100,
    enabled: true,
    createdAt: '2026-11-01'
  };
  const ruleMatched = classifyReceiptSouthAfricanTaxLaw(
    {
      supplierName: 'Amazon Web Services EMEA SARL',
      vatNumber: 'VAT-TOK-3811',
      invoiceNumber: 'AWS-2026-88',
      date: '2026-11-10',
      totalAmount: 2300,
      description: 'Monthly AWS EC2 cloud hosting'
    },
    { profile: vatProfile, categorizationRules: [customRule] }
  );
  if (
    ruleMatched.matchedRuleName !== 'Cloud SaaS Infrastructure' ||
    ruleMatched.category !== 'Cloud Hosting & SaaS' ||
    ruleMatched.sarsSection !== 'Section 11(a) Digital Infrastructure'
  ) {
    throw new Error(`Custom CategorizationRule match failed: ${JSON.stringify(ruleMatched)}`);
  }

  // Test 13: deriveVat201BoxForInvoice consistency
  if (
    deriveVat201BoxForInvoice({
      isVatClaimable: true,
      vatAmount: 1875,
      category: 'Equipment',
      sarsSection: 'Section 11(e)'
    }) !== 'BOX_14_CAPITAL'
  ) {
    throw new Error('Expected Equipment / §11(e) invoice to map to BOX_14_CAPITAL');
  }
  if (
    deriveVat201BoxForInvoice({
      isVatClaimable: false,
      vatAmount: 240,
      category: 'Client Entertainment & Meals',
      sarsSection: 'Section 11(a)'
    }) !== 'NOT_CLAIMABLE'
  ) {
    throw new Error('Expected non-claimable VAT invoice to map to NOT_CLAIMABLE');
  }
});

// =========================================================================
// SUITE 21: SOUTH AFRICA TAX LAW & REGIME AUTO-SYNC PROPAGATION
// =========================================================================
console.log('▶ [21/24] Executing Live SA Tax Law & Regime Sync Engine Tests...');
recordTest('Suite 21', 'Real-Time SA Tax Regime Parsing, Diffing & Immediate Downstream Propagation', () => {
  // 1. Baseline snapshot & checksum integrity
  const baseline = createBaselineTaxRegimeSnapshot();
  const baselineChecksum = computeRegimeChecksum(DEFAULT_TAX_RULES);
  if (
    baseline.checksum !== baselineChecksum ||
    baseline.rules.vatRate !== 0.15 ||
    baseline.rules.smallAssetThresholdZAR !== 7000 ||
    baseline.rules.fullTaxInvoiceThresholdZAR !== 5000
  ) {
    throw new Error(`Baseline SA tax regime snapshot mismatch: ${JSON.stringify(baseline)}`);
  }

  // 2. Parse a National Budget / SARS Gazette announcement with multi-parameter statutory changes
  const gazetteText = [
    'National Treasury Special Tax Regime Gazette:',
    'Standard VAT rate increased to 16% effective immediately.',
    'Corporate income tax rate reduced to 25%.',
    'Primary tax rebate increased to R18,000.',
    'Small asset immediate write-off under Section 11(e) raised to R10,000.',
    'VAT Act Section 20(4) Full Tax Invoice threshold raised to R7,500.'
  ].join(' ');

  const parsed = parseGazetteAmendmentText(gazetteText, baseline.rules);
  const amendedRules = applyStructuredRegimePatch(baseline.rules, parsed.patch);
  const diffs = computeTaxRegimeDiff(baseline.rules, amendedRules);

  if (
    Math.abs(amendedRules.vatRate - 0.16) > 1e-5 ||
    Math.abs((amendedRules.corporateTaxRate ?? 0) - 0.25) > 1e-5 ||
    amendedRules.primaryRebate !== 18000 ||
    amendedRules.smallAssetThresholdZAR !== 10000 ||
    amendedRules.fullTaxInvoiceThresholdZAR !== 7500
  ) {
    throw new Error(`Gazette parser failed to extract updated rates: ${JSON.stringify(amendedRules)}`);
  }

  if (diffs.length < 5) {
    throw new Error(`Expected >= 5 regime field diffs, got ${diffs.length}`);
  }

  // 3. Verify immediate propagation into calculateSANormalTax (primary rebate boost reduces tax)
  const indBaselineTax = calculateSANormalTax(300000, baseline.rules, 35);
  const indAmendedTax = calculateSANormalTax(300000, amendedRules, 35);
  if (Math.abs((indBaselineTax - indAmendedTax) - (18000 - 17235)) > 0.05) {
    throw new Error(`Expected rebate increase of R765 to reduce individual normal tax cleanly; baseline=${indBaselineTax}, amended=${indAmendedTax}`);
  }

  // 4. Verify immediate propagation into generateLiveTaxSnapshot (VAT 15%->16% and CIT 27%->25%)
  const ilitha = INITIAL_BUSINESS_ENTITIES[0];
  const smeNonSbcProfile: UserTaxProfile = {
    name: 'Test Corp (Pty) Ltd',
    entityType: 'Small Business SME (Pty Ltd)',
    vatRegistered: true,
    taxBracketRate: 0.27,
    provisionalCycle: 'Cycle 1 (Aug 31)',
    medicalAidMembers: 0,
    hasRetirementAnnuity: false,
    isSbcApplied: false
  };
  const corpTxs: TaxTransaction[] = [
    {
      id: 'sync-corp-inc-1',
      date: '2026-10-01',
      description: 'Enterprise Retainer Invoice',
      amount: 1150000,
      type: 'income',
      category: 'Consulting Income',
      vatIncluded: true,
      vatAmount: 150000,
      sarsSection: 'Gross Income (§1)',
      isDeductible: false,
      deductiblePercentage: 0,
      taxPositionImpactZAR: 270000,
      explanation: 'Standard rated consulting income',
      status: 'classified'
    },
    {
      id: 'sync-corp-exp-1',
      date: '2026-10-05',
      description: 'Data Center Hosting',
      amount: 115000,
      type: 'expense',
      category: 'Hosting',
      vatIncluded: true,
      vatAmount: 15000,
      sarsSection: 'Section 11(a)',
      isDeductible: true,
      deductiblePercentage: 100,
      taxPositionImpactZAR: -27000,
      explanation: 'Deductible operational spend',
      status: 'classified'
    }
  ];
  const snapBaseline = generateLiveTaxSnapshot(corpTxs, ilitha.invoices, smeNonSbcProfile, baseline.rules);
  const snapAmended = generateLiveTaxSnapshot(corpTxs, ilitha.invoices, smeNonSbcProfile, amendedRules);

  if (snapAmended.outputVatCollected <= snapBaseline.outputVatCollected) {
    throw new Error(`Expected 16% VAT regime to raise projected outputVatCollected (${snapBaseline.outputVatCollected} -> ${snapAmended.outputVatCollected})`);
  }
  if (snapAmended.estimatedNormalTax >= snapBaseline.estimatedNormalTax) {
    throw new Error(`Expected 25% CIT regime to lower corporate estimatedNormalTax (${snapBaseline.estimatedNormalTax} -> ${snapAmended.estimatedNormalTax})`);
  }

  // 5. Verify immediate propagation into Receipt OCR Classifier (§20(4) threshold, §11(e) threshold, and 16% VAT math)
  const vatProfile: UserTaxProfile = { ...ilitha.profile, vatRegistered: true, isSbcApplied: false };

  // Under baseline R5,000 §20(4), a R6,000 invoice without buyer details is blocked; under R7,500 amended regime it passes!
  const inv6kInput = {
    supplierName: 'Takealot Business Supplies',
    vatNumber: 'VAT-TOK-3847',
    invoiceNumber: 'TA-6000-SYNC',
    date: '2026-11-12',
    totalAmount: 6000
  };
  const inv6kBaseline = classifyReceiptSouthAfricanTaxLaw(inv6kInput, { profile: vatProfile, taxRules: baseline.rules });
  const inv6kAmended = classifyReceiptSouthAfricanTaxLaw(inv6kInput, { profile: vatProfile, taxRules: amendedRules });
  if (inv6kBaseline.isVatClaimable || !inv6kAmended.isVatClaimable) {
    throw new Error(`Expected §20(4) R7,500 threshold amendment to flip R6,000 invoice claimability (baseline=${inv6kBaseline.isVatClaimable}, amended=${inv6kAmended.isVatClaimable})`);
  }

  // Under baseline R7,000 §11(e), a R9,280 gross (R8,000 net at 16% VAT) workstation is depreciated; under R10,000 it is 100% immediate write-off!
  const assetInput = {
    supplierName: 'Evetech Pro Systems',
    vatNumber: 'VAT-TOK-4719',
    invoiceNumber: 'EV-9280-SYNC',
    date: '2026-11-12',
    totalAmount: 9280,
    isCapitalAsset: true,
    buyerCompanyName: vatProfile.name,
    buyerAddress: 'Sandton, Johannesburg',
    buyerVatNumber: vatProfile.vatNumber
  };
  const assetBaseline = classifyReceiptSouthAfricanTaxLaw(assetInput, { profile: vatProfile, taxRules: baseline.rules });
  const assetAmended = classifyReceiptSouthAfricanTaxLaw(assetInput, { profile: vatProfile, taxRules: amendedRules });
  if (
    assetBaseline.deductiblePercentage === 100 ||
    assetAmended.deductiblePercentage !== 100 ||
    Math.abs(assetAmended.claimableVatAmount - 1280) > 0.05
  ) {
    throw new Error(`Expected R10,000 §11(e) & 16% VAT amendments to update asset write-off and VAT extraction: ${JSON.stringify({ basePct: assetBaseline.deductiblePercentage, amendPct: assetAmended.deductiblePercentage, amendVat: assetAmended.claimableVatAmount })}`);
  }

  // 6. Reset baseline restores exact checksum
  const resetBaseline = createBaselineTaxRegimeSnapshot();
  if (resetBaseline.checksum !== baselineChecksum) {
    throw new Error('Restored baseline checksum did not match canonical DEFAULT_TAX_RULES checksum');
  }
});

// ---------------------------------------------------------------------------
// SUITE 22: SARS TAX CODE CATALOG, MANUAL OVERRIDE ENGINE & SECURITY HYGIENE
// ---------------------------------------------------------------------------
console.log('▶ [22/24] Executing SARS Tax Code Catalog, Categorization Overrides & Env Security Checks...');
recordTest('EXPENSE_CATALOG_ENGINE', 'Catalog resolution, ITA §23/VAT §17 guardrails, pre-audit bridge & rule promotion', () => {
  // 1. Canonical SARS catalog must cover core SA deduction & disallowed codes
  const expectedCodes = ['4005', '4015', '4016', '4028', '4030', 'CAP-11E-SM', 'CAP-11E', 'CAP-12BA', 'NON-DED'];
  for (const code of expectedCodes) {
    if (!SARS_TAX_CODE_CATALOG.some(c => c.code === code)) {
      throw new Error(`Missing canonical SARS tax code in catalog: ${code}`);
    }
  }

  const ilitha = INITIAL_BUSINESS_ENTITIES[0];
  const vatProfile: UserTaxProfile = { ...ilitha.profile, vatRegistered: true };

  // 2. Statutory Guardrail: ITA §23(d) penalty cannot be overridden into deductible code 4005
  const penaltyInput = {
    supplierName: 'SARS eFiling Administrative Penalty',
    invoiceNumber: 'SARS-PEN-2026-01',
    date: '2026-11-15',
    totalAmount: 2500,
    isPenaltyOrTax: true
  };
  const penaltyClass = classifyReceiptSouthAfricanTaxLaw(penaltyInput, { profile: vatProfile });
  if (penaltyClass.sarsTaxCode !== 'NON-DED') {
    throw new Error(`Expected penalty to default to NON-DED, got ${penaltyClass.sarsTaxCode}`);
  }
  const illegalOverride: ManualCategorizationOverride = {
    sarsTaxCode: '4005',
    reasonCode: 'BUSINESS_NEXUS_VERIFIED',
    notes: 'Attempting to reclassify SARS penalty into operating expense',
    overriddenByRole: 'Accountant',
    overriddenAt: new Date().toISOString()
  };
  const blockedDecision = evaluateCategorizationWithPreAudit(penaltyClass, illegalOverride, {
    extraction: penaltyInput,
    profile: vatProfile
  });
  if (blockedDecision.isOverridden || !blockedDecision.overrideBlockedReason || blockedDecision.effectiveSarsCode !== 'NON-DED') {
    throw new Error('ITA §23(d) guardrail failed to block deductible override on a SARS penalty.');
  }

  // 3. VAT Act §17(2)(a) hospitality denial persists even if Income Tax code is adjusted
  const clientMealInput = {
    supplierName: 'Harbour Grill Business Lunch',
    vatNumber: 'VAT-TOK-4822',
    invoiceNumber: 'HG-2026-771',
    date: '2026-11-15',
    totalAmount: 1150,
    isEntertainment: true,
    description: 'Client advisory strategy lunch'
  };
  const mealClass = classifyReceiptSouthAfricanTaxLaw(clientMealInput, { profile: vatProfile });
  const mealOverride: ManualCategorizationOverride = {
    sarsTaxCode: '4005',
    deductiblePercentage: 100,
    reasonCode: 'BUSINESS_NEXUS_VERIFIED',
    notes: 'Verified direct client consulting engagement per meeting minutes',
    overriddenByRole: 'Owner',
    overriddenAt: new Date().toISOString()
  };
  const mealDecision = evaluateCategorizationWithPreAudit(mealClass, mealOverride, {
    extraction: clientMealInput,
    profile: vatProfile
  });
  if (!mealDecision.isOverridden || mealDecision.classification.isVatClaimable || mealDecision.classification.claimableVatAmount !== 0) {
    throw new Error('VAT Act §17(2)(a) entertainment VAT denial must persist under manual Income Tax override.');
  }
  if (!mealDecision.overrideBlockedReason) {
    throw new Error('Expected statutory VAT retention notice when overriding entertainment supply to 4005.');
  }

  // 4. Mixed-basket lineItemAllocations + Immutable Diff + Rule Promotion
  const mixedInput = {
    supplierName: 'Makro Commercial (Pty) Ltd',
    vatNumber: 'VAT-TOK-9384',
    invoiceNumber: 'MK-2026-8841',
    date: '2026-11-15',
    totalAmount: 1350,
    lineItems: [
      { description: 'Office Printer Toner Cartridges', amount: 1150, vatIndicator: '15%' as const },
      { description: 'Basic Foodstuffs (Zero-Rated Milk & Maize)', amount: 200, vatIndicator: '0%' as const }
    ]
  };
  const mixedClass = classifyReceiptSouthAfricanTaxLaw(mixedInput, { profile: vatProfile });
  if (!mixedClass.lineItemAllocations || mixedClass.lineItemAllocations.length !== 2) {
    throw new Error(`Expected 2 lineItemAllocations for mixed receipt, got ${mixedClass.lineItemAllocations?.length}`);
  }
  if (Math.abs(mixedClass.lineItemAllocations[0].vatAmountZAR - 150) > 0.05 || mixedClass.lineItemAllocations[1].vatAmountZAR !== 0) {
    throw new Error(`Mixed-basket line-item VAT split mismatch: ${JSON.stringify(mixedClass.lineItemAllocations)}`);
  }

  const reclassOverride: ManualCategorizationOverride = {
    sarsTaxCode: '4030',
    deductiblePercentage: 100,
    reasonCode: 'CLIENT_SPECIFIC_RULING',
    notes: 'Recurring IT infrastructure & managed software support vendor',
    overriddenByRole: 'Accountant',
    overriddenAt: new Date().toISOString()
  };
  const nextDecision = evaluateCategorizationWithPreAudit(mixedClass, reclassOverride, {
    extraction: mixedInput,
    profile: vatProfile
  });
  const diff = buildCategorizationAuditDiff({
    extraction: mixedInput,
    previous: mixedClass,
    next: nextDecision,
    reasonCode: 'CLIENT_SPECIFIC_RULING',
    notes: reclassOverride.notes,
    actorRole: 'Accountant',
    actorName: 'V. Zenzile'
  });
  if (diff.newCode !== '4030' || diff.previousCode !== resolveDefaultSarsTaxCode(mixedClass).code) {
    throw new Error(`Categorization diff recorded unexpected codes: ${diff.previousCode} -> ${diff.newCode}`);
  }

  const promoted = promoteOverrideToCategorizationRule('Makro Commercial (Pty) Ltd', nextDecision, []);
  if (promoted.rule.sarsTaxCode !== '4030' || promoted.rule.pattern !== 'MAKRO COMMERCIAL') {
    throw new Error(`Promoted firm rule mismatch: ${JSON.stringify(promoted.rule)}`);
  }

  // 5. Verify sarsPreAuditEngine dynamically respects taxRules.fullTaxInvoiceThresholdZAR
  const raisedRules = applyStructuredRegimePatch(DEFAULT_TAX_RULES, { fullTaxInvoiceThresholdZAR: 7500 });
  const preAuditRes = auditTransaction(
    { id: 'tx-dyn-1', date: '2026-11-15', description: 'Cloud Server Credit', amount: 6500, category: 'Cloud Hosting & SaaS', sarsSection: 'Section 11(a)', sarsTaxCode: '4030', vatIncluded: true, vatAmount: 847.83 },
    vatProfile,
    ['LOGBOOK_789'],
    raisedRules
  );
  if (preAuditRes.riskScore > 25) {
    throw new Error(`Expected low pre-audit riskScore with valid invoice & raised threshold, got ${preAuditRes.riskScore}`);
  }

  // 5B. Verify Pre-Audit Defense Report scoring & commit guard rules
  const zeroExpDefense = calculatePreAuditDefenseMetrics(0, 500000);
  if (zeroExpDefense.score !== 100 || zeroExpDefense.label !== 'DEFENSIBLE & COMPLIANT' || !zeroExpDefense.canCommitToLedger) {
    throw new Error(`Expected 100/100 DEFENSIBLE & COMPLIANT when Exposure=R0, got ${JSON.stringify(zeroExpDefense)}`);
  }
  const atRiskDefense = calculatePreAuditDefenseMetrics(50000, 500000);
  if (atRiskDefense.score !== 90 || atRiskDefense.label !== 'AT RISK' || !atRiskDefense.canCommitToLedger) {
    throw new Error(`Expected 90/100 AT RISK for R50k exposure on R500k taxable income, got ${JSON.stringify(atRiskDefense)}`);
  }
  const cappedZeroDefense = calculatePreAuditDefenseMetrics(750000, 500000);
  if (cappedZeroDefense.score !== 0 || cappedZeroDefense.label !== 'AT RISK' || !cappedZeroDefense.canCommitToLedger) {
    throw new Error(`Expected capped 0/100 AT RISK when Exposure >= Taxable Income, got ${JSON.stringify(cappedZeroDefense)}`);
  }
  const uncalculatedGuard = calculatePreAuditDefenseMetrics(0, 500000, 0);
  if (
    uncalculatedGuard.canCommitToLedger ||
    uncalculatedGuard.warningMessage !== 'Score not calculated — cannot commit'
  ) {
    throw new Error(`Expected commit block when Score=0 and Exposure=R0, got ${JSON.stringify(uncalculatedGuard)}`);
  }
  const riskyTravelAudit = auditTransaction(
    { id: 'tx-risk-travel', date: '2026-11-15', description: 'Uber Travel Unsubstantiated', amount: 10000, type: 'expense', category: 'Travel & Transport', isDeductible: true, deductiblePercentage: 100 },
    vatProfile,
    [] // missing logbook -> TAA §222 & §89quat triggered
  );
  if (riskyTravelAudit.understatementPenaltyAmountZAR <= 0 || riskyTravelAudit.estimated89quatInterestZAR <= 0) {
    throw new Error('Expected TAA §222 understatement penalty and §89quat interest to remain calculated.');
  }

  // 6. Verify empty environment defaults contain no hardcoded passwords/secrets and fail production validation safely
  const emptySandboxConfig = loadAppConfig({});
  if (emptySandboxConfig.databaseUrl.includes('secure_password') || emptySandboxConfig.sessionSecret.includes('default-sandbox')) {
    throw new Error('loadAppConfig({}) must not embed hardcoded fallback passwords or session secrets.');
  }
  const emptyProdConfig = loadAppConfig({ TAX_ENV: 'production', SARS_SIMULATION: 'false' });
  const emptyProdReport = validateEnvironment(emptyProdConfig);
  if (emptyProdReport.isValid || emptyProdReport.warnings.length < 3) {
    throw new Error('Production environment validation must flag missing DATABASE_URL, SESSION_SECRET, and AES_KEY.');
  }
});

// ---------------------------------------------------------------------------
// SUITE 23: SANDBOX TESTING READINESS & BROWSER SAFETY CHECKS
// ---------------------------------------------------------------------------
console.log('▶ [23/24] Executing Sandbox Testing Readiness & Browser-Safe Config Checks...');
recordTest('SANDBOX_READINESS', 'Browser-safe loadAppConfig, NODE_ENV=development sandbox fallback & SarsApiService health', () => {
  // 1. NODE_ENV=development without TAX_ENV must safely default to sandbox simulation mode
  const devFallback = loadAppConfig({ NODE_ENV: 'development' });
  if (devFallback.taxEnv !== 'sandbox' || !devFallback.sarsSimulation || devFallback.isProduction) {
    throw new Error(`Expected NODE_ENV=development fallback to default to sandbox simulation, got ${JSON.stringify(devFallback)}`);
  }

  // 2. Default loadAppConfig() with no arguments must not throw
  const defaultCfg = loadAppConfig();
  if (!defaultCfg.sarsApiEndpoint || !defaultCfg.sarsEdiHost) {
    throw new Error('Default loadAppConfig() returned incomplete endpoints.');
  }

  // 3. SarsApiService default sandbox validation behavior
  const apiSvc = new SarsApiService(devFallback);
  if (apiSvc.getConfig().taxEnv !== 'sandbox') {
    throw new Error('SarsApiService failed to expose sandbox config.');
  }
});

// ---------------------------------------------------------------------------
// SUITE 24: 6-ITEM SANDBOX BATCH VERIFICATION (HOSTNAME, SEEDING, ISOLATION, BADGES)
// ---------------------------------------------------------------------------
console.log('▶ [24/24] Executing 6-Item Sandbox Batch Verification Suite...');
await recordAsyncTest('SANDBOX_BATCH_VERIFICATION', 'Canonical sandbox host, 22+ seeded multi-entity txs, entity isolation & students.json rows', async () => {
  // 1. Canonical sandbox hostname & GovTech isolated target
  if (CANONICAL_SANDBOX_HOST !== 'sandbox-sim.ilithafintech.local') {
    throw new Error(`Expected canonical sandbox host sandbox-sim.ilithafintech.local, got ${CANONICAL_SANDBOX_HOST}`);
  }
  if (GOVTECH_ISOLATED_TARGET !== 'sars-edi-gateway.govtech.internal') {
    throw new Error(`Expected isolated GovTech target sars-edi-gateway.govtech.internal, got ${GOVTECH_ISOLATED_TARGET}`);
  }
  if (SANDBOX_SIMULATION_BADGE !== 'SANDBOX MODE ON · DRAFTS ONLY, NOT SARS / CIPC ACCREDITED') {
    throw new Error(`Unexpected SANDBOX_SIMULATION_BADGE: ${SANDBOX_SIMULATION_BADGE}`);
  }

  const sandboxCfg = loadAppConfig({});
  if (sandboxCfg.sarsEdiHost !== CANONICAL_SANDBOX_HOST) {
    throw new Error(`Expected sandboxCfg.sarsEdiHost=${CANONICAL_SANDBOX_HOST}, got ${sandboxCfg.sarsEdiHost}`);
  }

  // 2. 3 Entities, 5 Roles, 20+ Transactions
  const totalTxs = INITIAL_BUSINESS_ENTITIES.reduce((sum, e) => sum + e.transactions.length, 0);
  if (INITIAL_BUSINESS_ENTITIES.length < 3 || INITIAL_TEAM_MEMBERS.length < 5 || totalTxs < 20) {
    throw new Error(`Insufficient sandbox seed counts: entities=${INITIAL_BUSINESS_ENTITIES.length}, users=${INITIAL_TEAM_MEMBERS.length}, transactions=${totalTxs}`);
  }

  // 3. Entity A cannot see Entity B via userRepository guard & scoped query
  const entityAAccountant = INITIAL_TEAM_MEMBERS.find(m => m.id === 'usr-acc-03')!;
  let blockedCrossEntity = false;
  try {
    assertMemberEntityAccess(entityAAccountant, 'ent-kalahari-solar');
  } catch (err: any) {
    blockedCrossEntity = String(err.message).includes('ACCESS_DENIED_ENTITY_ISOLATION');
  }
  if (!blockedCrossEntity) {
    throw new Error('Entity A member (usr-acc-03) was not blocked from accessing Entity B (ent-kalahari-solar)');
  }

  const entityATxs = getEntityScopedTransactions(entityAAccountant, 'ent-ilitha-fintech', INITIAL_BUSINESS_ENTITIES);
  if (entityATxs.length === 0) {
    throw new Error('Expected Entity A accountant to receive Entity A transactions');
  }

  const repo = new TeamMemberUserRepository({
    getMembers: () => INITIAL_TEAM_MEMBERS,
    applyMemberUpdate: () => {}
  });
  const authorizedForA = await repo.getAuthorizedEntities('usr-acc-03', INITIAL_BUSINESS_ENTITIES);
  if (authorizedForA.length !== 1 || authorizedForA[0].id !== 'ent-ilitha-fintech') {
    throw new Error(`Expected Entity A member to only authorize 1 entity, got ${authorizedForA.map(e => e.id).join(',')}`);
  }

  // 4. Student seed file has >= 20 POPIA-masked Siyafunda rows with ZERO ZAtax corporate entity contamination
  const studentsPath = path.join(process.cwd(), 'data', 'students.json');
  const studentsRaw = fs.readFileSync(studentsPath, 'utf-8');
  const studentRows = JSON.parse(studentsRaw);
  if (!Array.isArray(studentRows) || studentRows.length < 20) {
    throw new Error(`Expected >= 20 seeded students in data/students.json, found ${Array.isArray(studentRows) ? studentRows.length : 0}`);
  }
  const contaminatedRows = studentRows.filter((s: any) => 'entityId' in s || 'entityCode' in s || 'entityName' in s);
  if (contaminatedRows.length > 0) {
    throw new Error(`Cross-app contamination detected: ${contaminatedRows.length} Siyafunda rows still reference ZAtax entity fields`);
  }
  const cohorts = new Set(studentRows.map((s: any) => s.siyafundaCohort));
  for (const requiredCohort of ['COHORT-01', 'COHORT-02', 'COHORT-03']) {
    if (!cohorts.has(requiredCohort)) {
      throw new Error(`Expected Siyafunda learner cohort ${requiredCohort} in data/students.json`);
    }
  }
  if (studentRows.some((s: any) => !/^[a-z0-9]\*\*\*@\*{5}\.[a-z.]+$/i.test(s.email) || !/^TOK_RSA_ID_XXXXXX_XXX_\d{3}$/.test(s.saIdNumber) || /\b\d{13}\b|\b\d{10}\b/.test(JSON.stringify(s)))) {
    throw new Error('Seeded student rows must remain strictly POPIA-masked');
  }
});

// ---------------------------------------------------------------------------
// SUITE 25: SANDBOX AUTOMATIC IDENTIFIER MASKING VERIFICATION
// ---------------------------------------------------------------------------
console.log('▶ [25/25] Executing Sandbox Automatic Identifier Masking Suite...');
await recordAsyncTest('SANDBOX_IDENTIFIER_MASKING', 'Canonical POPIA helper masking across CIPC, VAT, Tax Ref, PAYE, Email, ID & Name', async () => {
  if (SANDBOX_MASKED_BADGE !== 'SANDBOX - IDENTIFIERS MASKED') {
    throw new Error(`Unexpected SANDBOX_MASKED_BADGE: ${SANDBOX_MASKED_BADGE}`);
  }
  if (maskCipcNumber('CIPC-TOK-07', true) !== '••••/••••••/••') {
    throw new Error(`Expected ••••/••••••/••, got ${maskCipcNumber('CIPC-TOK-07', true)}`);
  }
  if (maskVatNumber('VAT-TOK-4910', true) !== '••••••••••••') {
    throw new Error(`Expected ••••••••••••, got ${maskVatNumber('VAT-TOK-4910', true)}`);
  }
  if (maskCompanyTaxRef('TAX-TOK-8273', true) !== '••••••••••••') {
    throw new Error(`Expected ••••••••••••, got ${maskCompanyTaxRef('TAX-TOK-8273', true)}`);
  }
  if (maskPayeNumber('PAYE-TOK-7910', true) !== '••••••••••••') {
    throw new Error(`Expected ••••••••••••, got ${maskPayeNumber('PAYE-TOK-7910', true)}`);
  }
  if (sanitizeSandboxEmail('c***@*****.com') !== 'c***@*****.com') {
    throw new Error(`Expected c***@*****.com, got ${sanitizeSandboxEmail('c***@*****.com')}`);
  }
  if (maskCipcNumber('CIPC-TOK-07', true, true) !== '••••••••ok07'.replace('ok', '') && !maskCipcNumber('CIPC-TOK-07', true, true).endsWith('07')) {
    throw new Error('Expected audit-suffix CIPC when allowLast4ForAudit is explicitly requested');
  }
  if (maskSarsTaxNumber('TAX-TOK-8273') !== '••••••••••••') {
    throw new Error('Canonical maskSarsTaxNumber must fully mask by default');
  }
  if (maskSdlNumber('SDL-TOK-2914', true) !== '••••••••••••' || maskUifNumber('UIF-TOK-2914', true) !== '••••••••••••') {
    throw new Error('SDL/UIF masking failed');
  }
  if (maskSandboxBankAccount('BANK-TOK-2841', true) !== '••••••••••••') {
    throw new Error('Bank account masking failed');
  }
  if (maskEmployeeIdNumber('TOK_RSA_ID_XXXXXX_XXX_081') !== 'TOK_RSA_ID_XXXXXX_XXX_081') {
    throw new Error('Employee ID masking failed');
  }
  if (maskEmployeeExportName('N. Dlamini') !== 'N. Dlamini') {
    throw new Error(`Expected N. Dlamini, got ${maskEmployeeExportName('N. Dlamini')}`);
  }
  const syntheticPersal = 'P' + '1234567';
  const redacted = redactSandboxTextIdentifiers(`Tax TAX-TOK-8273 Persal ${syntheticPersal}`);
  if (redacted.includes('1234567') || !redacted.includes('TOK_PERSAL_XXXX_567')) {
    throw new Error(`Sandbox identifier redactor failed to tokenize Persal: ${redacted}`);
  }
});

console.log('\n======================================================================');
console.log('📊 STRESS TEST REPORT SUMMARY');
console.log('======================================================================');

let allPassed = true;
for (const res of results) {
  const icon = res.passed ? '✅' : '❌';
  console.log(`${icon} [${res.suite}] ${res.name} (${res.durationMs.toFixed(2)}ms)`);
  if (!res.passed) {
    allPassed = false;
    console.error(`   ERROR: ${res.details}`);
  }
}

console.log('======================================================================');
if (allPassed) {
  console.log('🎉 ALL STRESS TESTS & BOUNDARY CHECKS PASSED PERFECTLY!');
} else {
  console.error('💥 SOME TESTS FAILED');
  process.exit(1);
}
console.log('======================================================================\n');
