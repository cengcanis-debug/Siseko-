import { 
  TaxPractitionerInvite, 
  AdvisoryThread, 
  AdvisoryMessage, 
  ConsultationBooking, 
  PractitionerAccessEvent,
  CertifiedPractitionerDirectoryEntry 
} from '../types';

export const initialPractitioners: TaxPractitionerInvite[] = [
  {
    id: 'PRAC-001',
    practitionerName: 'Sample Tax Reviewer A (Simulated)',
    practitionerEmail: 'support@ilithafintech.co.za',
    firmName: 'Sample Advisory Practice (Requires External Verification)',
    sarsPrNumber: 'SIM-PRAC-001',
    professionalBody: 'SAIT',
    specialization: 'SARS Dispute Resolution & Corporate Section 11(a) Audits (Draft Model)',
    inviteStatus: 'ACTIVE_CONNECTED',
    invitedAt: '2026-08-15T09:30:00Z',
    acceptedAt: '2026-08-15T11:45:00Z',
    expiresAt: '2027-08-15T23:59:59Z',
    inviteToken: 'STPC-7F9A-4E21-9B88',
    pinCode: '741920',
    sarsMandateSigned: false,
    mandateReference: 'POA-DRAFT-2026-ILITHA-001',
    permissions: {
      canViewProfileAndFica: true,
      canViewTransactions: true,
      canViewVatDeclarations: true,
      canViewAuditVault: true,
      canViewIta34AndObjections: true,
      canViewTaxShieldSimulations: true,
      canExportDossiers: true,
      canSubmitFilingsOnBehalf: false, // Requires explicit OTP dual-authorization
      dataMaskingLevel: 'MASK_PERSONAL_IDENTIFIERS'
    },
    lastAccessedAt: '2026-10-14T16:20:00Z'
  },
  {
    id: 'PRAC-002',
    practitionerName: 'Sample Auditor B (Simulated)',
    practitionerEmail: 'support@ilithafintech.co.za',
    firmName: 'Sample Accounting Practice (Requires External Verification)',
    sarsPrNumber: 'SIM-PRAC-002',
    professionalBody: 'SAICA',
    specialization: 'VAT201 Apportionment & Section 12BA Capital Allowances',
    inviteStatus: 'PENDING_INVITE',
    invitedAt: '2026-10-12T14:15:00Z',
    expiresAt: '2026-11-12T23:59:59Z',
    inviteToken: 'STPC-3C12-88B1-7A90',
    pinCode: '582301',
    sarsMandateSigned: false,
    permissions: {
      canViewProfileAndFica: false,
      canViewTransactions: true,
      canViewVatDeclarations: true,
      canViewAuditVault: true,
      canViewIta34AndObjections: false,
      canViewTaxShieldSimulations: true,
      canExportDossiers: false,
      canSubmitFilingsOnBehalf: false,
      dataMaskingLevel: 'MASK_PERSONAL_IDENTIFIERS'
    }
  }
];

export const certifiedDirectoryList: CertifiedPractitionerDirectoryEntry[] = [
  {
    id: 'DIR-001',
    name: 'Sample Reviewer Profile 1',
    firmName: 'Sample Tax & Dispute Practice (Simulated Directory)',
    sarsPrNumber: 'SIM-PRAC-001',
    professionalBody: 'SAIT',
    bodyDesignation: 'Simulated Tax Reviewer Profile',
    specialties: ['SARS Rule 7 TAA Objections (Draft)', 'Corporate Income Tax', 'ITR14 & ITA34 Decoders'],
    location: 'Johannesburg (Gauteng)',
    rating: 4.9,
    completedReviews: 142,
    hourlyRateZAR: 2400,
    avatarInitials: 'S1',
    isVerifiedSarsPr: false
  },
  {
    id: 'DIR-002',
    name: 'Sample Reviewer Profile 2',
    firmName: 'Sample Assurance & VAT Practice (Simulated Directory)',
    sarsPrNumber: 'SIM-PRAC-002',
    professionalBody: 'SAICA',
    bodyDesignation: 'Simulated Audit Reviewer Profile',
    specialties: ['Section 12BA 125% Solar', 'VAT Apportionment §17(1)', 'Two-Pot Tax Audits'],
    location: 'Cape Town (Western Cape)',
    rating: 4.8,
    completedReviews: 98,
    hourlyRateZAR: 2100,
    avatarInitials: 'S2',
    isVerifiedSarsPr: false
  },
  {
    id: 'DIR-003',
    name: 'Sample Reviewer Profile 3',
    firmName: 'Sample SME Advisory Practice (Simulated Directory)',
    sarsPrNumber: 'SIM-PRAC-003',
    professionalBody: 'CIBA',
    bodyDesignation: 'Simulated Business Reviewer Profile',
    specialties: ['SME SBC §12E Tax Shields', 'Section 12H SETA Learnership', 'Provisional IRP6'],
    location: 'Durban (KwaZulu-Natal)',
    rating: 4.9,
    completedReviews: 76,
    hourlyRateZAR: 1850,
    avatarInitials: 'S3',
    isVerifiedSarsPr: false
  },
  {
    id: 'DIR-004',
    name: 'Sample Reviewer Profile 4',
    firmName: 'Sample Forensic Tax Practice (Simulated Directory)',
    sarsPrNumber: 'SIM-PRAC-004',
    professionalBody: 'ACCA',
    bodyDesignation: 'Simulated Forensic Reviewer Profile',
    specialties: ['VDP Proactive Disclosures §227', 'Section 24J Debt Accruals', 'TAA Compliance'],
    location: 'Pretoria (Gauteng)',
    rating: 5.0,
    completedReviews: 110,
    hourlyRateZAR: 2600,
    avatarInitials: 'S4',
    isVerifiedSarsPr: false
  }
];

export const initialAdvisoryThreads: AdvisoryThread[] = [
  {
    id: 'THREAD-001',
    practitionerId: 'PRAC-001',
    title: 'ITA34 Source Code 4015 Writeback & Rule 7 ADR1 Draft (Simulated)',
    category: 'ITA34_OBJECTION',
    priority: 'STATUTORY_DEADLINE',
    status: 'IN_REVIEW',
    lastUpdated: '2026-10-14T16:20:00Z',
    unreadCount: 1,
    formalSignOff: {
      practitionerName: 'Sample Tax Reviewer A (Simulated)',
      sarsPrNumber: 'SIM-PRAC-001',
      signedAt: '2026-10-14T16:15:00Z',
      opinionSummary: 'System-generated simulation - requires practitioner review. Draft cites Logbook #789 (12,450 km) and signed Vehicle Purchase Agreement under Section 11(a) within the 80-business-day window.',
      referenceHash: 'SHA256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
    }
  },
  {
    id: 'THREAD-002',
    practitionerId: 'PRAC-001',
    title: 'Section 12BA Renewable Energy Allowance (125%) Draft Worksheet',
    category: 'SECTION_12BA_SOLAR',
    priority: 'NORMAL',
    status: 'IN_REVIEW',
    lastUpdated: '2026-10-11T11:05:00Z',
    unreadCount: 0,
    formalSignOff: {
      practitionerName: 'Sample Tax Reviewer A (Simulated)',
      sarsPrNumber: 'SIM-PRAC-001',
      signedAt: '2026-10-11T11:00:00Z',
      opinionSummary: 'System-generated simulation - requires practitioner review. Solar Electrical CoC & Section 12BA worksheet prepared in draft pending registered practitioner verification.',
      referenceHash: 'SHA256:7c92b83a218f0a0d4c679238e8312019c43a6d9124be3e4a8f90240954b81923'
    }
  },
  {
    id: 'THREAD-003',
    practitionerId: 'PRAC-001',
    title: 'Provisional Tax Cycle 2 (Feb 2027) Liability & ETI Optimization',
    category: 'PROVISIONAL_TAX',
    priority: 'NORMAL',
    status: 'OPEN',
    lastUpdated: '2026-10-08T15:40:00Z',
    unreadCount: 0
  }
];

export const initialAdvisoryMessages: AdvisoryMessage[] = [
  // Thread 1: ITA34 Code 4015
  {
    id: 'MSG-001',
    threadId: 'THREAD-001',
    senderRole: 'Taxpayer',
    senderName: 'V Zenzile (Owner)',
    timestamp: '2026-10-14T14:10:00Z',
    message: 'Simulated workflow note: Review ITA34 Notice of Assessment Source Code 4015 writeback (R0) alongside Logbook #789 and Vehicle Purchase Agreement for our draft Rule 7 objection.',
    attachments: [
      {
        id: 'ATT-001',
        name: 'ITA34_Assessment_2026_Notice.pdf',
        type: 'assessment',
        referenceId: 'ITA34-ADJ-4015',
        badge: 'Simulated Notice',
        summary: 'Source Code 4015 written back from R82,450 to R0'
      },
      {
        id: 'ATT-002',
        name: 'Logbook_2026.pdf (Logbook ID #789)',
        type: 'logbook',
        referenceId: 'LOGBOOK-#789',
        badge: 'Vault Corroborated',
        summary: '12,450 km verified business travel with client visit stamps'
      },
      {
        id: 'ATT-003',
        name: 'Vehicle_Purchase_Agreement.pdf',
        type: 'document',
        referenceId: 'VAULT-VPA-2024',
        badge: 'Signed Contract',
        summary: 'Toyota Fortuner 2.8 GD-6 RB ownership agreement'
      }
    ],
    isEncrypted: true,
    encryptionAlgorithm: 'AES-256-GCM / Client-Practitioner Ephemeral Key'
  },
  {
    id: 'MSG-002',
    threadId: 'THREAD-001',
    senderRole: 'Practitioner',
    senderName: 'Sample Tax Reviewer A (Simulated)',
    timestamp: '2026-10-14T15:05:00Z',
    message: 'System-generated simulation - requires practitioner review. Logbook #789 records 12,450 km and the Vehicle Purchase Agreement is stored in the Audit-Ready Vault. Draft Rule 7 grounds cite Section 11(a) of the Income Tax Act 58 of 1962 within the 80-business-day TAA window.',
    isEncrypted: true,
    encryptionAlgorithm: 'AES-256-GCM / Client-Practitioner Ephemeral Key'
  },
  {
    id: 'MSG-003',
    threadId: 'THREAD-001',
    senderRole: 'Practitioner',
    senderName: 'Sample Tax Reviewer A (Simulated)',
    timestamp: '2026-10-14T16:15:00Z',
    message: 'Simulated draft ADR1 bundle prepared for review. This is NOT a filed objection or formal practitioner opinion until externally signed off.',
    attachments: [
      {
        id: 'ATT-004',
        name: 'Draft_Tax_Worksheet_ADR1_Code4015.pdf',
        type: 'document',
        referenceId: 'DRAFT-ADR1-001',
        badge: 'Simulated / Draft',
        summary: 'System-generated simulation - requires practitioner review'
      }
    ],
    isEncrypted: true,
    encryptionAlgorithm: 'AES-256-GCM / Client-Practitioner Ephemeral Key'
  },
  // Thread 2: Section 12BA Solar
  {
    id: 'MSG-004',
    threadId: 'THREAD-002',
    senderRole: 'Taxpayer',
    senderName: 'V Zenzile (Owner)',
    timestamp: '2026-10-10T09:15:00Z',
    message: 'Simulated workflow check: verify our Section 12BA 125% allowance calculation worksheet (R450,000 cost) against the attached CoC.',
    attachments: [
      {
        id: 'ATT-005',
        name: 'Solar_Electrical_CoC_Certificate.pdf',
        type: 'document',
        referenceId: 'VAULT-COC-SOLAR-01',
        badge: 'Draft Attachment',
        summary: 'Master Installation Electrician signed CoC #EC-984102'
      }
    ],
    isEncrypted: true,
    encryptionAlgorithm: 'AES-256-GCM / Client-Practitioner Ephemeral Key'
  },
  {
    id: 'MSG-005',
    threadId: 'THREAD-002',
    senderRole: 'Practitioner',
    senderName: 'Sample Tax Reviewer A (Simulated)',
    timestamp: '2026-10-11T11:00:00Z',
    message: 'System-generated simulation - requires practitioner review. Estimated Section 12BA 125% calculation on R450,000 is R562,500.00 (R151,875.00 estimated tax shield at 27%). Requires external sign-off before filing.',
    isEncrypted: true,
    encryptionAlgorithm: 'AES-256-GCM / Client-Practitioner Ephemeral Key'
  }
];

export const initialConsultations: ConsultationBooking[] = [
  {
    id: 'CONS-001',
    practitionerId: 'PRAC-001',
    practitionerName: 'Sample Tax Reviewer A (Simulated)',
    title: 'Draft Rule 7 Dispute Review Session',
    type: 'SARS_AUDIT_DEFENCE',
    date: '2026-10-18',
    timeSlot: '10:00 - 10:45 SAST',
    durationMinutes: 45,
    meetingFormat: 'SECURE_VIDEO',
    meetingLink: 'https://video.zat-secure.co.za/room/sithole-adr1-dispute-789',
    status: 'CONFIRMED',
    agendaItems: [
      'Final review of ADR1 Notice of Objection document package',
      'Affidavit verification for Logbook #789 (12,450 km business travel)',
      'SARS eFiling Power of Attorney (Section 240 TAA) confirmation',
      'Discussion of expected SARS 60-day response turnaround'
    ],
    preparedVaultDocuments: [
      'Logbook_2026.pdf (Logbook ID #789)',
      'Vehicle_Purchase_Agreement.pdf',
      'ITA34_Notice_of_Assessment_2026.pdf',
      'SARS_Rule7_Objection_Brief.pdf'
    ],
    notes: 'Please ensure both directors (V Zenzile & S Cengcani) are on the call to authorize the digital dispute submission.',
    createdAt: '2026-10-14T16:30:00Z'
  },
  {
    id: 'CONS-002',
    practitionerId: 'PRAC-001',
    practitionerName: 'Sample Tax Reviewer A (Simulated)',
    title: 'Year-End Concessions & Section 24J/12H Draft Review',
    type: 'YEAR_END_OPTIMIZATION',
    date: '2026-11-04',
    timeSlot: '14:00 - 15:00 SAST',
    durationMinutes: 60,
    meetingFormat: 'IN_OFFICE',
    officeAddress: 'Sample Advisory Suite, Sandton (Simulated)',
    status: 'CONFIRMED',
    agendaItems: [
      'Compound interest amortization schedule under Section 24J',
      'Section 12H learnership allowance SETA contracts inspection',
      'Paragraph 12A debt compromise tax reconciliation'
    ],
    preparedVaultDocuments: [
      'Senior_Facility_Loan_Agreement.pdf',
      'SETA_Registered_Learnership_Agreements.pdf'
    ],
    createdAt: '2026-10-09T10:15:00Z'
  },
  {
    id: 'CONS-003',
    practitionerId: 'PRAC-001',
    practitionerName: 'Sample Tax Reviewer A (Simulated)',
    title: 'Mid-Year Provisional Tax Cycle 1 Draft Review (Aug 2026)',
    type: 'PRE_FILING_REVIEW',
    date: '2026-08-25',
    timeSlot: '11:00 - 11:30 SAST',
    durationMinutes: 30,
    meetingFormat: 'SECURE_VIDEO',
    meetingLink: 'https://video.zat-secure.co.za/room/sithole-irp6-cycle1',
    status: 'COMPLETED',
    agendaItems: [
      'Review August 2026 IRP6 turnover projection',
      'Verify provisional tax payment estimate'
    ],
    preparedVaultDocuments: [
      'IRP6_Calculation_Schedule_Aug2026.pdf'
    ],
    notes: 'Simulated review session (Draft).',
    createdAt: '2026-08-20T08:00:00Z'
  }
];

export const initialPractitionerAccessLogs: PractitionerAccessEvent[] = [
  {
    id: 'ACC-LOG-001',
    practitionerName: 'Sample Tax Reviewer A (Simulated)',
    timestamp: '2026-10-14T16:20:00Z',
    action: 'VIEW_DOCUMENT',
    resource: 'Audit Vault: Logbook_2026.pdf (12,450 km)',
    ipAddress: '127.0.0.1 (Sandbox Simulation)',
    status: 'PERMITTED'
  },
  {
    id: 'ACC-LOG-002',
    practitionerName: 'Sample Tax Reviewer A (Simulated)',
    timestamp: '2026-10-14T16:15:30Z',
    action: 'DIGITAL_SIGN_OFF',
    resource: 'Draft Worksheet Stamp: ADR1 Rule 7 Notice of Objection',
    ipAddress: '127.0.0.1 (Sandbox Simulation)',
    status: 'PERMITTED'
  },
  {
    id: 'ACC-LOG-003',
    practitionerName: 'Sample Tax Reviewer A (Simulated)',
    timestamp: '2026-10-14T15:02:14Z',
    action: 'VIEW_DOCUMENT',
    resource: 'Audit Vault: Vehicle_Purchase_Agreement.pdf',
    ipAddress: '127.0.0.1 (Sandbox Simulation)',
    status: 'PERMITTED'
  },
  {
    id: 'ACC-LOG-004',
    practitionerName: 'Sample Tax Reviewer A (Simulated)',
    timestamp: '2026-10-14T14:58:10Z',
    action: 'VIEW_ASSESSMENT',
    resource: 'ITA34 Assessment 2026: Source Code 4015 Writeback',
    ipAddress: '127.0.0.1 (Sandbox Simulation)',
    status: 'PERMITTED'
  },
  {
    id: 'ACC-LOG-005',
    practitionerName: 'Sample Tax Reviewer A (Simulated)',
    timestamp: '2026-10-11T10:45:00Z',
    action: 'VIEW_DOCUMENT',
    resource: 'Audit Vault: Solar_Electrical_CoC_Certificate.pdf',
    ipAddress: '127.0.0.1 (Sandbox Simulation)',
    status: 'PERMITTED'
  },
  {
    id: 'ACC-LOG-006',
    practitionerName: 'Sample Auditor B (Simulated)',
    timestamp: '2026-10-12T14:16:00Z',
    action: 'ATTEMPT_VIEW_PII',
    resource: 'Directors SA ID & FICA Documents',
    ipAddress: '127.0.0.1 (Sandbox Simulation)',
    status: 'BLOCKED_SCOPE' // Blocked because canViewProfileAndFica is false
  }
];
