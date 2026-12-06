import crypto from 'crypto';
import {
  maskEmail as canonicalMaskEmail,
  maskName as canonicalMaskName,
  maskID as canonicalMaskID,
} from '../../lib/poipaMask';

// MUST be set in AI Studio > Secrets as AES_KEY (base64 32 bytes)
const ALGO = 'aes-256-gcm';

let _fallbackClientKey: Buffer | null = null;
function getKey(): Buffer {
  const AES_KEY_B64 = (typeof process !== 'undefined' && process.env?.AES_KEY) || '';
  if (AES_KEY_B64) {
    try {
      const buf = Buffer.from(AES_KEY_B64, 'base64');
      if (buf.length === 32) return buf;
    } catch {}
  }
  if (!_fallbackClientKey) {
    _fallbackClientKey = crypto.createHash('sha256').update('zatax-popia-client-salt-2026').digest();
  }
  return _fallbackClientKey;
}

export function encryptPII(plain: string): string {
  const KEY = getKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, KEY, iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}:${tag.toString('base64')}:${enc.toString('base64')}`;
}

export function decryptPII(payload: string): string {
  const KEY = getKey();
  const [ivB64, tagB64, dataB64] = payload.split(':');
  if (!ivB64 || !tagB64 || !dataB64) {
    throw new Error('Invalid encrypted payload format (expected iv:tag:ciphertext)');
  }
  const iv = Buffer.from(ivB64, 'base64');
  const tag = Buffer.from(tagB64, 'base64');
  const data = Buffer.from(dataB64, 'base64');
  const decipher = crypto.createDecipheriv(ALGO, KEY, iv);
  decipher.setAuthTag(tag);
  const dec = Buffer.concat([decipher.update(data), decipher.final()]);
  return dec.toString('utf8');
}

export function maskEmail(emailOrEncrypted: string): string {
  try {
    if (emailOrEncrypted && emailOrEncrypted.includes(':')) {
      const plain = decryptPII(emailOrEncrypted);
      return canonicalMaskEmail(plain);
    }
  } catch {}
  return canonicalMaskEmail(emailOrEncrypted);
}

export function maskName(fullName: string): string {
  return canonicalMaskName(fullName);
}

export function maskSAId(idNumber: string): string {
  return canonicalMaskID(idNumber);
}
