import { beforeAll, describe, expect, it } from 'vitest';
import {
  decryptTotpSecret,
  encryptTotpSecret,
  generateRecoveryCodes,
  hashSecret,
  normalizeSecurityAnswer,
  timingSafeEqualText,
  verifySecret,
} from '@/modules/admin-auth/crypto';
import {
  createAdminSessionToken,
  verifyAdminSessionToken,
} from '@/modules/admin-auth/session';
import {
  buildTotpOtpAuthUrl,
  generateTotpSecret,
  verifyTotpCode,
} from '@/modules/admin-auth/totp';
import { authenticator } from 'otplib';

describe('admin-auth crypto & recovery primitives', () => {
  beforeAll(() => {
    process.env.NEXT_PUBLIC_APP_URL = 'https://uetai.vn';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://demo.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';
    process.env.ADMIN_GATE_PATH = '/system-gate-admin';
    process.env.ADMIN_SESSION_SECRET = 'session-secret-at-least-32-chars-long-123';
    process.env.ADMIN_TOTP_ENCRYPTION_KEY = 'totp-encryption-key-at-least-32-chars-456';
    process.env.CRON_SECRET = 'cron-secret-at-least-16';
  });

  it('hashes and verifies secrets with unique random salts', async () => {
    const hash1 = await hashSecret('StrongPass!2026');
    const hash2 = await hashSecret('StrongPass!2026');

    expect(hash1).not.toBe(hash2);
    expect(await verifySecret('StrongPass!2026', hash1)).toBe(true);
    expect(await verifySecret('StrongPass!2026', hash2)).toBe(true);
    expect(await verifySecret('WrongPass!2026', hash1)).toBe(false);
    expect(await verifySecret('StrongPass!2026', 'malformed-hash')).toBe(false);
  });

  it('performs constant-time text comparison safely', () => {
    expect(timingSafeEqualText('abc123', 'abc123')).toBe(true);
    expect(timingSafeEqualText('abc123', 'abc124')).toBe(false);
    expect(timingSafeEqualText('short', 'much-longer')).toBe(false);
  });

  it('normalizes security answers by trimming, lowercasing, and collapsing whitespace', () => {
    expect(normalizeSecurityAnswer('  Dai   Hoc   Cong Nghe  ')).toBe('dai hoc cong nghe');
  });

  it('encrypts and decrypts TOTP secrets with AES-256-GCM and fails with wrong key', () => {
    const secret = generateTotpSecret();
    const key = 'totp-encryption-key-at-least-32-chars-456';
    const wrongKey = 'wrong-encryption-key-at-least-32-chars-999';

    const encrypted1 = encryptTotpSecret(secret, key);
    const encrypted2 = encryptTotpSecret(secret, key);

    expect(encrypted1).not.toBe(encrypted2);
    expect(decryptTotpSecret(encrypted1, key)).toBe(secret);
    expect(decryptTotpSecret(encrypted2, key)).toBe(secret);
    expect(() => decryptTotpSecret(encrypted1, wrongKey)).toThrow();
  });

  it('generates 8 unique recovery codes with verifiable hashes', async () => {
    const { plainCodes, hashes } = await generateRecoveryCodes(8);

    expect(plainCodes).toHaveLength(8);
    expect(hashes).toHaveLength(8);
    expect(new Set(plainCodes).size).toBe(8);
    expect(new Set(hashes).size).toBe(8);

    for (let i = 0; i < plainCodes.length; i += 1) {
      expect(await verifySecret(plainCodes[i], hashes[i])).toBe(true);
      expect(await verifySecret('INVALID-CODE-0000', hashes[i])).toBe(false);
    }
  });

  it('builds otpauth URL and verifies TOTP codes', () => {
    const secret = generateTotpSecret();
    const url = buildTotpOtpAuthUrl('rootadmin', secret);

    expect(url).toContain('otpauth://totp/');
    expect(url).toContain('rootadmin');
    expect(url).toContain(secret);

    const validToken = authenticator.generate(secret);
    expect(verifyTotpCode(secret, validToken)).toBe(true);
    expect(verifyTotpCode(secret, '000000')).toBe(false);
  });

  it('creates and verifies admin session JWTs and rejects tampered or expired tokens', async () => {
    const payload = {
      adminId: '00000000-0000-0000-0000-000000000001',
      username: 'rootadmin',
      isRoot: true,
    };

    const token = await createAdminSessionToken(payload);
    const verified = await verifyAdminSessionToken(token);
    expect(verified).toEqual(payload);

    const parts = token.split('.');
    const tampered = `${parts[0]}.${parts[1]}.tampered-signature`;
    expect(await verifyAdminSessionToken(tampered)).toBeNull();

    const expiredToken = await createAdminSessionToken(payload, { expiresIn: '-10s' });
    expect(await verifyAdminSessionToken(expiredToken)).toBeNull();
  });
});
