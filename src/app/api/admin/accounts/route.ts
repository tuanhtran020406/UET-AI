import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseCmsJsonBody, parseCmsPayload } from '@/lib/cms/route-helpers';
import {
  createAdminAuthService,
  createSupabaseAdminAccountRepo,
} from '@/modules/admin-auth/service';
import { handleAdminRouteError } from '@/modules/admin-portal/gate';
import { requireRootAdmin } from '@/modules/auth/guards';

const createSubAdminSchema = z.object({
  username: z.string().trim().min(3, 'Tên đăng nhập phải có ít nhất 3 ký tự'),
  password: z.string().min(8, 'Mật khẩu phải có ít nhất 8 ký tự'),
});

/**
 * Lists all admin accounts (Root-only).
 */
export async function GET(): Promise<NextResponse> {
  try {
    const admin = await requireRootAdmin();
    const service = createAdminAuthService(createSupabaseAdminAccountRepo());
    const accounts = await service.listAdminAccounts(admin);
    return NextResponse.json(
      { ok: true, accounts },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return handleAdminRouteError(error, 'Lỗi hệ thống khi tải danh sách tài khoản quản trị');
  }
}

/**
 * Creates a new Sub-admin account (Root-only).
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const admin = await requireRootAdmin();
    const jsonResult = await parseCmsJsonBody(request);
    if (!jsonResult.ok) {
      return jsonResult.response;
    }

    const parsed = parseCmsPayload(
      createSubAdminSchema,
      jsonResult.data,
      'Thông tin tài khoản Sub-admin không hợp lệ',
    );
    if (!parsed.ok) {
      return parsed.response;
    }

    const service = createAdminAuthService(createSupabaseAdminAccountRepo());
    const account = await service.createSubAdmin(admin, {
      username: parsed.data.username,
      password: parsed.data.password,
    });

    return NextResponse.json({ ok: true, account }, { status: 201 });
  } catch (error) {
    return handleAdminRouteError(error, 'Lỗi hệ thống khi tạo tài khoản Sub-admin');
  }
}
