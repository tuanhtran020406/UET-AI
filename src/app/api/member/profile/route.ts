import { NextResponse } from 'next/server';
import { parseCmsJsonBody, parseCmsPayload } from '@/lib/cms/route-helpers';
import { getCoreMemberSession } from '@/modules/auth/member-session';
import {
  memberProfileOnboardingSchema,
  updateOwnMemberProfile,
} from '@/modules/auth/member-profile';

/**
 * Self-service endpoint allowing a signed-in whitelisted member to confirm/update their
 * own name, cohort/class/major, club department, and short bio on first login.
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const member = await getCoreMemberSession();
    if (!member) {
      return NextResponse.json(
        { ok: false, error: 'Bạn cần đăng nhập để cập nhật hồ sơ thành viên' },
        { status: 401 },
      );
    }

    if (member.status === 'locked') {
      return NextResponse.json(
        { ok: false, error: 'Tài khoản thành viên đã bị khóa, vui lòng liên hệ BCN' },
        { status: 403 },
      );
    }

    const jsonResult = await parseCmsJsonBody(request);
    if (!jsonResult.ok) {
      return jsonResult.response;
    }

    const parsed = parseCmsPayload(
      memberProfileOnboardingSchema,
      jsonResult.data,
      'Thông tin thành viên chưa hợp lệ',
    );
    if (!parsed.ok) {
      return parsed.response;
    }

    const profile = await updateOwnMemberProfile(member, parsed.data);
    return NextResponse.json({ ok: true, profile }, { status: 200 });
  } catch (error) {
    if (process.env.NODE_ENV !== 'test') {
      console.error('[member-profile-api]', error);
    }
    return NextResponse.json(
      { ok: false, error: 'Lỗi hệ thống khi lưu hồ sơ thành viên' },
      { status: 500 },
    );
  }
}
