import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import {
  createSupabaseMemberLookupRepo,
  resolveWhitelistedMember,
} from '@/modules/auth/member-session';
import { sanitizeNextPath } from '@/modules/auth/redirect';

/**
 * Handles the Supabase Google OAuth callback, enforces member whitelist and
 * lock checks, links `auth_user_id` if unset, and redirects safely.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');
  const nextPath = sanitizeNextPath(requestUrl.searchParams.get('next'));

  const redirectToLogin = (errorCode: string) => {
    const loginUrl = new URL('/dang-nhap', requestUrl.origin);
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

    return NextResponse.redirect(new URL(nextPath, requestUrl.origin));
  } catch {
    await supabase.auth.signOut().catch(() => undefined);
    return redirectToLogin('oauth_failed');
  }
}
