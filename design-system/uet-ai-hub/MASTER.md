# Design System Master File — The Editorial AI Monograph

> **LOGIC:** When building or upgrading any route in `uet-ai-hub`, first check `design-system/uet-ai-hub/pages/[page-name].md`.
> If a page override exists, its rules **override** this Master file for that surface.
> Otherwise, strictly follow the tokens, typography, and guardrails below.

---

**Project:** UET AI Hub (`uet-ai-core-portal`)
**Visual Direction:** Phương án B — *The Editorial AI Monograph* (Editorial Grid / Academic Research)
**Theme Support:** Full Light Mode (*Warm Paper*) + Dark Mode (*Nocturne Ink*) toggle
**Generated:** 2026-12-07
**Design Dials:** Variance 4/10 (Balanced Editorial) | Motion 4/10 (Restrained & Purposeful) | Density 4/10 (Generous Reading Rhythm; CMS overrides to 7/10)

---

## Global Rules

### 1. Color System (Light + Dark Dual Tokens)

> **Logo-Agnostic Constraint:** `public/images/uet-ai-logo.png` is temporary and will be replaced after `/events/logo-contest`. Never derive or lock brand tokens to the temporary logo's neon `#00FFFF` cyan.

#### Light Mode — Warm Paper Monograph (Default)
| Role | Token | Hex | Usage |
|------|-------|-----|-------|
| Canvas Background | `--bg-canvas` | `#FAF9F6` | Page background, warm editorial paper feel |
| Elevated Surface | `--bg-surface` | `#FFFFFF` | Cards, sticky header, modals, primary containers |
| Subtle Surface | `--bg-subtle` | `#F2F0EA` | Code blocks, callouts, secondary strips, footer |
| Ink Primary | `--ink-primary` | `#111827` | Headings, body prose, primary UI text (`>= 13:1` on paper) |
| Ink Secondary | `--ink-secondary` | `#4B5563` | Summaries, metadata, secondary labels (`>= 6.8:1` on paper) |
| Ink Tertiary | `--ink-tertiary` | `#59606B` | Captions, placeholders, timestamps (`>= 5.4:1` on subtle) |
| Border Hairline | `--border-hairline` | `#E5E2DC` | `1px` editorial rules, card borders, dividers |
| Border Strong | `--border-strong` | `#CBC6BC` | Hover borders, active input strokes |
| Primary (Institutional Navy) | `--brand-primary` | `#1E3A5F` | Primary CTAs, active editorial anchors |
| Primary Hover | `--brand-primary-hover` | `#152A45` | Hover/pressed state for Primary CTA |
| On Primary | `--brand-on-primary` | `#FFFFFF` | Text/icons on Primary buttons |
| Primary Soft | `--brand-primary-soft` | `#EAF0F6` | Active nav tint, subtle brand badges |
| Secondary (Deep Cyan-Teal) | `--brand-teal` | `#0E7490` | Inline links, active tags, technical highlights |
| Secondary Hover | `--brand-teal-hover` | `#0B5C73` | Hover state for links & teal controls |
| Secondary Soft | `--brand-teal-soft` | `#E6F4F7` | Technical/AI category chips, interactive notice tint |
| Tertiary (Scholarly Gold) | `--accent-gold` | `#9A5B04` | Award ranks, featured monograph markers, competition badges |
| Tertiary Soft | `--accent-gold-soft` | `#FEF6E4` | Award pill background (`#7C4700` text for AA contrast) |
| Success | `--status-success` / `-soft` | `#15803D` / `#ECFDF3` | Live event badge, approved submission, verification |
| Warning | `--status-warning` / `-soft` | `#B45309` / `#FEF3C7` | Internal visibility badge, supplement requested |
| Danger | `--status-danger` / `-soft` | `#B91C1C` / `#FEF2F2` | Destructive actions, disqualified/locked errors |
| Focus Ring | `--ring-focus` | `#0E7490` | `2px` solid `:focus-visible` outline (`offset: 2px`) |

#### Dark Mode — Warm Charcoal Monograph (`[data-theme="dark"]`)
| Role | Token | Hex | Usage |
|------|-------|-----|-------|
| Canvas Background | `--bg-canvas` | `#121110` | Warm charcoal editorial canvas |
| Elevated Surface | `--bg-surface` | `#1A1917` | Cards, sticky header, CMS panels, modals |
| Subtle Surface | `--bg-subtle` | `#23211E` | Code blocks, callouts, footer, nested surfaces |
| Ink Primary | `--ink-primary` | `#F2EFE9` | Warm ivory ink (`>= 14:1` on canvas) |
| Ink Secondary | `--ink-secondary` | `#B5AFA6` | Summaries, metadata, secondary copy (`>= 7.5:1` on surface) |
| Ink Tertiary | `--ink-tertiary` | `#8F897F` | Captions, placeholders (`>= 4.9:1` on surface) |
| Border Hairline | `--border-hairline` | `#2F2D29` | Crisp `1px` warm dividers visible against dark surfaces |
| Border Strong | `--border-strong` | `#46433D` | Hover borders, focused/active input boundaries |
| Primary Interactive | `--brand-primary` | `#33557D` | Primary button fill (`#FFFFFF` text `>= 7.4:1`) |
| Primary Hover | `--brand-primary-hover` | `#3F6796` | Hover state for Primary CTA |
| Primary Text / Soft | `--brand-primary-ink` / `-soft` | `#A3C1E0` / `#1F2833` | Navy-role readable text & soft badge bg in dark mode |
| Secondary (Slate-Cerulean) | `--brand-teal` | `#7BA7BC` | Inline links, active nav text, restrained editorial highlights |
| Secondary Hover | `--brand-teal-hover` | `#99BFD1` | Link hover state |
| Secondary Soft | `--brand-teal-soft` | `#1B252A` | Soft slate-blue badge/callout background |
| Tertiary (Warm Gold) | `--accent-gold` / `-soft` | `#D9A959` / `#292114` | Award badges (`#EBD09B` text on `-soft`) |
| Success | `--status-success` / `-soft` | `#68B884` / `#16261C` | Live status, passed checks |
| Warning | `--status-warning` / `-soft` | `#DDA44B` / `#292013` | Internal visibility, pending actions |
| Danger | `--status-danger` / `-soft` | `#E07070` / `#2B1718` | Destructive controls, validation errors |
| Danger Badge | `--status-danger-badge-bg` | `#C53030` | Solid unread notification badge (`#FFFFFF` text `>= 5.1:1`) |
| Focus Ring | `--ring-focus` | `#8FB8CC` | High-contrast keyboard focus ring in dark mode |

---

### 2. Typography (`next/font/google` · Full Vietnamese Subsets)

| Role | Font Family | CSS Variable | Weights | Usage |
|------|-------------|--------------|---------|-------|
| **Display & Headings** | `Plus Jakarta Sans` | `--font-plus-jakarta-sans` | `600, 700, 800` | Hero headline, section H2s, card/article titles |
| **Body & UI Sans** | `Plus Jakarta Sans` | `--font-plus-jakarta-sans` | `400, 500, 600` | Body prose, navigation, buttons, forms, CMS/admin UI |
| **Technical & Code Mono** | `JetBrains Mono` | `--font-jetbrains-mono` | `400, 500, 600` | Department codes (`BCN`, `MED`), years, KPI numbers, inline/block code |

**Type Scale & Measure:**
- `Display (Hero H1)`: `clamp(2.25rem, 4vw, 3.375rem)` (`36–54px`), weight `700`, line-height `1.12`, tracking `-0.02em`, `Plus Jakarta Sans`.
- `Headline (Section H2)`: `clamp(1.625rem, 2.5vw, 2.125rem)` (`26–34px`), weight `600–700`, line-height `1.2`, tracking `-0.015em`, `Plus Jakarta Sans`.
- `Title (Card / Subsection H3)`: `1.25rem` (`20px`), weight `600`, line-height `1.32`, `Plus Jakarta Sans`.
- `Body (UI & Prose)`: `1rem` (`16px`) UI / `1.0625rem` (`17px`) long-form article, weight `400`, line-height `1.65–1.75`, max measure `68ch` (`740px`), `Plus Jakarta Sans`.
- `Label / Kicker`: `0.75rem` (`12px`), weight `600`, tracking `0.08em`, uppercase, `Plus Jakarta Sans`.
- `Mono Meta`: `0.75rem–0.875rem` (`12–14px`), `tabular-nums`, `JetBrains Mono`.

---

### 3. Spacing, Layout & Shapes

- **4/8px Spacing Rhythm**:
  - `--space-1`: `4px` · `--space-2`: `8px` · `--space-3`: `12px` · `--space-4`: `16px` · `--space-6`: `24px` · `--space-8`: `32px` · `--space-12`: `48px` · `--space-16`: `64px` · `--space-20`: `80px`.
- **Container Widths**:
  - Public Portal: `max-w-6xl` (`1200px`) with `16px` (`px-4`) mobile / `24px` (`sm:px-6`) desktop gutters.
  - Academic Article Reader (`MarkdownArticle`): `740px` (`~68ch`) prose column + `240px` sticky desktop TOC rail (`gap: 40px`).
  - CMS (`/quan-tri`) & Admin: `max-w-7xl` (`1280px`) 12-column grid (`3` cols nav rail + `9` cols workspace).
- **Shapes (Disciplined Editorial Radii)**:
  - `--radius-sm`: `6px` — buttons, inputs, code inline, metadata tags.
  - `--radius-md`: `10px` — editorial cards, summary panels, TOC rail.
  - `--radius-lg`: `12px` — hero callouts, recruitment banner, modals/drawers.
  - `--radius-pill`: `9999px` — status pills and avatars only.
- **Elevation & Hairlines**:
  - Flat-by-default: surfaces separate via `1px solid var(--border-hairline)` and tonal background shifts (`--bg-canvas` -> `--bg-surface` -> `--bg-subtle`).
  - Shadows appear only on interactive hover lift (`0 8px 24px -12px rgba(17, 24, 39, 0.12)` in light / `0 10px 28px -10px rgba(0, 0, 0, 0.5)` in dark) and floating popovers (`NotificationBell`, mobile drawer, modals).

---

## Implementation Notes & Technical Guardrails

1. **Theme Toggle & Anti-FOUC Contract**:
   - Store preference in `localStorage` (`uet-ai-theme`: `'light' | 'dark' | 'system'`) and reflect immediately on `<html data-theme="light|dark">` via an inline `<head>` script before first paint so Dark Mode never flashes white.
   - Toggle button in `SiteHeader` and `QuanTriLayout` header must be `>= 44×44px` with accessible `aria-label` and `aria-pressed` / state announcement.
2. **Shiki Dual-Theme & KaTeX Dark Mode**:
   - `src/modules/content/markdown.ts` currently uses a single `'github-light'` Shiki theme. Upgrade `codeToHast` during implementation to dual themes (`light: 'github-light'`, `dark: 'github-dark-dimmed'`) with CSS variable switching in `globals.css`.
   - Ensure `.katex` inherits `var(--ink-primary)` and horizontal scroll containers stay cleanly bounded inside `740px`.
3. **Temporary Logo Framing (`ClubLogo`)**:
   - Keep `public/images/uet-ai-logo.png` wrapped cleanly so its white/transparent edges and neon cyan ring do not clash with Warm Paper (`#FAF9F6`) or Nocturne (`#0D1117`). A subtle neutral circular badge frame (`bg-white` or soft hairline ring) guarantees crisp visibility in both modes and makes post-contest logo swap a 1-file change.
4. **Motion Discipline**:
   - Micro-transitions: `150ms–240ms cubic-bezier(0.22, 1, 0.36, 1)`.
   - Respect `@media (prefers-reduced-motion: reduce)` globally: disable stagger transforms and smooth-scroll animations when enabled.

---

## Pre-Delivery Checklist

- [ ] No emojis used as structural icons (Lucide SVG icons only, `aria-hidden="true"` when beside text).
- [ ] Every interactive element has `>= 44×44px` hit target and visible `2px` `:focus-visible` ring.
- [ ] Light Mode and Dark Mode contrast verified independently (`>= 4.5:1` text, `>= 3:1` UI/icons).
- [ ] Shiki code blocks and KaTeX math verified legible in both Light and Dark modes.
- [ ] All 5 public navigation links, security rules (hidden emails, blind contest judging, safe `.svg` handling), and CMS workflows remain intact.
- [ ] Responsive verified at `375px`, `768px`, `1024px`, `1440px` with zero horizontal overflow.
