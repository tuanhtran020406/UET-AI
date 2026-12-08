import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';

/**
 * Signs out the active Supabase OAuth member session.
 */
export async function POST(): Promise<NextResponse> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signOut({ scope: 'local' });

  if (error) {
    return NextResponse.json(
      { ok: false, error: 'Không thể đăng xuất khỏi phiên hiện tại' },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true });
}
