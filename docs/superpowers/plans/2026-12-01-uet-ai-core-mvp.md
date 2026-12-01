# UET AI Core Portal (Milestone 1 MVP) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Milestone 1 Core Portal MVP for UET AI Club — a Vietnamese-first dual-role web portal (public communication storefront + gated internal Event Hub with Dynamic QR, Game Showcase, Editor CMS, Private Google Sheets Whitelist Sync, Hidden Admin Gate, and Plugin-ready contract for Milestone 2 `/events/logo-contest`).

**Architecture:** Modular monolith in Next.js App Router (TypeScript + Tailwind CSS) backed by Supabase (PostgreSQL with Row Level Security, Google OAuth for Members/Editors/Alumni, and dual `public-media`/`internal-media` Storage buckets with automatic WebP compression). Admin authentication is strictly isolated in a hidden server-side gate (`ADMIN_GATE_PATH`, default `/system-gate-admin`) with `scrypt` password hashing, optional TOTP 2FA, signed HttpOnly cookies, immutable Root Admin recovery, and Google Sheets Service Account synchronization.

**Tech Stack:** Next.js 15 (App Router, `output: 'standalone'`), React 19, TypeScript, Tailwind CSS v4, Supabase (`@supabase/supabase-js`, `@supabase/ssr`), Zod, `jose` (HS256 Admin session JWT), `otplib` (TOTP 2FA), `googleapis` (Sheets API v4), `sharp` (WebP compression), `qrcode` (PNG/SVG Dynamic QR), `unified`/`remark`/`rehype` + `katex` + `shiki` + `rehype-sanitize`, `lucide-react`, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-01-uet-ai-core-design.md`

## Global Constraints

- UI language is Vietnamese default; public top navigation has exactly 5 concise Vietnamese links: `Trang chủ`, `Giới thiệu`, `Sự kiện`, `Dự án`, `Đối tác`.
- Light Mode only: primary background `#FFFFFF`, surface `#F8FAFC`, primary ink `#1E293B`, muted ink `#475569`, border `#E2E8F0`, accent tokens `--brand-primary: #0284C7`, `--brand-primary-hover: #0369A1`, `--brand-soft: #E0F2FE` (~85% neutral, ~15% accent), reading column `680px–760px` for Markdown/LaTeX/Code/TOC pages, Bento Grid (`rounded-2xl`) for showcase pages, Mobile-first 1-column layout.
- Conditional Rendering: any public section/tab with 0 active records must be omitted entirely — never render empty boxes or `"Chưa có dữ liệu"` text.
- Strict backend RBAC + Supabase RLS: never rely on frontend hiding; never expose internal events, internal Drive resources, `internal-media` files, Google Sheets URL, or member emails to guests or non-admin clients.
- Exact non-whitelisted OAuth error message: `"Email chưa nằm trong danh sách thành viên CLB, vui lòng liên hệ BCN"`.
- Exact alumni disabled internal CTA notice: `"Hoạt động chỉ dành cho thành viên đang hoạt động"`.
- Milestone 1 excludes Knowledge Hub/Roadmap, comments/forum, Logo Contest UI/logic, i18n switcher, Dark Mode toggle, and partner DB contact form.
- Portable deployment: Vercel Free Tier (`vercel.json` GET cron) + `Dockerfile` (Next.js standalone) + `docs/HANDOVER.md`.

## Review Focus

1. **Open redirect via `?next=` on `/dang-nhap` and `/auth/callback`** (`//evil.com`, `https://evil.com`, `/\evil.com`) must be sanitized back to `/` — pinned in Task 3.
2. **Toggling an event from `public` to `internal` (or vice versa) with existing poster/Recap images** must migrate files between `public-media` and `internal-media` and remove stale copies — pinned in Task 5.
3. **Google Sheets API returning empty rows or throwing during daily sync** must fail-safe abort with 0 members downgraded to `alumni` and record a failed entry in `whitelist_sync_logs` — pinned in Task 4.
4. **Root Admin enabling TOTP 2FA and losing the authenticator device during handover** must recover cleanly using 3 security questions + 1 unused recovery code while resetting password AND disabling TOTP 2FA, and rejecting code reuse — pinned in Task 2.
5. **Alumni hitting `/dang-ky/[slug]` for an internal event or an Editor downgraded to `alumni`/`locked` using an active session** must be rejected with `403` without incrementing `registration_clicks` or allowing CMS writes — pinned in Task 3 & Task 7.

---

## File Structure

- **Platform & DB:** `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, `vercel.json`, `.env.example`, `Dockerfile`, `.dockerignore`, `supabase/migrations/0001_core_schema.sql`, `supabase/seed.sql`, `src/lib/env.ts`, `src/lib/supabase/{server,client,admin}.ts`.
- **Hidden Admin Auth (`src/modules/admin-auth/`):** `crypto.ts`, `totp.ts`, `session.ts`, `rate-limit.ts`, `service.ts`, `scripts/seed-root-admin.ts`.
- **Member Auth & RBAC (`src/modules/auth/`):** `types.ts`, `redirect.ts`, `member-session.ts`, `guards.ts`, `src/app/auth/callback/route.ts`, `src/app/api/auth/logout/route.ts`.
- **Google Sheets Whitelist Sync (`src/modules/whitelist-sync/`):** `parser.ts`, `sheets-client.ts`, `sync-service.ts`, `src/app/api/admin/whitelist/sync/route.ts`, `src/app/api/cron/sync-whitelist/route.ts`.
- **Media WebP & Dual Storage (`src/modules/media/`):** `compress.ts`, `storage.ts`, `src/app/api/cms/media/upload/route.ts`.
- **Content Rendering & UI Shell (`src/modules/content/`, `src/components/`):** `markdown.ts`, `ClubLogo.tsx`, `SiteHeader.tsx`, `SiteFooter.tsx`, `MarkdownArticle.tsx`, `BentoCard.tsx`.
- **Events & Dynamic QR (`src/modules/events/`):** `types.ts`, `schemas.ts`, `qr.ts`, `calendar.ts`, `repository.ts`, `src/app/api/events/**`, `src/app/api/cms/events/**`, `src/app/dang-ky/[slug]/route.ts`.
- **Projects, Games & Club Settings (`src/modules/projects/`, `src/modules/club/`):** `schemas.ts`, `repository.ts`, `src/app/api/cms/{projects,club-settings,org-members,faqs,partners}/**`.
- **Public & Internal App Pages (`src/app/`):** `page.tsx`, `gioi-thieu/page.tsx`, `su-kien/page.tsx`, `su-kien/[slug]/page.tsx`, `du-an/page.tsx`, `du-an/[slug]/page.tsx`, `doi-tac/page.tsx`, `dang-nhap/page.tsx`, `sitemap.ts`, `robots.ts`.
- **CMS & Hidden Admin UI (`src/app/quan-tri/`, `src/app/[adminGate]/`):** Editor CMS pages/forms, Hidden Admin Gate login/recovery/dashboard, `src/app/api/admin/**`.
- **Plugin Contract & Handover:** `src/modules/plugins/index.ts`, `src/app/events/[slug]/layout.tsx`, `docs/HANDOVER.md`.

---

### Task 1: Project Scaffold, Design Tokens, Environment & Database Schema

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, `vercel.json`, `.env.example`, `.gitignore`
- Create: `src/app/layout.tsx`, `src/app/globals.css`
- Create: `src/lib/env.ts`, `src/lib/supabase/server.ts`, `src/lib/supabase/client.ts`, `src/lib/supabase/admin.ts`
- Create: `supabase/migrations/0001_core_schema.sql`, `supabase/seed.sql`
- Test: `tests/lib/env.test.ts`, `tests/db/migration-schema.test.ts`

**Interfaces:**
- Consumes: none (foundation task).
- Produces:
  - `getServerEnv(): ServerEnv` and `parseServerEnv(raw: Record<string, string | undefined>): ServerEnv` in `src/lib/env.ts`
  - `createSupabaseServerClient(): Promise<SupabaseClient>` in `src/lib/supabase/server.ts`
  - `createSupabaseBrowserClient(): SupabaseClient` in `src/lib/supabase/client.ts`
  - `createSupabaseAdminClient(): SupabaseClient` in `src/lib/supabase/admin.ts`
  - SQL tables: `members`, `admin_accounts`, `admin_recovery_codes`, `whitelist_sync_logs`, `events`, `event_resources`, `projects`, `club_settings`, `club_org_members`, `club_faqs`, `partners` and storage buckets `public-media`, `internal-media`.

- [ ] **Step 1: Initialize git repo and scaffold Next.js 15 + TypeScript + Tailwind v4 + Vitest dependencies**

Create `package.json` with scripts (`dev`, `build`, `start`, `lint`, `typecheck`, `test`), runtime deps (`next`, `react`, `react-dom`, `@supabase/supabase-js`, `@supabase/ssr`, `zod`, `jose`, `otplib`, `googleapis`, `sharp`, `qrcode`, `unified`, `remark-parse`, `remark-gfm`, `remark-math`, `remark-rehype`, `rehype-katex`, `rehype-sanitize`, `rehype-slug`, `rehype-stringify`, `shiki`, `katex`, `lucide-react`), and dev deps (`typescript`, `@types/node`, `@types/react`, `@types/react-dom`, `@types/qrcode`, `tailwindcss`, `@tailwindcss/postcss`, `vitest`, `tsx`). Configure `next.config.ts` with `output: 'standalone'`, `vitest.config.ts` with `@/` alias, `vercel.json` with daily GET cron `0 2 * * *` -> `/api/cron/sync-whitelist`, and `.env.example` listing all required env vars. Run `npm install`.

- [ ] **Step 2: Write failing tests for `parseServerEnv` and SQL schema/RLS invariants**

Create `tests/lib/env.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { parseServerEnv } from '@/lib/env';

describe('parseServerEnv', () => {
  it('defaults ADMIN_GATE_PATH to /system-gate-admin and normalizes leading slash', () => {
    const env = parseServerEnv({
      NEXT_PUBLIC_APP_URL: 'https://uetai.vn',
      NEXT_PUBLIC_SUPABASE_URL: 'https://demo.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key',
      SUPABASE_SERVICE_ROLE_KEY: 'service-role-key',
      ADMIN_SESSION_SECRET: 'a'.repeat(32),
      ADMIN_TOTP_ENCRYPTION_KEY: 'b'.repeat(32),
      CRON_SECRET: 'c'.repeat(24),
    });
    expect(env.ADMIN_GATE_PATH).toBe('/system-gate-admin');
    expect(env.ADMIN_GATE_SEGMENT).toBe('system-gate-admin');
  });

  it('rejects short ADMIN_SESSION_SECRET and non-single-segment ADMIN_GATE_PATH', () => {
    expect(() =>
      parseServerEnv({
        NEXT_PUBLIC_APP_URL: 'https://uetai.vn',
        NEXT_PUBLIC_SUPABASE_URL: 'https://demo.supabase.co',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key',
        SUPABASE_SERVICE_ROLE_KEY: 'service-role-key',
        ADMIN_SESSION_SECRET: 'short',
        ADMIN_TOTP_ENCRYPTION_KEY: 'b'.repeat(32),
        CRON_SECRET: 'c'.repeat(24),
        ADMIN_GATE_PATH: '/nested/path',
      }),
    ).toThrow();
  });
});
```

Create `tests/db/migration-schema.test.ts`:
```ts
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
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `npx vitest run tests/lib/env.test.ts tests/db/migration-schema.test.ts`
Expected: FAIL (missing `src/lib/env.ts` and `supabase/migrations/0001_core_schema.sql`).

- [ ] **Step 4: Implement `src/lib/env.ts`, Supabase clients, design tokens (`globals.css`, `layout.tsx`), and SQL migration + seed**

- Implement `parseServerEnv` and cached `getServerEnv()` in `src/lib/env.ts` validating URLs, minimum 32-char secrets, optional Google Sheets vars (`GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`, `GOOGLE_SHEETS_ID`, `GOOGLE_SHEETS_RANGE` defaulting to `'Sheet1!A:F'`), and deriving single-segment `ADMIN_GATE_SEGMENT` from `ADMIN_GATE_PATH`.
- Implement `createSupabaseServerClient`, `createSupabaseBrowserClient`, and `createSupabaseAdminClient` (using `SUPABASE_SERVICE_ROLE_KEY`, `autoRefreshToken: false`, `persistSession: false`).
- Create `src/app/globals.css` with exact Light Mode tokens (`#FFFFFF`, `#F8FAFC`, `#1E293B`, `#475569`, `#E2E8F0`, `--brand-primary: #0284C7`, `--brand-primary-hover: #0369A1`, `--brand-soft: #E0F2FE`) and KaTeX CSS import; create `src/app/layout.tsx` (`lang="vi"`, Inter/Be Vietnam Pro Google Fonts, default Vietnamese metadata).
- Write `supabase/migrations/0001_core_schema.sql` with all 11 tables from Spec Section 5.6, required indexes (`members(email)`, `members(status)`, `events(slug)`, `events(visibility)`, `events(lifecycle_status)`, `projects(slug)`, `projects(category)`, `projects(year)`), RLS enabled on every table (denying `admin_accounts`, `admin_recovery_codes`, `whitelist_sync_logs` to `anon`/`authenticated`; exposing only `public` + `open`/`ended` events and `is_published = true` projects to `anon`), trigger `prevent_root_admin_mutation` blocking DELETE or `username`/`is_root` changes on `is_root = true` rows, and storage buckets `public-media` (`public = true`) and `internal-media` (`public = false`).
- Write `supabase/seed.sql` inserting singleton `club_settings` (`id = 1`) with Spec Section 5.1 default Vietnamese tagline (`"UET AI — Nơi kết nối tư duy học thuật và năng lực thực chiến."`), mission, and 3 Bento pillars.

- [ ] **Step 5: Run tests and typecheck**

Run: `npx vitest run tests/lib/env.test.ts tests/db/migration-schema.test.ts && npm run typecheck`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git init
git add .
git commit -m "chore: scaffold Next.js core portal, design tokens, and Supabase schema"
```

---

### Task 2: Hidden Admin Gate Auth, Root Recovery & Privilege Guards

**Files:**
- Create: `src/modules/admin-auth/crypto.ts`
- Create: `src/modules/admin-auth/totp.ts`
- Create: `src/modules/admin-auth/session.ts`
- Create: `src/modules/admin-auth/rate-limit.ts`
- Create: `src/modules/admin-auth/service.ts`
- Create: `scripts/seed-root-admin.ts`
- Test: `tests/modules/admin-auth/crypto-and-recovery.test.ts`, `tests/modules/admin-auth/service.test.ts`

**Interfaces:**
- Consumes: `getServerEnv` (`src/lib/env.ts`), `createSupabaseAdminClient` (`src/lib/supabase/admin.ts`).
- Produces:
  - `hashSecret(plain: string): Promise<string>`, `verifySecret(plain: string, stored: string): Promise<boolean>`, `timingSafeEqualText(a: string, b: string): boolean` (`src/modules/admin-auth/crypto.ts`)
  - `generateRecoveryCodes(count?: number): Promise<{ plainCodes: string[]; hashes: string[] }>` (`src/modules/admin-auth/crypto.ts`)
  - `encryptTotpSecret(secret: string, key: string): string`, `decryptTotpSecret(payload: string, key: string): string` (`src/modules/admin-auth/crypto.ts`)
  - `createAdminSessionToken(payload: CoreAdminSession): Promise<string>`, `verifyAdminSessionToken(token: string): Promise<CoreAdminSession | null>`, `getCoreAdminSession(): Promise<CoreAdminSession | null>`, `setAdminSessionCookie(token: string): Promise<void>`, `clearAdminSessionCookie(): Promise<void>` (`src/modules/admin-auth/session.ts`)
  - `createAdminAuthService(repo: AdminAccountRepo, rateLimiter?: LoginRateLimiter)` returning `{ authenticateAdmin, recoverRootAdminPassword, createSubAdmin, toggleSubAdminActive, deleteSubAdmin, resetSubAdminTotp, updateRootRecoveryConfig, changeOwnPassword, enableOwnTotp, disableOwnTotp }` (`src/modules/admin-auth/service.ts`).

- [ ] **Step 1: Write failing tests for crypto, TOTP, Root recovery + 2FA reset, rate limiting, and Root-only privilege enforcement**

Create `tests/modules/admin-auth/crypto-and-recovery.test.ts` testing:
- `hashSecret` + `verifySecret` accepts matching password, rejects wrong password, uses unique random salt.
- `encryptTotpSecret` + `decryptTotpSecret` round-trips secret and fails with wrong key.
- `generateRecoveryCodes(8)` returns 8 unique codes and verifiable hashes.
- `createAdminSessionToken` + `verifyAdminSessionToken` round-trips `{ adminId, username, isRoot }` and rejects tampered/expired tokens.

Create `tests/modules/admin-auth/service.test.ts` (with an in-memory `AdminAccountRepo` fake) testing:
- `authenticateAdmin` succeeds with valid password (and TOTP code when `totpEnabled = true`), fails with wrong TOTP, and blocks after 5 failed attempts via rate limiter.
- `recoverRootAdminPassword` rejects when only 2 of 3 security questions match OR when recovery code is invalid/already used.
- `recoverRootAdminPassword` succeeds when all 3 security questions (case/whitespace normalized) AND 1 unused recovery code match — updates `passwordHash`, marks that recovery code `usedAt`, AND resets `totpEnabled = false` & `totpSecretEncrypted = null` (Review Focus #4).
- `createSubAdmin`, `deleteSubAdmin`, `resetSubAdminTotp`, and `updateRootRecoveryConfig` throw `ForbiddenError` when called by a sub-admin (`isRoot: false`).
- `deleteSubAdmin` and `toggleSubAdminActive` reject targeting a Root Admin (`isRoot: true`).

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/modules/admin-auth/`
Expected: FAIL (modules do not exist).

- [ ] **Step 3: Implement `crypto.ts`, `totp.ts`, `session.ts`, `rate-limit.ts`, `service.ts`, and `scripts/seed-root-admin.ts`**

- Use Node `crypto.scrypt` + `crypto.timingSafeEqual` in `crypto.ts`, AES-256-GCM with random 12-byte IV for TOTP secret encryption, and `jose` HS256 JWT (12h expiry) in `session.ts` with cookie `uet_ai_admin_session` (`httpOnly: true`, `secure: process.env.NODE_ENV === 'production'`, `sameSite: 'lax'`, `path: '/'`).
- Implement `AdminAccountRepo` Supabase adapter alongside injectable repo interface in `service.ts` so unit tests run purely offline without DB credentials.
- Implement `scripts/seed-root-admin.ts` to seed immutable Root Admin from env (`ROOT_ADMIN_USERNAME`, `ROOT_ADMIN_PASSWORD`) and print initial 8 one-time recovery codes once to stdout for offline handover documentation.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/modules/admin-auth/`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/modules/admin-auth scripts/seed-root-admin.ts tests/modules/admin-auth
git commit -m "feat(admin-auth): add isolated hidden admin auth, TOTP 2FA, and root recovery"
```

---

### Task 3: Member Google OAuth Whitelist Verification, Core Session & RBAC Guards

**Files:**
- Create: `src/modules/auth/types.ts`
- Create: `src/modules/auth/redirect.ts`
- Create: `src/modules/auth/member-session.ts`
- Create: `src/modules/auth/guards.ts`
- Create: `src/app/auth/callback/route.ts`
- Create: `src/app/api/auth/logout/route.ts`
- Test: `tests/modules/auth/rbac-and-redirect.test.ts`

**Interfaces:**
- Consumes: `getCoreAdminSession` (`src/modules/admin-auth/session.ts`), `createSupabaseServerClient` (`src/lib/supabase/server.ts`), `createSupabaseAdminClient` (`src/lib/supabase/admin.ts`).
- Produces:
  - `CoreMemberSession`, `CoreAdminSession`, `WHITELIST_REJECT_MESSAGE = 'Email chưa nằm trong danh sách thành viên CLB, vui lòng liên hệ BCN'` (`src/modules/auth/types.ts`)
  - `sanitizeNextPath(input: string | null | undefined): string` (`src/modules/auth/redirect.ts`)
  - `resolveWhitelistedMember(email: string, repo: MemberLookupRepo): Promise<WhitelistCheckResult>` and `getCoreMemberSession(): Promise<CoreMemberSession | null>` (`src/modules/auth/member-session.ts`)
  - `requireInternalViewer()`, `requireActiveMember()`, `requireEditorOrAdmin()`, `requireAdmin()`, `requireRootAdmin()` (`src/modules/auth/guards.ts`) throwing `AuthError(status: 401 | 403, code: string, message: string)`.

- [ ] **Step 1: Write failing tests for open-redirect sanitization, whitelist resolution, and RBAC guards**

Create `tests/modules/auth/rbac-and-redirect.test.ts`:
- `sanitizeNextPath` accepts `/su-kien`, `/dang-ky/seminar-ai`, `/quan-tri/su-kien?tab=internal`; rejects `//evil.com`, `https://evil.com`, `/\evil.com`, `javascript:alert(1)`, empty string → returns `'/'` (Review Focus #1).
- `resolveWhitelistedMember` normalizes `'  Student@VNU.EDU.VN  '` → `'student@vnu.edu.vn'`, returns `{ ok: false, reason: 'not_whitelisted', message: 'Email chưa nằm trong danh sách thành viên CLB, vui lòng liên hệ BCN' }` when missing, returns `{ ok: false, reason: 'locked' }` when `status === 'locked'`, and returns `CoreMemberSession` for `active` and `alumni`.
- Guard checks:
  - `requireInternalViewer` allows `member(active)`, `member(alumni)`, `editor(active)`, and `admin`; rejects `guest` (`401`) and `locked` (`403`).
  - `requireActiveMember` allows `member(active)` and `editor(active)`; rejects `alumni` (`403`) and `guest` (`401`).
  - `requireEditorOrAdmin` allows `editor(active)` and `admin`; rejects `editor(alumni)`, `editor(locked)`, `member(active)`, and `guest` (Review Focus #5).
  - `requireRootAdmin` allows `admin(isRoot: true)`; rejects `admin(isRoot: false)` (`403`).

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/modules/auth/rbac-and-redirect.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `types.ts`, `redirect.ts`, `member-session.ts`, `guards.ts`, OAuth callback, and logout route**

- `src/app/auth/callback/route.ts`: exchanges Supabase OAuth `code` for session, extracts verified email, calls `resolveWhitelistedMember`; if rejected, signs out Supabase session immediately and redirects to `/dang-nhap?error=not_whitelisted` or `/dang-nhap?error=locked`; if allowed, links `auth_user_id` if null and redirects to `sanitizeNextPath(next)`.
- `getCoreMemberSession()` always re-reads live `members` row (role, status, `is_bcn`, `position_label`) by `auth_user_id` / email so revoked/downgraded users lose privileges immediately without waiting for JWT expiry.
- `src/app/api/auth/logout/route.ts`: signs out Supabase session (and optionally clears admin session when requested via separate admin logout route).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/modules/auth/rbac-and-redirect.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/modules/auth src/app/auth src/app/api/auth tests/modules/auth
git commit -m "feat(auth): add Google OAuth whitelist verification, CoreMemberSession, and RBAC guards"
```

---

### Task 4: Private Google Sheets Whitelist Sync Engine & Dual-Method Cron Endpoint

**Files:**
- Create: `src/modules/whitelist-sync/parser.ts`
- Create: `src/modules/whitelist-sync/sheets-client.ts`
- Create: `src/modules/whitelist-sync/sync-service.ts`
- Create: `src/app/api/admin/whitelist/sync/route.ts`
- Create: `src/app/api/cron/sync-whitelist/route.ts`
- Test: `tests/modules/whitelist-sync/sync-service.test.ts`

**Interfaces:**
- Consumes: `getServerEnv` (`src/lib/env.ts`), `timingSafeEqualText` (`src/modules/admin-auth/crypto.ts`), `requireAdmin` (`src/modules/auth/guards.ts`), `createSupabaseAdminClient` (`src/lib/supabase/admin.ts`).
- Produces:
  - `parseWhitelistRows(values: string[][]): ParsedWhitelistMember[]` (`src/modules/whitelist-sync/parser.ts`)
  - `syncWhitelist(deps: WhitelistSyncDeps, options: { triggeredBy: 'manual' | 'cron'; adminId?: string | null }): Promise<WhitelistSyncResult>` (`src/modules/whitelist-sync/sync-service.ts`)
  - `POST /api/admin/whitelist/sync` and `GET|POST /api/cron/sync-whitelist`.

- [ ] **Step 1: Write failing tests for Sheet parser, merge/override rules, fail-safe abort, and cron auth**

Create `tests/modules/whitelist-sync/sync-service.test.ts` testing:
- `parseWhitelistRows` maps Vietnamese headers (`Email`, `Họ tên`, `Vai trò`, `Ban`, `Khóa/Gen`, `Trạng thái`), lowercases emails, maps `'Hoạt động'`→`'active'`, `'Cựu thành viên'`/`'Đã rời'`→`'alumni'`, downgrades `'Admin'` in Sheet to `'member'` (Admin is never granted via Sheet), skips blank email rows, deduplicates duplicate emails (last row wins).
- `syncWhitelist` inserts new members, updates profile fields (`full_name`, `department`, `generation`), preserves `role`/`position_label`/`is_bcn` when `role_override = true`, preserves `status` when `status_override = true` or `status === 'locked'`, and soft-locks missing `active` members (`status_override = false`) to `alumni` without deleting rows.
- When Google Sheets returns 0 valid rows or throws an API error, `syncWhitelist` aborts with 0 DB mutations and records `status: 'failed'` in `whitelist_sync_logs` (Review Focus #3).
- Cron handler verifies `Authorization: Bearer ${CRON_SECRET}` on both `GET` and `POST`, returning `401` on missing/wrong token.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/modules/whitelist-sync/sync-service.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `parser.ts`, `sheets-client.ts`, `sync-service.ts`, and API routes**

- `sheets-client.ts`: authenticates with `google.auth.JWT` using `GOOGLE_SERVICE_ACCOUNT_EMAIL` + unescaped `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` (`replace(/\\n/g, '\n')`) and read-only scope `https://www.googleapis.com/auth/spreadsheets.readonly`. Never returns raw Sheet ID or member email lists to non-admin callers.
- Implement `src/app/api/admin/whitelist/sync/route.ts` (`POST`, guarded by `requireAdmin`) and `src/app/api/cron/sync-whitelist/route.ts` (shared handler exported for both `GET` and `POST`, guarded by timing-safe `Bearer ${CRON_SECRET}`).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/modules/whitelist-sync/sync-service.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/modules/whitelist-sync src/app/api/admin/whitelist src/app/api/cron tests/modules/whitelist-sync
git commit -m "feat(whitelist): add private Google Sheets sync engine and GET/POST cron endpoint"
```

---

### Task 5: Media WebP Compression Pipeline & Dual-Bucket Storage Service

**Files:**
- Create: `src/modules/media/compress.ts`
- Create: `src/modules/media/storage.ts`
- Create: `src/app/api/cms/media/upload/route.ts`
- Test: `tests/modules/media/media-pipeline.test.ts`

**Interfaces:**
- Consumes: `requireEditorOrAdmin` (`src/modules/auth/guards.ts`), `createSupabaseAdminClient` (`src/lib/supabase/admin.ts`).
- Produces:
  - `compressImageToWebp(input: Buffer, options?: { maxWidth?: number; quality?: number }): Promise<{ buffer: Buffer; width: number; height: number; contentType: 'image/webp' }>` (`src/modules/media/compress.ts`)
  - `StorageMediaRef = { bucket: 'public-media' | 'internal-media'; path: string }`
  - `uploadMediaAsset(params: { fileBuffer: Buffer; folder: string; visibility: 'public' | 'internal' }, client?): Promise<{ ref: StorageMediaRef; publicUrl: string | null }>` (`src/modules/media/storage.ts`)
  - `resolveMediaUrl(refOrUrl: string | null, opts: { allowInternal: boolean }, client?): Promise<string | null>` (`src/modules/media/storage.ts`)
  - `migrateMediaVisibility(paths: string[], from: 'public' | 'internal', to: 'public' | 'internal', client?): Promise<Record<string, string>>` (`src/modules/media/storage.ts`)
  - `POST /api/cms/media/upload`.

- [ ] **Step 1: Write failing tests for WebP compression, SVG rejection, dual-bucket routing, signed URLs, and visibility migration**

Create `tests/modules/media/media-pipeline.test.ts`:
- Generates a 2400×1200 PNG buffer with `sharp`, calls `compressImageToWebp`, asserts output format is `webp` and `width <= 1600`.
- Rejects raw SVG (`<svg><script>alert(1)</script></svg>`) and non-image buffers with `400` validation error.
- `uploadMediaAsset` with `visibility: 'internal'` uploads to `internal-media` and returns `publicUrl: null` with canonical `internal-media:<path>` storage ref; `visibility: 'public'` uploads to `public-media`.
- `resolveMediaUrl('internal-media:events/poster.webp', { allowInternal: false })` returns `null` without calling Storage; with `allowInternal: true` calls `createSignedUrl(path, 3600)`.
- `migrateMediaVisibility` copies files from `public-media` to `internal-media` (and vice versa), deletes old copies, and returns updated ref map (Review Focus #2).

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/modules/media/media-pipeline.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `compress.ts`, `storage.ts`, and `POST /api/cms/media/upload`**

- Limit upload size to 10MB; validate real image metadata via `sharp(input).metadata()` allowing only `jpeg`, `png`, `webp`, `avif`, `gif` (strictly rejecting `svg` to prevent XSS); auto-orient, resize `withoutEnlargement: true` with `maxWidth = 1600`, convert to `webp({ quality: 82 })`.
- Store internal assets using canonical prefix `internal-media:<objectPath>` so `resolveMediaUrl` deterministically knows when to generate a 3600s signed URL vs. returning a public URL.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/modules/media/media-pipeline.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/modules/media src/app/api/cms/media tests/modules/media
git commit -m "feat(media): add WebP compression and dual public/internal storage service"
```

---

### Task 6: Markdown + KaTeX + Shiki + TOC Renderer & Shared UI Shell

**Files:**
- Create: `src/modules/content/markdown.ts`
- Create: `src/components/brand/ClubLogo.tsx`
- Create: `src/components/layout/SiteHeader.tsx`
- Create: `src/components/layout/SiteFooter.tsx`
- Create: `src/components/content/MarkdownArticle.tsx`
- Create: `src/components/ui/BentoCard.tsx`
- Test: `tests/modules/content/markdown.test.ts`

**Interfaces:**
- Consumes: `CoreMemberSession` (`src/modules/auth/types.ts`).
- Produces:
  - `TocHeading = { id: string; text: string; level: 2 | 3 }`
  - `renderAcademicMarkdown(markdown: string): Promise<{ html: string; headings: TocHeading[] }>` (`src/modules/content/markdown.ts`)
  - Shared UI components: `<ClubLogo />`, `<SiteHeader member={...} />`, `<SiteFooter settings={...} />`, `<MarkdownArticle html={...} headings={...} />`, `<BentoCard />`.

- [ ] **Step 1: Write failing tests for Markdown rendering, KaTeX math, Shiki code blocks, TOC extraction, and XSS sanitization**

Create `tests/modules/content/markdown.test.ts`:
- Renders inline `$E = mc^2$` and display `$$\sum_{i=1}^n x_i$$` into KaTeX markup (`class="katex"`).
- Extracts `h2` and `h3` Vietnamese headings (`## Giới thiệu mô hình`, `### Bước 1`) into `headings` with URL-safe `id`s matching rendered heading `id` attributes.
- Highlights fenced ```python``` code blocks cleanly.
- Strips `<script>alert(1)</script>`, `<img src=x onerror=alert(1)>`, and `[click](javascript:alert(1))`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/modules/content/markdown.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `markdown.ts` and shared layout/brand/reading components**

- `SiteHeader.tsx`: exactly 5 public navigation links (`Trang chủ` `/`, `Giới thiệu` `/gioi-thieu`, `Sự kiện` `/su-kien`, `Dự án` `/du-an`, `Đối tác` `/doi-tac`), right-aligned `Đăng nhập` button (or member pill + `Quản trị` link when `member?.role === 'editor' && member.status === 'active'` + Đăng xuất), responsive mobile drawer with >=44px touch targets. Never link `${ADMIN_GATE_PATH}`.
- `MarkdownArticle.tsx`: enforces `max-w-[740px]` (within `680px–760px`), `#1E293B` text on `#FFFFFF`/`#F8FAFC`, sticky desktop TOC rail, collapsible mobile TOC.
- `ClubLogo.tsx`: single-source brand logo component (SVG placeholder + wordmark `UET AI`) using `--brand-primary` token so dropping in the final UET AI logo is a 1-file change.

- [ ] **Step 4: Run tests and typecheck**

Run: `npx vitest run tests/modules/content/markdown.test.ts && npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/modules/content src/components tests/modules/content
git commit -m "feat(ui): add KaTeX/Shiki/TOC markdown renderer and Minimalist+Bento shell"
```

---

### Task 7: Event Core Domain, Dynamic QR, Redirect Route & Event APIs

**Files:**
- Create: `src/modules/events/types.ts`
- Create: `src/modules/events/schemas.ts`
- Create: `src/modules/events/qr.ts`
- Create: `src/modules/events/calendar.ts`
- Create: `src/modules/events/repository.ts`
- Create: `src/app/api/events/route.ts`
- Create: `src/app/api/events/[slug]/route.ts`
- Create: `src/app/api/cms/events/route.ts`
- Create: `src/app/api/cms/events/[id]/route.ts`
- Create: `src/app/api/cms/events/[id]/qr/route.ts`
- Create: `src/app/dang-ky/[slug]/route.ts`
- Test: `tests/modules/events/events-and-qr.test.ts`

**Interfaces:**
- Consumes: `getCoreMemberSession`, `requireEditorOrAdmin` (`src/modules/auth/*`), `resolveMediaUrl`, `migrateMediaVisibility` (`src/modules/media/storage.ts`), `getServerEnv` (`src/lib/env.ts`).
- Produces:
  - `EventRecord`, `EventResource`, `EventDetailDto`, `computeEventTimeBadge(event, now): 'Sắp diễn ra' | 'Đang diễn ra' | 'Đã kết thúc'` (`src/modules/events/types.ts`)
  - `buildDynamicQrUrl(appUrl: string, slug: string): string`, `generateQrSvg(url: string): Promise<string>`, `generateQrPngBuffer(url: string): Promise<Buffer>` (`src/modules/events/qr.ts`)
  - `buildGoogleCalendarUrl(event: { title: string; startAt: string; endAt?: string | null; location?: string | null; summary?: string | null }): string` (`src/modules/events/calendar.ts`)
  - `listEventsForViewer`, `getEventBySlugForViewer`, `resolveRegistrationRedirect`, `upsertEvent`, `deleteEvent` (`src/modules/events/repository.ts`)
  - API routes `/api/events`, `/api/events/[slug]`, `/api/cms/events`, `/api/cms/events/[id]`, `/api/cms/events/[id]/qr`, and Dynamic QR redirect `/dang-ky/[slug]`.

- [ ] **Step 1: Write failing tests for visibility filtering, Dynamic QR, alumni/guest redirect rules, and visibility image migration**

Create `tests/modules/events/events-and-qr.test.ts`:
- `listEventsForViewer` hides `draft` events from everyone on public routes and hides `internal` events from unauthenticated guests; shows `internal` events to `active` and `alumni` members.
- `getEventBySlugForViewer` returns `null` for `internal` event when `viewer === null`; strips `event_resources` with `visibility === 'internal'` when `viewer === null`; omits Recap fields until `lifecycleStatus === 'ended'`.
- `resolveRegistrationRedirect`:
  - Public `open` event: increments `registration_clicks` and returns `{ action: 'redirect', targetUrl }`.
  - Internal `open` event + guest (`viewer === null`): returns `{ action: 'login', targetUrl: '/dang-nhap?next=%2Fdang-ky%2Fseminar-1' }` without incrementing clicks or leaking event fields.
  - Internal `open` event + `alumni`: returns `{ action: 'forbidden', message: 'Hoạt động chỉ dành cho thành viên đang hoạt động' }` without incrementing clicks (Review Focus #5).
  - Internal `open` event + `active` member: increments clicks and redirects to `registration_url` (accepting `https://...` or internal `/events/...`, rejecting `javascript:` URLs).
- `generateQrSvg` and `generateQrPngBuffer` produce valid SVG (`<svg`) and PNG magic bytes encoding `${APP_URL}/dang-ky/${slug}`.
- `buildGoogleCalendarUrl` outputs valid `https://calendar.google.com/calendar/render?action=TEMPLATE...` URL.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/modules/events/events-and-qr.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement Event Core modules, API endpoints, and `/dang-ky/[slug]` redirect**

- When `upsertEvent` detects `visibility` changed (`public` ↔ `internal`), invoke `migrateMediaVisibility` for `cover_image_url` and `recap_gallery_json` paths before saving updated refs.
- Validate `registration_url` via Zod: must be `https://...`, `http://...`, or an internal plugin path `/events/...`.
- `GET /api/cms/events/[id]/qr?format=png|svg`: requires `editor(active)` or `admin`; returns downloadable `Content-Disposition: attachment; filename="qr-<slug>.<ext>"`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/modules/events/events-and-qr.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/modules/events src/app/api/events src/app/api/cms/events src/app/dang-ky tests/modules/events
git commit -m "feat(events): add Event Core, Dynamic QR PNG/SVG, internal gating, and Google Calendar"
```

---

### Task 8: Projects, Game Showcase, Club Settings, Org, FAQ & Partners Domain & CMS APIs

**Files:**
- Create: `src/modules/projects/schemas.ts`, `src/modules/projects/repository.ts`
- Create: `src/modules/club/schemas.ts`, `src/modules/club/repository.ts`
- Create: `src/app/api/cms/projects/route.ts`, `src/app/api/cms/projects/[id]/route.ts`
- Create: `src/app/api/cms/club-settings/route.ts`
- Create: `src/app/api/cms/org-members/route.ts`, `src/app/api/cms/org-members/[id]/route.ts`
- Create: `src/app/api/cms/faqs/route.ts`, `src/app/api/cms/faqs/[id]/route.ts`
- Create: `src/app/api/cms/partners/route.ts`, `src/app/api/cms/partners/[id]/route.ts`
- Test: `tests/modules/projects/projects-and-club.test.ts`

**Interfaces:**
- Consumes: `requireEditorOrAdmin` (`src/modules/auth/guards.ts`), `createSupabaseAdminClient` (`src/lib/supabase/admin.ts`).
- Produces:
  - `ProjectCategory = 'ai_project' | 'research' | 'award' | 'game'`
  - `listPublicProjects(filter?: { category?: ProjectCategory; year?: number; featuredOnly?: boolean })`, `getAvailableProjectCategories()`, `getPublicProjectBySlug(slug: string)`, `upsertProject`, `deleteProject` (`src/modules/projects/repository.ts`)
  - `getClubSettings()`, `updateClubSettings`, `listActiveOrgMembers()`, `listPublishedFaqs()`, `listActivePartners()`, plus CMS CRUD helpers (`src/modules/club/repository.ts`).

- [ ] **Step 1: Write failing tests for project filtering, Conditional Rendering category helpers, and CMS RBAC**

Create `tests/modules/projects/projects-and-club.test.ts`:
- `getAvailableProjectCategories` omits any category with 0 published items (Conditional Rendering).
- `listPublicProjects` filters out `is_published = false`, supports filtering by `category` (`ai_project`, `research`, `award`, `game`) and `year`, and orders featured/newest first.
- `projectSchema` validates `demo_or_play_url`, `repo_url`, `paper_url` reject `javascript:` schemes and require `demo_or_play_url` when `category === 'game'`.
- CMS write routes return `401`/`403` for guests, `member`, and `editor(alumni)`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/modules/projects/projects-and-club.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `projects` and `club` repositories, schemas, and `/api/cms/*` route handlers**

- Ensure all `/api/cms/*` mutations call `requireEditorOrAdmin()` before touching Supabase.
- Ensure `getClubSettings()` gracefully falls back to default UET AI tagline/pillars if seed row hasn't been customized yet.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/modules/projects/projects-and-club.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/modules/projects src/modules/club src/app/api/cms tests/modules/projects
git commit -m "feat(cms-data): add projects/games, club settings, org, FAQ, and partners APIs"
```

---

### Task 9: Public & Internal App Pages, Conditional Rendering & SEO

**Files:**
- Create: `src/app/page.tsx`
- Create: `src/app/gioi-thieu/page.tsx`
- Create: `src/app/su-kien/page.tsx`
- Create: `src/app/su-kien/[slug]/page.tsx`
- Create: `src/app/du-an/page.tsx`
- Create: `src/app/du-an/[slug]/page.tsx`
- Create: `src/app/doi-tac/page.tsx`
- Create: `src/app/dang-nhap/page.tsx`
- Create: `src/app/sitemap.ts`, `src/app/robots.ts`
- Test: `tests/app/conditional-rendering-and-seo.test.ts`

**Interfaces:**
- Consumes: `getCoreMemberSession` (`src/modules/auth/member-session.ts`), Event/Project/Club repositories (`Tasks 7–8`), `renderAcademicMarkdown`, `SiteHeader`, `SiteFooter`, `MarkdownArticle`, `BentoCard` (`Task 6`).
- Produces: Complete user-facing pages for all 5 public navigation sections + internal event experience + OAuth login + SEO/OpenGraph/sitemap/robots.

- [ ] **Step 1: Write failing tests for Conditional Rendering rules, sitemap exclusion of internal/admin routes, and alumni event CTA logic**

Create `tests/app/conditional-rendering-and-seo.test.ts`:
- Tests helper `buildPublicSitemapEntries({ publicEvents, projects, appUrl })` ensures only `visibility === 'public'` events (`open`/`ended`) and published projects appear, never `internal` events, never `/quan-tri`, never `ADMIN_GATE_PATH`.
- Tests `buildEventCtaState(event, viewer)` returns `{ mode: 'disabled', notice: 'Hoạt động chỉ dành cho thành viên đang hoạt động' }` for `alumni` on `internal` event, `{ mode: 'active', href: '/dang-ky/<slug>' }` for `active` member on `internal` event, and `{ mode: 'hidden' }` when `registrationUrl` is null or event is `ended`.
- Tests `computeVisibleHomeBlocks({ stats, events, featuredProjects, games, partners })` omits any block with 0 items.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/app/conditional-rendering-and-seo.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement all public & internal pages + `sitemap.ts` + `robots.ts`**

- `src/app/page.tsx`: Hero with UET AI tagline + quick CTAs (*Giới thiệu*, *Sự kiện mới nhất*, *Đăng nhập thành viên*), dynamic Recruitment Banner (only when `recruitment_enabled === true`), Bento Grid (3–4 stats, latest events, featured projects, **Thư viện Trò chơi** shortcut card). Strictly omit empty sections.
- `src/app/gioi-thieu/page.tsx`: Mission & Tagline, 3 horizontal Bento Pillars (*Nghiên cứu Khoa học · Thực chiến Dự án & Cuộc thi · Chia sẻ Tri thức Cộng đồng*), Org Structure (`BCN`, `Các ban`, `Cố vấn`), FAQ accordion (*Hỏi đáp định hướng*), conditional highlight counts/cards, bottom CTA (Fanpage + Email).
- `src/app/su-kien/page.tsx`: Filter by status/tag + search; when `member !== null`, expose `Sự kiện nội bộ` tab/badge; guests never receive internal events in SSR props.
- `src/app/su-kien/[slug]/page.tsx`: `generateMetadata` returns Open Graph tags for `public` events and `{ robots: { index: false, follow: false } }` + `notFound()` when `internal` event is accessed by guest. Renders Minimalist layout (`MarkdownArticle`), Add to Google Calendar button, Speakers, Timeline, Dynamic QR card, alumni disabled notice, and `Recap` + filtered Google Drive links when `lifecycle_status === 'ended'`.
- `src/app/du-an/page.tsx` & `[slug]/page.tsx`: Conditional tabs (`Dự án AI`, `Nghiên cứu`, `Giải thưởng`, `Trò chơi`) + year filter; Game cards display thumbnail, title, 1–2 line summary, authors, and **"Chơi ngay"** button (`target="_blank" rel="noopener noreferrer"`).
- `src/app/doi-tac/page.tsx`: Conditional partner logo grid + partnership models + static contact info (Email, Fanpage, GitHub, Address).
- `src/app/dang-nhap/page.tsx`: Google OAuth login button preserving `sanitizeNextPath(searchParams.next)`, displaying exact Vietnamese error alert for `not_whitelisted` and `locked`.

- [ ] **Step 4: Run tests and verify Next.js build compiles cleanly**

Run: `npx vitest run tests/app/conditional-rendering-and-seo.test.ts && npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/app tests/app
git commit -m "feat(pages): implement public storefront, internal event views, conditional rendering, and SEO"
```

---

### Task 10: Editor CMS (`/quan-tri`) & Hidden Admin Portal (`/${ADMIN_GATE_PATH}`)

**Files:**
- Create: `src/app/quan-tri/layout.tsx`, `src/app/quan-tri/page.tsx`, `src/app/quan-tri/su-kien/page.tsx`, `src/app/quan-tri/du-an/page.tsx`, `src/app/quan-tri/cau-hinh/page.tsx`
- Create: `src/components/cms/EventEditorForm.tsx`, `src/components/cms/ProjectEditorForm.tsx`, `src/components/cms/ClubConfigManager.tsx`, `src/components/cms/ImageUploader.tsx`
- Create: `src/app/[adminGate]/layout.tsx`, `src/app/[adminGate]/page.tsx`, `src/app/[adminGate]/recovery/page.tsx`, `src/app/[adminGate]/dashboard/page.tsx`
- Create: `src/app/api/admin/auth/login/route.ts`, `src/app/api/admin/auth/logout/route.ts`, `src/app/api/admin/auth/recovery/route.ts`, `src/app/api/admin/auth/security/route.ts`
- Create: `src/app/api/admin/members/route.ts`, `src/app/api/admin/members/[id]/route.ts`
- Create: `src/app/api/admin/accounts/route.ts`, `src/app/api/admin/accounts/[id]/route.ts`
- Test: `tests/modules/admin-portal/admin-api-rbac.test.ts`

**Interfaces:**
- Consumes: `requireEditorOrAdmin`, `requireAdmin`, `requireRootAdmin` (`src/modules/auth/guards.ts`), `admin-auth` service (`Task 2`), `syncWhitelist` (`Task 4`), CMS APIs (`Tasks 5, 7, 8`).
- Produces: Complete Editor CMS UI (`/quan-tri/*`) and Hidden Admin Gate UI + APIs (`/${ADMIN_GATE_PATH}/*`, `/api/admin/**`).

- [ ] **Step 1: Write failing tests for hidden gate matching, admin member management overrides, and Root-only sub-admin API enforcement**

Create `tests/modules/admin-portal/admin-api-rbac.test.ts`:
- `isMatchingAdminGateSegment('system-gate-admin', env)` returns `true`; `'admin'` or `'wp-admin'` returns `false` (route triggers `notFound()`).
- `GET /api/admin/members` returns `401` for guest and `403` for `member`/`editor` (ensuring member email list never leaks to non-admins).
- `PATCH /api/admin/members/[id]` updates `role`, `role_override`, `position_label`, `is_bcn`, `status`, `status_override` — and supports `resetOverrides: true` ("Đồng bộ lại theo Sheet") clearing `role_override = false` and `status_override = false`.
- `POST /api/admin/accounts` and `DELETE /api/admin/accounts/[id]` return `403` for sub-admin (`isRoot: false`) and succeed for Root Admin (`isRoot: true`).

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/modules/admin-portal/admin-api-rbac.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement Editor CMS UI, Hidden Admin Gate pages, and `/api/admin/*` endpoints**

- `src/app/quan-tri/layout.tsx`: enforces `requireEditorOrAdmin()`, sets `robots: { index: false, follow: false }`, clean sidebar linking *Tổng quan*, *Sự kiện*, *Dự án & Trò chơi*, *Cấu hình CLB*.
- `EventEditorForm.tsx`: full CRUD form for Events (visibility `public`/`internal`, lifecycle `draft`/`open`/`ended`, WebP poster upload via `ImageUploader`, Markdown editor with LaTeX/Code preview, speakers/timeline editors, Dynamic QR preview + **Tải QR PNG** / **Tải QR SVG** buttons + click count display, Recap Markdown + Recap gallery upload + Drive resource list with per-link `public`/`internal` visibility).
- `ClubConfigManager.tsx`: edit Hero tagline, Mission, 3 Pillars, Stats, Recruitment banner toggle & URL, Org Members (BCN/Ban/Cố vấn), FAQs, Partners, and static Contact info.
- `src/app/[adminGate]/layout.tsx`: checks `params.adminGate === env.ADMIN_GATE_SEGMENT` (otherwise `notFound()`), sets `robots: { index: false, follow: false }`.
- `src/app/[adminGate]/dashboard/page.tsx`: guarded by `requireAdmin()`, with tabs:
  1. **Đồng bộ Whitelist & Thành viên**: nút **"Đồng bộ danh sách"** + lịch sử sync (`whitelist_sync_logs`) + bảng thành viên hỗ trợ tìm kiếm, gán `editor`, nhập `position_label` tự do, bật/tắt cờ `is_bcn`, đổi `status` (`active`/`alumni`/`locked`, tự bật `status_override`), và nút *"Đồng bộ lại theo Sheet"*.
  2. **Bảo mật & Tài khoản**: đổi mật khẩu & bật/tắt TOTP 2FA cá nhân; **chỉ hiển thị cho Root Admin (`isRoot === true`)**: cấu hình 3 câu hỏi bảo mật + sinh 8 mã khôi phục offline (chỉ hiển thị plain text 1 lần để in/lưu), và quản lý Admin phụ (tạo / khóa / xóa / reset 2FA).

- [ ] **Step 4: Run tests and typecheck**

Run: `npx vitest run tests/modules/admin-portal/admin-api-rbac.test.ts && npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/app/quan-tri src/app/\[adminGate\] src/app/api/admin src/components/cms tests/modules/admin-portal
git commit -m "feat(admin-cms): add Editor CMS and isolated Hidden Admin Portal"
```

---

### Task 11: Plugin Contract, Dockerfile, Handover Checklist & Full Verification

**Files:**
- Create: `src/modules/plugins/index.ts`
- Create: `src/app/events/[slug]/layout.tsx`
- Create: `Dockerfile`, `.dockerignore`
- Create: `docs/HANDOVER.md`
- Test: `tests/modules/plugins/plugin-contract.test.ts`

**Interfaces:**
- Consumes: `getCoreMemberSession` (`src/modules/auth/member-session.ts`), `getCoreAdminSession` (`src/modules/admin-auth/session.ts`), `CoreMemberSession`, `CoreAdminSession`.
- Produces:
  - Stable plugin SDK barrel `src/modules/plugins/index.ts` for Milestone 2 (`/events/logo-contest`)
  - Portable `Dockerfile` (multi-stage Node 24 Alpine running Next.js standalone)
  - `docs/HANDOVER.md` covering club shared-email policy, Google Cloud OAuth & Private Sheets Service Account setup, Supabase RLS/buckets setup, Root Admin + offline recovery checklist, Vercel/VPS deployment, and Editor operational guide.

- [ ] **Step 1: Write failing test verifying Plugin-ready session contract for Milestone 2**

Create `tests/modules/plugins/plugin-contract.test.ts`:
- Imports `{ getCoreMemberSession, getCoreAdminSession, canJoinInternalEvent }` from `@/modules/plugins`.
- Asserts `canJoinInternalEvent` returns `true` for `member(active)` and `editor(active)`, and `false` for `null`, `alumni`, and `locked`.
- Asserts `CoreMemberSession` shape exposes `userId`, `email`, `fullName`, `role`, `status`, `isBcn`, `positionLabel`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/modules/plugins/plugin-contract.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `src/modules/plugins/index.ts`, `/events/[slug]/layout.tsx`, `Dockerfile`, `.dockerignore`, and `docs/HANDOVER.md`**

- `Dockerfile`: multi-stage build (`node:24-alpine`), installs deps, builds standalone Next.js output, runs as non-root `nextjs` user on port `3000`.
- `docs/HANDOVER.md`: structured Vietnamese handover guide covering every item in Spec Section 5.8 and original Section 6.2 (club shared email rule, Root Admin + 3 security questions + 8 offline recovery codes protocol, Google Cloud OAuth + Private Google Sheets Viewer sharing for Service Account, Supabase migrations + Storage buckets, Vercel Cron + VPS Docker migration, and yearly term checklist).

- [ ] **Step 4: Run full verification suite (unit tests + typecheck + production build)**

Run: `npx vitest run && npm run typecheck && npm run build`
Expected: All tests PASS, 0 TypeScript errors, Next.js production build succeeds.

- [ ] **Step 5: Commit**

```bash
git add src/modules/plugins src/app/events Dockerfile .dockerignore docs/HANDOVER.md tests/modules/plugins
git commit -m "feat(core): add plugin SDK contract, standalone Dockerfile, and term handover checklist"
```
