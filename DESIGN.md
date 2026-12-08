---
name: UET AI Hub — The Editorial AI Monograph
description: Academic editorial and research monograph design system with full Light and Dark mode parity for UET AI Core Portal.
colors:
  paper-canvas: "#FAF9F6"
  paper-surface: "#FFFFFF"
  paper-subtle: "#F2F0EA"
  ink-primary: "#111827"
  ink-secondary: "#4B5563"
  ink-tertiary: "#59606B"
  hairline-light: "#E5E2DC"
  hairline-light-strong: "#CBC6BC"
  institutional-navy: "#1E3A5F"
  institutional-navy-deep: "#152A45"
  institutional-navy-soft: "#EAF0F6"
  deep-cyan-teal: "#0E7490"
  deep-cyan-teal-hover: "#0B5C73"
  deep-cyan-teal-soft: "#E6F4F7"
  scholarly-gold: "#9A5B04"
  scholarly-gold-ink: "#7C4700"
  scholarly-gold-soft: "#FEF6E4"
  nocturne-canvas: "#121110"
  nocturne-surface: "#1A1917"
  nocturne-subtle: "#23211E"
  nocturne-ink-primary: "#F2EFE9"
  nocturne-ink-secondary: "#B5AFA6"
  nocturne-ink-tertiary: "#8F897F"
  hairline-dark: "#2F2D29"
  hairline-dark-strong: "#46433D"
  nocturne-navy: "#33557D"
  nocturne-navy-hover: "#3F6796"
  nocturne-navy-ink: "#A3C1E0"
  nocturne-navy-soft: "#1F2833"
  luminous-teal: "#7BA7BC"
  luminous-teal-hover: "#99BFD1"
  luminous-teal-ink: "#121110"
  luminous-teal-soft: "#1B252A"
  luminous-gold: "#D9A959"
  luminous-gold-soft: "#292114"
  luminous-gold-ink: "#EBD09B"
  status-success: "#15803D"
  status-warning: "#B45309"
  status-danger: "#B91C1C"
  status-danger-badge-bg: "#C53030"
typography:
  display:
    fontFamily: "Plus Jakarta Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(2.25rem, 4vw, 3.375rem)"
    fontWeight: 700
    lineHeight: 1.12
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Plus Jakarta Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(1.625rem, 2.5vw, 2.125rem)"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.015em"
  title:
    fontFamily: "Plus Jakarta Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.32
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Plus Jakarta Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.68
    letterSpacing: "0em"
  label:
    fontFamily: "Plus Jakarta Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "0.08em"
  mono:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "0.8125rem"
    fontWeight: 500
    lineHeight: 1.5
    letterSpacing: "0em"
rounded:
  sm: "6px"
  md: "10px"
  lg: "12px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  2xl: "48px"
  3xl: "64px"
  4xl: "80px"
components:
  button-primary:
    backgroundColor: "{colors.institutional-navy}"
    textColor: "{colors.paper-surface}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "0 20px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.institutional-navy-deep}"
    textColor: "{colors.paper-surface}"
  button-secondary:
    backgroundColor: "{colors.paper-surface}"
    textColor: "{colors.ink-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "0 18px"
    height: "44px"
  card-editorial:
    backgroundColor: "{colors.paper-surface}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.md}"
    padding: "24px"
  input-field:
    backgroundColor: "{colors.paper-surface}"
    textColor: "{colors.ink-primary}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "10px 14px"
    height: "44px"
  chip-meta:
    backgroundColor: "{colors.deep-cyan-teal-soft}"
    textColor: "{colors.deep-cyan-teal-hover}"
    typography: "{typography.mono}"
    rounded: "{rounded.sm}"
    padding: "4px 10px"
  nav-link-active:
    backgroundColor: "{colors.institutional-navy-soft}"
    textColor: "{colors.institutional-navy}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "0 14px"
    height: "44px"
---

# Design System: UET AI Hub

<!-- impeccable:design-map -->
Name: UET AI Hub — The Editorial AI Monograph
Colors: primary: institutional-navy #1E3A5F; secondary: deep-cyan-teal #0E7490; tertiary: scholarly-gold #9A5B04; neutral: paper-canvas #FAF9F6; dark-accent: slate-cerulean #7BA7BC (+3 more in the sidecar)
Fonts: Plus Jakarta Sans (display, headline, title, body, label); JetBrains Mono (mono)
Spacing: xs 4px, sm 8px, md 16px, lg 24px, xl 32px, 2xl 48px, 3xl 64px, 4xl 80px
Radius: sm 6px, md 10px, lg 12px, pill 9999px
North Star: "The Editorial AI Monograph"
Rules:
- The Paper & Ink Rule. Nền trang công khai ưu tiên tông giấy ấm (`paper-canvas`) hoặc mực đêm (`nocturne-canvas`) thay vì trắng lạnh hay đen tuyệt đối `#000000`, tạo độ tương phản tự nhiên cho đọc sâu.
- The Dual-Mode Contrast Parity Rule. Mọi token chữ, đường viền và trạng thái hover/focus/disabled đều phải đạt chuẩn tương phản WCAG AA (`>= 4.5:1` cho chữ thường, `>= 3:1` cho thành phần UI) độc lập ở cả Light Mode lẫn Dark Mode.
- The Logo-Agnostic Palette Rule. Không trích màu neon từ logo tạm thời làm màu chủ đạo hoặc màu nhấn giao diện; bảng màu Navy + Cyan-Teal + Gold đứng vững ngay cả khi CLB thay logo mới.
- (+3 more)
Elevation:
- Card Hover Lift: 0 8px 24px -12px rgba(17, 24, 39, 0.12)
- Floating Popover / Modal: 0 18px 40px -16px rgba(17, 24, 39, 0.18)
Don't:
- Don't dùng màu cyan neon `#00FFFF` từ logo tạm thời làm màu nền, màu chữ hoặc màu nhấn giao diện.
- Don't giữ lại bảng màu Tailwind mặc định `#0284C7` / Slate generic hoặc Shiki một theme `github-light` khi bật Dark Mode.
- Don't dùng emoji làm icon điều hướng, nút thao tác hay tiêu đề danh mục.
- Don't dùng kiểu chữ trang trí hoặc tương phản yếu cho các bảng dày đặc, nhãn form hoặc màn hình thao tác nhanh trong CMS `/quan-tri`.
- Don't làm thay đổi độ dài vùng chứa khi hover (tránh `scale` lớn gây xô lệch layout) và luôn tôn trọng `prefers-reduced-motion: reduce`.
Full: .impeccable/design-full.md (read a section when you need its detail)
