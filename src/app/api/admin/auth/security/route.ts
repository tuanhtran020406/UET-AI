import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseCmsJsonBody, parseCmsPayload } from '@/lib/cms/route-helpers';
import {
  createAdminAuthService,
  createSupabaseAdminAccountRepo,
} from '@/modules/admin-auth/service';
import { buildTotpOtpAuthUrl, generateTotpSecret } from '@/modules/admin-auth/totp';
import { handleAdminRouteError, requireAdminApiSession } from '@/modules/admin-portal/gate';

const securityActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('change_password'),
    currentPassword: z.string().min(1, 'Vui lòng nhập mật khẩu hiện tại'),
    newPassword: z.string().min(8, 'Mật khẩu mới phải có ít nhất 8 ký tự'),
  }),
  z.object({
    action: z.literal('generate_totp_setup'),
  }),
  z.object({
    action: z.literal('enable_totp'),
    secret: z.string().trim().min(1, 'Thiếu khóa bí mật TOTP'),
    totpCode: z.string().trim().min(6, 'Mã TOTP phải gồm 6 chữ số'),
  }),
  z.object({
    action: z.literal('disable_totp'),
    currentPassword: z.string().min(1, 'Vui lòng nhập mật khẩu hiện tại để tắt 2FA'),
  }),
  z.object({
    action: z.literal('update_root_recovery'),
    securityQuestions: z
      .array(
        z.object({
          question: z.string().trim().min(1, 'Câu hỏi bảo mật không được để trống'),
          answer: z.string().trim().min(1, 'Câu trả lời bảo mật không được để trống'),
        }),
      )
      .length(3, 'Cần cấu hình đúng 3 câu hỏi bảo mật'),
    regenerateRecoveryCodes: z.boolean().optional(),
  }),
]);

/**
 * Self-service admin security operations (password change, TOTP 2FA setup/disable)
 * and Root-only recovery configuration updates.
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const admin = await requireAdminApiSession();
    const jsonResult = await parseCmsJsonBody(request);
    if (!jsonResult.ok) {
      return jsonResult.response;
    }

    const parsed = parseCmsPayload(
      securityActionSchema,
      jsonResult.data,
      'Yêu cầu cập nhật bảo mật không hợp lệ',
    );
    if (!parsed.ok) {
      return parsed.response;
    }

    const service = createAdminAuthService(createSupabaseAdminAccountRepo());
    const payload = parsed.data;

    switch (payload.action) {
      case 'change_password': {
        await service.changeOwnPassword(admin, {
          currentPassword: payload.currentPassword,
          newPassword: payload.newPassword,
        });
        return NextResponse.json({ ok: true }, { status: 200 });
      }
      case 'generate_totp_setup': {
        const secret = generateTotpSecret();
        const otpauthUrl = buildTotpOtpAuthUrl(admin.username, secret);
        return NextResponse.json({ ok: true, secret, otpauthUrl }, { status: 200 });
      }
      case 'enable_totp': {
        const account = await service.enableOwnTotp(admin, {
          secret: payload.secret,
          totpCode: payload.totpCode,
        });
        return NextResponse.json({ ok: true, account }, { status: 200 });
      }
      case 'disable_totp': {
        const account = await service.disableOwnTotp(admin, {
          currentPassword: payload.currentPassword,
        });
        return NextResponse.json({ ok: true, account }, { status: 200 });
      }
      case 'update_root_recovery': {
        const result = await service.updateRootRecoveryConfig(admin, {
          securityQuestions: payload.securityQuestions,
          regenerateRecoveryCodes: payload.regenerateRecoveryCodes,
        });
        return NextResponse.json(
          { ok: true, recoveryCodes: result.recoveryCodes },
          { status: 200 },
        );
      }
    }
  } catch (error) {
    return handleAdminRouteError(error, 'Lỗi hệ thống khi cập nhật thiết lập bảo mật');
  }
}
