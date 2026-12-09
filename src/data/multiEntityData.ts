import {
  BusinessEntityWorkspace,
  TeamMember,
  SubmissionApprovalRequest,
  RoleType,
  RolePermissions
} from '../types';
import {
  initialTaxProfile,
  initialTransactions,
  initialInvoices,
  initialBankAccounts,
  pendingMixedUseFeed,
  initialCategorizationRules
} from './mockData';
import { getDefaultPermissionsForRole } from '../utils/sessionSecurity';

export interface RoleDefinitionMeta {
  role: RoleType;
  label: string;
  tierSummary: string;
  description: string;
  permissions: RolePermissions;
}

export const ROLE_DEFINITIONS: RoleDefinitionMeta[] = [
  {
    role: 'Owner',
    label: 'Owner / Public Officer',
    tierSummary: 'Full Control · Submission Approval · Team & Entity Admin',
    description: 'Unrestricted authority across all assigned business entities, statutory filings, user access management, and SARS dispute sign-off.',
    permissions: getDefaultPermissionsForRole('Owner')
  },
  {
    role: 'Admin',
    label: 'Workspace Admin',
    tierSummary: 'Full Operations · Team Management · Multi-Entity Filing Approval',
    description: 'Administrative control over assigned business entities, team access onboarding, invoice approvals, and VAT201/EMP501 submission release.',
    permissions: getDefaultPermissionsForRole('Admin')
  },
  {
    role: 'Accountant',
    label: 'Accountant / Practitioner',
    tierSummary: 'Data Entry · Invoice Approval · Submission Approval',
    description: 'Full accounting and filing rights including approving OCR tax invoices, lodging VAT201/EMP501 returns, and reviewing Rule 7 objections.',
    permissions: getDefaultPermissionsForRole('Accountant')
  },
  {
    role: 'Bookkeeper',
    label: 'Bookkeeper (Data Entry)',
    tierSummary: 'Data Entry · Draft Preparation · No Final Approval',
    description: 'Can capture expenses, scan VAT invoices, and log business travel, but cannot delete records, approve invoices, export raw ledgers, or submit final SARS returns.',
    permissions: getDefaultPermissionsForRole('Bookkeeper')
  },
  {
    role: 'Auditor',
    label: 'Auditor (View-Only & Audit)',
    tierSummary: 'View-Only · Audit Verification · CSV Export',
    description: 'Strictly read-only access to ledgers, tax projections, and chronological audit trails with CSV export enabled for statutory verification.',
    permissions: getDefaultPermissionsForRole('Auditor')
  },
  {
    role: 'Custom',
    label: 'Custom Permission Set',
    tierSummary: 'Granular Per-Feature Permission Overrides',
    description: 'Tailored access control configured individually per user across view-only, data entry, invoice approval, and submission approval.',
    permissions: getDefaultPermissionsForRole('Custom')
  }
];

export const INITIAL_BUSINESS_ENTITIES: BusinessEntityWorkspace[] = [
  {
    id: 'ent-primary',
    code: 'LIVE',
    sector: 'General Business & Tax Compliance',
    financialYearEnd: 'February (28/29 Feb)',
    status: 'Active',
    createdAt: '2026-01-01',
    profile: {
      ...initialTaxProfile,
    },
    transactions: initialTransactions,
    invoices: initialInvoices,
    bankAccounts: initialBankAccounts,
    pendingTransactions: pendingMixedUseFeed,
    categorizationRules: initialCategorizationRules,
    trustLoans: []
  }
];

export const INITIAL_TEAM_MEMBERS: TeamMember[] = [
  {
    id: 'usr-owner-01',
    name: 'Primary Owner',
    email: 'o***@*****.co.za',
    title: 'Account Owner & Public Officer',
    role: 'Owner',
    permissions: getDefaultPermissionsForRole('Owner'),
    assignedEntityIds: ['ALL'],
    status: 'Active',
    joinedAt: '2026-01-01',
    lastActiveAt: 'Live Session'
  }
];

export const INITIAL_SUBMISSION_APPROVALS: SubmissionApprovalRequest[] = [];
