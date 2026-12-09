import {
  VdpApplicationDossier,
  VdpOversightCategory,
  UserTaxProfile,
  TaxTransaction
} from '../types';
import { maskSarsTaxNumber } from '../../lib/poipaMask';

/**
 * SARS Voluntary Disclosure Programme (VDP) Engine
 * Tax Administration Act No. 28 of 2011, Chapter 16, Part B (Sections 225 - 233)
 * Provides 100% relief from Understatement Penalties (TAA §222) and statutory relief
 * from criminal prosecution (TAA §229) when a taxpayer proactively discloses an oversight.
 */

export interface VdpPenaltyMitigationResult {
  taxShortfallZAR: number;
  standardPenaltyPercentage: number;
  standardPenaltyAmountZAR: number;
  vdpMitigatedPenaltyPercentage: number;
  vdpMitigatedPenaltyAmountZAR: number;
  penaltySavingsZAR: number;
  estimated89quatInterestZAR: number;
  totalWithoutVdpZAR: number;
  totalWithVdpZAR: number;
  netCashBenefitZAR: number;
  isCriminalImmunityApplicable: boolean;
  statutoryReliefSection: string;
}

/**
 * Computes the exact statutory penalty mitigation under TAA Section 229 Table.
 * Before audit notification (Column 3 of TAA §223 table):
 * - Substantial understatement: 10% -> 0%
 * - Reasonable care not taken: 25% -> 0%
 * - No reasonable grounds: 50% -> 0%
 * - Gross negligence: 50% -> 0%
 * - Intentional tax evasion: 100% -> 10%
 */
export function calculateVdpPenaltyMitigation(
  taxShortfallZAR: number,
  standardPenaltyPercentage: number = 50,
  annualInterestRate: number = 0.1175
): VdpPenaltyMitigationResult {
  const shortfall = Math.max(0, taxShortfallZAR);
  const standardPenaltyAmount = (shortfall * standardPenaltyPercentage) / 100;
  
  // Under TAA Section 229(a) Column 3 (Voluntary disclosure before audit notification):
  // Relief is 100% for categories 1-4 (standard penalty reduced to 0%)
  const vdpMitigatedPenaltyPercentage = standardPenaltyPercentage >= 100 ? 10 : 0;
  const vdpMitigatedPenaltyAmount = (shortfall * vdpMitigatedPenaltyPercentage) / 100;
  const penaltySavings = standardPenaltyAmount - vdpMitigatedPenaltyAmount;
  
  // Section 89quat interest (standard 6-month simulated period)
  const estimatedInterest = shortfall * annualInterestRate * 0.5;

  const totalWithoutVdp = shortfall + standardPenaltyAmount + estimatedInterest;
  const totalWithVdp = shortfall + vdpMitigatedPenaltyAmount + estimatedInterest;
  const netCashBenefit = totalWithoutVdp - totalWithVdp;

  return {
    taxShortfallZAR: shortfall,
    standardPenaltyPercentage,
    standardPenaltyAmountZAR: standardPenaltyAmount,
    vdpMitigatedPenaltyPercentage,
    vdpMitigatedPenaltyAmountZAR: vdpMitigatedPenaltyAmount,
    penaltySavingsZAR: penaltySavings,
    estimated89quatInterestZAR: estimatedInterest,
    totalWithoutVdpZAR: totalWithoutVdp,
    totalWithVdpZAR: totalWithVdp,
    netCashBenefitZAR: netCashBenefit,
    isCriminalImmunityApplicable: true,
    statutoryReliefSection: 'Tax Administration Act No. 28 of 2011, Section 229(a) & 229(b)'
  };
}

/**
 * Creates a formal VDP Application Dossier from a detected oversight or transaction.
 */
export function createVdpDossierFromOversight(
  profile: UserTaxProfile,
  title: string,
  description: string,
  category: VdpOversightCategory,
  shortfallZAR: number,
  standardPenaltyPct: number = 50,
  affectedTxIds: string[] = [],
  remediationPlan: string = 'Voluntarily repaying the uncollected tax shortfall plus statutory interest prior to any audit notice.'
): VdpApplicationDossier {
  const mitigation = calculateVdpPenaltyMitigation(shortfallZAR, standardPenaltyPct);
  const randomRef = Math.floor(100000 + Math.random() * 900000);

  return {
    id: `VDP-${Date.now()}`,
    vdpRefNumber: `VDP-2026-${randomRef}`,
    taxpayerName: profile.name || 'Taxpayer Entity',
    taxReferenceNumber: maskSarsTaxNumber(profile.sarsTaxNumber || '', false),
    taxPeriod: '2025/2026 Tax Year',
    oversightTitle: title,
    oversightDescription: description,
    category,
    statutoryReference: 'TAA Chapter 16 Part B (Sections 225 - 233)',
    affectedTransactionIds: affectedTxIds,
    understatedTaxShortfallZAR: shortfallZAR,
    standardAuditPenaltyPercentage: standardPenaltyPct,
    standardAuditPenaltyAmountZAR: mitigation.standardPenaltyAmountZAR,
    mitigatedVdpPenaltyPercentage: mitigation.vdpMitigatedPenaltyPercentage,
    mitigatedVdpPenaltyAmountZAR: mitigation.vdpMitigatedPenaltyAmountZAR,
    penaltySavedZAR: mitigation.penaltySavingsZAR,
    estimated89quatInterestZAR: mitigation.estimated89quatInterestZAR,
    isCriminalImmunityGranted: true,
    eligibilityCriteria: {
      isVoluntaryNoPriorAuditNotice: true,
      hasMaterialDefault: true,
      isFullAndComplete: true,
      involvesShortfallPayment: true,
      doesNotYieldRefund: true
    },
    status: 'DRAFT',
    remediationPlan
  };
}

/**
 * Live VDP disclosures start empty and are populated by user/practitioner submissions.
 */
export const INITIAL_VDP_DOSSIERS: VdpApplicationDossier[] = [];
