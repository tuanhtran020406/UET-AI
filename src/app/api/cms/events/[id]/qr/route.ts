import { NextResponse } from 'next/server';
import { getServerEnv } from '@/lib/env';
import { AuthError, requireEditorOrAdmin } from '@/modules/auth/guards';
import { buildDynamicQrUrl, generateQrPngBuffer, generateQrSvg } from '@/modules/events/qr';
import { getEventForCms } from '@/modules/events/repository';

/**
 * Generates and downloads a Dynamic QR code (`png` or `svg`) pointing to `/dang-ky/[slug]`.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    await requireEditorOrAdmin();
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const formatParam = (searchParams.get('format') ?? 'png').trim().toLowerCase();

    if (formatParam !== 'png' && formatParam !== 'svg') {
      return NextResponse.json(
        { ok: false, error: 'Định dạng QR không hợp lệ (chỉ hỗ trợ png hoặc svg)' },
        { status: 400 },
      );
    }

    const event = await getEventForCms(id);
    if (!event) {
      return NextResponse.json(
        { ok: false, error: 'Không tìm thấy sự kiện' },
        { status: 404 },
      );
    }

    const env = getServerEnv();
    const qrTargetUrl = buildDynamicQrUrl(env.NEXT_PUBLIC_APP_URL, event.slug);
    const safeSlug = event.slug.replace(/[^a-zA-Z0-9_-]/g, '-');

    if (formatParam === 'svg') {
      const svg = await generateQrSvg(qrTargetUrl);
      return new NextResponse(svg, {
        status: 200,
        headers: {
          'Content-Type': 'image/svg+xml; charset=utf-8',
          'Content-Disposition': `attachment; filename="qr-${safeSlug}.svg"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    const pngBuffer = await generateQrPngBuffer(qrTargetUrl);
    return new NextResponse(new Uint8Array(pngBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'image/png',
        'Content-Disposition': `attachment; filename="qr-${safeSlug}.png"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { ok: false, error: error.message, code: error.code },
        { status: error.status },
      );
    }

    return NextResponse.json(
      { ok: false, error: 'Lỗi hệ thống khi tạo mã QR sự kiện' },
      { status: 500 },
    );
  }
}
