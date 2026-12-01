import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(crypto.scrypt);

const SCRYPT_PREFIX = 'scrypt';
const SALT_BYTES = 16;
const KEY_LENGTH = 64;
const TOTP_CIPHER_VERSION = 'v1';
const AES_IV_BYTES = 12;
const AES_TAG_BYTES = 16;

/**
 * Hashes a secret (password, security answer, or recovery code) using scrypt with a unique random salt.
 */
export async function hashSecret(plain: string): Promise<string> {
  const salt = crypto.randomBytes(SALT_BYTES);
  const derived = (await scryptAsync(plain, salt, KEY_LENGTH)) as Buffer;
  return `${SCRYPT_PREFIX}$${salt.toString('hex')}$${derived.toString('hex')}`;
}

/**
 * Verifies a plaintext secret against a stored scrypt hash in constant time.
 */
export async function verifySecret(plain: string, stored: string): Promise<boolean> {
  try {
    const parts = stored.split('$');
    if (parts.length !== 3 || parts[0] !== SCRYPT_PREFIX) {
      return false;
    }

    const salt = Buffer.from(parts[1], 'hex');
    const expected = Buffer.from(parts[2], 'hex');
    if (salt.length !== SALT_BYTES || expected.length !== KEY_LENGTH) {
      return false;
    }

    const derived = (await scryptAsync(plain, salt, KEY_LENGTH)) as Buffer;
    if (derived.length !== expected.length) {
      return false;
    }

    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

/**
 * Constant-time string comparison for fixed secrets and tokens.
 */
export function timingSafeEqualText(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Normalizes a security question answer before hashing or verifying.
 */
export function normalizeSecurityAnswer(answer: string): string {
  return answer.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Normalizes a one-time recovery code before hashing or verifying.
 */
export function normalizeRecoveryCode(code: string): string {
  return code.trim().toUpperCase();
}

/**
 * Generates `count` unique one-time recovery codes along with their scrypt hashes.
 */
export async function generateRecoveryCodes(
  count = 8,
): Promise<{ plainCodes: string[]; hashes: string[] }> {
  if (!Number.isInteger(count) || count < 1 || count > 32) {
    throw new Error('Recovery code count must be an integer between 1 and 32');
  }

  const plainSet = new Set<string>();
  while (plainSet.size < count) {
    const raw = crypto.randomBytes(6).toString('hex').toUpperCase();
    const formatted = `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
    plainSet.add(formatted);
  }

  const plainCodes = Array.from(plainSet);
  const hashes = await Promise.all(
    plainCodes.map((code) => hashSecret(normalizeRecoveryCode(code))),
  );

  return { plainCodes, hashes };
}

function deriveAes256Key(key: string): Buffer {
  if (!key || key.length < 16) {
    throw new Error('Encryption key must be at least 16 characters');
  }
  return crypto.createHash('sha256').update(key, 'utf8').digest();
}

/**
 * Encrypts a TOTP secret using AES-256-GCM with a random 12-byte IV.
 */
export function encryptTotpSecret(secret: string, key: string): string {
  const aesKey = deriveAes256Key(key);
  const iv = crypto.randomBytes(AES_IV_BYTES);
  const cipher = crypto.createCipheriv('aes-256-gcm', aesKey, iv);
  const encrypted = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${TOTP_CIPHER_VERSION}:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Decrypts a TOTP secret encrypted with `encryptTotpSecret`.
 */
export function decryptTotpSecret(payload: string, key: string): string {
  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== TOTP_CIPHER_VERSION) {
    throw new Error('Invalid encrypted TOTP secret payload');
  }

  const aesKey = deriveAes256Key(key);
  const iv = Buffer.from(parts[1], 'hex');
  const authTag = Buffer.from(parts[2], 'hex');
  const ciphertext = Buffer.from(parts[3], 'hex');

  if (iv.length !== AES_IV_BYTES || authTag.length !== AES_TAG_BYTES) {
    throw new Error('Invalid encrypted TOTP secret metadata');
  }

  const decipher = crypto.createDecipheriv('aes-256-gcm', aesKey, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}
