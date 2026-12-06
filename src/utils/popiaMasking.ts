// POPIA Section 19 Statutory Data Minimization & Masking Utilities
// Delegates strictly to the single canonical helper in lib/poipaMask.ts

import {
  maskID,
  maskPersal,
  maskEmployeeOrSupplierCode,
  maskPhone as canonicalMaskPhone,
  maskEmail as canonicalMaskEmail,
  maskAddress as canonicalMaskAddress,
  maskBank,
  maskBranchCode,
  maskName as canonicalMaskName,
  maskSarsTaxNumber as canonicalMaskSarsTaxNumber,
  maskVatNumber as canonicalMaskVatNumber,
  maskPayeNumber as canonicalMaskPayeNumber,
  maskCipcNumber as canonicalMaskCipcNumber,
  maskSdlNumber as canonicalMaskSdlNumber,
  maskUifNumber as canonicalMaskUifNumber,
  verifyUnmaskedAccess,
  verifyAdminUnmaskedExport,
  sanitizeForStorage,
  redactPiiInText,
  formatSafeLog,
  MaskNameOptions,
} from '../../lib/poipaMask';

export {
  maskID,
  maskPersal,
  maskEmployeeOrSupplierCode,
  maskBank,
  maskBranchCode,
  verifyUnmaskedAccess,
  verifyAdminUnmaskedExport,
  redactPiiInText,
  formatSafeLog,
};

export function maskEmail(emailOrEncrypted?: string): string {
  return canonicalMaskEmail(emailOrEncrypted);
}

export function maskName(fullName?: string, options?: MaskNameOptions): string {
  return canonicalMaskName(fullName, options);
}

export function maskSAId(idNumber?: string): string {
  return maskID(idNumber);
}

export function maskSarsTaxNumber(taxNumber?: string, allowLast4ForAudit = false): string {
  return canonicalMaskSarsTaxNumber(taxNumber, allowLast4ForAudit);
}

export function maskBankAccount(accountNumber?: string, allowLast4ForAudit = false): string {
  return maskBank(accountNumber, allowLast4ForAudit);
}

export function maskPhone(phone?: string): string {
  return canonicalMaskPhone(phone);
}

export function maskAddress(address?: string): string {
  return canonicalMaskAddress(address);
}

export function sanitizeObjectForLogging<T = any>(data: T): T {
  return sanitizeForStorage(data);
}

export function scrubClientStorage(): { scrubbedCount: number; timestamp: string } {
  let scrubbedCount = 0;
  if (typeof window === 'undefined') {
    return { scrubbedCount: 0, timestamp: new Date().toISOString() };
  }

  try {
    if (window.sessionStorage) {
      const keysToScrub: string[] = [];
      for (let i = 0; i < window.sessionStorage.length; i++) {
        const k = window.sessionStorage.key(i);
        if (k && (k.includes('raw_') || k.includes('temp_pii') || k.includes('user_credentials'))) {
          keysToScrub.push(k);
        }
      }
      keysToScrub.forEach((k) => {
        window.sessionStorage.removeItem(k);
        scrubbedCount++;
      });
    }

    if (window.localStorage) {
      const keysToScrub: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && (k.includes('raw_') || k.includes('temp_pii') || k.includes('user_credentials'))) {
          keysToScrub.push(k);
        }
      }
      keysToScrub.forEach((k) => {
        window.localStorage.removeItem(k);
        scrubbedCount++;
      });
    }
  } catch (err) {
    const safe = formatSafeLog('POPIA_SCRUBBER_ERR', err instanceof Error ? err.message : 'storage scrub warning');
    console.warn(safe.formatted);
  }

  return { scrubbedCount, timestamp: new Date().toISOString() };
}

export function maskCipcNumber(cipc?: string, _isSandbox = true, allowLast4ForAudit = false): string {
  if (!cipc || !cipc.trim()) return 'Pending';
  return canonicalMaskCipcNumber(cipc, allowLast4ForAudit);
}

export function maskVatNumber(vat?: string, _isSandbox = true, allowLast4ForAudit = false): string {
  if (!vat || !vat.trim()) return 'Pending';
  return canonicalMaskVatNumber(vat, allowLast4ForAudit);
}

export function maskCompanyTaxRef(taxRef?: string, _isSandbox = true, allowLast4ForAudit = false): string {
  if (!taxRef || !taxRef.trim()) return 'Pending';
  return canonicalMaskSarsTaxNumber(taxRef, allowLast4ForAudit);
}

export function maskPayeNumber(paye?: string, _isSandbox = true, allowLast4ForAudit = false): string {
  if (!paye || !paye.trim()) return 'Pending';
  return canonicalMaskPayeNumber(paye, allowLast4ForAudit);
}

export function sanitizeSandboxEmail(email?: string): string {
  return canonicalMaskEmail(email || 's***@*****.co.za');
}

export function maskCompanyAddress(address?: string, _isSandbox?: boolean): string {
  return canonicalMaskAddress(address);
}

export function maskSdlNumber(sdl?: string, _isSandbox = true, allowLast4ForAudit = false): string {
  if (!sdl || !sdl.trim()) return 'Pending';
  return canonicalMaskSdlNumber(sdl, allowLast4ForAudit);
}

export function maskUifNumber(uif?: string, _isSandbox = true, allowLast4ForAudit = false): string {
  if (!uif || !uif.trim()) return 'Pending';
  return canonicalMaskUifNumber(uif, allowLast4ForAudit);
}

export function maskSandboxBankAccount(accountNumber?: string, _isSandbox = true, allowLast4ForAudit = false): string {
  if (!accountNumber || !accountNumber.trim()) return 'Pending';
  return maskBank(accountNumber, allowLast4ForAudit);
}

export function maskEmployeeIdNumber(idNumber?: string, _isSandbox?: boolean): string {
  return maskID(idNumber);
}

export function maskEmployeeExportName(fullName?: string, _isSandbox?: boolean): string {
  return canonicalMaskName(fullName);
}

export function redactSandboxTextIdentifiers(text: string, _isSandbox?: boolean): string {
  return redactPiiInText(text);
}
