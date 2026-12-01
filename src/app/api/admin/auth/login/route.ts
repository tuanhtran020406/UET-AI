import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseCmsJsonBody, parseCmsPayload } from '@/lib/cms/route-helpers';
import {
  createAdminAuthService,
  createSupabaseAdminAccountRepo,
} from '@/modules/admin-auth/service';
import {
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

/**
 * Authenticates an admin account against `admin_accounts` (+ optional TOTP)
 * and sets the isolated `uet_ai_admin_session` HttpOnly cookie.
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

    const service = createAdminAuthService(createSupabaseAdminAccountRepo());
    const admin = await service.authenticateAdmin({
      username: parsed.data.username,
      password: parsed.data.password,
      totpCode: parsed.data.totpCode,
      rateLimitKey,
    });

    const token = await createAdminSessionToken(admin);
    await setAdminSessionCookie(token);

    return NextResponse.json({ ok: true, admin }, { status: 200 });
  } catch (error) {
    return handleAdminRouteError(error, 'Lỗi hệ thống khi đăng nhập quản trị');
  }
}
