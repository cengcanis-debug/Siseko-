import { Emp501InterimDeclaration, Emp201MonthlyRecord, Irp5CertificateRecord } from '../types';

export const initialEmp201MonthlyRecords: Emp201MonthlyRecord[] = [];

export const initialIrp5Certificates: Irp5CertificateRecord[] = [];

export const initialEmp501InterimDeclaration: Emp501InterimDeclaration = {
  id: 'EMP501-LIVE-001',
  submissionRef: 'SARS-EMP501-LIVE-001',
  employerName: 'Primary Taxpayer Workspace',
  tradingName: '',
  payeReferenceNumber: '',
  uifReferenceNumber: '',
  sdlReferenceNumber: '',
  reconciliationPeriod: '202608',
  declarationType: 'INTERIM_RECONCILIATION',
  totalPayeDeclared: 0,
  totalSdlDeclared: 0,
  totalUifDeclared: 0,
  totalEtiClaimed: 0,
  netTotalLiability: 0,
  totalPaymentsMade: 0,
  totalVariance: 0,
  certificatesCount: 0,
  totalCertificateTaxWithheld: 0,
  certificateVariance: 0,
  status: 'BALANCED_READY',
  cryptographicSignature: 'SHA256:pending_live_calculation',
  monthlyBreakdown: initialEmp201MonthlyRecords,
  certificates: initialIrp5Certificates
};
