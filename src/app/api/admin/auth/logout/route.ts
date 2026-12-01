import { NextResponse } from 'next/server';
import { clearAdminSessionCookie } from '@/modules/admin-auth/session';

/**
 * Clears the isolated Hidden Admin Gate session cookie.
 */
export async function POST(): Promise<NextResponse> {
  await clearAdminSessionCookie();
  return NextResponse.json({ ok: true }, { status: 200 });
}
