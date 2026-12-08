import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { clearAdminSessionCookie } from '@/modules/admin-auth/session';
import {
  createSupabaseMemberLookupRepo,
  resolveWhitelistedMember,
} from '@/modules/auth/member-session';
import { sanitizeNextPath } from '@/modules/auth/redirect';

function resolveRedirectOrigin(fallbackOrigin: string): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      // Fall back to request origin when NEXT_PUBLIC_APP_URL is invalid
    }
  }
  return fallbackOrigin;
}

/**
 * Handles the Supabase Google OAuth callback, enforces member whitelist and
 * lock checks, links `auth_user_id` if unset, and redirects safely.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const requestUrl = new URL(request.url);
  const baseOrigin = resolveRedirectOrigin(requestUrl.origin);
  const code = requestUrl.searchParams.get('code');
  const nextPath = sanitizeNextPath(requestUrl.searchParams.get('next'));

  const redirectToLogin = (errorCode: string) => {
    const loginUrl = new URL('/dang-nhap', baseOrigin);
    loginUrl.searchParams.set('error', errorCode);
    return NextResponse.redirect(loginUrl);
  };

  if (!code) {
    return redirectToLogin('oauth_failed');
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.user) {
    return redirectToLogin('oauth_failed');
  }

  try {
    const email = data.user.email;
    const isUnverifiedEmail =
      data.user.user_metadata?.email_verified === false ||
      (data.user.email_confirmed_at == null &&
        data.user.user_metadata?.email_verified !== true);

    if (!email || isUnverifiedEmail) {
      await supabase.auth.signOut().catch(() => undefined);
      return redirectToLogin('not_whitelisted');
    }

    const repo = createSupabaseMemberLookupRepo();
    const whitelistResult = await resolveWhitelistedMember(email, repo, data.user.id);

    if (!whitelistResult.ok) {
      await supabase.auth.signOut().catch(() => undefined);
      return redirectToLogin(whitelistResult.reason);
    }

    try {
      await clearAdminSessionCookie();
    } catch {
      // Ignore if admin session cookie cleanup is unavailable outside Next.js request context
    }

    return NextResponse.redirect(new URL(nextPath, baseOrigin));
  } catch {
    await supabase.auth.signOut().catch(() => undefined);
    return redirectToLogin('oauth_failed');
  }
}
