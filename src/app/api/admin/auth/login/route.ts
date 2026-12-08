import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseCmsJsonBody, parseCmsPayload } from '@/lib/cms/route-helpers';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import {
  createAdminAuthService,
  createSupabaseAdminAccountRepo,
} from '@/modules/admin-auth/service';
import {
  computeAdminSessionFingerprint,
  createAdminSessionToken,
  setAdminSessionCookie,
} from '@/modules/admin-auth/session';
import { extractClientIp, handleAdminRouteError } from '@/modules/admin-portal/gate';

const adminLoginSchema = z.object({
  username: z.string().trim().min(1, 'Vui lòng nhập tên đăng nhập'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
  totpCode: z
    .string()
    .optional()
    .transform((val) => {
      const trimmed = val?.trim();
      return trimmed ? trimmed : undefined;
    }),
});

async function clearConflictingMemberSession(): Promise<void> {
  try {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut({ scope: 'local' });
  } catch {
    // Ignore when Supabase env/cookies are absent (e.g. unit tests)
  }

  try {
    const cookieStore = await cookies();
    for (const cookie of cookieStore.getAll()) {
      if (cookie.name.startsWith('sb-')) {
        cookieStore.delete(cookie.name);
      }
    }
  } catch {
    // Outside Next.js request context
  }
}

/**
 * Authenticates an admin account against `admin_accounts` (+ optional TOTP),
 * sets the isolated `uet_ai_admin_session` HttpOnly cookie, and signs out any
 * existing member session so Admin and Member sessions never mix.
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const jsonResult = await parseCmsJsonBody(request);
    if (!jsonResult.ok) {
      return jsonResult.response;
    }

    const parsed = parseCmsPayload(
      adminLoginSchema,
      jsonResult.data,
      'Thông tin đăng nhập không hợp lệ',
    );
    if (!parsed.ok) {
      return parsed.response;
    }

    const clientIp = extractClientIp(request);
    const rateLimitKey = `login:${clientIp}:${parsed.data.username.toLowerCase()}`;

    const repo = createSupabaseAdminAccountRepo();
    const service = createAdminAuthService(repo);
    const admin = await service.authenticateAdmin({
      username: parsed.data.username,
      password: parsed.data.password,
      totpCode: parsed.data.totpCode,
      rateLimitKey,
    });

    const account = await repo.findById(admin.adminId).catch(() => null);
    const sessionFingerprint = account?.passwordHash
      ? computeAdminSessionFingerprint(account.passwordHash)
      : undefined;

    const token = await createAdminSessionToken(
      admin,
      sessionFingerprint ? { sessionFingerprint } : undefined,
    );
    await setAdminSessionCookie(token);
    await clearConflictingMemberSession();

    return NextResponse.json({ ok: true, admin }, { status: 200 });
  } catch (error) {
    return handleAdminRouteError(error, 'Lỗi hệ thống khi đăng nhập quản trị');
  }
}
