# Milestone 2 — `/events/logo-contest` Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the self-contained, reusable (`contest_slug`) 2-round anonymous Logo Contest event plugin at `/events/logo-contest` with strict backend anonymity, BCN sub-admin operations + Admin safeguard, SVG XSS sanitization, 70/30 scoring, 24h tie-break, and Read-only Archive.

**Architecture:** Modular monolith plugin under `src/modules/logo-contest/`, dedicated Next.js App Router pages at `src/app/events/logo-contest/` and API endpoints at `src/app/api/events/logo-contest/**`, backed by an isolated migration `supabase/migrations/0002_logo_contest.sql` (RLS deny-all for client roles; all reads/writes via server `service_role`) and private `internal-media` storage under `logo-contest/<slug>/`. Inherits auth/roles exclusively via Core Plugin SDK (`src/modules/plugins/index.ts`) and links back to Core Event Hub via `core_event_slug` without modifying Core tables.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript, Tailwind CSS v4, Supabase PostgreSQL + Storage (`internal-media`), `sharp`, `zod`, `lucide-react`, Vitest.

**Spec:** [2026-12-02-logo-contest-design.md](file:///d:/CN12_2024_2028/CLB_AI/web-re/docs/superpowers/specs/2026-12-02-logo-contest-design.md)

---

## Global Constraints

- **Zero Core schema changes:** Do not modify `0001_core_schema.sql` or any of the 11 Core tables.
- **Core Plugin SDK boundary:** Read sessions exclusively via `getCoreMemberSession`, `getCoreAdminSession`, `canJoinInternalEvent`, `canScoreAsBcn` from `@/modules/plugins`.
- **Strict backend anonymity before `published`:** No API response or SSR payload before `phase === 'published'` may expose `author_member_id`, `authorMemberId`, `authorName`, `authorEmail`, or original upload filenames; only `isOwnSubmission: boolean` is returned to the owner.
- **Dual-session rule:** When both `admin` and `member` cookies exist in the same browser, participant actions use `member` (`active`), ops actions allow `admin || isBcn`, and all self-conflict guards check `author_member_id !== member.userId`.
- **Forward-only 9-phase state machine:** `draft` → `r1_submission` → `r1_voting` → (`r1_tiebreak` →) `r2_supplement` → `r2_voting` → `r2_locked` → (`final_tiebreak` →) `published`.
- **Safe media & SVG handling:** Images must be PNG/JPEG, `<= 10MB`, exact 1:1 (`width === height >= 1024`), EXIF stripped, WebP `<= 1600px`. SVGs must be UTF-8 XML `<= 2MB`, strictly allowlist-sanitized, never rendered inline in the browser, and downloaded only by BCN/Admin with `Content-Type: application/octet-stream`, `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: sandbox`.
- **Vietnamese UI & Light Mode design system:** `#FFFFFF` / `#F8FAFC` / `#1E293B` / `#475569` / `#E2E8F0`, `--brand-primary: #0284C7`, mobile-first `>= 44px` tap targets, `robots: { index: false, follow: false }`.
- **Verification before completion:** Every task passes its Vitest suite; final verification runs `npx vitest run`, `npm run typecheck`, and `npm run build` with 0 errors.

## Review Focus

1. **Anonymity leak across non-published payloads:** Deep-inspect serialized JSON from workspace, screening, ops, and audit logs across all non-published phases to verify zero author identity keys/values leak and `isOwnSubmission` is accurate per viewer. *(Pinned in Task 2 & Task 4 tests.)*
2. **Disguised / XSS / XXE `.svg` & invalid/EXIF images:** Verify PNG renamed to `.svg`, `<script>`, `onload=`, `<foreignObject>`, `javascript:`, external `<image href="https://...">`, and `<!DOCTYPE>`/`<!ENTITY>` payloads are rejected or sanitized cleanly; verify non-square (`1024×1023`), undersized (`800×800`), and EXIF-tagged images behave per spec. *(Pinned in Task 3 tests.)*
3. **Dual-session conflict-of-interest bypass:** Verify a user with BOTH `admin` and `member` (`isBcn` or regular) cookies can participate as a member, yet receives `403` if attempting to screen, disqualify, tie-break, vote on, or score their own submission. *(Pinned in Task 1 & Task 4 tests.)*
4. **R1 cutoff & R2 scoring boundary math:** Verify 9 vs 10 unique approved authors (counting distinct authors, not submission count -> Top 5 vs Top 8), exact cutoff ties, `max(V) = 0`, `N_i = 0`, `round2` tie detection at #1, and overdue disqualification when 0 reserves remain (allowed down to 1 finalist, blocked at 1). *(Pinned in Task 2 & Task 4 tests.)*
5. **Post-publish immutability, `alumni` boundary & 24h tie-break hard cutoff:** Verify all write endpoints return `409` once `published`; `alumni` receives `403` during `draft..final_tiebreak` and read-only `200` on `published`; `final_tiebreak` rejects votes after `tiebreak_ends_at` even before manual close. *(Pinned in Task 4, Task 5 & Task 6 tests.)*

---

## File Map

| File | Responsibility |
| :--- | :--- |
| `supabase/migrations/0002_logo_contest.sql` | 5 `logo_contest_*` tables, constraints, triggers, deny-all RLS, `service_role` grants, `'logo-contest'` seed |
| `src/modules/logo-contest/types.ts` | Domain types, phase enum, 5 screening rules, Zod schemas, `LogoContestError` |
| `src/modules/logo-contest/auth.ts` | Dual-session viewer resolver & RBAC/conflict-of-interest guards |
| `src/modules/logo-contest/rules.ts` | Shuffling, `#01..#NN` assignment, R1 cutoff/tie detection, R2 70/30 scoring, strict DTO mappers |
| `src/modules/logo-contest/media.ts` | 1:1 `>=1024` EXIF-stripping image validator/compressor, strict XML/SVG allowlist sanitizer, `internal-media` storage helpers |
| `src/modules/logo-contest/repository.ts` | `LogoContestRepo` interface + Supabase `service_role` repository implementation |
| `src/modules/logo-contest/service.ts` | State machine transitions, submission/screening/voting/supplement/scoring/tiebreak/publish use-cases & audit logging |
| `src/app/api/events/logo-contest/_helpers.ts` | Shared API error mapper, viewer loader, `no-store` JSON responses |
| `src/app/api/events/logo-contest/route.ts` | `GET` workspace, `PATCH` contest config |
| `src/app/api/events/logo-contest/submissions/route.ts` | `POST` create submission (`multipart/form-data`) |
| `src/app/api/events/logo-contest/submissions/[id]/route.ts` | `PATCH` edit/resubmit, `DELETE` withdraw |
| `src/app/api/events/logo-contest/submissions/[id]/screen/route.ts` | `POST` BCN/Admin approve/reject |
| `src/app/api/events/logo-contest/submissions/[id]/supplement/route.ts` | `POST` upload meaning + `.svg` |
| `src/app/api/events/logo-contest/submissions/[id]/supplement/review/route.ts` | `POST` request SVG/meaning revision |
| `src/app/api/events/logo-contest/submissions/[id]/disqualify/route.ts` | `POST` overdue disqualification & auto/tie promotion |
| `src/app/api/events/logo-contest/submissions/[id]/svg/route.ts` | `GET` safe attachment-only SVG download (BCN/Admin) |
| `src/app/api/events/logo-contest/votes/route.ts` | `POST` cast/toggle R1, R2, or Tie-break vote |
| `src/app/api/events/logo-contest/scores/route.ts` | `POST` upsert BCN 0–10 score |
| `src/app/api/events/logo-contest/phase/route.ts` | `POST` phase transition, R1 tiebreak resolution, tiebreak extend/resolve, publish |
| `src/app/events/logo-contest/layout.tsx` | Authenticated plugin layout with active-phase `alumni` gate & `noindex` metadata |
| `src/app/events/logo-contest/page.tsx` | SSR entry page loading initial workspace |
| `src/components/logo-contest/LogoContestClient.tsx` | Top-level interactive shell, stepper, countdown, tabs, lightbox, toasts |
| `src/components/logo-contest/ContestStageView.tsx` | Phase-specific main view (R1 grid, R2 voting/scoring cards, Tiebreak, Published Archive) |
| `src/components/logo-contest/MySubmissionsTab.tsx` | Author submissions manager (<=3), resubmit, withdraw, R2 supplement form |
| `src/components/logo-contest/ScreeningTab.tsx` | Anonymous BCN/Admin screening queue + 5 hard rules checklist |
| `src/components/logo-contest/OperationsTab.tsx` | BCN/Admin phase controls, config, R1 tiebreak, R2 SVG review/disqualify, R2 lock/tally, audit log |

---

### Task 1: Database Migration, Domain Types & Dual-Session Auth Guards

**Files:**
- Create: `supabase/migrations/0002_logo_contest.sql`
- Create: `src/modules/logo-contest/types.ts`
- Create: `src/modules/logo-contest/auth.ts`
- Test: `tests/modules/logo-contest/auth-and-schema.test.ts`

**Interfaces:**
- Consumes: `getCoreMemberSession`, `getCoreAdminSession`, `canJoinInternalEvent`, `canScoreAsBcn`, `CoreMemberSession`, `CoreAdminSession` from `@/modules/plugins`.
- Produces:
  - `ContestPhase`, `ScreeningStatus`, `R2Status`, `SupplementStatus`, `VoteRound`, `LogoContestError` (status `400 | 401 | 403 | 404 | 409`), `SCREENING_HARD_RULES`, Zod schemas (`contestConfigSchema`, `submissionTitleSchema`, `screeningDecisionSchema`, `supplementMeaningSchema`, `supplementRevisionSchema`, `bcnScoreSchema`, `voteActionSchema`, `phaseActionSchema`) in `src/modules/logo-contest/types.ts`.
  - `LogoContestViewer = { admin: CoreAdminSession | null; member: CoreMemberSession | null }`, `ContestOperator = { actorType: 'admin' | 'bcn'; actorId: string; actorLabel: string; memberUserId: string | null }`, `resolveLogoContestViewer()`, `assertCanViewContest(viewer, phase)`, `assertCanParticipate(viewer)`, `assertCanOperateContest(viewer)`, `assertNoSelfConflict(viewer, targetAuthorMemberIds, errorMessage)` in `src/modules/logo-contest/auth.ts`.

- [ ] **Step 1: Write the failing tests in `tests/modules/logo-contest/auth-and-schema.test.ts`**

Test assertions to include:
- SQL migration file `supabase/migrations/0002_logo_contest.sql` defines all 5 tables (`logo_contest_contests`, `logo_contest_submissions`, `logo_contest_votes`, `logo_contest_bcn_scores`, `logo_contest_audit_logs`), enables RLS with deny-all policies for `anon, authenticated`, has `UNIQUE (contest_id, round, voter_member_id, submission_id)` and `UNIQUE (contest_id, submission_id, judge_member_id)`, includes all 9 phase values in the `CHECK` constraint, and seeds `slug = 'logo-contest'`.
- `assertCanViewContest`: rejects unauthenticated (`401`), rejects `locked` member (`403`), rejects `alumni` during `draft`, `r1_submission`, `r1_voting`, `r1_tiebreak`, `r2_supplement`, `r2_voting`, `r2_locked`, `final_tiebreak` (`403`), allows `alumni` when `phase === 'published'`, allows active member/BCN and admin in all phases.
- `assertCanParticipate`: allows active member & active BCN (including dual-session `admin + active member`), rejects admin-only (`403`), `alumni` (`403`), `locked` (`403`), unauthenticated (`401`).
- `assertCanOperateContest`: allows active BCN (`actorType: 'bcn'`), admin-only (`actorType: 'admin'`), and dual-session `admin + active member` (preserves `memberUserId: member.userId`); rejects active non-BCN member (`403`, including active `editor` with `isBcn: false`), `alumni` BCN (`403`).
- `assertNoSelfConflict`: throws `403` when `viewer.member.userId` is in `targetAuthorMemberIds` **even when `viewer.admin !== null`** (dual-session bypass prevention); passes for pure admin-only (`member === null`) or non-matching `member.userId`.
- Zod schemas: `bcnScoreSchema` accepts `0`, `7.5`, `8.3`, `10` and rejects `-0.1`, `10.1`, `7.25` (more than 1 decimal); `screeningDecisionSchema` requires `rejectionReason` (5–500 chars) when `decision === 'rejected'`; `supplementMeaningSchema` enforces 20–3000 chars.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/modules/logo-contest/auth-and-schema.test.ts`
Expected: FAIL (missing modules / SQL file).

- [ ] **Step 3: Create `supabase/migrations/0002_logo_contest.sql`**

Include all 5 tables matching Spec Section 5.3 verbatim, partial unique index `idx_logo_contest_submissions_code` on `(contest_id, anonymous_code) where anonymous_code is not null`, `set_updated_at()` triggers on `logo_contest_contests`, `logo_contest_submissions`, and `logo_contest_bcn_scores`, RLS `enable row level security` + `deny_all` policies for `anon, authenticated` + `revoke all ... from anon, authenticated` + `grant all ... to service_role`, and idempotent `insert into public.logo_contest_contests (slug, title, description, prize_summary, phase) values ('logo-contest', ...) on conflict (slug) do nothing`.

- [ ] **Step 4: Implement `src/modules/logo-contest/types.ts` and `src/modules/logo-contest/auth.ts`**

- `types.ts`: Define all phase/status unions, DB row interfaces, public/anonymous/published DTO types, `DEFAULT_CONTEST_SLUG = 'logo-contest'`, `MAX_SUBMISSIONS_PER_MEMBER = 3`, `R1_MEMBER_VOTE_LIMIT = 3`, `R1_BCN_VOTE_LIMIT = 5`, `R2_MEMBER_VOTE_LIMIT = 1`, `TIEBREAK_VOTE_LIMIT = 1`, `TIEBREAK_DURATION_MS = 24 * 60 * 60 * 1000`, `SCREENING_HARD_RULES` (the 5 rules from Spec 5.2), `LogoContestError`, and Zod validation schemas.
- `auth.ts`: Implement `resolveLogoContestViewer()` calling `getCoreAdminSession()` + `getCoreMemberSession()` in parallel (also verifying admin `isActive` like Core guards), plus pure assertion functions `assertCanViewContest`, `assertCanParticipate`, `assertCanOperateContest`, `assertNoSelfConflict`.

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run tests/modules/logo-contest/auth-and-schema.test.ts`
Expected: PASS (all tests green).

- [ ] **Step 6: Commit**

```bash
git add supabase/migrations/0002_logo_contest.sql src/modules/logo-contest/types.ts src/modules/logo-contest/auth.ts tests/modules/logo-contest/auth-and-schema.test.ts
git commit -m "feat(logo-contest): add schema migration, domain types, and dual-session auth guards"
```

---

### Task 2: Pure Contest Rules Engine (Shuffling, R1 Cutoff, R2 70/30 Scoring & Strict DTO Mappers)

**Files:**
- Create: `src/modules/logo-contest/rules.ts`
- Test: `tests/modules/logo-contest/rules-and-scoring.test.ts`

**Interfaces:**
- Consumes: Domain types from `src/modules/logo-contest/types.ts`.
- Produces in `src/modules/logo-contest/rules.ts`:
  - `round2(value: number): number`
  - `assignAnonymousCodes(submissionIds: string[], randomIntFn?: (max: number) => number): Map<string, string>` (returns `#01`, `#02`, ..., zero-padded to at least 2 digits)
  - `sortSubmissionsForViewer<T extends { id: string }>(submissions: T[], seed: { contestSlug: string; round: string; viewerKey: string }): T[]` (deterministic SHA-256 hash order)
  - `computeR1Cutoff(approvedSubmissions: Array<{ id: string; authorMemberId: string; voteCount: number }>): { uniqueAuthors: number; quota: 5 | 8; confirmedFinalistIds: string[]; cutoffTiedIds: string[]; reserveRankedIds: string[]; remainingSlotsForTiebreak: number }`
  - `selectNextReservePromotion(reserves: Array<{ id: string; voteCount: number }>): { kind: 'none' } | { kind: 'auto'; submissionId: string } | { kind: 'tied'; tiedSubmissionIds: string[] }`
  - `computeR2Scoring(entries: Array<{ id: string; voteCount: number; bcnScores: number[] }>): { results: Array<{ id: string; voteCount: number; voteScore: number; bcnCount: number; bcnScore: number; totalScore: number }>; topTotalScore: number; leaderIds: string[]; hasTieAtFirst: boolean }`
  - `toAnonymousSubmissionDTO(row, context): AnonymousSubmissionDTO` (whitelists exact fields; never copies author fields or `svgFileRef`)
  - `toPublishedSubmissionDTO(row, authorName, imageUrl): PublishedSubmissionDTO`

- [ ] **Step 1: Write the failing tests in `tests/modules/logo-contest/rules-and-scoring.test.ts`**

Test assertions to include:
- `assignAnonymousCodes`: produces unique codes `#01..#NN`, shuffles using injected RNG, preserves every ID.
- `sortSubmissionsForViewer`: deterministic for same `(contestSlug, round, viewerKey)`, produces different ordering across different `viewerKey` values.
- `computeR1Cutoff`:
  - 9 unique authors with 15 approved submissions (some authors have 2–3 entries) → `uniqueAuthors: 9`, `quota: 5`.
  - 10 unique authors with 10 approved submissions → `uniqueAuthors: 10`, `quota: 8`.
  - Same author can have multiple entries in `confirmedFinalistIds` (no per-author cap).
  - Exact tie at rank 5 (e.g., votes `[10, 9, 8, 7, 5, 5, 5, 2]`) → 4 confirmed, 3 `cutoffTiedIds`, `remainingSlotsForTiebreak: 1`, 1 `reserveRankedIds`.
  - Fewer approved entries than quota (e.g., 3 entries, quota 5) → all 3 confirmed, 0 tied, 0 reserve.
- `selectNextReservePromotion`: empty → `none`; single highest voteCount → `auto`; multiple tied highest → `tied`.
- `computeR2Scoring`:
  - Exact 70/30 formula: `V_i / max(V) * 10`, `avg(bcnScores)`, `0.7 * voteScore + 0.3 * bcnScore`, `round2`.
  - Zero-vote edge case (`max(V) = 0`) → `voteScore = 0` (no `NaN`/`Infinity`).
  - Zero-BCN-score edge case (`bcnScores = []`) → `bcnCount = 0`, `bcnScore = 0`.
  - Different `N_i` when 1 entry belongs to a BCN (e.g., 7 BCN scorers vs 8 BCN scorers) averages over `N_i` only.
  - `round2` tie at #1 (e.g. `8.504` vs `8.496` both round to `8.50`) → `hasTieAtFirst: true`, `leaderIds` has both IDs.
- `toAnonymousSubmissionDTO`: `JSON.stringify(dto)` contains zero occurrences of `authorMemberId`, `author_member_id`, `authorName`, `authorEmail`, `svgFileRef`, or the test author's UUID/name/email; sets `isOwnSubmission: true` only when `viewerMemberId === row.authorMemberId`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/modules/logo-contest/rules-and-scoring.test.ts`
Expected: FAIL (missing `rules.ts`).

- [ ] **Step 3: Implement `src/modules/logo-contest/rules.ts`**

Implement all pure functions cleanly with `node:crypto` (`randomInt`, `createHash('sha256')`) and explicit field whitelisting in `toAnonymousSubmissionDTO`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/modules/logo-contest/rules-and-scoring.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/modules/logo-contest/rules.ts tests/modules/logo-contest/rules-and-scoring.test.ts
git commit -m "feat(logo-contest): implement shuffling, R1 cutoff, 70/30 scoring, and anonymous DTO mappers"
```

---

### Task 3: Secure Media Validation (1:1 `>=1024px`, EXIF Strip) & Strict SVG Sanitizer

**Files:**
- Create: `src/modules/logo-contest/media.ts`
- Test: `tests/modules/logo-contest/media-and-svg.test.ts`

**Interfaces:**
- Consumes: `StorageAdminLike`, `createSupabaseStorageAdmin`, `INTERNAL_MEDIA_PREFIX`, `parseStorageMediaRef` from `@/modules/media/storage`; `LogoContestError` from `src/modules/logo-contest/types.ts`.
- Produces in `src/modules/logo-contest/media.ts`:
  - `MAX_CONTEST_IMAGE_BYTES = 10 * 1024 * 1024`
  - `MIN_CONTEST_IMAGE_DIMENSION = 1024`
  - `MAX_CONTEST_IMAGE_DIMENSION = 1600`
  - `MAX_CONTEST_SVG_BYTES = 2 * 1024 * 1024`
  - `validateAndProcessLogoImage(buffer: Buffer): Promise<{ buffer: Buffer; width: number; height: number; contentType: 'image/webp' }>`
  - `validateAndSanitizeSvg(buffer: Buffer): { sanitizedSvg: string; buffer: Buffer }`
  - `uploadLogoContestImage(params: { contestSlug: string; fileBuffer: Buffer }, storage?: StorageAdminLike): Promise<{ storedRef: string; width: number; height: number }>`
  - `uploadLogoContestSvg(params: { contestSlug: string; fileBuffer: Buffer }, storage?: StorageAdminLike): Promise<{ storedRef: string }>`
  - `downloadLogoContestSvg(storedRef: string, storage?: StorageAdminLike): Promise<Buffer>`

- [ ] **Step 1: Write the failing tests in `tests/modules/logo-contest/media-and-svg.test.ts`**

Test assertions to include:
- `validateAndProcessLogoImage`:
  - Accepts `1024×1024` PNG and `2048×2048` JPEG (clamps output to `<= 1600×1600` WebP, 1:1 ratio).
  - Strips EXIF metadata (create JPEG with EXIF artist/copyright tag via `sharp`, process it, verify output `.metadata().exif` is undefined and author string does not appear in output bytes).
  - Rejects `1024×1023` (non-square), `800×800` (too small), WebP/GIF/SVG input (R1 spec requires PNG/JPEG), empty buffer, oversized `> 10MB` buffer.
- `validateAndSanitizeSvg`:
  - Accepts valid `<svg viewBox="0 0 1024 1024"><path d="M0 0h100v100z" fill="#0284C7"/></svg>` with gradients, `<g>`, `<defs>`, `<clipPath>`, `<text>`, internal `<use href="#shape1"/>`.
  - Rejects PNG bytes renamed as `.svg`, HTML documents, files containing null bytes, files `> 2MB`, files lacking `<svg>` root or lacking both `viewBox` and `width`/`height`, malformed unclosed XML.
  - Rejects/strips XXE (`<!DOCTYPE ...>`, `<!ENTITY ...>`), `<script>`, `<foreignObject>`, `<iframe>`, `<object>`, `<embed>`, `<audio>`, `<video>`, `<image>` with external URL, `onload=`/`onclick=`/`onerror=` attributes, `javascript:` and `data:` URIs, external `http://`/`https://` `href`/`xlink:href`, and `<style>` blocks containing `@import`, `url(http...)`, or `expression(`.
- `uploadLogoContestImage` / `uploadLogoContestSvg` / `downloadLogoContestSvg`: stores under `internal-media:logo-contest/<slug>/images/<uuid>.webp` and `internal-media:logo-contest/<slug>/svg/<uuid>.svg` with random UUID filenames (never incorporating user filename).

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/modules/logo-contest/media-and-svg.test.ts`
Expected: FAIL (missing `media.ts`).

- [ ] **Step 3: Implement `src/modules/logo-contest/media.ts`**

- Use `sharp(input).metadata()` to inspect true format (`png` or `jpeg`) and post-orientation dimensions (`width === height && width >= 1024`), then `sharp(input).rotate().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 90 }).toBuffer({ resolveWithObject: true })` (no `.withMetadata()` so EXIF/IPTC/XMP are completely stripped).
- Implement a strict, zero-DOM, pure-Node XML tokenizer/AST allowlist sanitizer for SVG:
  - Reject null bytes, `> 2MB`, and `<!DOCTYPE` / `<!ENTITY` immediately (`400`).
  - Parse tags strictly into a tree, verify single root `<svg>` element with `viewBox` or numeric `width`+`height`, reject malformed nesting.
  - Walk tree keeping only allowlisted safe SVG elements (`svg`, `g`, `path`, `circle`, `ellipse`, `rect`, `polygon`, `polyline`, `line`, `defs`, `linearGradient`, `radialGradient`, `stop`, `clipPath`, `mask`, `title`, `desc`, `text`, `tspan`, `use`, `symbol`, `style`) and safe attributes (explicit allowlist; no `on*`; `href`/`xlink:href` only allowed for internal `#id` references; `style` inline CSS & `<style>` blocks stripped of `@import`, `expression`, `javascript:`, `behavior`, `url(http...)`, `url(//...)`, `url(data:...)`), dropping forbidden subtrees (`script`, `foreignObject`, `iframe`, `object`, `embed`, `audio`, `video`, `image`, `animate`, `set`, `a`) completely, and re-serializing cleanly from the sanitized AST with properly escaped attributes/text.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/modules/logo-contest/media-and-svg.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/modules/logo-contest/media.ts tests/modules/logo-contest/media-and-svg.test.ts
git commit -m "feat(logo-contest): add 1:1 EXIF-stripping image pipeline and strict SVG sanitizer"
```

---

### Task 4: Repository Layer & Full Contest State Machine Service

**Files:**
- Create: `src/modules/logo-contest/repository.ts`
- Create: `src/modules/logo-contest/service.ts`
- Test: `tests/modules/logo-contest/service-workflow.test.ts`

**Interfaces:**
- Consumes: `types.ts`, `auth.ts`, `rules.ts`, `media.ts`, `resolveMediaUrls` / `StorageAdminLike` from `@/modules/media/storage`, `createSupabaseAdminClient` from `@/lib/supabase/admin`.
- Produces:
  - `LogoContestRepo` interface + `createSupabaseLogoContestRepo()` in `src/modules/logo-contest/repository.ts`.
  - `LogoContestService` (via `createLogoContestService(deps)` + default singleton `logoContestService`) in `src/modules/logo-contest/service.ts` exposing:
    - `getWorkspace(slug, viewer)`
    - `updateConfig(slug, viewer, input)`
    - `createSubmission(slug, viewer, input)`
    - `updateSubmission(slug, viewer, submissionId, input)`
    - `deleteSubmission(slug, viewer, submissionId)`
    - `screenSubmission(slug, viewer, submissionId, input)`
    - `castOrToggleVote(slug, viewer, input)`
    - `submitR2Supplement(slug, viewer, submissionId, input)`
    - `requestSupplementRevision(slug, viewer, submissionId, input)`
    - `disqualifyOverdueFinalist(slug, viewer, submissionId, input?)`
    - `downloadSubmissionSvg(slug, viewer, submissionId)`
    - `upsertBcnScore(slug, viewer, input)`
    - `handlePhaseAction(slug, viewer, input)` (handles `open_r1_submission`, `open_r1_voting`, `close_r1_voting`, `resolve_r1_tiebreak`, `open_r2_voting`, `lock_r2`, `start_final_tiebreak`, `extend_final_tiebreak`, `resolve_final_tiebreak`, `publish_results`)

- [ ] **Step 1: Write the failing end-to-end workflow tests in `tests/modules/logo-contest/service-workflow.test.ts`**

Build a crisp in-memory `LogoContestRepo` + mock `StorageAdminLike` in the test file and assert the entire lifecycle + every Review Focus edge case:
1. **Submission quota & resubmission:** Active member submits 3 entries (4th rejected `400`); BCN rejects #2 with required reason (self-screening blocked `403`, including dual-session `admin + BCN`); member edits & resubmits #2 → returns to `pending`; deleting 1 entry frees slot; `alumni` & admin-only blocked (`403`).
2. **R1 voting & anonymity:** Moving `r1_submission` → `r1_voting` assigns shuffled `#01..#NN`; `JSON.stringify(getWorkspace(...))` for member & BCN contains zero author UUIDs/names/emails; member capped at 3 votes, BCN capped at 5 votes, self-vote blocked `403`, toggling vote works.
3. **R1 cutoff & tiebreak:** Closing R1 with tie at cutoff moves to `r1_tiebreak`; BCN owning a tied entry is blocked (`403`) from resolving cutoff (even with dual `admin` session), unconflicted BCN resolves exact `K` slots → transitions to `r2_supplement`.
4. **R2 supplement, SVG review & overdue disqualification:** Finalist uploads meaning + valid `.svg`; BCN downloads `.svg`, requests revision (`supplement_status: 'revision_requested'`) → moving to `r2_voting` blocked until re-uploaded; overdue disqualification blocks BCN if disqualifying own finalist, auto-promotes top reserve without revealing reserve ranking; disqualifying when 0 reserves remain shrinks finalist pool down to 1 (rejects removing the last finalist).
5. **R2 voting (70%) + BCN scoring (30%) + Lock (`r2_locked`):** Regular active member gets 1 vote (can change vote, self-vote blocked); BCN vote blocked `403`; BCN scores 0–10 on non-own finalists, self-score blocked `403`; `lock_r2` freezes voting/scoring and computes exact 70/30 snapshot while remaining anonymous.
6. **Final tiebreak 24h & publish:** When #1 ties after `round2`, `start_final_tiebreak` opens 24h tiebreak (`tiebreak_ends_at = now + 24h`); votes after `tiebreak_ends_at` are automatically rejected `409`; `extend_final_tiebreak` adds 24h keeping existing votes; persistent tie allows unconflicted BCN/Admin manual resolution with required rationale; `publish_results` freezes `final_snapshot_json`, exposes author names & breakdown, allows `alumni` read-only view, and returns `409` on every mutation endpoint.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/modules/logo-contest/service-workflow.test.ts`
Expected: FAIL (missing `repository.ts` / `service.ts`).

- [ ] **Step 3: Implement `src/modules/logo-contest/repository.ts` and `src/modules/logo-contest/service.ts`**

- Keep repository focused purely on typed Supabase CRUD queries (plus reading `events.title` / `events.slug` by `core_event_slug` and member names by IDs **only** when building `final_snapshot_json` upon `publish_results`).
- Enforce all state-machine invariants, phase checks, conflict-of-interest checks, `409` published immutability, batch URL signing via `resolveMediaUrls`, and anonymous audit log writes inside `service.ts`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/modules/logo-contest/service-workflow.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/modules/logo-contest/repository.ts src/modules/logo-contest/service.ts tests/modules/logo-contest/service-workflow.test.ts
git commit -m "feat(logo-contest): add Supabase repository and full 9-phase contest service"
```

---

### Task 5: Next.js REST API Route Handlers & Attachment-Only SVG Download

**Files:**
- Create: `src/app/api/events/logo-contest/_helpers.ts`
- Create: `src/app/api/events/logo-contest/route.ts`
- Create: `src/app/api/events/logo-contest/submissions/route.ts`
- Create: `src/app/api/events/logo-contest/submissions/[id]/route.ts`
- Create: `src/app/api/events/logo-contest/submissions/[id]/screen/route.ts`
- Create: `src/app/api/events/logo-contest/submissions/[id]/supplement/route.ts`
- Create: `src/app/api/events/logo-contest/submissions/[id]/supplement/review/route.ts`
- Create: `src/app/api/events/logo-contest/submissions/[id]/disqualify/route.ts`
- Create: `src/app/api/events/logo-contest/submissions/[id]/svg/route.ts`
- Create: `src/app/api/events/logo-contest/votes/route.ts`
- Create: `src/app/api/events/logo-contest/scores/route.ts`
- Create: `src/app/api/events/logo-contest/phase/route.ts`
- Test: `tests/app/logo-contest-api.test.ts`

**Interfaces:**
- Consumes: `logoContestService` from `src/modules/logo-contest/service.ts`, `resolveLogoContestViewer` from `src/modules/logo-contest/auth.ts`, `DEFAULT_CONTEST_SLUG`, `LogoContestError`, Zod schemas from `src/modules/logo-contest/types.ts`.
- Produces: JSON API responses `{ ok: true, ... }` / `{ ok: false, error, code? }` with `Cache-Control: no-store`, and attachment-only SVG binary download at `GET /api/events/logo-contest/submissions/[id]/svg`.

- [ ] **Step 1: Write the failing API handler tests in `tests/app/logo-contest-api.test.ts`**

Test assertions to include:
- `GET /api/events/logo-contest`: returns `401` for guest, `403` for `alumni` during active phase, `200` with `Cache-Control: no-store` for active member/BCN/Admin (and `alumni` when `published`).
- `POST /api/events/logo-contest/submissions`: parses `multipart/form-data`, returns `400` on missing file/title, `201` on valid submission.
- `GET /api/events/logo-contest/submissions/[id]/svg`: returns `403` for regular member, `200` for BCN/Admin with exact security headers:
  - `Content-Type: application/octet-stream`
  - `Content-Disposition: attachment; filename="..."`
  - `X-Content-Type-Options: nosniff`
  - `Content-Security-Policy: sandbox`
  - `Cache-Control: private, no-store`
- `POST /api/events/logo-contest/votes`, `POST /api/events/logo-contest/scores`, `POST /api/events/logo-contest/phase`: validates JSON via Zod (`400` on malformed payload), maps `LogoContestError` statuses (`401`/`403`/`404`/`409`) cleanly.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/app/logo-contest-api.test.ts`
Expected: FAIL (missing route files).

- [ ] **Step 3: Implement `_helpers.ts` and all 11 API route handlers**

- Keep every route handler thin: parse request (`json` or `formData`), resolve viewer via `resolveLogoContestViewer()`, delegate to `logoContestService`, and format via `_helpers.ts`.
- All handlers set `Cache-Control: no-store` (or `private, no-store` for SVG download).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/app/logo-contest-api.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/app/api/events/logo-contest/ tests/app/logo-contest-api.test.ts
git commit -m "feat(logo-contest): add REST API routes and secure attachment-only SVG download"
```

---

### Task 6: Plugin Layout, SSR Entry Page & Interactive UI Components

**Files:**
- Create: `src/app/events/logo-contest/layout.tsx`
- Create: `src/app/events/logo-contest/page.tsx`
- Create: `src/components/logo-contest/LogoContestClient.tsx`
- Create: `src/components/logo-contest/ContestStageView.tsx`
- Create: `src/components/logo-contest/MySubmissionsTab.tsx`
- Create: `src/components/logo-contest/ScreeningTab.tsx`
- Create: `src/components/logo-contest/OperationsTab.tsx`
- Test: `tests/app/logo-contest-access.test.ts`

**Interfaces:**
- Consumes: `SiteHeader`, `SiteFooter`, `getClubSettings`, `toSiteFooterSettings` from Core; `resolveLogoContestViewer`, `assertCanViewContest` from `src/modules/logo-contest/auth.ts`; `logoContestService.getWorkspace` from `src/modules/logo-contest/service.ts`; all `/api/events/logo-contest/**` endpoints.
- Produces: Complete authenticated `/events/logo-contest` user experience for active members, BCN (sub-admins), Admin, and post-publish `alumni` Read-only Archive.

- [ ] **Step 1: Write the failing access & SSR metadata test in `tests/app/logo-contest-access.test.ts`**

Test assertions to include:
- Layout exports `robots: { index: false, follow: false }` and `dynamic = 'force-dynamic'`.
- Guest visiting `/events/logo-contest` is redirected to `/dang-nhap?next=%2Fevents%2Flogo-contest`.
- `locked` member receives locked-account screen (no workspace rendered).
- `alumni` receives blocked-access screen (*"Hoạt động chỉ dành cho thành viên đang hoạt động"*) during active contest phases (`r1_voting`, etc.), and renders Read-only Archive once `phase === 'published'`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/app/logo-contest-access.test.ts`
Expected: FAIL (missing layout/page).

- [ ] **Step 3: Implement `src/app/events/logo-contest/layout.tsx` and `src/app/events/logo-contest/page.tsx`**

- `layout.tsx`: Resolves viewer, redirects unauthenticated guests to `/dang-nhap?next=%2Fevents%2Flogo-contest`, renders locked notice for `locked` members, wraps children in `SiteHeader` + `SiteFooter` matching Core design tokens.
- `page.tsx`: Calls `logoContestService.getWorkspace(DEFAULT_CONTEST_SLUG, viewer)`. If `LogoContestError` `403` (`ALUMNI_BLOCKED`), renders a clean Vietnamese notice card with back-to-events link (zero contest data in SSR HTML). Otherwise passes initial workspace DTO to `<LogoContestClient />`.

- [ ] **Step 4: Implement the 5 modular client components under `src/components/logo-contest/`**

- `LogoContestClient.tsx`: Contest header with phase badge, live countdown (`phaseDeadlineAt` / `tiebreakEndsAt`), *"Xem thể lệ chi tiết"* link to `/su-kien/<coreEventSlug>`, 5-step progress indicator, role-adaptive tab bar (*Cuộc thi*, *Bài nộp của tôi*, *Duyệt sơ loại*, *Điều hành cuộc thi*), toast feedback, full-screen image Lightbox, and `refreshWorkspace()` helper calling `GET /api/events/logo-contest`.
- `ContestStageView.tsx`:
  - `draft`: Waiting state card.
  - `r1_submission`: Rules summary + CTA to *Bài nộp của tôi*.
  - `r1_voting`: Bento grid of anonymous `#01..#NN` cards, sticky vote counter (`Đã chọn X/3` or `X/5 (BCN)`), toggle vote button (locked badge for `isOwnSubmission`), Lightbox trigger.
  - `r1_tiebreak`: Status card informing participants that BCN is resolving the cutoff tie.
  - `r2_supplement`: Announced Top 5/8 anonymous gallery + banner prompting finalists to submit meaning & `.svg`.
  - `r2_voting`: Large finalist cards with 1:1 image + full meaning text; active non-BCN member gets 1-vote selector (self-vote locked); active BCN gets inline 0–10 score input (0.5 quick steps + 0.1 precision) & private note (self-score locked without revealing to others) + `.svg` download link.
  - `r2_locked`: Locked tallying notice for participants.
  - `final_tiebreak`: Highlighted tied #1 candidates + 24h countdown + 1-vote tiebreak selector.
  - `published`: Winner podium (logo, author name, meaning, prize summary), transparent score breakdown table (`V_i`, `Điểm Vote 70%`, `N_i`, `Điểm BCN 30%`, `Tổng điểm`, `Tie-break`, plus manual rationale if present), and full gallery archive with real author names.
- `MySubmissionsTab.tsx`: Upload new entry form (title + 1:1 PNG/JPG preview with client-side dimension hint), list of up to 3 entries with status badges (`Chờ duyệt` / `Đã duyệt` / `Bị từ chối` + reason), edit/resubmit form, withdraw confirmation, and R2 supplement form (meaning textarea + `.svg` file input + revision reason alert when `supplementStatus === 'revision_requested'`).
- `ScreeningTab.tsx`: Anonymous pending/reviewed queue, 5 hard rules checklist (`SCREENING_HARD_RULES`), Approve button, Reject form with required reason, locked notice on own entries.
- `OperationsTab.tsx`: Contest settings editor (`title`, `description`, `coreEventSlug`, `prizeSummary`, `phaseDeadlineAt`), forward-only phase transition cards with prerequisite checklist & confirmation prompt, R1 cutoff tiebreak anonymous picker, R2 supplement status table with `.svg` download + *"Yêu cầu nộp lại"* + *"Loại quá hạn & đôn bài kế tiếp"* (supporting tied-reserve picker when needed), R2 progress summary + *"Khóa sổ & Tổng hợp điểm Vòng 2"* + anonymous `r2_locked` score preview + Tie-break 24h / extend / manual resolution / *"Công bố kết quả"* controls, and anonymous `audit_logs` feed.

- [ ] **Step 5: Run full verification suite**

Run:
1. `npx vitest run`
2. `npm run typecheck`
3. `npm run build`
Expected: All unit/integration tests pass, 0 TypeScript errors, Next.js production build succeeds cleanly (including `/events/logo-contest` and all `/api/events/logo-contest/*` routes).

- [ ] **Step 6: Commit**

```bash
git add src/app/events/logo-contest/ src/components/logo-contest/ tests/app/logo-contest-access.test.ts
git commit -m "feat(logo-contest): add plugin layout, SSR page, and interactive contest UI"
```
