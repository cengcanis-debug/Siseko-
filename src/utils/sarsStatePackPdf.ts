import { jsPDF } from 'jspdf';
import {
  EvidenceFileRecord,
  SANDBOX_BANNER_TEXT,
  SarsStateUnifiedModel,
} from './sarsStateComplianceEngine';
import { formatZAR } from './taxCalculations';

function addSandboxFooter(doc: jsPDF, pageNumber: number, totalPages: number) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setFillColor(250, 204, 21);
  doc.rect(0, pageHeight - 12, pageWidth, 12, 'F');
  doc.setTextColor(0, 0, 0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text(`${SANDBOX_BANNER_TEXT}  |  Page ${pageNumber}/${totalPages}`, pageWidth / 2, pageHeight - 4.5, {
    align: 'center',
  });
}

function addSectionHeader(doc: jsPDF, title: string, subtitle: string) {
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(title, 14, 22);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(subtitle, 14, 28);
  doc.setDrawColor(203, 213, 225);
  doc.line(14, 31, 196, 31);
}

export function exportSarsAndStatePackPdf(
  model: SarsStateUnifiedModel,
  evidenceFiles: EvidenceFileRecord[]
): string {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });

  // 1. COVER PAGE
  doc.setFillColor(250, 204, 21);
  doc.rect(0, 0, 210, 18, 'F');
  doc.setTextColor(0, 0, 0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(SANDBOX_BANNER_TEXT, 105, 11, { align: 'center' });

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(22);
  doc.text('SARS & South African State Compliance Pack', 14, 42);

  doc.setFontSize(12);
  doc.setTextColor(51, 65, 85);
  doc.text(`Entity: ${model.companyName}`, 14, 54);
  doc.text(`All Statutory Tax & Registration Numbers Masked: ${model.maskedTaxRefs.incomeTax}`, 14, 62);
  doc.text(`Generated (Sandbox Test Ledger): ${new Date().toISOString().substring(0, 16)} UTC`, 14, 70);

  doc.setDrawColor(148, 163, 184);
  doc.rect(14, 82, 182, 46);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(180, 83, 9);
  doc.text('MANDATORY STATUTORY SIMULATION NOTICE', 18, 91);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  doc.text(
    [
      '1. SANDBOX SIMULATION - NOT LODGED WITH SARS - TEST DATA ONLY - REQUIRES PRACTITIONER REVIEW.',
      '2. Do NOT connect or transmit these test schedules directly to SARS eFiling, CIPC eServices, or uFiling.',
      `3. Overall Compliance Readiness: ${model.overallCompliancePct}% across 10 statutory items.`,
      `4. Cross-Module Ledger Alignment Errors: ${model.alignmentErrors.length} (One App, One Ledger, Many Views).`,
    ],
    18,
    99
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Included Schedules in This Pack:', 14, 145);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const toc = [
    '• Section 1: Cover Page & Practitioner Review Warning',
    '• Section 2: Compliance Dashboard (10 Statutory Registrations & Due Dates)',
    '• Section 3: SARS Returns Summary (IT14, VAT201, EMP201, EMP501/IRP5, IRP6, TCS, Audit File)',
    '• Section 4: CIPC Checklist, Annual Return & Masked Beneficial Ownership Summary',
    '• Section 5: Labour & UIF Checklist, Monthly Payslip & Leave Register Summary',
    '• Section 6: COIDA Checklist & Annual Return of Earnings (ROE) Summary',
    '• Section 7: POPIA Policy, PAIA Manual & 72-Hour Data Breach Response Plan',
  ];
  doc.text(toc, 16, 154);

  // 2. COMPLIANCE DASHBOARD
  doc.addPage();
  addSectionHeader(
    doc,
    'Compliance Dashboard (10 Statutory Registrations)',
    `${model.companyName} · Tax Ref ${model.maskedTaxRefs.incomeTax} · Overall Compliance: ${model.overallCompliancePct}%`
  );
  let y = 40;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('Compliance Area', 14, y);
  doc.text('Ref', 102, y);
  doc.text('Status', 124, y);
  doc.text('Next Due Date', 160, y);
  y += 4;
  doc.line(14, y, 196, y);
  y += 6;

  doc.setFont('helvetica', 'normal');
  for (const item of model.dashboardItems) {
    doc.setTextColor(15, 23, 42);
    doc.text(item.label.slice(0, 48), 14, y);
    doc.text(item.referenceMasked, 102, y);
    if (item.status === 'green') doc.setTextColor(22, 163, 74);
    else if (item.status === 'yellow') doc.setTextColor(217, 119, 6);
    else doc.setTextColor(220, 38, 38);
    doc.text(item.statusLabel, 124, y);
    doc.setTextColor(51, 65, 85);
    doc.text(item.nextDueDate.slice(0, 26), 160, y);
    y += 9;
  }

  y += 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`Evidence Vault Files Tracked: ${evidenceFiles.length}`, 14, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  for (const ev of evidenceFiles) {
    doc.text(`${ev.fileName} | ${ev.issuer} | Due: ${ev.expiryOrDueDate} | Status: ${ev.status}`, 14, y);
    y += 5.5;
  }

  // 3. SARS RETURNS SUMMARY
  doc.addPage();
  addSectionHeader(
    doc,
    'SARS Returns Summary (Aligned with Cockpit, VAT201 & EMP501)',
    `All figures derived from One Ledger · Refs masked as ${model.maskedTaxRefs.incomeTax} · NOT LODGED WITH SARS`
  );
  y = 40;
  const sarsRows = [
    ['IT14 Income Tax', `Gross Income: ${formatZAR(model.it14.grossIncome)} | Deductions: ${formatZAR(model.it14.allowableDeductions)} | Loss: ${formatZAR(model.it14.assessedLoss)} | Taxable: ${formatZAR(model.it14.taxableIncome)} | Tax @ ${model.it14.corporateTaxRatePct}%: ${formatZAR(model.it14.taxPayable)}`],
    ['VAT201 Summary', `Output VAT: ${formatZAR(model.vat201.outputVat)} | Input VAT: ${formatZAR(model.vat201.inputVat)} | Bad Debts: ${formatZAR(model.vat201.badDebtsRelief)} | Import VAT: ${formatZAR(model.vat201.importVat)} | Net ${model.vat201.positionLabel}: ${formatZAR(model.vat201.netVatPayableOrRefund)}`],
    ['VAT201 Guardrail', `${model.vat201.entertainmentMerchantLabel} (${formatZAR(model.vat201.entertainmentBlockedAmount)}) -> ${model.vat201.entertainmentBlockedMessage}`],
    ['EMP201 Monthly', `${model.emp201.selectedMonth}: PAYE ${formatZAR(model.emp201.paye)} + SDL ${formatZAR(model.emp201.sdl1Pct)} + UIF (1%+1%) ${formatZAR(model.emp201.uifTotal2Pct)} - ETI ${formatZAR(model.emp201.etiClaimed)} = Payable by 7th: ${formatZAR(model.emp201.amountPayableBy7th)}`],
    ['EMP501 + IRP5 Recon', `EMP201 PAYE: ${formatZAR(model.emp501.emp201TotalPaye)} | IRP5 PAYE: ${formatZAR(model.emp501.irp5TotalPaye)} | Diff: ${formatZAR(model.emp501.differencePaye)} (${model.emp501.statusLabel})`],
    ['IRP6 Provisional', `1st (Aug): ${formatZAR(model.irp6.firstPeriodAug)} | 2nd (Feb): ${formatZAR(model.irp6.secondPeriodFeb)} | 3rd Top-up (Sep): ${formatZAR(model.irp6.thirdTopUpSep)} | S89quat 80%: ${formatZAR(model.irp6.eightyPercentThreshold)}`],
    ['Tax Compliance (TCS)', `Status: ${model.tcs.status} | PIN workflow drafted for practitioner review only.`],
  ];
  for (const [heading, detail] of sarsRows) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(heading, 14, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    const wrapped = doc.splitTextToSize(detail, 180);
    doc.text(wrapped, 14, y);
    y += wrapped.length * 4.5 + 5;
  }

  // 4. CIPC CHECKLIST
  doc.addPage();
  addSectionHeader(
    doc,
    'CIPC Company Compliance Checklist & Beneficial Ownership',
    `${model.companyName} · CIPC Ref ${model.maskedTaxRefs.cipc} · Templates Not Lodged`
  );
  y = 40;
  const cipcLines = [
    '• CIPC Registration Certificate (CoR14.3): Complete (Ref ****2914)',
    '• Memorandum of Incorporation (MOI): On File (Standard Private Company Pty Ltd)',
    '• Share Certificates & Securities Register: Issued (Masked Registers Verified)',
    '• Director Details (Masked): V. Zenzile (Director), S. Cengcani (Director)',
    '• Annual Return Reminder: Due 2027-01-31 — Late lodgement triggers statutory CIPC administrative penalties & deregistration risk.',
    '• Beneficial Ownership Register Template: V. Zenzile (ID TOK_RSA_ID_XXXXXX_XXX_085, 50%) | S. Cengcani (ID TOK_RSA_ID_XXXXXX_XXX_085, 50%).',
    '• CoR39 Director Change & CoR21 Registered Address Change Templates: Prepared (NOT LODGED).',
  ];
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  for (const line of cipcLines) {
    const wrapped = doc.splitTextToSize(line, 180);
    doc.text(wrapped, 14, y);
    y += wrapped.length * 5 + 3;
  }

  // 5. LABOUR & UIF CHECKLIST
  doc.addPage();
  addSectionHeader(
    doc,
    'Labour, UIF & BCEA Checklist (Synchronized to Payroll / EMP501)',
    `UIF Ref ${model.maskedTaxRefs.uif} · Monthly Gross ${formatZAR(model.labour.payslipMonthly.grossPay)}`
  );
  y = 40;
  const labourLines = [
    `• UIF Registration Checklist & Monthly uFiling Declaration: Ref ${model.maskedTaxRefs.uif} (1% Employee + 1% Employer = ${formatZAR(model.emp201.uifTotal2Pct)})`,
    `• Monthly Payslip Summary (${model.emp201.selectedMonth}, ${model.labour.payslipMonthly.employeeCount} Employees): Gross ${formatZAR(model.labour.payslipMonthly.grossPay)} | PAYE ${formatZAR(model.labour.payslipMonthly.paye)} | UIF (Emp) ${formatZAR(model.labour.payslipMonthly.uifEmployee)} | SDL (1%) ${formatZAR(model.labour.payslipMonthly.sdlEmployer)} | Net Pay ${formatZAR(model.labour.payslipMonthly.netPay)}`,
    '• Employment Contracts (BCEA aligned): Permanent & Fixed-Term contract templates reviewed.',
    '• Leave Register: Annual Leave (15 working days min), Sick Leave (30 days / 36m cycle), Family Responsibility (3 days/yr).',
    '• Employment Equity / BCEA Compliance: Posters, hours of work (45h max/wk), and overtime rules verified.',
  ];
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  for (const line of labourLines) {
    const wrapped = doc.splitTextToSize(line, 180);
    doc.text(wrapped, 14, y);
    y += wrapped.length * 5 + 4;
  }

  // 6. COIDA CHECKLIST
  doc.addPage();
  addSectionHeader(
    doc,
    "COIDA (Compensation for Occupational Injuries & Diseases) Summary",
    `Compensation Fund Ref ${model.maskedTaxRefs.coida} · Annualized Earnings from Payroll`
  );
  y = 40;
  const coidaLines = [
    `• COIDA Registration Checklist: Ref ${model.maskedTaxRefs.coida} (Letter of Good Standing renewal in progress).`,
    `• Return of Earnings (ROE) Template: Annualized Payroll Earnings ${formatZAR(model.coida.annualizedEarningsForRoe)} | Assessment Rate ${model.coida.assessmentRatePct}% | Est. Assessment ${formatZAR(model.coida.estimatedAnnualAssessment)}.`,
    '• Injury on Duty Register & W.Cl.2 Incident Report Template: Maintained with zero open statutory incidents.',
    '• Health & Safety Policy (OHSA Act 85 of 1993): 1-page workplace safety, hazard reporting, first-aid & emergency evacuation policy included.',
  ];
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  for (const line of coidaLines) {
    const wrapped = doc.splitTextToSize(line, 180);
    doc.text(wrapped, 14, y);
    y += wrapped.length * 5 + 4;
  }

  // 7. POPIA POLICY
  doc.addPage();
  addSectionHeader(
    doc,
    'POPIA Policy, PAIA Manual & Data Breach Response Plan',
    `Information Regulator Compliance · Tax Identifiers Masked (${model.maskedTaxRefs.incomeTax})`
  );
  y = 40;
  const popiaLines = [
    '• POPIA Policy: Statutory PII masking ON by default (****2914, initial + surname, tokenized SA IDs). Minimum 5-year retention for SARS/TAA records; automated access logging and explicit consent template.',
    '• PAIA Manual (Section 51, Act 2 of 2000): Company contact details (masked), Information Officer role, list of statutory records held (Tax, Payroll, CIPC, COIDA), and Section 53 request procedure.',
    '• Data Breach Response Plan (Section 22 POPIA): (1) Immediate containment within 2 hours; (2) Forensic scope & risk triage; (3) Mandatory notification to the Information Regulator & affected data subjects within 72 hours; (4) Remediation & audit log archive.',
  ];
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  for (const line of popiaLines) {
    const wrapped = doc.splitTextToSize(line, 180);
    doc.text(wrapped, 14, y);
    y += wrapped.length * 5 + 5;
  }

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    addSandboxFooter(doc, i, totalPages);
  }

  const fileName = 'SANDBOX_ONLY_ZAtax_SARS_and_State_Pack.pdf';
  doc.save(fileName);
  return fileName;
}
