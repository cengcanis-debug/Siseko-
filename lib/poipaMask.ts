// ============================================================================
// CANONICAL POPIA MASKING HELPER (Whole-System Enforcement)
// Covers ALL individuals (public officials, directors, municipal staff,
// tender contacts, employees, students, private persons) AND all test/sandbox data.
// Zero raw personal identifiers may bypass this module.
// ============================================================================

export interface LockedDetailAuthContext {
  isAuthenticated: boolean;
  legalPaywallAccepted: boolean;
  reason: string;
  actorId?: string;
  actorRole?: string;
}

export interface MaskNameOptions {
  lockedDetailAuthorized?: boolean;
  authContext?: LockedDetailAuthContext;
}

export interface SafeLogRecord {
  event: string;
  digest: string;
  masked: string;
  timestamp: string;
  formatted: string;
}

const DISALLOWED_DEMOGRAPHIC_KEYS = new Set([
  'dateofbirth',
  'dob',
  'birthdate',
  'date_of_birth',
  'birth_date',
  'gender',
  'sex',
  'race',
  'ethnicity',
  'ethnicgroup',
  'ethnic_group',
  'health',
  'healthstatus',
  'health_status',
  'medicalcondition',
  'medical_condition',
  'biometric',
  'biometrics',
  'biometricdata',
  'biometric_data',
  'criminal',
  'criminalrecord',
  'criminal_record',
  'criminalhistory',
  'criminal_history',
]);

// ============================================================================
// Pure-TypeScript FIPS 180-4 SHA-256 (Browser + Node + Worker safe)
// ============================================================================

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(value: number, shift: number): number {
  return (value >>> shift) | (value << (32 - shift));
}

export function sha256DigestSync(input: string): string {
  const utf8 = unescape(encodeURIComponent(String(input ?? '')));
  const bytes = new Uint8Array(utf8.length);
  for (let i = 0; i < utf8.length; i++) {
    bytes[i] = utf8.charCodeAt(i);
  }

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, highBits, false);
  view.setUint32(paddedLen - 4, lowBits, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('');
}

// ============================================================================
// RULE 2 MASKING FUNCTIONS (Single Authoritative Implementation)
// ============================================================================

/**
 * SA ID number: TOK_RSA_ID_XXXXXX_XXX_081 format, NEVER full 13 digits or DOB/gender.
 */
export function maskID(idNumber?: string | null): string {
  if (!idNumber || !String(idNumber).trim()) {
    return 'TOK_RSA_ID_XXXXXX_XXX_000';
  }
  const raw = String(idNumber).trim();
  const existingToken = raw.match(/^TOK_RSA_ID_XXXXXX_XXX_(\d{3})$/i);
  if (existingToken) {
    return `TOK_RSA_ID_XXXXXX_XXX_${existingToken[1]}`;
  }
  const digits = raw.replace(/\D/g, '');
  if (!digits) {
    return 'TOK_RSA_ID_XXXXXX_XXX_000';
  }
  const suffix = digits.slice(-3).padStart(3, '0');
  return `TOK_RSA_ID_XXXXXX_XXX_${suffix}`;
}

/**
 * Persal number: TOK_PERSAL_XXXX_104 format, NEVER P + 7 digits.
 */
export function maskPersal(persalNumber?: string | null): string {
  if (!persalNumber || !String(persalNumber).trim()) {
    return 'TOK_PERSAL_XXXX_000';
  }
  const raw = String(persalNumber).trim();
  const existingToken = raw.match(/^TOK_PERSAL_XXXX_(\d{3})$/i);
  if (existingToken) {
    return `TOK_PERSAL_XXXX_${existingToken[1]}`;
  }
  const digits = raw.replace(/\D/g, '');
  if (!digits) {
    return 'TOK_PERSAL_XXXX_000';
  }
  const suffix = digits.slice(-3).padStart(3, '0');
  return `TOK_PERSAL_XXXX_${suffix}`;
}

/**
 * Employee / payroll / CSD / MAAA / supplier numbers:
 * First 2 + last 2 chars only, rest * (e.g., MA*******01).
 */
export function maskEmployeeOrSupplierCode(code?: string | null): string {
  if (!code || !String(code).trim()) return '****';
  const clean = String(code).trim().replace(/\s+/g, '');
  if (clean.length <= 4) {
    return '*'.repeat(Math.max(4, clean.length));
  }
  return `${clean.slice(0, 2)}${'*'.repeat(clean.length - 4)}${clean.slice(-2)}`;
}

export const maskEmployeeCode = maskEmployeeOrSupplierCode;
export const maskPayrollNumber = maskEmployeeOrSupplierCode;
export const maskCsdNumber = maskEmployeeOrSupplierCode;
export const maskSupplierNumber = maskEmployeeOrSupplierCode;

/**
 * Cell / telephone: +27 ** *** **89 format, NEVER full number.
 */
export function maskPhone(phone?: string | null): string {
  if (!phone || !String(phone).trim()) {
    return '+27 ** *** **00';
  }
  const raw = String(phone).trim();
  if (/^\+27 \*\* \*\*\* \*\*\d{2}$/.test(raw)) {
    return raw;
  }
  const digits = raw.replace(/\D/g, '');
  if (!digits) {
    return '+27 ** *** **00';
  }
  const last2 = digits.slice(-2).padStart(2, '0');
  return `+27 ** *** **${last2}`;
}

/**
 * Email: n***@*****.co.za format, NEVER full email.
 */
export function maskEmail(email?: string | null): string {
  if (!email || !String(email).trim()) {
    return 'n***@*****.co.za';
  }
  const raw = String(email).trim().toLowerCase();
  const maskedMatch = raw.match(/^([a-z0-9])\*\*\*@\*{5}\.([a-z]{2,}(?:\.[a-z]{2,})?)$/);
  if (maskedMatch) {
    return `${maskedMatch[1]}***@*****.${maskedMatch[2]}`;
  }
  const atIndex = raw.indexOf('@');
  if (atIndex === -1) {
    const first = raw.replace(/[^a-z0-9]/g, '').charAt(0) || 'n';
    return `${first}***@*****.co.za`;
  }
  const local = raw.slice(0, atIndex).replace(/[^a-z0-9]/g, '');
  const domain = raw.slice(atIndex + 1).trim();
  const firstChar = local.charAt(0) || 'n';

  let tld = 'co.za';
  if (domain.endsWith('.gov.za')) tld = 'gov.za';
  else if (domain.endsWith('.org.za')) tld = 'org.za';
  else if (domain.endsWith('.ac.za')) tld = 'ac.za';
  else if (domain.endsWith('.co.za')) tld = 'co.za';
  else if (domain.includes('.')) {
    const parts = domain.split('.').filter(Boolean);
    if (parts.length >= 2) {
      tld = parts[parts.length - 1];
    }
  }
  return `${firstChar}***@*****.${tld}`;
}

/**
 * Physical / postal address: Suburb + Town ONLY.
 * No street number, house number, PO Box, or postal code.
 */
export function maskAddress(address?: string | null): string {
  if (!address || !String(address).trim()) {
    return 'Sandton, Johannesburg';
  }
  const raw = String(address).trim();
  const parts = raw
    .split(',')
    .map((p) =>
      p
        .replace(/\bP\.?\s*O\.?\s*Box\s*\d+\b/gi, '')
        .replace(/\bPrivate\s+Bag\s+[A-Z]?\d+\b/gi, '')
        .replace(/\b\d{4}\b/g, '')
        .trim()
    )
    .filter(Boolean)
    .filter((segment) => {
      if (/^\d+/.test(segment)) return false;
      if (/\b(street|st|rd|road|drive|dr|way|ave|avenue|crescent|cres|lane|ln|close|homes|boulevard|blvd)\b/i.test(segment)) {
        return false;
      }
      return true;
    });

  if (parts.length >= 2) {
    return `${parts[parts.length - 2]}, ${parts[parts.length - 1]}`;
  }
  if (parts.length === 1) {
    const single = parts[0];
    if (/^sandton$/i.test(single)) return 'Sandton, Johannesburg';
    if (/^stellenbosch$/i.test(single)) return 'Central, Stellenbosch';
    if (/^bloemfontein$/i.test(single)) return 'Mangaung, Bloemfontein';
    if (/^pretoria$/i.test(single)) return 'Nieuw Muckleneuk, Pretoria';
    if (/^johannesburg$/i.test(single)) return 'Sandton, Johannesburg';
    if (/^cape\s+town$/i.test(single)) return 'Foreshore, Cape Town';
    return single;
  }
  return 'Sandton, Johannesburg';
}

/**
 * Bank account, card, passport, driver's licence, branch code, SARS tax / VAT / PAYE / CIPC numbers:
 * FULLY masked by default ('••••••••••••').
 * Bank last-4 uses '•••• 1234' ONLY when allowLast4ForAudit=true.
 * Statutory tax numbers use 'TAX-TOK-****1234' (or VAT/PAYE/SDL/UIF-TOK-****1234) ONLY when allowLast4ForAudit=true (authorized detail view + audit log).
 */
export function maskBank(value?: string | null, allowLast4ForAudit = false): string {
  if (!value || !String(value).trim()) {
    return '••••••••••••';
  }
  const raw = String(value).trim();
  if (/^•+$/.test(raw) || raw === '[BANK ACCOUNT MASKED]') {
    return '••••••••••••';
  }
  const clean = raw.replace(/[^A-Za-z0-9]/g, '');
  if (!allowLast4ForAudit || clean.length < 4) {
    return '••••••••••••';
  }
  const digits = raw.replace(/\D/g, '');
  const tail = digits.length >= 4 ? digits.slice(-4) : clean.slice(-4);
  return `•••• ${tail}`;
}

export function maskBranchCode(value?: string | null, allowLast4ForAudit = false): string {
  if (!value || !String(value).trim() || !allowLast4ForAudit) {
    return '••••••';
  }
  return '••••••';
}

export function maskCard(value?: string | null, allowLast4ForAudit = false): string {
  return maskBank(value, allowLast4ForAudit);
}

export function maskPassport(value?: string | null, allowLast4ForAudit = false): string {
  return maskBank(value, allowLast4ForAudit);
}

export function maskDriversLicence(value?: string | null, allowLast4ForAudit = false): string {
  return maskBank(value, allowLast4ForAudit);
}

function maskTaxTokenIdentifier(
  prefix: 'TAX' | 'VAT' | 'PAYE' | 'SDL' | 'UIF',
  value?: string | null,
  allowLast4ForAudit = false
): string {
  if (!value || !String(value).trim()) {
    return '••••••••••••';
  }
  const raw = String(value).trim();
  if (/^•+$/.test(raw) || raw === '[BANK ACCOUNT MASKED]') {
    return '••••••••••••';
  }
  if (!allowLast4ForAudit) {
    return '••••••••••••';
  }
  const tokenMatch = raw.match(/^(?:TAX|VAT|PAYE|SDL|UIF)-TOK-(?:\*{4})?([A-Za-z0-9]{4})$/i);
  if (tokenMatch) {
    return `${prefix}-TOK-****${tokenMatch[1]}`;
  }
  const digits = raw.replace(/\D/g, '');
  if (digits.length >= 4) {
    return `${prefix}-TOK-****${digits.slice(-4)}`;
  }
  const clean = raw.replace(/[^A-Za-z0-9]/g, '');
  if (clean.length < 4) {
    return '••••••••••••';
  }
  return `${prefix}-TOK-****${clean.slice(-4)}`;
}

export function maskSarsTaxNumber(value?: string | null, allowLast4ForAudit = false): string {
  return maskTaxTokenIdentifier('TAX', value, allowLast4ForAudit);
}

export function maskVatNumber(value?: string | null, allowLast4ForAudit = false): string {
  return maskTaxTokenIdentifier('VAT', value, allowLast4ForAudit);
}

export function maskPayeNumber(value?: string | null, allowLast4ForAudit = false): string {
  return maskTaxTokenIdentifier('PAYE', value, allowLast4ForAudit);
}

export function maskSdlNumber(value?: string | null, allowLast4ForAudit = false): string {
  return maskTaxTokenIdentifier('SDL', value, allowLast4ForAudit);
}

export function maskUifNumber(value?: string | null, allowLast4ForAudit = false): string {
  return maskTaxTokenIdentifier('UIF', value, allowLast4ForAudit);
}

export function maskCipcNumber(value?: string | null, allowLast4ForAudit = false): string {
  if (!value || !String(value).trim()) return '••••/••••••/••';
  const raw = String(value).trim();
  if (!allowLast4ForAudit) return '••••/••••••/••';
  const parts = raw.split('/');
  if (parts.length >= 2) {
    return `••••/••••••/${parts[parts.length - 1].slice(-2)}`;
  }
  const clean = raw.replace(/[^A-Za-z0-9]/g, '');
  return clean.length >= 4 ? `••••••••${clean.slice(-4)}` : '••••/••••••/••';
}

/**
 * Checks authorization for locked detail views or unmasked exports:
 * Requires authenticated user + LegalPaywall accepted + explicit non-empty audit reason.
 */
export function verifyUnmaskedAccess(ctx?: LockedDetailAuthContext): {
  authorized: boolean;
  error?: string;
} {
  if (!ctx || !ctx.isAuthenticated) {
    return { authorized: false, error: 'Authentication required before unlocking personal details.' };
  }
  if (!ctx.legalPaywallAccepted) {
    return { authorized: false, error: 'LegalPaywall confirmation required under POPIA Section 19.' };
  }
  if (!ctx.reason || ctx.reason.trim().length < 8) {
    return { authorized: false, error: 'Statutory audit reason (min 8 chars) is mandatory.' };
  }
  return { authorized: true };
}

/**
 * Strict export gate for ZAtax unmasked exports:
 * Blocked unless actorRole is explicitly 'Department Admin' or 'SARS Admin' + LegalPaywall + reason + audit log.
 */
export function verifyAdminUnmaskedExport(ctx?: LockedDetailAuthContext): {
  authorized: boolean;
  error?: string;
} {
  const baseCheck = verifyUnmaskedAccess(ctx);
  if (!baseCheck.authorized) return baseCheck;
  const role = String(ctx?.actorRole || '').trim();
  if (role !== 'Department Admin' && role !== 'SARS Admin') {
    return {
      authorized: false,
      error: `Unmasked ZAtax export BLOCKED: requires Department Admin or SARS Admin privilege (active role: ${role || 'None'}).`,
    };
  }
  return { authorized: true };
}

/**
 * Names: show initial + surname ONLY in all lists, tables, cards, exports, logs (e.g. N. Khumalo).
 * Full name ONLY allowed on a locked detail view after auth + LegalPaywall + audit log + reason.
 */
export function maskName(fullName?: string | null, options?: MaskNameOptions): string {
  if (!fullName || !String(fullName).trim()) {
    return 'N. [MASKED]';
  }
  const raw = String(fullName).trim();

  if (options?.lockedDetailAuthorized && verifyUnmaskedAccess(options.authContext).authorized) {
    return raw;
  }

  // Strip parenthetical annotations such as "(Youth Qualifying)" or "(Test)"
  const cleaned = raw.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
  // Strip common honorifics
  const noTitle = cleaned.replace(/^(Dr|Mr|Mrs|Ms|Prof|Adv|Cllr|Rev)\.?\s+/i, '').trim();

  // Already formatted as "N. Khumalo"
  if (/^[A-Z]\.\s+[A-Za-z'-]+(?:\s+[A-Za-z'-]+)*$/.test(noTitle)) {
    return noTitle;
  }
  // Legacy "N Khumalo" -> "N. Khumalo"
  const initialSpaceMatch = noTitle.match(/^([A-Z])\s+([A-Za-z'-]+)$/);
  if (initialSpaceMatch) {
    return `${initialSpaceMatch[1]}. ${initialSpaceMatch[2]}`;
  }

  const parts = noTitle.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'N. [MASKED]';
  if (parts.length === 1) {
    return `${parts[0].charAt(0).toUpperCase()}. [MASKED]`;
  }
  const initial = parts[0].charAt(0).toUpperCase();
  const surname = parts[parts.length - 1];
  return `${initial}. ${surname}`;
}

// ============================================================================
// RULE 2 & RULE 5 HELPERS: Demographics Stripping, Logging, Redaction, Storage
// ============================================================================

export function isDisallowedDemographicKey(key: string): boolean {
  return DISALLOWED_DEMOGRAPHIC_KEYS.has(key.toLowerCase().replace(/[\s-]/g, ''));
}

export function stripDemographicFields<T>(input: T): T {
  if (!input || typeof input !== 'object') return input;
  if (Array.isArray(input)) {
    return input.map((item) => stripDemographicFields(item)) as unknown as T;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (isDisallowedDemographicKey(k)) {
      continue;
    }
    out[k] = typeof v === 'object' && v !== null ? stripDemographicFields(v) : v;
  }
  return out as T;
}

export function formatSafeLog(event: string, rawIdentifier: string, maskedValue?: string): SafeLogRecord {
  const safeMasked = maskedValue || redactPiiInText(String(rawIdentifier ?? ''));
  const digest = `sha256:${sha256DigestSync(String(rawIdentifier ?? safeMasked)).slice(0, 16)}`;
  const timestamp = new Date().toISOString();
  return {
    event,
    digest,
    masked: safeMasked,
    timestamp,
    formatted: `[${event}] ${digest} | ${safeMasked} | ${timestamp}`,
  };
}

/**
 * Redacts raw PII patterns in free-form strings (logs, errors, AI output, CSVs, text exports).
 */
export function redactPiiInText(text?: string | null): string {
  if (!text) return '';
  let result = String(text);

  // 1. Persal P\d{7} -> TOK_PERSAL_XXXX_XXX
  result = result.replace(/\bP(\d{7})\b/g, (m) => maskPersal(m));

  // 2. 13-digit SA ID -> TOK_RSA_ID_XXXXXX_XXX_XXX
  result = result.replace(/\b\d{13}\b/g, (m) => maskID(m));

  // 3. MAAA / supplier codes -> MA*******01
  result = result.replace(/\bMAAA[A-Z0-9]{4,}\b/g, (m) => maskCsdNumber(m));

  // 4. Phones (+27... or local 06/07/08/01/02/0800 numbers)
  result = result.replace(/\+27[\s-]?\d[\d\s-]{7,12}\d/g, (m) => maskPhone(m));
  result = result.replace(/\b0(?:800|[1-8]\d)[\s-]?\d{2,4}[\s-]?\d{4}\b/g, (m) => maskPhone(m));

  // 5. Unmasked emails -> x***@*****.tld (skip already masked x***@*****.tld)
  result = result.replace(
    /\b([A-Za-z0-9._%+-]+)@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/g,
    (m) => maskEmail(m)
  );

  // 6. CIPC YYYY/NNNNNN/NN -> ••••/••••••/••
  result = result.replace(/\b\d{4}\/\d{6}\/\d{2}\b/g, () => maskCipcNumber(''));

  // 7. Standalone 10-to-16 digit bank/tax/VAT/PAYE numbers (skip timestamps > 12 digits if needed, already caught 13-digit IDs above)
  result = result.replace(/\b\d{10,16}\b/g, () => maskBank('', false));

  return result;
}

/**
 * Recursively sanitizes objects for UI state, localStorage, sessionStorage, API responses, and logs.
 */
export function sanitizeForStorage<T>(data: T): T {
  if (data === null || data === undefined) return data;
  if (typeof data === 'string') {
    return redactPiiInText(data) as unknown as T;
  }
  if (typeof data !== 'object') return data;
  if (Array.isArray(data)) {
    return data.map((item) => sanitizeForStorage(item)) as unknown as T;
  }

  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    if (isDisallowedDemographicKey(key)) {
      continue;
    }
    const lower = key.toLowerCase();
    if (typeof value === 'string') {
      if (/(idnumber|id_number|said|nationalid)/i.test(lower)) {
        sanitized[key] = maskID(value);
      } else if (/persal/i.test(lower)) {
        sanitized[key] = maskPersal(value);
      } else if (/(email)/i.test(lower)) {
        sanitized[key] = maskEmail(value);
      } else if (/(phone|cell|mobile|telephone|tel)/i.test(lower)) {
        sanitized[key] = maskPhone(value);
      } else if (/(address|street)/i.test(lower)) {
        sanitized[key] = maskAddress(value);
      } else if (/(bank|accountnumber|branchcode|branch_code|sortcode|card|passport|licence|license)/i.test(lower)) {
        sanitized[key] = /branchcode|branch_code|sortcode/i.test(lower) ? maskBranchCode(value, false) : maskBank(value, false);
      } else if (/(taxref|taxnumber|vatnumber|vatreg|paye|sdl|uif)/i.test(lower)) {
        sanitized[key] = maskSarsTaxNumber(value, false);
      } else if (/cipc/i.test(lower)) {
        sanitized[key] = maskCipcNumber(value, false);
      } else if (/(csd|maaa|suppliercode|employeenumber|employeeno)/i.test(lower)) {
        sanitized[key] = maskEmployeeOrSupplierCode(value);
      } else if (/(fullname|directorname|donorname|contactperson|ownername|employeename|practitionername|username|accountholder)/i.test(lower)) {
        sanitized[key] = maskName(value);
      } else {
        sanitized[key] = redactPiiInText(value);
      }
    } else if (typeof value === 'object' && value !== null) {
      sanitized[key] = sanitizeForStorage(value);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized as T;
}
