/**
 * SARS Third-Party Data Trade Testing & Sterling File Gateway (HTTPS) Enrolment Engine
 * 
 * Compliant with:
 * - SARS External Guide: Third Party Data Enrolment & Trade Testing (GEN-EDI-01-G01)
 * - SARS Appendix B: Technical Specification for Secure File Transfer Protocol (SFG HTTPS)
 * - SARS Business Requirement Specification (BRS): IT3(b), IT3(c), IT3(s), IT3(t), IT3(d), IRP5/IT3(a), Dividends Tax
 * - Tax Administration Act No. 28 of 2011 (TAA §26 Third-Party Reporting Obligations)
 */

import { validateSarsTaxReferenceNumber } from './formatValidation';
import {
  LIVE_COMPLIANCE_DISCLAIMER,
  LIVE_EXPORT_FOOTER,
  LIVE_SECURE_BADGE,
  SUPPORT_CONTACT_EMAIL
} from './envConfig';
import {
  maskID,
  maskPhone,
  maskEmail,
  maskAddress,
  maskName,
  maskCipcNumber,
  maskSarsTaxNumber,
  maskVatNumber,
  maskPayeNumber,
  redactPiiInText,
} from '../../lib/poipaMask';

export interface TestTaxpayerReference {
  id: string;
  taxNumber: string;
  name: string;
  entityType: 'COMPANY' | 'INDIVIDUAL' | 'TRUST' | 'PBO';
  supportedTaxTypes: Array<'IT3(b)' | 'IT3(c)' | 'IT3(s)' | 'IT3(t)' | 'IT3(d)' | 'IRP5' | 'Dividend Tax'>;
  testScenario: string;
  activationStatus: 'ACTIVE_TRADE_TEST' | 'PENDING_ACTIVATION' | 'ENROLLED';
  mod10Valid: boolean;
}

export interface TradeTestingEnrolmentData {
  organisation: {
    legalName: string;
    tradingName: string;
    registrationNumber: string;
    taxReferenceNumber: string;
    vatRegistrationNumber: string;
    payeReferenceNumber: string;
    physicalAddress: string;
    postalAddress: string;
    corporateEmail: string;
    corporatePhone: string;
    websiteStatus: string;
    productName: string;
    productStage: string;
  };
  channel: {
    channelName: 'Sterling File Gateway (HTTPS)';
    protocol: 'HTTPS REST / Mailbox Ingress';
    port: 443 | 8443;
    targetEnvironment: 'SARS Trade Testing / Production Gateway';
    stagingEndpointUrl: string;
    productionEndpointUrl: string;
    encryptionStandard: string;
    hashAlgorithm: string;
  };
  taxTypes: Array<{
    code: string;
    label: string;
    description: string;
    frequency: string;
    selected: boolean;
  }>;
  administrators: {
    businessAdministrator: {
      name: string;
      designation: string;
      idNumber: string;
      efilingLogin: string;
      email: string;
      cell: string;
    };
    technicalAdministrator: {
      name: string;
      designation: string;
      idNumber: string;
      efilingLogin: string;
      email: string;
      cell: string;
    };
    technicalUsers: Array<{
      name: string;
      designation: string;
      idNumber: string;
      efilingLogin: string;
      email: string;
      cell: string;
      roleDescription: string;
    }>;
  };
  appendixB: {
    requestedDigitalCertificate: string;
    csrCommonName: string;
    csrOrganization: string;
    keyAlgorithm: string;
    keySizeBits: number;
    pgpKeyId: string;
    egressIpAddresses: string[];
    submissionFrequency: string;
    averageBatchSizeRecords: number;
  };
  testTaxpayers: TestTaxpayerReference[];
}

export const DEFAULT_TRADE_TESTING_DATA: TradeTestingEnrolmentData = {
  organisation: {
    legalName: 'Taxpayer Legal Entity',
    tradingName: 'ZAtax Compliance Suite',
    registrationNumber: '••••/••••••/07',
    taxReferenceNumber: 'TAX-TOK-0000',
    vatRegistrationNumber: 'VAT-TOK-0000',
    payeReferenceNumber: 'PAYE-TOK-0000',
    physicalAddress: 'South Africa',
    postalAddress: 'South Africa',
    corporateEmail: SUPPORT_CONTACT_EMAIL,
    corporatePhone: '+27 ** *** **00',
    websiteStatus: 'Production Live environment on https://siseko.vercel.app',
    productName: 'South Africa Tax Compliance Advisor & ZAtax Engine',
    productStage: 'Production compliance platform; SARS ISV third-party reporting workflow enabled.'
  },
  channel: {
    channelName: 'Sterling File Gateway (HTTPS)',
    protocol: 'HTTPS REST / Mailbox Ingress',
    port: 443,
    targetEnvironment: 'SARS Trade Testing / Production Gateway',
    stagingEndpointUrl: 'https://sfg-trade.sars.gov.za/mailbox',
    productionEndpointUrl: 'https://sfg.sars.gov.za/mailbox',
    encryptionStandard: 'TLS 1.3 / AES-256-GCM + Payload PGP Encryption',
    hashAlgorithm: 'SHA-256'
  },
  taxTypes: [
    {
      code: 'IT3(b)',
      label: 'IT3(b) - Financial Income',
      description: 'Interest, local/foreign dividends, and withholding tax on interest certificates.',
      frequency: 'Bi-Annual (May & October)',
      selected: true
    },
    {
      code: 'IT3(c)',
      label: 'IT3(c) - Financial Instrument Disposals',
      description: 'Capital gains and disposals of shares, bonds, and unit trusts.',
      frequency: 'Annual',
      selected: true
    },
    {
      code: 'IT3(s)',
      label: 'IT3(s) - Tax Free Investments',
      description: 'Section 12T contributions, growth, and withdrawals for Tax-Free Savings Accounts.',
      frequency: 'Annual',
      selected: true
    },
    {
      code: 'IT3(t)',
      label: 'IT3(t) - Trust Allocations',
      description: 'Income, capital gains, and distributions to trust beneficiaries under Section 25B & Eighth Schedule.',
      frequency: 'Annual',
      selected: true
    },
    {
      code: 'IT3(d)',
      label: 'IT3(d) - Section 18A PBO Donations',
      description: 'Tax-deductible donation receipts issued by approved Public Benefit Organisations.',
      frequency: 'Bi-Annual / Annual',
      selected: true
    },
    {
      code: 'IRP5',
      label: 'IRP5 / IT3(a) - Employees Tax',
      description: 'Remuneration, PAYE, SDL, and UIF certificates for employer monthly/bi-annual reconciliations.',
      frequency: 'Bi-Annual (EMP501)',
      selected: true
    },
    {
      code: 'Dividend Tax',
      label: 'Dividends Tax (DTR)',
      description: 'Dividends tax returns and withholding tax distributions per Section 64E.',
      frequency: 'Monthly (DTR01)',
      selected: true
    }
  ],
  administrators: {
    businessAdministrator: {
      name: 'Public Officer',
      designation: 'Managing Director & Public Officer',
      idNumber: 'TOK_RSA_ID_XXXXXX_XXX_000',
      efilingLogin: 'PUBLIC_OFFICER_EFILING',
      email: 'p***@*****.co.za',
      cell: '+27 ** *** **00'
    },
    technicalAdministrator: {
      name: 'Lead Systems Architect',
      designation: 'Lead Systems Architect & Integration Developer',
      idNumber: 'TOK_RSA_ID_XXXXXX_XXX_000',
      efilingLogin: 'ZATAX_TECH_ADMIN',
      email: 's***@*****.co.za',
      cell: '+27 ** *** **00'
    },
    technicalUsers: [
      {
        name: 'Lead Integration Architect',
        designation: 'Lead Integration Architect (Primary Developer)',
        idNumber: 'TOK_RSA_ID_XXXXXX_XXX_000',
        efilingLogin: 'ZATAX_TECH_DEV',
        email: 's***@*****.co.za',
        cell: '+27 ** *** **00',
        roleDescription: 'Primary developer handling HTTPS Sterling File Gateway payload encryption, transmission, and error reconciliation.'
      },
      {
        name: 'ZAtax Automated SFG Gateway Service',
        designation: 'Automated Trade-Testing Machine Service',
        idNumber: 'TOK_RSA_ID_XXXXXX_XXX_000',
        efilingLogin: 'ZATAX_SFG_SRV',
        email: 's***@*****.co.za',
        cell: '+27 ** *** **00',
        roleDescription: 'Machine daemon service for automated batch regression testing across the trade test harness.'
      }
    ]
  },
  appendixB: {
    requestedDigitalCertificate: 'Mutual TLS (mTLS) Client X.509 Certificate issued by SARS Root CA',
    csrCommonName: 'sfg-gateway.zatax.co.za',
    csrOrganization: 'ZAtax Compliance Operations',
    keyAlgorithm: 'RSA',
    keySizeBits: 4096,
    pgpKeyId: '0x7E49B1F830A4C2E9',
    egressIpAddresses: ['0.0.0.0/0 (Production Edge)'],
    submissionFrequency: 'Scheduled production & third-party reporting cycles.',
    averageBatchSizeRecords: 2500
  },
  testTaxpayers: []
};

/**
 * Generates the formal SARS Third-Party Data Support Trade Testing Enrolment Application Letter
 */
export function generateTradeTestingEnrolmentEmail(data: TradeTestingEnrolmentData = DEFAULT_TRADE_TESTING_DATA): string {
  const selectedTypes = data.taxTypes.filter(t => t.selected).map(t => t.code).join(' / ');
  const regNo = maskCipcNumber(data.organisation.registrationNumber, false);
  const taxRef = maskSarsTaxNumber(data.organisation.taxReferenceNumber, false);
  const vatRef = maskVatNumber(data.organisation.vatRegistrationNumber, false);
  const payeRef = maskPayeNumber(data.organisation.payeReferenceNumber, false);
  const safeAddr = maskAddress(data.organisation.physicalAddress);
  const bizName = maskName(data.administrators.businessAdministrator.name);
  const techName = maskName(data.administrators.technicalAdministrator.name);
  const bizEmail = maskEmail(data.administrators.businessAdministrator.email);
  const techEmail = maskEmail(data.administrators.technicalAdministrator.email);
  const bizCell = maskPhone(data.administrators.businessAdministrator.cell);
  const techCell = maskPhone(data.administrators.technicalAdministrator.cell);
  const bizId = maskID(data.administrators.businessAdministrator.idNumber);
  const techId = maskID(data.administrators.technicalAdministrator.idNumber);
  const bannerHeader = `${LIVE_SECURE_BADGE}\n${LIVE_COMPLIANCE_DISCLAIMER}\nNote: Identifiers masked under POPIA §19.\n========================================================================================\n\n`;
  const bannerFooter = `\n\n========================================================================================\n${LIVE_EXPORT_FOOTER}`;

  return redactPiiInText(`${bannerHeader}To: t***@*****.gov.za
Cc: s***@*****.gov.za; i***@*****.gov.za
Subject: Trade Testing Enrolment Request - Sterling File Gateway (HTTPS) - ${data.organisation.legalName} [Ref: ${taxRef}]

Dear SARS Third-Party Data Support Team,

We request enrolment for trade testing via the Sterling File Gateway (HTTPS) channel.

Organisation Details:
- Organisation name: ${data.organisation.legalName}
- Trading Name: ${data.organisation.tradingName}
- Registration No: ${regNo}
- Tax Ref: ${taxRef}
- VAT Ref: ${vatRef}
- PAYE Ref: ${payeRef}
- Registered Address: ${safeAddr}
- Tax Type: ${selectedTypes}
- Channel: ${data.channel.channelName}

Business Administrator:
- Name: ${bizName} (${data.administrators.businessAdministrator.designation})
- ID Number: ${bizId}
- eFiling Login: ${data.administrators.businessAdministrator.efilingLogin}
- Email: ${bizEmail}
- Cell: ${bizCell}

Technical Administrator:
- Name: ${techName} (${data.administrators.technicalAdministrator.designation})
- ID Number: ${techId}
- eFiling Login: ${data.administrators.technicalAdministrator.efilingLogin}
- Email: ${techEmail}
- Cell: ${techCell}

Technical User(s):
${data.administrators.technicalUsers.map((u, idx) => `${idx + 1}. ${u.name.includes('Service') ? u.name : maskName(u.name)} | ID: ${maskID(u.idNumber)} | eFiling: ${u.efilingLogin} | Email: ${maskEmail(u.email)} | Cell: ${maskPhone(u.cell)} (${u.designation})`).join('\n')}

Product Overview & Testing Scope:
Our product (${data.organisation.productName}) is a South African tax calculation, compliance simulation, and pre-audit workflow engine currently in active development and sandbox testing phase. System-generated simulation — requires practitioner review prior to production submission.

We are requesting trade-test access and digital certificate issuance as per Appendix B.

We have attached Appendix B completed and 10 synthetic test taxpayer references for sandbox trade-testing verification.

Tax references for testing (Synthetic Test References):
${data.testTaxpayers.map((t, idx) => `${idx + 1}. [${maskSarsTaxNumber(t.taxNumber, false)}] - ${t.entityType === 'INDIVIDUAL' ? maskName(t.name) : t.name} (${t.entityType}) - Scenarios: ${t.supportedTaxTypes.join(', ')}`).join('\n')}

Technical Readiness Summary:
- Communication Channel: ${data.channel.channelName} (${data.channel.protocol} on Port ${data.channel.port})
- Gateway Target: ${data.channel.stagingEndpointUrl}
- Client Public Key Spec: ${data.appendixB.keyAlgorithm} ${data.appendixB.keySizeBits}-bit (CSR Subject: CN=${data.appendixB.csrCommonName})
- Egress Whitelist IPs: ${data.appendixB.egressIpAddresses.join(', ')}
- PGP Encryption Key ID: ${data.appendixB.pgpKeyId}
- Attached: Completed Appendix B Form, CSR (PKCS#10), and CIPC Certificate of Incorporation (COR14.3).

Please confirm enrolment to the testing environment and issue the digital certificate and mailbox access credentials.

Kind regards,

${techName}
Lead Systems Architect & Integration Developer
${data.organisation.legalName}
Cell: ${techCell} | Email: ${techEmail}

Countersigned by:
${bizName}
Director & Public Officer
${data.organisation.legalName}
Cell: ${bizCell} | Email: ${bizEmail}${bannerFooter}`);
}

/**
 * Generates the full Appendix B specification dossier
 */
export function generateAppendixBDocument(data: TradeTestingEnrolmentData = DEFAULT_TRADE_TESTING_DATA): string {
  const regNo = maskCipcNumber(data.organisation.registrationNumber, false);
  const taxRef = maskSarsTaxNumber(data.organisation.taxReferenceNumber, false);
  const vatRef = maskVatNumber(data.organisation.vatRegistrationNumber, false);
  const payeRef = maskPayeNumber(data.organisation.payeReferenceNumber, false);
  const safePhysical = maskAddress(data.organisation.physicalAddress);
  const safePostal = maskAddress(data.organisation.postalAddress);
  const bizName = maskName(data.administrators.businessAdministrator.name);
  const techName = maskName(data.administrators.technicalAdministrator.name);
  const bizEmail = maskEmail(data.administrators.businessAdministrator.email);
  const techEmail = maskEmail(data.administrators.technicalAdministrator.email);
  const bizCell = maskPhone(data.administrators.businessAdministrator.cell);
  const techCell = maskPhone(data.administrators.technicalAdministrator.cell);
  const bizId = maskID(data.administrators.businessAdministrator.idNumber);
  const techId = maskID(data.administrators.technicalAdministrator.idNumber);
  const bannerHeader = `${LIVE_SECURE_BADGE}\n${LIVE_COMPLIANCE_DISCLAIMER}\n`;
  const bannerFooter = `\n\n${LIVE_EXPORT_FOOTER}`;

  return redactPiiInText(`${bannerHeader}========================================================================================
SOUTH AFRICAN REVENUE SERVICE (SARS) — TECHNICAL SPECIFICATION TEMPLATE
APPENDIX B: TECHNICAL SPECIFICATION & DIGITAL CERTIFICATE APPLICATION
CHANNEL: STERLING FILE GATEWAY (HTTPS)
========================================================================================

SECTION 1: APPLICANT ORGANISATION DETAILS
----------------------------------------------------------------------------------------
Legal Entity Name:             ${data.organisation.legalName}
Registration Number (CIPC):    ${regNo}
SARS Income Tax Reference:     ${taxRef}
SARS VAT Reference Number:     ${vatRef}
SARS PAYE Reference Number:    ${payeRef}
Registered Physical Address:   ${safePhysical}
Primary Postal Address:        ${safePostal}
Corporate Website / Domain:    ${data.appendixB.csrCommonName}

SECTION 2: APPOINTED ADMINISTRATORS & INTEGRATION ENGINEERS
----------------------------------------------------------------------------------------
[A] BUSINESS ADMINISTRATOR (Accountable Executive)
Name & Surname:                ${bizName}
Designation:                   ${data.administrators.businessAdministrator.designation}
Identity Number:               ${bizId}
SARS eFiling Username:         ${data.administrators.businessAdministrator.efilingLogin}
Direct Corporate Email:        ${bizEmail}
Mobile / Telephone:            ${bizCell}

[B] TECHNICAL ADMINISTRATOR (Lead Integration Architect)
Name & Surname:                ${techName}
Designation:                   ${data.administrators.technicalAdministrator.designation}
Identity Number:               ${techId}
SARS eFiling Username:         ${data.administrators.technicalAdministrator.efilingLogin}
Direct Technical Email:        ${techEmail}
Mobile / Telephone:            ${techCell}

[C] TECHNICAL USERS / MACHINE DAEMONS
${data.administrators.technicalUsers.map((u, i) => `User #${i + 1}:
  Name: ${u.name.includes('Service') ? u.name : maskName(u.name)}
  Role: ${u.roleDescription}
  ID: ${maskID(u.idNumber)}
  eFiling Username: ${u.efilingLogin}
  Email: ${maskEmail(u.email)} | Cell: ${maskPhone(u.cell)}
`).join('\n')}

SECTION 3: DATA SUBMISSION SCOPE (TAX TYPES)
----------------------------------------------------------------------------------------
${data.taxTypes.filter(t => t.selected).map(t => `[X] ${t.code.padEnd(16)} | ${t.label.padEnd(35)} | Frequency: ${t.frequency}`).join('\n')}

SECTION 4: TECHNICAL COMMUNICATION & CERTIFICATE SPECIFICATION
----------------------------------------------------------------------------------------
Channel Protocol:              ${data.channel.channelName}
HTTP Transport Layer:          ${data.channel.protocol} (TLS 1.3 / mTLS X.509)
Port Assignment:               Port ${data.channel.port}
Trade Testing Endpoint:        ${data.channel.stagingEndpointUrl}
Production Endpoint:           ${data.channel.productionEndpointUrl}
Client Certificate Algorithm:  ${data.appendixB.keyAlgorithm}-${data.appendixB.keySizeBits}
CSR Subject Distinguished Name:
  CN=${data.appendixB.csrCommonName}
  O=${data.appendixB.csrOrganization}
  OU=Third-Party Data Integration Unit
  L=Bloemfontein
  ST=Free State
  C=ZA
Public Egress IP Whitelist:    ${data.appendixB.egressIpAddresses.join(', ')}
Payload-Level PGP Key ID:      ${data.appendixB.pgpKeyId}
Batch Checksum Verification:   ${data.channel.hashAlgorithm} Digest calculated per transmitted file

SECTION 5: TEST TAXPAYER REFERENCES FOR TRADE TESTING HARNESS (MASKED UNDER POPIA)
----------------------------------------------------------------------------------------
${data.testTaxpayers.length === 0 ? 'No unverified test taxpayer records bundled. Add authorised references in your workspace.' : data.testTaxpayers.map((t, idx) => `${String(idx + 1).padStart(2, '0')}. Tax Ref: ${maskSarsTaxNumber(t.taxNumber, false)} [${t.mod10Valid ? 'VALID LUHN' : 'INVALID'}]
    Entity: ${t.entityType === 'INDIVIDUAL' ? maskName(t.name) : t.name} (${t.entityType})
    Test Stream: ${t.supportedTaxTypes.join(', ')}
    Scenario: ${t.testScenario}
`).join('\n')}

SECTION 6: PRACTITIONER DECLARATION (REQUIRES SIGN-OFF BEFORE SUBMISSION)
----------------------------------------------------------------------------------------
Requires registered tax practitioner / public officer sign-off prior to external filing.

Prepared for ${data.organisation.legalName}:

Lead Developer:   ${techName}   Date: ${new Date().toISOString().split('T')[0]}
Public Officer:   ${bizName}    Date: ${new Date().toISOString().split('T')[0]}
========================================================================================${bannerFooter}`);
}

/**
 * Validates a taxpayer reference and returns formatted Luhn status
 */
export function verifyTestTaxpayer(taxNumber: string): { isValid: boolean; error?: string } {
  if (/^TAX-TOK-\d{4}$/i.test((taxNumber || '').trim())) {
    return { isValid: true };
  }
  return validateSarsTaxReferenceNumber(taxNumber);
}
