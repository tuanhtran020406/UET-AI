import { NextResponse } from 'next/server';
import { getCoreMemberSession } from '@/modules/auth/member-session';
import { resolveRegistrationRedirect } from '@/modules/events/repository';

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function renderNoticeHtml(title: string, message: string): string {
  return `<!doctype html>
<html lang="vi">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)} — UET AI</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; background: #ffffff; color: #1e293b; margin: 0; padding: 24px; display: flex; min-height: 100vh; align-items: center; justify-content: center; }
      main { max-width: 520px; width: 100%; border: 1px solid #e2e8f0; border-radius: 16px; background: #f8fafc; padding: 28px; }
      h1 { margin: 0 0 12px; font-size: 20px; color: #0f172a; }
      p { margin: 0 0 20px; line-height: 1.6; color: #475569; }
      a { display: inline-block; padding: 10px 16px; border-radius: 10px; background: #0284c7; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 14px; }
    </style>
  </head>
  <body>
    <main>
      <h1>${escapeHtml(title)}</h1>
      <p>${escapeHtml(message)}</p>
      <a href="/su-kien">Quay lại trang Sự kiện</a>
    </main>
  </body>
</html>`;
}

function prefersHtmlResponse(request: Request): boolean {
  const accept = request.headers.get('accept') ?? '';
  return accept.includes('text/html') && !accept.includes('application/json');
}

/**
 * Dynamic QR redirect endpoint (`/dang-ky/[slug]`).
 * Enforces member status and event visibility before incrementing clicks and redirecting.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
): Promise<NextResponse> {
  try {
    const { slug } = await context.params;
    const requestUrl = new URL(request.url);
    const viewer = await getCoreMemberSession();
    const resolution = await resolveRegistrationRedirect(slug, viewer);

    if (resolution.action === 'redirect' || resolution.action === 'login') {
      const destination = resolution.targetUrl.startsWith('/')
        ? new URL(resolution.targetUrl, requestUrl.origin)
        : new URL(resolution.targetUrl);

      return NextResponse.redirect(destination, {
        status: 302,
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    if (resolution.action === 'forbidden') {
      if (prefersHtmlResponse(request)) {
        return new NextResponse(
          renderNoticeHtml('Không thể đăng ký sự kiện nội bộ', resolution.message),
          {
            status: 403,
            headers: {
              'Content-Type': 'text/html; charset=utf-8',
              'Cache-Control': 'no-store',
            },
          },
        );
      }

      return NextResponse.json(
        { ok: false, error: resolution.message },
        { status: 403, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    if (resolution.action === 'closed') {
      if (prefersHtmlResponse(request)) {
        return new NextResponse(renderNoticeHtml('Đăng ký đã đóng', resolution.message), {
          status: 410,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
          },
        });
      }

      return NextResponse.json(
        { ok: false, error: resolution.message },
        { status: 410, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    return NextResponse.json(
      { ok: false, error: 'Không tìm thấy sự kiện' },
      { status: 404, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Lỗi hệ thống khi điều hướng đăng ký sự kiện' },
      { status: 500 },
    );
  }
}
