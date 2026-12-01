import { describe, expect, it } from 'vitest';
import { parseServerEnv } from '@/lib/env';

describe('parseServerEnv', () => {
  it('defaults ADMIN_GATE_PATH to /system-gate-admin and normalizes leading slash', () => {
    const env = parseServerEnv({
      NEXT_PUBLIC_APP_URL: 'https://uetai.vn',
      NEXT_PUBLIC_SUPABASE_URL: 'https://demo.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key',
      SUPABASE_SERVICE_ROLE_KEY: 'service-role-key',
      ADMIN_SESSION_SECRET: 'a'.repeat(32),
      ADMIN_TOTP_ENCRYPTION_KEY: 'b'.repeat(32),
      CRON_SECRET: 'c'.repeat(24),
    });
    expect(env.ADMIN_GATE_PATH).toBe('/system-gate-admin');
    expect(env.ADMIN_GATE_SEGMENT).toBe('system-gate-admin');
    expect(env.GOOGLE_SHEETS_RANGE).toBe('Sheet1!A:F');

    const normalized = parseServerEnv({
      NEXT_PUBLIC_APP_URL: 'https://uetai.vn',
      NEXT_PUBLIC_SUPABASE_URL: 'https://demo.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key',
      SUPABASE_SERVICE_ROLE_KEY: 'service-role-key',
      ADMIN_SESSION_SECRET: 'a'.repeat(32),
      ADMIN_TOTP_ENCRYPTION_KEY: 'b'.repeat(32),
      CRON_SECRET: 'c'.repeat(24),
      ADMIN_GATE_PATH: 'custom-gate/',
    });
    expect(normalized.ADMIN_GATE_PATH).toBe('/custom-gate');
    expect(normalized.ADMIN_GATE_SEGMENT).toBe('custom-gate');
  });

  it('rejects short ADMIN_SESSION_SECRET and non-single-segment ADMIN_GATE_PATH', () => {
    expect(() =>
      parseServerEnv({
        NEXT_PUBLIC_APP_URL: 'https://uetai.vn',
        NEXT_PUBLIC_SUPABASE_URL: 'https://demo.supabase.co',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key',
        SUPABASE_SERVICE_ROLE_KEY: 'service-role-key',
        ADMIN_SESSION_SECRET: 'short',
        ADMIN_TOTP_ENCRYPTION_KEY: 'b'.repeat(32),
        CRON_SECRET: 'c'.repeat(24),
        ADMIN_GATE_PATH: '/nested/path',
      }),
    ).toThrow();
  });
});
