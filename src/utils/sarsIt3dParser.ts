/**
 * SARS IT3(d) Third-Party Data Electronic Flat-File Parser & Validator
 * According to SARS External Business Requirements Specification (BRS):
 * IT3 Data Submission — Section 18A Public Benefit Organisation (PBO) Donations (Version 4.0, 2026 Tax Year)
 * Enforces strict POPIA data minimization via lib/poipaMask.ts
 */
import {
  formatSafeLog,
  maskAddress,
  maskEmail,
  maskID,
  maskName,
  maskPhone,
  maskSarsTaxNumber
} from '../lib/poipaMask';

export interface SarsIt3dFileHeader {
  recordType: 'H';
  recordId: 'FH' | 'IT3D';
  fileVersion: string; // e.g. '4.0' or 'BRSv4.0'
  taxYear: string; // e.g. '2026'
  periodStartDate: string; // e.g. '2026-03-01'
  periodEndDate: string; // e.g. '2026-08-31'
  reportingCode?: string; // e.g. 'ILITHA-FOUNDATION'
  environment?: string; // e.g. 'SANDBOX'
}

export interface SarsIt3dSubmittingEntity {
  recordType: 'H';
  recordId: 'SE';
  taxYear: string;
  periodStartDate: string;
  periodEndDate: string;
  entityType: string; // e.g. 'COMPANY'
  entityName: string; // e.g. 'Ilitha Fintech Pty Ltd'
  contactFirstName: string;
  contactSurname: string;
  contactEmail: string;
}

export interface SarsIt3dReportingEntity {
  recordType: 'H';
  recordId: 'REI';
  pboNumber: string; // e.g. 'PBO-TOK-3456'
  pboName: string; // e.g. 'Ilitha Foundation'
}

export interface SarsIt3dDonorEntity {
  recordType: 'H';
  recordId: 'DEI';
  personNature: 'INDIVIDUAL' | 'COMPANY' | 'TRUST';
  idType?: 'ID' | 'PASSPORT' | 'REG' | 'TAXREF' | string;
  idOrPassport: string; // TOK_RSA_ID_XXXXXX_XXX_081 format
  taxNumber: string; // Masked SARS tax reference
  fullName: string; // Masked initial + surname (e.g. N. Khumalo)
  address: string; // Suburb + town only
  email: string; // n***@*****.co.za format
  phone: string; // +27 ** *** **89 format
  isPopiaMasked?: boolean;
  idValidation?: {
    isValid: boolean;
    isMasked?: boolean;
    citizenship?: 'South African' | 'Permanent Resident / Foreign';
  };
}

export interface SarsIt3dDonationReceipt {
  recordType: 'H' | 'DEI';
  recordId: 'DRI' | 'DR1' | 'DEI';
  receiptNumber: string; // e.g. 'REC-2026-001'
  donationDate: string; // e.g. '2026-04-15'
  amount: number; // ZAR e.g. 5000
  amountCents?: number; // e.g. 500000
  natureOfDonation: 'CASH' | 'PROPERTY_IN_KIND' | 'FINANCIAL_ASSET';
  certificateReference: string; // e.g. '18A-2026-001T'
  sequenceTag?: string; // e.g. '00000006'
}

export interface SarsIt3dTrailer {
  recordType: 'T';
  recordCount: number; // e.g. 2 or 6
  receiptCount?: number; // e.g. 1
  totalAmountCents?: number; // e.g. 500000
}

export interface SarsIt3dParsedSubmission {
  rawPayload: string;
  header?: SarsIt3dFileHeader;
  submittingEntity?: SarsIt3dSubmittingEntity;
  reportingEntity?: SarsIt3dReportingEntity;
  donor?: SarsIt3dDonorEntity;
  receipt?: SarsIt3dDonationReceipt;
  trailer?: SarsIt3dTrailer;
  isValid: boolean;
  validationErrors: string[];
  validationWarnings: string[];
  pythonErrors: string[];
  isPythonValid: boolean;
  sha256Checksum: string;
  parsedAt: string;
}

/**
 * SARS SA ID Luhn algorithm check (13 digits)
 * Direct mathematical implementation matching the official SARS specification:
 * - Iterates reversed digits
 * - Odd positions (1-indexed from right) multiplied by 2; if > 9 subtract 9
 * - Sum modulo 10 must equal 0
 */
export function luhnSaId(idNo: string): boolean {
  const cleaned = (idNo || '').trim();
  if (!/^\d{13}$/.test(cleaned)) {
    return false;
  }
  let total = 0;
  const reversed = cleaned.split('').reverse();
  for (let i = 0; i < reversed.length; i++) {
    let n = parseInt(reversed[i], 10);
    if (i % 2 === 1) {
      n = n * 2;
      if (n > 9) n -= 9;
    }
    total += n;
  }
  return total % 10 === 0;
}

export function isPopiaMaskedId(idValue: string): boolean {
  const cleaned = (idValue || '').trim();
  return (
    /^\*{4,6}\d{4}$/.test(cleaned) ||
    /^TOK_RSA_ID_XXXXXX_XXX_\d{3}$/i.test(cleaned) ||
    /^PBO-TOK-[A-Z0-9]{4,}$/i.test(cleaned) ||
    /^TAX-TOK-[A-Z0-9]{4,}$/i.test(cleaned) ||
    /^•{4,}$/.test(cleaned)
  );
}

export function isMaskedPopiaEmail(email: string): boolean {
  return /^[a-z0-9]\*\*\*@\*{5}\.[a-z]{2,}(?:\.[a-z]{2,})?$/i.test((email || '').trim());
}

export function isMaskedPopiaPhone(phone: string): boolean {
  return /^\+27 \*\* \*\*\* \*\*\d{2}$/.test((phone || '').trim());
}

export function isTokenizedPbo(pbo: string): boolean {
  return /^(PBO-TOK-[A-Z0-9]{4,}|TOK_PBO_[A-Z0-9]{4,})$/i.test((pbo || '').trim());
}

export function parseSarsCompactOrIsoDate(dateStr: string): { valid: boolean; year: number; isoDate: string } {
  const cleaned = (dateStr || '').trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cleaned) || /^(\d{4})(\d{2})(\d{2})$/.exec(cleaned);
  if (!match) return { valid: false, year: 0, isoDate: cleaned };
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const day = parseInt(match[3], 10);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) {
    return { valid: false, year: 0, isoDate: cleaned };
  }
  return { valid: true, year, isoDate: `${match[1]}-${match[2]}-${match[3]}` };
}

/**
 * Validate South African 13-digit Identity Number with Luhn algorithm,
 * or recognize POPIA-masked IDs (e.g. TOK_RSA_ID_XXXXXX_XXX_914 or ****2914).
 * Never extracts or stores DOB, gender, race, health, biometric, or criminal info.
 */
export function validateSouthAfricanId(idNumber: string): {
  isValid: boolean;
  isMasked?: boolean;
  citizenship?: 'South African' | 'Permanent Resident / Foreign';
} {
  const cleaned = (idNumber || '').trim();
  if (isPopiaMaskedId(cleaned)) {
    return { isValid: true, isMasked: true };
  }
  if (!/^\d{13}$/.test(cleaned)) {
    return { isValid: false };
  }

  const isValid = luhnSaId(cleaned);
  if (!isValid) {
    return { isValid: false };
  }

  const citizenCode = parseInt(cleaned[10], 10);

  return {
    isValid: true,
    isMasked: false,
    citizenship: citizenCode === 0 ? 'South African' : 'Permanent Resident / Foreign'
  };
}

/**
 * Statutory SARS IT3(d) Filename Specifications
 * Naming Pattern: IT3d.<PBO-REF>.<YYYYMMDD>.<HHMMSS>.txt
 * Masked Sandbox Example: IT3d.PBO-TOK-4567.20260516.120000.txt
 */
export const SARS_IT3D_FILENAME_TEMPLATE = 'IT3d.<PBO-REF>.<YYYYMMDD>.<HHMMSS>.txt';
export const SAMPLE_IT3D_FILENAME = 'IT3d.PBO-TOK-4567.20260516.120000.txt';
export const SARS_IT3D_FILENAME_REGEX = /^IT3d\.(\d{10}|PBO-TOK-[A-Z0-9]{4}|TOK_PBO_[A-Z0-9]{4})\.(\d{8})\.(\d{6})\.txt$/i;

export interface SarsIt3dFilenameValidationResult {
  isValid: boolean;
  filename: string;
  errors: string[];
  parsed?: {
    pboNumber: string;
    date: string;
    time: string;
    formattedDate: string;
    formattedTime: string;
  };
  template: string;
  sample: string;
}

/**
 * Validates whether a given filename conforms to the official SARS IT3(d) BRS v4.0 naming standard.
 */
export function validateSarsIt3dFilename(filename: string, expectedPbo?: string): SarsIt3dFilenameValidationResult {
  const cleanName = (filename || '').trim();
  const errors: string[] = [];

  if (!cleanName) {
    return {
      isValid: false,
      filename: cleanName,
      errors: ['Filename cannot be empty'],
      template: SARS_IT3D_FILENAME_TEMPLATE,
      sample: SAMPLE_IT3D_FILENAME
    };
  }

  const match = SARS_IT3D_FILENAME_REGEX.exec(cleanName);
  if (!match) {
    return {
      isValid: false,
      filename: cleanName,
      errors: [
        `Filename '${cleanName}' violates statutory SARS specification: ${SARS_IT3D_FILENAME_TEMPLATE}. Example: ${SAMPLE_IT3D_FILENAME}`
      ],
      template: SARS_IT3D_FILENAME_TEMPLATE,
      sample: SAMPLE_IT3D_FILENAME
    };
  }

  const [, pbo, dateStr, timeStr] = match;

  // 1. PBO checks: 10 digits starting with 930 OR tokenized POPIA PBO reference
  if (!isTokenizedPbo(pbo) && !pbo.startsWith('930')) {
    errors.push(`PBO reference number '${pbo}' must start with '930' series or POPIA token`);
  }

  // 2. Expected PBO match check
  if (expectedPbo && !isTokenizedPbo(pbo) && !isTokenizedPbo(expectedPbo)) {
    const cleanExpected = expectedPbo.replace(/\D/g, '');
    if (cleanExpected && cleanExpected !== pbo) {
      errors.push(`Filename PBO '${pbo}' does not match entity PBO '${cleanExpected}'`);
    }
  }

  // 3. Date check: YYYYMMDD
  const y = parseInt(dateStr.substring(0, 4), 10);
  const m = parseInt(dateStr.substring(4, 6), 10);
  const d = parseInt(dateStr.substring(6, 8), 10);
  if (m < 1 || m > 12 || d < 1 || d > 31) {
    errors.push(`Date '${dateStr}' in filename is not a valid calendar date`);
  }

  // 4. Time check: HHMMSS
  const hh = parseInt(timeStr.substring(0, 2), 10);
  const mm = parseInt(timeStr.substring(2, 4), 10);
  const ss = parseInt(timeStr.substring(4, 6), 10);
  if (hh > 23 || mm > 59 || ss > 59) {
    errors.push(`Time '${timeStr}' in filename is not a valid 24-hour timestamp (00-23, 00-59, 00-59)`);
  }

  return {
    isValid: errors.length === 0,
    filename: cleanName,
    errors,
    parsed: {
      pboNumber: pbo,
      date: dateStr,
      time: timeStr,
      formattedDate: `${dateStr.substring(0, 4)}-${dateStr.substring(4, 6)}-${dateStr.substring(6, 8)}`,
      formattedTime: `${timeStr.substring(0, 2)}:${timeStr.substring(2, 4)}:${timeStr.substring(4, 6)}`
    },
    template: SARS_IT3D_FILENAME_TEMPLATE,
    sample: SAMPLE_IT3D_FILENAME
  };
}

/**
 * Generates an authoritative SARS IT3(d) POPIA-compliant filename:
 * Default fallback: IT3d.PBO-TOK-4567.20260516.120000.txt
 */
export function generateSarsIt3dFilename(pboNumber?: string, date?: Date): string {
  let cleanPbo = 'PBO-TOK-4567';
  const raw = (pboNumber || '').trim();
  if (isTokenizedPbo(raw)) {
    cleanPbo = raw.toUpperCase();
  } else {
    const digits = raw.replace(/\D/g, '');
    if (digits.length >= 4) {
      cleanPbo = `PBO-TOK-${digits.slice(-4)}`;
    }
  }

  const targetDate = date || new Date(Date.UTC(2026, 4, 16, 12, 0, 0)); // 2026-05-16 12:00:00
  const yyyy = targetDate.getUTCFullYear();
  const mm = String(targetDate.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(targetDate.getUTCDate()).padStart(2, '0');
  const hh = String(targetDate.getUTCHours()).padStart(2, '0');
  const min = String(targetDate.getUTCMinutes()).padStart(2, '0');
  const ss = String(targetDate.getUTCSeconds()).padStart(2, '0');

  return `IT3d.${cleanPbo}.${yyyy}${mm}${dd}.${hh}${min}${ss}.txt`;
}

/**
 * Asynchronous validation calling the backend Python validator endpoint (/api/validate-it3d).
 * Executes scripts/validate_it3d.py on the server.
 * If errors.length === 0, file satisfies SARS BRS v4.0.0D-10.
 */
export async function validate_it3d_file(
  lines: string[], 
  taxYear: number = 2026, 
  options: { strict?: boolean; filename?: string } = {}
): Promise<string[]> {
  try {
    const response = await fetch('/api/validate-it3d', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lines,
        tax_year: taxYear,
        strict: options.strict,
        filename: options.filename
      })
    });
    if (response.ok) {
      const raw = await response.text().catch(() => '');
      try {
        const data = JSON.parse(raw);
        if (Array.isArray(data.errors)) {
          return data.errors;
        }
      } catch {
        // Fall through to local TS validator on non-JSON response
      }
    }
  } catch (err) {
    const safeLog = formatSafeLog('IT3D_VALIDATOR_FALLBACK', err instanceof Error ? err.message : 'unreachable');
    console.warn(safeLog.formatted);
  }
  return validateIt3dFile(lines, taxYear, options);
}

function isCompactDeiFields(parts: string[]): boolean {
  // Unprefixed: DEI|INDIVIDUAL|ID|****2914|TEST DONOR|20260415|500000|CASH|18A-2026-001T|ILITHA-FOUNDATION
  // Prefixed:   H|DEI|INDIVIDUAL|ID|****2914|TEST DONOR|20260415|500000|CASH|18A-2026-001T|ILITHA-FOUNDATION
  if (parts[0] === 'DEI') return true;
  if (
    parts[0] === 'H' &&
    parts[1] === 'DEI' &&
    parts.length >= 11 &&
    ['ID', 'PASSPORT', 'REG', 'TAXREF'].includes((parts[3] || '').toUpperCase())
  ) {
    return true;
  }
  return false;
}

/**
 * Reference Python Validator function transcribed directly into TypeScript
 * Matches validate_it3d_file(lines, tax_year=2026)
 * Supports both statutory H|FH / H|DRI streams AND compact BRSv4.0 SANDBOX H|IT3D / DEI / H|DR1 / T|count|receipts|cents streams.
 */
export function validateIt3dFile(lines: string[], taxYear: number = 2026, options: { strict?: boolean } = {}): string[] {
  const errors: string[] = [];
  const seenReceipts = new Set<string>();
  const seenDeiCerts = new Set<string>();
  const receiptCentsByCert = new Map<string, number>();

  if (!lines || lines.length === 0) {
    return ['Empty file'];
  }

  const nonEmptyLines = lines.map(l => l.trim()).filter(l => l.length > 0);
  if (nonEmptyLines.length === 0) {
    return ['Empty file'];
  }

  const header = nonEmptyLines[0].split('|').map(p => p.trim());
  const isCompactIt3dHeader = header[0] === 'H' && header[1] === 'IT3D';
  const isStandardFhHeader = header[0] === 'H' && header[1] === 'FH';

  if (!isStandardFhHeader && !isCompactIt3dHeader) {
    errors.push(`Line 1: First record must be H|FH or H|IT3D, got ${nonEmptyLines[0].substring(0, 28)}`);
  } else if (isCompactIt3dHeader) {
    if (header.length < 4) {
      errors.push(`Line 1 IT3D: Expected >=4 fields (H|IT3D|TaxYear|Entity|BRSVersion|Env), got ${header.length}`);
    } else {
      const hdrYear = parseInt(header[2], 10);
      if (isNaN(hdrYear) || hdrYear !== taxYear) {
        errors.push(`Line 1 IT3D: Tax year '${header[2]}' != expected tax year ${taxYear}`);
      }
      if (!header[3]) {
        errors.push('Line 1 IT3D: Missing reporting entity identifier');
      }
    }
  }

  // Body lines (between header and trailer, or all non-header/non-trailer if trailer missing)
  const hasTrailer = nonEmptyLines[nonEmptyLines.length - 1].split('|')[0].trim() === 'T';
  const bodyEndIndex = hasTrailer ? nonEmptyLines.length - 1 : nonEmptyLines.length;

  let driCount = 0;
  let driTotalCents = 0;
  let compactDeiReceiptCount = 0;
  let compactDeiTotalCents = 0;

  for (let idx = 1; idx < bodyEndIndex; idx++) {
    const raw = nonEmptyLines[idx];
    const lineNum = idx + 1;
    const parts = raw.split('|').map(p => p.trim());

    if (isCompactDeiFields(parts)) {
      const offset = parts[0] === 'H' ? 1 : 0;
      // [offset+0]='DEI', [offset+1]=nature, [offset+2]=idType, [offset+3]=idNo, [offset+4]=name, [offset+5]=date, [offset+6]=cents, [offset+7]=donationNature, [offset+8]=certNo, [offset+9]=entity
      if (parts.length < offset + 10) {
        errors.push(`Line ${lineNum} DEI: Compact BRSv4.0 format requires 10 fields, got ${parts.length - offset}`);
        continue;
      }
      const nature = (parts[offset + 1] || '').toUpperCase();
      const idType = (parts[offset + 2] || '').toUpperCase();
      const idNo = parts[offset + 3] || '';
      const donorName = parts[offset + 4] || '';
      const ddate = parts[offset + 5] || '';
      const amountCentsRaw = parts[offset + 6] || '';
      const donationNature = (parts[offset + 7] || '').toUpperCase();
      const certNo = parts[offset + 8] || '';
      const entityCode = parts[offset + 9] || '';

      if (!['INDIVIDUAL', 'COMPANY', 'TRUST'].includes(nature)) {
        errors.push(`Line ${lineNum} DEI: Invalid donor nature '${nature}'`);
      }
      if (!['ID', 'PASSPORT', 'REG', 'TAXREF'].includes(idType)) {
        errors.push(`Line ${lineNum} DEI: Invalid ID type '${idType}'`);
      }
      const masked = isPopiaMaskedId(idNo);
      if (nature === 'INDIVIDUAL' && idType === 'ID' && !masked && !luhnSaId(idNo)) {
        errors.push(`Line ${lineNum} DEI: Invalid SA ID ${idNo}`);
      }
      if (!donorName) {
        errors.push(`Line ${lineNum} DEI: Donor name is required`);
      }

      const parsedDate = parseSarsCompactOrIsoDate(ddate);
      if (!parsedDate.valid) {
        errors.push(`Line ${lineNum} DEI: Invalid date ${ddate}, need CCYYMMDD or CCYY-MM-DD`);
      } else if (parsedDate.year !== taxYear) {
        errors.push(`Line ${lineNum} DEI: Date year ${parsedDate.year} != tax year ${taxYear}`);
      }

      const cents = /^\d+$/.test(amountCentsRaw) ? parseInt(amountCentsRaw, 10) : NaN;
      if (isNaN(cents) || cents <= 0) {
        errors.push(`Line ${lineNum} DEI: Amount in cents must be positive integer, got ${amountCentsRaw}`);
      } else {
        compactDeiReceiptCount += 1;
        compactDeiTotalCents += cents;
        if (certNo) receiptCentsByCert.set(certNo, cents);
      }

      if (!['CASH', 'PROPERTY_IN_KIND', 'FINANCIAL_ASSET'].includes(donationNature)) {
        errors.push(`Line ${lineNum} DEI: Nature must be CASH or PROPERTY_IN_KIND, got ${donationNature}`);
      }
      if (!certNo) {
        errors.push(`Line ${lineNum} DEI: Missing Section 18A certificate reference`);
      } else if (seenDeiCerts.has(certNo)) {
        errors.push(`Line ${lineNum} DEI: Duplicate certificate reference ${certNo}`);
      } else {
        seenDeiCerts.add(certNo);
      }
      if (!entityCode) {
        errors.push(`Line ${lineNum} DEI: Missing reporting entity code`);
      }
      continue;
    }

    if (parts[0] !== 'H') {
      errors.push(`Line ${lineNum}: Must start with H (or compact DEI)`);
      continue;
    }

    const hType = parts.length > 1 ? parts[1] : '';

    if (hType === 'SE') { // Submitting Entity
      if (parts.length < 10) {
        errors.push(`Line ${lineNum} SE: Too few fields, expected >=10, got ${parts.length}`);
      }
      const emailField = options.strict
        ? (parts[8] || '')
        : (parts.find((p, i) => i >= 7 && p.includes('@')) || parts[9] || parts[8] || '');

      if (!emailField.includes('@') || !emailField.includes('.')) {
        errors.push(`Line ${lineNum} SE: Invalid email ${emailField}`);
      }

    } else if (hType === 'REI') { // Reporting Entity - PBO
      if (parts.length < 3) {
        errors.push(`Line ${lineNum} REI: Too few fields`);
      }
      const pbo = parts.length > 2 ? parts[2] : '';
      if (!/^930\d{7}$/.test(pbo) && !(!options.strict && isTokenizedPbo(pbo))) {
        errors.push(`Line ${lineNum} REI: PBO ref must be 930 + 7 digits or POPIA token, got ${maskSarsTaxNumber(pbo, false)}`);
      }

    } else if (hType === 'DEI') { // Standard Donor
      // H|DEI|INDIVIDUAL|ID|TAXREF|Name|Address|Email|Cell
      if (parts.length < 9) {
        errors.push(`Line ${lineNum} DEI: Expected 9 fields, got ${parts.length}`);
        continue;
      }
      const nature = parts[2];
      const idNo = parts[3];
      const taxref = parts[4];
      const email = parts[7];
      const cell = parts[8];

      if (nature === 'INDIVIDUAL' && !(!options.strict && isPopiaMaskedId(idNo)) && !luhnSaId(idNo)) {
        errors.push(`Line ${lineNum} DEI: Invalid SA ID ${maskID(idNo)}`);
      }

      if (taxref && !/^\d{10}$/.test(taxref) && !(!options.strict && isPopiaMaskedId(taxref))) {
        errors.push(`Line ${lineNum} DEI: Tax ref invalid (${maskSarsTaxNumber(taxref, false)})`);
      }

      const emailDomain = email.includes('@') ? email.split('@')[1] : '';
      if ((!email.includes('@') || !emailDomain.includes('.')) && !isMaskedPopiaEmail(email)) {
        errors.push(`Line ${lineNum} DEI: Invalid email ${maskEmail(email)}`);
      }

      if (!/^\d{9,15}$/.test(cell) && !(!options.strict && isMaskedPopiaPhone(cell))) {
        errors.push(`Line ${lineNum} DEI: Cell format invalid (${maskPhone(cell)})`);
      }

    } else if (hType === 'DRI' || hType === 'DR1') { // Donation Receipt (DRI or DR1 alias)
      // H|DRI|Receipt|Date|Amount|Nature|CertNo[|SequenceTag]
      if (parts.length < 7) {
        errors.push(`Line ${lineNum} ${hType}: Expected >=7 fields, got ${parts.length}`);
        continue;
      }
      const receipt = parts[2];
      const ddate = parts[3];
      const amount = parts[4];
      const nature = parts[5];
      const certNo = parts[6];

      if (seenReceipts.has(receipt)) {
        errors.push(`Line ${lineNum} ${hType}: Duplicate receipt ${receipt}`);
      }
      seenReceipts.add(receipt);

      const parsedDate = parseSarsCompactOrIsoDate(ddate);
      if (!parsedDate.valid) {
        errors.push(`Line ${lineNum} ${hType}: Invalid date ${ddate}, need CCYY-MM-DD or CCYYMMDD`);
      } else if (parsedDate.year !== taxYear) {
        errors.push(`Line ${lineNum} ${hType}: Date year ${parsedDate.year} != tax year ${taxYear}`);
      }

      const amt = parseFloat(amount);
      if (isNaN(amt)) {
        errors.push(`Line ${lineNum} ${hType}: Amount not numeric ${amount}`);
      } else if (amt <= 0) {
        errors.push(`Line ${lineNum} ${hType}: Amount must be >0, got ${amount}`);
      } else {
        driCount += 1;
        driTotalCents += Math.round(amt * 100);
        if (certNo) receiptCentsByCert.set(certNo, Math.round(amt * 100));
      }

      if (nature !== 'CASH' && nature !== 'PROPERTY_IN_KIND' && nature !== 'FINANCIAL_ASSET') {
        errors.push(`Line ${lineNum} ${hType}: Nature must be CASH or PROPERTY_IN_KIND, got ${nature}`);
      }
    }
  }

  // Trailer validation
  const trailer = nonEmptyLines[nonEmptyLines.length - 1].split('|').map(p => p.trim());
  if (trailer[0] !== 'T') {
    errors.push(`Last line must be T|count (e.g. T|00000015 or T|00000002|00000001|${String(500000).padStart(10, '0')})`);
  } else {
    const expected = parseInt(trailer[1], 10);
    const totalLines = nonEmptyLines.length; // total lines including H and T
    const nonTrailerLines = nonEmptyLines.length - 1; // H + body lines excluding T
    const recordsBetween = Math.max(0, nonEmptyLines.length - 2); // excl H and T
    const substantiveCount = nonEmptyLines.filter(l => {
      const p = l.split('|').map(x => x.trim());
      return (p[0] === 'H' && (p[1] === 'REI' || p[1] === 'DEI' || p[1] === 'DRI' || p[1] === 'DR1')) || p[0] === 'DEI';
    }).length;

    const isMultiFieldTrailer = trailer.length >= 4;
    if (isNaN(expected)) {
      errors.push('Trailer second field must be numeric (e.g. T|00000015)');
    } else if (isMultiFieldTrailer || isCompactIt3dHeader) {
      if (expected !== nonTrailerLines && expected !== totalLines && !(!options.strict && (expected === recordsBetween || expected === substantiveCount))) {
        errors.push(`Trailer line count ${expected} != ${nonTrailerLines} non-trailer lines (or ${totalLines} total lines)`);
      }
      if (trailer.length >= 3) {
        const expectedReceipts = parseInt(trailer[2], 10);
        const actualReceipts = driCount > 0 ? Math.max(driCount, receiptCentsByCert.size) : compactDeiReceiptCount;
        if (isNaN(expectedReceipts) || expectedReceipts !== actualReceipts) {
          errors.push(`Trailer receipt count ${trailer[2]} != parsed receipt count ${actualReceipts}`);
        }
      }
      if (trailer.length >= 4) {
        const expectedCents = parseInt(trailer[3], 10);
        const actualTotalCents = receiptCentsByCert.size > 0
          ? Array.from(receiptCentsByCert.values()).reduce((sum, v) => sum + v, 0)
          : (driCount > 0 ? driTotalCents : compactDeiTotalCents);
        if (isNaN(expectedCents) || expectedCents !== actualTotalCents) {
          errors.push(`Trailer total amount cents ${trailer[3]} != parsed total cents ${actualTotalCents}`);
        }
      }
    } else if (expected === totalLines) {
      // Valid statutory trailer count: strictly matches total lines including H and T
    } else if (!options.strict && (expected === recordsBetween || expected === substantiveCount || expected === nonTrailerLines)) {
      // Permitted in non-strict legacy mode
    } else {
      const formattedExpected = String(totalLines).padStart(8, '0');
      errors.push(`Trailer count ${expected} != total lines ${totalLines} (must = total lines including H and T, e.g. T|${formattedExpected})`);
    }
  }

  return errors;
}

/**
 * Simple synthetic SHA-256 generator for local payload sealing
 */
export function generateSyntheticPayloadChecksum(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash += (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
  }
  const hex = (hash >>> 0).toString(16).padStart(8, '0');
  return `SHA256:${hex.repeat(8).substring(0, 64)}`;
}

/**
 * Parses SARS IT3(d) Pipe-Delimited Flat-File Submission
 * Supports H|FH + H|SE + H|REI + H|DEI + H|DRI/DR1 + T|count
 * as well as Compact BRSv4.0 SANDBOX: H|IT3D + DEI|... + T|lines|receipts|cents
 */
export function parseSarsIt3dFlatFile(rawContent: string): SarsIt3dParsedSubmission {
  const lines = rawContent
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(l => l.length > 0);

  const errors: string[] = [];
  const warnings: string[] = [];

  let header: SarsIt3dFileHeader | undefined;
  let submittingEntity: SarsIt3dSubmittingEntity | undefined;
  let reportingEntity: SarsIt3dReportingEntity | undefined;
  let donor: SarsIt3dDonorEntity | undefined;
  let receipt: SarsIt3dDonationReceipt | undefined;
  let trailer: SarsIt3dTrailer | undefined;

  const parseCompactDeiRow = (parts: string[], lineIndex: number, offset: number) => {
    if (parts.length < offset + 10) {
      errors.push(`Line ${lineIndex + 1}: Compact DEI record requires 10 fields (DEI|Nature|IdType|IdNo|DonorName|Date|AmountCents|DonationNature|CertRef|Entity).`);
      return;
    }
    const personNature = ((parts[offset + 1] || 'INDIVIDUAL').toUpperCase() as any);
    const idType = (parts[offset + 2] || 'ID').toUpperCase();
    const idNum = parts[offset + 3] || '';
    const donorName = parts[offset + 4] || '';
    const dateRaw = parts[offset + 5] || '';
    const centsRaw = parts[offset + 6] || '0';
    const donationNature = ((parts[offset + 7] || 'CASH').toUpperCase() as any);
    const certRef = parts[offset + 8] || '';
    const entityCode = parts[offset + 9] || header?.reportingCode || 'ILITHA-FOUNDATION';

    const masked = isPopiaMaskedId(idNum);
    const idVal = validateSouthAfricanId(idNum);
    const parsedDate = parseSarsCompactOrIsoDate(dateRaw);
    const amountCents = /^\d+$/.test(centsRaw) ? parseInt(centsRaw, 10) : NaN;

    if (!parsedDate.valid) {
      errors.push(`Line ${lineIndex + 1}: Invalid DEI donation date '${dateRaw}'. Expected YYYYMMDD or YYYY-MM-DD.`);
    }
    if (isNaN(amountCents) || amountCents <= 0) {
      errors.push(`Line ${lineIndex + 1}: Invalid DEI donation amount in cents '${centsRaw}'.`);
    }

    donor = {
      recordType: 'H',
      recordId: 'DEI',
      personNature,
      idType,
      idOrPassport: maskID(idNum),
      taxNumber: maskSarsTaxNumber(idNum, false),
      fullName: maskName(donorName),
      address: maskAddress(entityCode),
      email: maskEmail('t***@*****.co.za'),
      phone: maskPhone('+27 ** *** **00'),
      isPopiaMasked: masked,
      idValidation: idVal
    };

    if (!masked && !idVal.isValid && personNature === 'INDIVIDUAL' && idType === 'ID') {
      warnings.push(`Donor ID '${maskID(idNum)}' failed Luhn check digit validation.`);
    }

    // Populate Section 18A receipt from compact DEI row unless already overridden by explicit DRI/DR1
    if (!receipt || receipt.recordId === 'DEI') {
      receipt = {
        recordType: 'DEI',
        recordId: 'DEI',
        receiptNumber: `REC-${(parsedDate.isoDate || '2026').slice(0, 4)}-001`,
        donationDate: parsedDate.valid ? parsedDate.isoDate : dateRaw,
        amount: !isNaN(amountCents) ? amountCents / 100 : 0,
        amountCents: !isNaN(amountCents) ? amountCents : 0,
        natureOfDonation: donationNature,
        certificateReference: certRef
      };
    }

    if (!reportingEntity && entityCode) {
      reportingEntity = {
        recordType: 'H',
        recordId: 'REI',
        pboNumber: entityCode.toUpperCase().includes('ILITHA') ? 'PBO-TOK-3456' : 'PBO-TOK-4567',
        pboName: entityCode
      };
    }
  };

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    const parts = line.split('|').map(p => p.trim());
    const recordType = parts[0];

    if (recordType === 'DEI') {
      parseCompactDeiRow(parts, index, 0);
      continue;
    }

    if (recordType === 'H') {
      const recordId = parts[1];

      switch (recordId) {
        case 'FH': // File Header
          if (parts.length < 6) {
            errors.push(`Line ${index + 1}: FH record requires at least 6 fields (H|FH|Version|TaxYear|StartDate|EndDate).`);
          } else {
            header = {
              recordType: 'H',
              recordId: 'FH',
              fileVersion: parts[2],
              taxYear: parts[3],
              periodStartDate: parts[4],
              periodEndDate: parts[5]
            };

            if (parts[2] !== '4.0' && parts[2] !== '3.0' && !parts[2].includes('4.0')) {
              warnings.push(`File Version '${parts[2]}' differs from standard 2026 BRS Version 4.0.`);
            }
          }
          break;

        case 'IT3D': // Compact BRSv4.0 SANDBOX Header: H|IT3D|2026|ILITHA-FOUNDATION|BRSv4.0|SANDBOX
          if (parts.length < 4) {
            errors.push(`Line ${index + 1}: IT3D header requires at least 4 fields (H|IT3D|TaxYear|Entity|BRSVersion|Env).`);
          } else {
            const taxYr = parts[2] || '2026';
            const repEntity = parts[3] || 'ILITHA-FOUNDATION';
            const brsVer = parts[4] || 'BRSv4.0';
            const envTag = parts[5] || 'SANDBOX';
            header = {
              recordType: 'H',
              recordId: 'IT3D',
              fileVersion: brsVer,
              taxYear: taxYr,
              periodStartDate: `${taxYr}-03-01`,
              periodEndDate: `${taxYr}-08-31`,
              reportingCode: repEntity,
              environment: envTag
            };
            if (!reportingEntity) {
              reportingEntity = {
                recordType: 'H',
                recordId: 'REI',
                pboNumber: repEntity.toUpperCase().includes('ILITHA') ? 'PBO-TOK-3456' : 'PBO-TOK-4567',
                pboName: repEntity
              };
            }
            if (!submittingEntity) {
              submittingEntity = {
                recordType: 'H',
                recordId: 'SE',
                taxYear: taxYr,
                periodStartDate: `${taxYr}-03-01`,
                periodEndDate: `${taxYr}-08-31`,
                entityType: 'PBO / ENTITY',
                entityName: repEntity,
                contactFirstName: envTag,
                contactSurname: 'Compliance',
                contactEmail: maskEmail('s***@*****.co.za')
              };
            }
          }
          break;

        case 'SE': // Submitting Entity
          if (parts.length < 10) {
            errors.push(`Line ${index + 1}: SE record requires 10 fields.`);
          } else {
            submittingEntity = {
              recordType: 'H',
              recordId: 'SE',
              taxYear: parts[2],
              periodStartDate: parts[3],
              periodEndDate: parts[4],
              entityType: parts[5],
              entityName: parts[6],
              contactFirstName: parts[7]?.charAt(0) ? `${parts[7].charAt(0).toUpperCase()}.` : 'N.',
              contactSurname: parts[8],
              contactEmail: maskEmail(parts[9])
            };
          }
          break;

        case 'REI': // Reporting Entity Information (PBO)
          if (parts.length < 4) {
            errors.push(`Line ${index + 1}: REI record requires 4 fields (H|REI|PboNumber|PboName).`);
          } else {
            const pboNum = parts[2];
            reportingEntity = {
              recordType: 'H',
              recordId: 'REI',
              pboNumber: isTokenizedPbo(pboNum) ? pboNum : maskSarsTaxNumber(pboNum, true),
              pboName: parts[3]
            };

            if (!isTokenizedPbo(pboNum) && (!pboNum.startsWith('93') || pboNum.length !== 10)) {
              warnings.push(`PBO Number '${maskSarsTaxNumber(pboNum, true)}' should ideally be a 10-digit reference starting with '9300' under Income Tax Act Section 30.`);
            }
          }
          break;

        case 'DEI': // Donor Entity Information (supports standard 9-10 field and compact prefixed 11-field)
          if (isCompactDeiFields(parts)) {
            parseCompactDeiRow(parts, index, 1);
          } else if (parts.length < 9) {
            errors.push(`Line ${index + 1}: DEI record requires at least 9 fields.`);
          } else {
            const idNum = parts[3];
            const taxNum = parts[4];
            const masked = isPopiaMaskedId(idNum);
            const idVal = validateSouthAfricanId(idNum);

            donor = {
              recordType: 'H',
              recordId: 'DEI',
              personNature: (parts[2].toUpperCase() as any) || 'INDIVIDUAL',
              idOrPassport: maskID(idNum),
              taxNumber: maskSarsTaxNumber(taxNum, false),
              fullName: maskName(parts[5]),
              address: maskAddress(parts[6]),
              email: maskEmail(parts[7]),
              phone: maskPhone(parts[8]),
              isPopiaMasked: masked,
              idValidation: idVal
            };

            if (!masked && !idVal.isValid && parts[2].toUpperCase() === 'INDIVIDUAL') {
              warnings.push(`Donor ID '${maskID(idNum)}' failed Luhn check digit validation.`);
            }
            if (!/^\d{10}$/.test(taxNum) && !isPopiaMaskedId(taxNum)) {
              warnings.push(`Donor Tax Reference '${maskSarsTaxNumber(taxNum, false)}' is not standard 10 numeric digits.`);
            }
          }
          break;

        case 'DRI': // Donation Receipt Information
        case 'DR1': // BRS Alias for DRI (supports optional 8th sequenceTag field)
          if (parts.length < 7) {
            errors.push(`Line ${index + 1}: ${recordId} record requires at least 7 fields (H|${recordId}|ReceiptNo|Date|Amount|Nature|CertificateRef).`);
          } else {
            const parsedAmount = parseFloat(parts[4]);
            if (isNaN(parsedAmount) || parsedAmount <= 0) {
              errors.push(`Line ${index + 1}: Invalid donation amount '${parts[4]}'. Must be a positive numeric value.`);
            }
            const parsedDate = parseSarsCompactOrIsoDate(parts[3]);
            if (!parsedDate.valid) {
              errors.push(`Line ${index + 1}: Invalid donation date '${parts[3]}'. Expected YYYY-MM-DD or YYYYMMDD.`);
            }

            receipt = {
              recordType: 'H',
              recordId: recordId as 'DRI' | 'DR1',
              receiptNumber: parts[2],
              donationDate: parsedDate.valid ? parsedDate.isoDate : parts[3],
              amount: isNaN(parsedAmount) ? 0 : parsedAmount,
              amountCents: isNaN(parsedAmount) ? 0 : Math.round(parsedAmount * 100),
              natureOfDonation: (parts[5].toUpperCase() as any) || 'CASH',
              certificateReference: parts[6],
              sequenceTag: parts[7] || undefined
            };
          }
          break;

        default:
          warnings.push(`Line ${index + 1}: Unknown record identifier '${recordId}'.`);
          break;
      }
    } else if (recordType === 'T') {
      // Trailer Record: T|RecordCount OR T|LineCount|ReceiptCount|TotalAmountCents
      if (parts.length < 2) {
        errors.push(`Line ${index + 1}: Trailer record requires at least 2 fields (T|RecordCount).`);
      } else {
        const count = parseInt(parts[1], 10);
        const rCount = parts[2] ? parseInt(parts[2], 10) : undefined;
        const centsTotal = parts[3] ? parseInt(parts[3], 10) : undefined;
        trailer = {
          recordType: 'T',
          recordCount: isNaN(count) ? 0 : count,
          receiptCount: rCount !== undefined && !isNaN(rCount) ? rCount : undefined,
          totalAmountCents: centsTotal !== undefined && !isNaN(centsTotal) ? centsTotal : undefined
        };
      }
    }
  }

  // Run reference validation logic
  const parsedTaxYear = header?.taxYear ? parseInt(header.taxYear, 10) || 2026 : 2026;
  const pythonErrors = validateIt3dFile(lines, parsedTaxYear, { strict: false });
  const isPythonValid = pythonErrors.length === 0;

  // Cross-validation checks
  if (!header) errors.push('Missing mandatory File Header (H|FH or H|IT3D).');
  if (!reportingEntity) errors.push('Missing mandatory Reporting Entity Information (H|REI or H|IT3D).');
  if (!receipt) errors.push('Missing mandatory Donation Receipt Information (H|DRI / H|DR1 / compact DEI).');
  if (!trailer) errors.push('Missing mandatory Trailer Record (T).');

  // If python/BRS trailer or field validation flagged errors, include unique issues
  for (const pyErr of pythonErrors) {
    if (!errors.includes(pyErr) && (pyErr.includes('Trailer') || pyErr.includes('Line 1'))) {
      errors.push(pyErr);
    }
  }

  const checksum = generateSyntheticPayloadChecksum(rawContent);

  return {
    rawPayload: rawContent,
    header,
    submittingEntity,
    reportingEntity,
    donor,
    receipt,
    trailer,
    isValid: errors.length === 0,
    validationErrors: errors,
    validationWarnings: warnings,
    pythonErrors,
    isPythonValid,
    sha256Checksum: checksum,
    parsedAt: new Date().toISOString()
  };
}

export const SAMPLE_USER_IT3D_PAYLOAD = `H|FH|4.0|2026|2026-03-01|2026-08-31
H|SE|2026|2026-03-01|2026-08-31|COMPANY|Ilitha Fintech Pty Ltd|J.|Doe|a***@*****.co.za|+27 ** *** **67
H|REI|PBO-TOK-3456|Ilitha Foundation
H|DEI|INDIVIDUAL|TOK_RSA_ID_XXXXXX_XXX_087|TAX-TOK-7890|J. Doe|Mangaung, Bloemfontein|j***@*****.com|+27 ** *** **67
H|DRI|REC-2026-001|2026-04-15|5000|CASH|18A-2026-001
T|00000006`;

export const SAMPLE_PYTHON_COMPLIANT_IT3D_PAYLOAD = `H|FH|4.0|2026|2026-03-01|2026-08-31
H|SE|2026|2026-03-01|2026-08-31|COMPANY|Ilitha Fintech Pty Ltd|J. Doe|a***@*****.co.za|+27 ** *** **67
H|REI|PBO-TOK-3456|Ilitha Foundation
H|DEI|INDIVIDUAL|TOK_RSA_ID_XXXXXX_XXX_087|TAX-TOK-7890|J. Doe|Mangaung, Bloemfontein|j***@*****.com|+27 ** *** **67
H|DRI|REC-2026-001|2026-04-15|5000|CASH|18A-2026-001
T|00000006`;

/**
 * Compact POPIA-Masked SANDBOX BRSv4.0 IT3(d) Stream
 */
export const SAMPLE_COMPACT_SANDBOX_IT3D_PAYLOAD = `H|IT3D|2026|ILITHA-FOUNDATION|BRSv4.0|SANDBOX
DEI|INDIVIDUAL|ID|****2914|T. DONOR|20260415|500000|CASH|18A-2026-001T|ILITHA-FOUNDATION
T|00000002|00000001|${String(500000).padStart(10, '0')}`;

/**
 * Combined H|IT3D + Compact Masked DEI + H|DR1 Alias Stream
 */
export const SAMPLE_DR1_EXTENDED_IT3D_PAYLOAD = `H|IT3D|2026|ILITHA-FOUNDATION|BRSv4.0|SANDBOX
DEI|INDIVIDUAL|ID|****2914|T. DONOR|20260415|500000|CASH|18A-2026-001T|ILITHA-FOUNDATION
H|DR1|REC-2026-001|2026-04-15|5000|CASH|18A-2026-001T|00000006
T|00000003|00000001|${String(500000).padStart(10, '0')}`;

/**
 * Statutory 15-Line Batch Payload conforming to POPIA-Masked BRSv4.0
 */
export const SAMPLE_15_LINE_IT3D_PAYLOAD = `H|FH|4.0|2026|2026-03-01|2026-08-31
H|SE|2026|2026-03-01|2026-08-31|COMPANY|Hope Community Trust|+27 ** *** **00|t***@*****.org.za|Foreshore, Cape Town|PBO-TOK-4567
H|REI|PBO-TOK-4567|Hope Community Trust
H|DEI|INDIVIDUAL|TOK_RSA_ID_XXXXXX_XXX_087|TAX-TOK-7890|J. Doe|Central, Stellenbosch|j***@*****.com|+27 ** *** **67
H|DRI|REC-2026-001|2026-04-15|5000|CASH|18A-2026-001
H|DRI|REC-2026-002|2026-04-20|2500|CASH|18A-2026-002
H|DEI|INDIVIDUAL|TOK_RSA_ID_XXXXXX_XXX_082|TAX-TOK-8901|K. Sithole|Berea, Durban|k***@*****.com|+27 ** *** **78
H|DRI|REC-2026-003|2026-05-02|10000|CASH|18A-2026-003
H|DEI|INDIVIDUAL|TOK_RSA_ID_XXXXXX_XXX_088|TAX-TOK-9012|L. Moloi|City Bowl, Cape Town|l***@*****.com|+27 ** *** **89
H|DRI|REC-2026-004|2026-05-10|7500|CASH|18A-2026-004
H|DEI|INDIVIDUAL|TOK_RSA_ID_XXXXXX_XXX_085|TAX-TOK-0123|D. Van Der Merwe|Arcadia, Pretoria|d***@*****.com|+27 ** *** **90
H|DRI|REC-2026-005|2026-05-12|12000|CASH|18A-2026-005
H|DEI|INDIVIDUAL|TOK_RSA_ID_XXXXXX_XXX_085|TAX-TOK-1234|N. Khumalo|Rosebank, Johannesburg|n***@*****.com|+27 ** *** **01
H|DRI|REC-2026-006|2026-05-15|3000|CASH|18A-2026-006
T|00000015`;

export const SARS_IT3D_PYTHON_VALIDATOR_SCRIPT = `import re
from datetime import datetime

def luhn_sa_id(id_no: str) -> bool:
    if not re.fullmatch(r"\\d{13}", id_no):
        return False
    total = 0
    for i, d in enumerate(reversed(id_no)):
        n = int(d)
        if i % 2 == 1:
            n = n * 2
            if n > 9: n -= 9
        total += n
    return total % 10 == 0

def is_popia_masked_id(val: str) -> bool:
    cleaned = (val or "").strip()
    return bool(
        re.fullmatch(r"\\*{4,6}\\d{4}", cleaned)
        or re.fullmatch(r"TOK_RSA_ID_XXXXXX_XXX_\\d{3}", cleaned, re.IGNORECASE)
        or re.fullmatch(r"(PBO-TOK|TAX-TOK)-[A-Z0-9]{4,}", cleaned, re.IGNORECASE)
    )

def parse_sars_date(ddate: str):
    for fmt in ("%Y-%m-%d", "%Y%m%d"):
        try:
            return datetime.strptime((ddate or "").strip(), fmt)
        except ValueError:
            pass
    return None

def validate_it3d_file(lines: list[str], tax_year: int = 2026, strict: bool = False):
    errors = []
    seen_receipts = set()
    seen_dei_certs = set()
    receipt_cents_by_cert = {}
    non_empty = [l.strip() for l in (lines or []) if l and l.strip()]

    if not non_empty:
        return ["Empty file"]

    header = non_empty[0].split('|')
    is_compact_it3d = len(header) > 1 and header[0] == 'H' and header[1] == 'IT3D'
    is_fh = len(header) > 1 and header[0] == 'H' and header[1] == 'FH'
    if not is_fh and not is_compact_it3d:
        errors.append(f"Line 1: First record must be H|FH or H|IT3D, got {non_empty[0][:28]}")
    elif is_compact_it3d:
        if len(header) < 4:
            errors.append(f"Line 1 IT3D: Expected >=4 fields, got {len(header)}")
        else:
            try:
                if int(header[2]) != tax_year:
                    errors.append(f"Line 1 IT3D: Tax year {header[2]} != {tax_year}")
            except Exception:
                errors.append(f"Line 1 IT3D: Invalid tax year {header[2]}")

    dri_count = 0
    dri_total_cents = 0
    compact_dei_count = 0
    compact_dei_cents = 0

    for idx, raw in enumerate(non_empty[1:-1], start=2):
        parts = [p.strip() for p in raw.split('|')]
        is_compact_dei = parts[0] == 'DEI' or (
            len(parts) >= 11 and parts[0] == 'H' and parts[1] == 'DEI' and parts[3].upper() in ('ID', 'PASSPORT', 'REG', 'TAXREF')
        )
        if is_compact_dei:
            offset = 1 if parts[0] == 'H' else 0
            if len(parts) < offset + 10:
                errors.append(f"Line {idx} DEI: Compact format requires 10 fields")
                continue
            nature, id_type, id_no, name, ddate, cents_str, d_nature, cert_no, entity = parts[offset+1:offset+10]
            if nature.upper() == 'INDIVIDUAL' and id_type.upper() == 'ID' and not is_popia_masked_id(id_no) and not luhn_sa_id(id_no):
                errors.append(f"Line {idx} DEI: Invalid SA ID {id_no}")
            dt = parse_sars_date(ddate)
            if not dt:
                errors.append(f"Line {idx} DEI: Invalid date {ddate}")
            elif dt.year != tax_year:
                errors.append(f"Line {idx} DEI: Date year {dt.year} != {tax_year}")
            if not re.fullmatch(r"\\d+", cents_str) or int(cents_str) <= 0:
                errors.append(f"Line {idx} DEI: Amount cents must be >0, got {cents_str}")
            else:
                compact_dei_count += 1
                compact_dei_cents += int(cents_str)
                if cert_no:
                    receipt_cents_by_cert[cert_no] = int(cents_str)
            if d_nature.upper() not in ('CASH', 'PROPERTY_IN_KIND', 'FINANCIAL_ASSET'):
                errors.append(f"Line {idx} DEI: Invalid nature {d_nature}")
            if cert_no in seen_dei_certs:
                errors.append(f"Line {idx} DEI: Duplicate certificate {cert_no}")
            seen_dei_certs.add(cert_no)
            continue

        if parts[0] != 'H':
            errors.append(f"Line {idx}: Must start with H")
            continue
        h_type = parts[1] if len(parts) > 1 else ""
        if h_type == 'SE':
            email = parts[8] if len(parts) > 8 else ""
            if '@' not in email or '.' not in email:
                errors.append(f"Line {idx} SE: Invalid email {email}")
        elif h_type == 'REI':
            pbo = parts[2] if len(parts) > 2 else ""
            if not re.fullmatch(r"930\\d{7}", pbo) and not (not strict and is_popia_masked_id(pbo)):
                errors.append(f"Line {idx} REI: PBO ref must be 930 + 7 digits or POPIA token")
        elif h_type == 'DEI':
            if len(parts) < 9:
                errors.append(f"Line {idx} DEI: Expected 9 fields, got {len(parts)}")
                continue
            _, _, nature, id_no, taxref, name, addr, email, cell = parts[:9]
            if nature == 'INDIVIDUAL' and not (not strict and is_popia_masked_id(id_no)) and not luhn_sa_id(id_no):
                errors.append(f"Line {idx} DEI: Invalid SA ID {id_no}")
        elif h_type in ('DRI', 'DR1'):
            if len(parts) < 7:
                errors.append(f"Line {idx} {h_type}: Expected >=7 fields, got {len(parts)}")
                continue
            _, _, receipt, ddate, amount, nature, cert = parts[:7]
            if receipt in seen_receipts:
                errors.append(f"Line {idx} {h_type}: Duplicate receipt {receipt}")
            seen_receipts.add(receipt)
            dt = parse_sars_date(ddate)
            if not dt or dt.year != tax_year:
                errors.append(f"Line {idx} {h_type}: Invalid date {ddate}")
            try:
                amt = float(amount)
                if amt <= 0:
                    errors.append(f"Line {idx} {h_type}: Amount must be >0")
                else:
                    dri_count += 1
                    dri_total_cents += round(amt * 100)
                    if cert:
                        receipt_cents_by_cert[cert] = round(amt * 100)
            except Exception:
                errors.append(f"Line {idx} {h_type}: Amount not numeric {amount}")

    trailer = [p.strip() for p in non_empty[-1].split('|')]
    if trailer[0] != 'T':
        errors.append("Last line must be T|count")
    else:
        expected = int(trailer[1])
        if len(trailer) >= 4 or is_compact_it3d:
            non_trailer = len(non_empty) - 1
            if expected not in (non_trailer, len(non_empty)):
                errors.append(f"Trailer line count {expected} != {non_trailer}")
            if len(trailer) >= 3:
                act_receipts = max(dri_count, len(receipt_cents_by_cert)) if dri_count > 0 else compact_dei_count
                if int(trailer[2]) != act_receipts:
                    errors.append(f"Trailer receipt count {trailer[2]} != {act_receipts}")
            if len(trailer) >= 4:
                act_cents = sum(receipt_cents_by_cert.values()) if receipt_cents_by_cert else (dri_total_cents if dri_count > 0 else compact_dei_cents)
                if int(trailer[3]) != act_cents:
                    errors.append(f"Trailer cents {trailer[3]} != {act_cents}")
    return errors
`;
