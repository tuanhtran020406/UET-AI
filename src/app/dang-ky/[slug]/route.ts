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
      :root { color-scheme: light dark; }
      body { font-family: system-ui, -apple-system, sans-serif; background: #FAF9F6; color: #111827; margin: 0; padding: 24px; display: flex; min-height: 100vh; align-items: center; justify-content: center; }
      main { max-width: 520px; width: 100%; border: 1px solid #E5E2DC; border-radius: 10px; background: #FFFFFF; padding: 28px; }
      h1 { margin: 0 0 12px; font-size: 20px; color: #111827; }
      p { margin: 0 0 20px; line-height: 1.65; color: #4B5563; }
      a { display: inline-flex; align-items: center; min-height: 44px; padding: 0 18px; border-radius: 6px; background: #1E3A5F; color: #FFFFFF; text-decoration: none; font-weight: 600; font-size: 14px; }
      a:hover { background: #152A45; }
      @media (prefers-color-scheme: dark) {
        body { background: #121110; color: #F2EFE9; }
        main { border-color: #2F2D29; background: #1A1917; }
        h1 { color: #F2EFE9; }
        p { color: #B5AFA6; }
        a { background: #33557D; }
        a:hover { background: #3F6796; }
      }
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
    const configuredAppUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
    let baseOrigin = requestUrl.origin;
    if (configuredAppUrl) {
      try {
        baseOrigin = new URL(configuredAppUrl).origin;
      } catch {
        // Fall back to requestUrl.origin if invalid
      }
    }
    const viewer = await getCoreMemberSession();
    const resolution = await resolveRegistrationRedirect(slug, viewer);

    if (resolution.action === 'redirect' || resolution.action === 'login') {
      const destination = resolution.targetUrl.startsWith('/')
        ? new URL(resolution.targetUrl, baseOrigin)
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
