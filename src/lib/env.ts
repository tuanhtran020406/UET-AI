import { z } from 'zod';

const optionalTrimmedString = z
  .string()
  .optional()
  .transform((value) => {
    const trimmed = value?.trim();
    return trimmed ? trimmed : undefined;
  });

const adminGatePathSchema = z
  .string()
  .optional()
  .transform((value) => {
    const trimmed = value?.trim();
    return trimmed && trimmed.length > 0 ? trimmed : '/system-gate-admin';
  })
  .transform((value) => value.replace(/^\/+|\/+$/g, ''))
  .refine(
    (segment) => segment.length > 0 && !segment.includes('/') && /^[a-zA-Z0-9_-]+$/.test(segment),
    {
      message: 'ADMIN_GATE_PATH must be a single URL-safe path segment (e.g. /system-gate-admin)',
    },
  );

const serverEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: z
    .string()
    .url('NEXT_PUBLIC_APP_URL must be a valid URL')
    .transform((url) => url.replace(/\/+$/, '')),
  NEXT_PUBLIC_SUPABASE_URL: z
    .string()
    .url('NEXT_PUBLIC_SUPABASE_URL must be a valid URL')
    .transform((url) => url.replace(/\/+$/, '')),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1, 'NEXT_PUBLIC_SUPABASE_ANON_KEY is required'),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1, 'SUPABASE_SERVICE_ROLE_KEY is required'),
  ADMIN_GATE_PATH: adminGatePathSchema,
  ADMIN_SESSION_SECRET: z
    .string()
    .min(32, 'ADMIN_SESSION_SECRET must be at least 32 characters'),
  ADMIN_TOTP_ENCRYPTION_KEY: z
    .string()
    .min(32, 'ADMIN_TOTP_ENCRYPTION_KEY must be at least 32 characters'),
  CRON_SECRET: z.string().min(16, 'CRON_SECRET must be at least 16 characters'),
  GOOGLE_SERVICE_ACCOUNT_EMAIL: optionalTrimmedString,
  GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: optionalTrimmedString,
  GOOGLE_SHEETS_ID: optionalTrimmedString,
  GOOGLE_SHEETS_RANGE: z
    .string()
    .optional()
    .transform((value) => {
      const trimmed = value?.trim();
      return trimmed && trimmed.length > 0 ? trimmed : 'Sheet1!A:F';
    }),
});

export type ServerEnv = {
  NEXT_PUBLIC_APP_URL: string;
  NEXT_PUBLIC_SUPABASE_URL: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  ADMIN_GATE_PATH: string;
  ADMIN_GATE_SEGMENT: string;
  ADMIN_SESSION_SECRET: string;
  ADMIN_TOTP_ENCRYPTION_KEY: string;
  CRON_SECRET: string;
  GOOGLE_SERVICE_ACCOUNT_EMAIL?: string | undefined;
  GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?: string | undefined;
  GOOGLE_SHEETS_ID?: string | undefined;
  GOOGLE_SHEETS_RANGE: string;
};

/**
 * Validates and normalizes server environment variables from a raw key-value map.
 */
export function parseServerEnv(raw: Record<string, string | undefined>): ServerEnv {
  const parsed = serverEnvSchema.parse(raw);
  const gateSegment = parsed.ADMIN_GATE_PATH;

  return {
    ...parsed,
    ADMIN_GATE_PATH: `/${gateSegment}`,
    ADMIN_GATE_SEGMENT: gateSegment,
  };
}

let cachedEnv: ServerEnv | null = null;

/**
 * Returns the validated server environment configuration, cached after first read.
 */
export function getServerEnv(): ServerEnv {
  if (!cachedEnv) {
    cachedEnv = parseServerEnv(process.env);
  }
  return cachedEnv;
}
