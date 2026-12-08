# Page Override: Editor CMS (`/quan-tri`) & Admin Portal (`/[adminGate]`)

> **Mode:** **Operate** (Task completion, clarity, speed, zero visual ambiguity)
> **Overrides:** `design-system/uet-ai-hub/MASTER.md` where specified below.

---

## 1. Typography Override (Operate Clarity)
- Use **`Plus Jakarta Sans` (`600` / `700`)** inside `/quan-tri/*` and `/[adminGate]/*` workspaces so dense data tables, form labels, status matrices, and long event/project titles scan cleanly.
- Keep **`JetBrains Mono`** for slugs, timestamps, QR click counters, whitelist sync logs, TOTP codes, and member roles.

## 2. Density & Spacing Override (`Density: 7/10`)
- Use tighter Operate scale (`8 / 12 / 16 / 24px`) inside forms, data tables, and editor split-views.
- Container stays `max-w-7xl` (`1280px`) with a `3:9` desktop grid (`aside` navigation rail + `main` work area).
- Mobile/tablet (`< 1024px`): horizontal scrollable pill nav with `>= 44px` height and explicit active state indicator (`--brand-primary-soft` + `--brand-primary` left/bottom accent).

## 3. Surface & Form Controls
- **Explicit Input Contrast (Light & Dark)**:
  - Light input: `#FFFFFF` background, `1px solid #CBC6BC` border, `#111827` ink, `#6B7280` placeholder.
  - Dark input: `#0D1117` background inside `#151B23` card surface (clear inset depth), `1px solid #3B485C` border, `#F3F1EC` ink, `#8490A0` placeholder.
- **Validation & Feedback**:
  - Every async save, QR generation, or whitelist sync action must surface a non-ambiguous status banner using semantic tokens (`--status-success`, `--status-warning`, `--status-danger`) paired with text and Lucide icons (never color alone).
- **Theme Parity**:
  - Include the shared Theme Toggle in the `/quan-tri` sticky top bar so BCN editors can work comfortably in either Light or Dark mode.
