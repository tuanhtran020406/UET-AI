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
});
