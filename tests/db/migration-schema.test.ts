import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const sql = fs.readFileSync(
  path.join(process.cwd(), 'supabase/migrations/0001_core_schema.sql'),
  'utf8',
);

describe('0001_core_schema.sql invariants', () => {
  const tables = [
    'members', 'admin_accounts', 'admin_recovery_codes', 'whitelist_sync_logs',
    'events', 'event_resources', 'projects', 'club_settings',
    'club_org_members', 'club_faqs', 'partners',
  ];

  it('creates all 11 core tables with RLS enabled', () => {
    for (const table of tables) {
      expect(sql).toMatch(new RegExp(`create table (if not exists )?public\\.${table}\\b`, 'i'));
      expect(sql).toMatch(new RegExp(`alter table public\\.${table} enable row level security`, 'i'));
    }
  });

  it('includes status_override, role_override, is_bcn, immutable root trigger, and dual buckets', () => {
    expect(sql).toContain('status_override');
    expect(sql).toContain('role_override');
    expect(sql).toContain('is_bcn');
    expect(sql).toMatch(/prevent_root_admin_mutation/i);
    expect(sql).toContain("'public-media'");
    expect(sql).toContain("'internal-media'");
  });

  it('adds member onboarding columns in 0004_member_onboarding.sql', () => {
    const onboardingSql = fs.readFileSync(
      path.join(process.cwd(), 'supabase/migrations/0004_member_onboarding.sql'),
      'utf8',
    );
    expect(onboardingSql).toContain('cohort_class_major');
    expect(onboardingSql).toContain('bio');
    expect(onboardingSql).toContain('profile_completed_at');
  });

  it('adds school, position_override, and profile review columns in 0005_member_sheet_and_approval.sql', () => {
    const approvalSql = fs.readFileSync(
      path.join(process.cwd(), 'supabase/migrations/0005_member_sheet_and_approval.sql'),
      'utf8',
    );
    expect(approvalSql).toContain('school');
    expect(approvalSql).toContain('position_override');
    expect(approvalSql).toContain('pending_profile_json');
    expect(approvalSql).toContain('profile_review_status');
    expect(approvalSql).toContain('profile_review_note');
  });

  it('updates logo contest prize copy in 0002_logo_contest.sql without 0006 file', () => {
    expect(
      fs.existsSync(path.join(process.cwd(), 'supabase/migrations/0006_logo_contest_prize_update.sql')),
    ).toBe(false);
    const logoSql = fs.readFileSync(
      path.join(process.cwd(), 'supabase/migrations/0002_logo_contest.sql'),
      'utf8',
    );
    expect(logoSql).toContain('Logo chính thức CLB UET AI, giấy chứng nhận và nhiều phần thưởng hấp dẫn khác');
    expect(logoSql.toLowerCase()).toContain('on conflict (slug) do update');
  });
});
