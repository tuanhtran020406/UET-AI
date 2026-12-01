import type { NextResponse } from 'next/server';
import { handleCronSync } from '@/modules/whitelist-sync/sync-service';

/**
 * Vercel Cron entrypoint (`GET /api/cron/sync-whitelist`).
 */
export async function GET(request: Request): Promise<NextResponse> {
  return handleCronSync(request);
}

/**
 * VPS crontab / external scheduler entrypoint (`POST /api/cron/sync-whitelist`).
 */
export async function POST(request: Request): Promise<NextResponse> {
  return handleCronSync(request);
}
