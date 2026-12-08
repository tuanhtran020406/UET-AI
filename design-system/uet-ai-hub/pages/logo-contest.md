# Page Override: Cuộc thi Thiết kế Logo (`/events/logo-contest`)

> **Mode:** **Operate + Experience Hybrid** (Blind judging integrity + fair visual inspection of artwork)
> **Overrides:** `design-system/uet-ai-hub/MASTER.md` where specified below.

---

## 1. Artwork Presentation Guardrail (Critical for Light & Dark Modes)
Logo submissions (PNG/JPEG re-encoded cleanly to WebP across any aspect ratio) may contain dark-ink marks, white-ink marks, or high-saturation vector artwork. Switching the site between Warm Paper Light Mode and Nocturne Dark Mode **must never distort or hide** a contestant's logo:
- Every submission thumbnail and detail preview sits inside a **dedicated neutral matte stage**:
  - Primary preview frame: soft neutral paper (`#F5F4F0`) with subtle `1px solid var(--border-hairline)` frame, plus an optional **Light / Dark / Checkerboard backdrop toggle** on the inspection modal so BCN and voters can test how a logo reads on both light and dark surfaces.
- Never apply brand accent tint overlays, gradients, or heavy shadows on top of contestant artwork.

## 2. 9-Phase Blind Workflow Clarity
- **Phase Stepper (`draft` -> `published`)**: Render an editorial progress strip using `JetBrains Mono` phase codes/deadlines and clear Vietnamese phase labels.
- **Anonymity Enforcement**:
  - Before `published`, cards show only neutral entry identifiers (e.g., `#PA-04`), never author names, emails, or avatars.
  - Self-vote / self-screen locks are communicated with clear disabled states + concise microcopy (never silent clicks).
- **Round 2 SVG Safety UI**:
  - Keep `.svg` downloads strictly as explicit attachment buttons (`Tải file SVG gốc`), visually styled as secure technical download actions (`JetBrains Mono` filename + size badge), never rendered inline.

## 3. Typography & Density
- Page header, contest brief, voting cards, screening tables, score inputs (`0.0–10.0`), and operations tabs use `Plus Jakarta Sans` + `JetBrains Mono` (`tabular-nums`) for fast, error-free scoring.
