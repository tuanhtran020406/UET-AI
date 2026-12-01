import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseCmsJsonBody, parseCmsPayload } from '@/lib/cms/route-helpers';
import {
  createAdminAuthService,
  createSupabaseAdminAccountRepo,
} from '@/modules/admin-auth/service';
import { extractClientIp, handleAdminRouteError } from '@/modules/admin-portal/gate';

const adminRecoverySchema = z.object({
  username: z
    .string()
    .optional()
    .transform((val) => {
      const trimmed = val?.trim();
      return trimmed ? trimmed : undefined;
    }),
  securityAnswers: z
    .array(z.string())
    .length(3, 'Vui lòng trả lời đầy đủ 3 câu hỏi bảo mật'),
  recoveryCode: z.string().trim().min(1, 'Vui lòng nhập mã khôi phục một lần'),
  newPassword: z.string().min(8, 'Mật khẩu mới phải có ít nhất 8 ký tự'),
});

/**
 * Recovers the Root Admin password using 3 security answers + 1 one-time recovery code,
 * resetting TOTP 2FA on success so handover admins can re-enroll cleanly.
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const jsonResult = await parseCmsJsonBody(request);
    if (!jsonResult.ok) {
      return jsonResult.response;
    }

    const parsed = parseCmsPayload(
      adminRecoverySchema,
      jsonResult.data,
      'Dữ liệu khôi phục tài khoản Root không hợp lệ',
    );
    if (!parsed.ok) {
      return parsed.response;
    }

    const clientIp = extractClientIp(request);
    const usernameKey = parsed.data.username?.toLowerCase();

    const service = createAdminAuthService(createSupabaseAdminAccountRepo());
    const result = await service.recoverRootAdminPassword({
      username: parsed.data.username,
      securityAnswers: parsed.data.securityAnswers,
      recoveryCode: parsed.data.recoveryCode,
      newPassword: parsed.data.newPassword,
      ...(usernameKey
        ? {
            rateLimitKey: `recovery:${clientIp}:${usernameKey}`,
            loginRateLimitKey: `login:${clientIp}:${usernameKey}`,
          }
        : {
            clientIp,
          }),
    });

    return NextResponse.json(
      { ok: true, recovered: result.recovered, adminId: result.adminId },
      { status: 200 },
    );
  } catch (error) {
    return handleAdminRouteError(error, 'Lỗi hệ thống khi khôi phục tài khoản Root');
  }
}
