import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseCmsJsonBody, parseCmsPayload } from '@/lib/cms/route-helpers';
import {
  createAdminAuthService,
  createSupabaseAdminAccountRepo,
} from '@/modules/admin-auth/service';
import { handleAdminRouteError } from '@/modules/admin-portal/gate';
import { requireRootAdmin } from '@/modules/auth/guards';

const patchSubAdminSchema = z
  .object({
    isActive: z.boolean().optional(),
    resetTotp: z.boolean().optional(),
  })
  .refine((data) => data.isActive !== undefined || data.resetTotp === true, {
    message: 'Cần chỉ định trạng thái hoạt động hoặc yêu cầu đặt lại 2FA',
  });

/**
 * Toggles a Sub-admin's active state and/or resets their TOTP 2FA (Root-only).
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const admin = await requireRootAdmin();
    const { id } = await context.params;
    const jsonResult = await parseCmsJsonBody(request);
    if (!jsonResult.ok) {
      return jsonResult.response;
    }

    const parsed = parseCmsPayload(
      patchSubAdminSchema,
      jsonResult.data,
      'Dữ liệu cập nhật Sub-admin không hợp lệ',
    );
    if (!parsed.ok) {
      return parsed.response;
    }

    const service = createAdminAuthService(createSupabaseAdminAccountRepo());
    let account = null;

    if (parsed.data.isActive !== undefined) {
      account = await service.toggleSubAdminActive(admin, {
        targetAdminId: id,
        isActive: parsed.data.isActive,
      });
    }

    if (parsed.data.resetTotp) {
      account = await service.resetSubAdminTotp(admin, {
        targetAdminId: id,
      });
    }

    return NextResponse.json({ ok: true, account }, { status: 200 });
  } catch (error) {
    return handleAdminRouteError(error, 'Lỗi hệ thống khi cập nhật tài khoản Sub-admin');
  }
}

/**
 * Deletes a Sub-admin account (Root-only; Root Admin cannot be deleted).
 */
export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const admin = await requireRootAdmin();
    const { id } = await context.params;
    const service = createAdminAuthService(createSupabaseAdminAccountRepo());
    const result = await service.deleteSubAdmin(admin, { targetAdminId: id });
    return NextResponse.json({ ok: true, deletedId: result.deletedId }, { status: 200 });
  } catch (error) {
    return handleAdminRouteError(error, 'Lỗi hệ thống khi xóa tài khoản Sub-admin');
  }
}
