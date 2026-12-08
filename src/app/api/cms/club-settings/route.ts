import { NextResponse } from 'next/server';
import {
  handleCmsRouteError,
  parseCmsJsonBody,
  parseCmsPayload,
} from '@/lib/cms/route-helpers';
import { requireEditorOrAdmin } from '@/modules/auth/guards';
import { getClubSettings, updateClubSettings } from '@/modules/club/repository';
import { clubSettingsUpdateSchema } from '@/modules/club/schemas';
import { buildClubIntroUpdatedNotification } from '@/modules/notifications/copy';
import { safeEmitNotification } from '@/modules/notifications/service';

/**
 * Fetches singleton club settings for CMS editing.
 */
export async function GET(): Promise<NextResponse> {
  try {
    await requireEditorOrAdmin();
    const settings = await getClubSettings();
    return NextResponse.json(
      { ok: true, settings },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return handleCmsRouteError(error, 'Lỗi hệ thống khi tải cấu hình CLB');
  }
}

/**
 * Updates singleton club settings in the CMS.
 */
export async function PATCH(request: Request): Promise<NextResponse> {
  try {
    await requireEditorOrAdmin();
    const jsonResult = await parseCmsJsonBody(request);
    if (!jsonResult.ok) {
      return jsonResult.response;
    }

    const parsed = parseCmsPayload(
      clubSettingsUpdateSchema,
      jsonResult.data,
      'Dữ liệu cấu hình CLB không hợp lệ',
    );
    if (!parsed.ok) {
      return parsed.response;
    }

    const settings = await updateClubSettings(parsed.data);
    await safeEmitNotification(buildClubIntroUpdatedNotification());
    return NextResponse.json({ ok: true, settings }, { status: 200 });
  } catch (error) {
    return handleCmsRouteError(error, 'Lỗi hệ thống khi cập nhật cấu hình CLB');
  }
}
