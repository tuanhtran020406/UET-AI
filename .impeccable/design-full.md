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
    fontFamily: "Newsreader, Georgia, serif"
    fontSize: "clamp(2.25rem, 4vw, 3.375rem)"
    fontWeight: 600
    lineHeight: 1.12
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Newsreader, Georgia, serif"
    fontSize: "clamp(1.625rem, 2.5vw, 2.125rem)"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.015em"
  title:
    fontFamily: "Newsreader, Georgia, serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.32
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Be Vietnam Pro, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.68
    letterSpacing: "0em"
  label:
    fontFamily: "Be Vietnam Pro, ui-sans-serif, system-ui, sans-serif"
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

<!-- TARGET: Approved visual specification for upcoming UI implementation across Public Portal, CMS /quan-tri, and /events/logo-contest. -->

## Overview

**Creative North Star: "The Editorial AI Monograph"**

UET AI Hub mang ngôn ngữ thị giác của một ấn phẩm chuyên khảo khoa học và công nghệ đương đại: kỷ luật lưới biên tập, nhịp điệu chữ rõ ràng, bề mặt giấy ấm ở Light Mode và mực tối sâu ở Dark Mode. Thiết kế không chạy theo hiệu ứng hào nhoáng kiểu neon sci-fi đại trà, mà làm nổi bật chiều sâu học thuật của Trường Đại học Công nghệ - ĐHQGHN song hành cùng tính thực chiến của các sản phẩm AI, trò chơi tương tác và hệ thống vận hành nội bộ.

Hệ thống tách bạch rõ ba chế độ bề mặt để mỗi tuyến trang phục vụ đúng mục tiêu: **Persuade** cho Trang chủ và trang giới thiệu/đối tác (tiêu đề serif tạo uy tín, nhịp trình bày bất đối xứng có kiểm soát); **Read** cho chi tiết dự án và bài viết học thuật (cột đọc hẹp tối ưu cho chữ tiếng Việt, công thức KaTeX và mã nguồn Shiki hai chế độ sáng/tối); **Operate** cho CMS biên tập và Cuộc thi Thiết kế Logo (giao diện sans-serif sắc nét, mật độ vừa phải, trạng thái thao tác rõ ràng). Toàn bộ bảng màu chủ động độc lập với logo tạm thời hiện tại để sẵn sàng khi CLB thay biểu trưng chính thức sau cuộc thi.

**Key Characteristics:**
- Bảng màu hai chế độ hoàn chỉnh (**Warm Paper** cho Light Mode và **Nocturne Monograph** cho Dark Mode) đạt tương phản WCAG AA trên mọi cấp văn bản và điều khiển.
- Bộ ba kiểu chữ có chủ đích hỗ trợ đầy đủ dấu tiếng Việt: `Newsreader` (tiếng nói biên tập), `Be Vietnam Pro` (đọc hiểu và thao tác), và `JetBrains Mono` (mã định danh, số liệu, code).
- Phân tầng không gian phẳng mặc định (`1px` hairline rules và chuyển sắc độ bề mặt), chỉ nâng bóng nhẹ khi hover hoặc mở popover.
- Trình đọc học thuật hỗ trợ Shiki dual-theme (`github-light` + `github-dark-dimmed`) và công thức KaTeX thích ứng theo theme.
- Hệ thống nhận diện tách rời khỏi sắc cyan neon của logo tạm thời và giữ sân khấu nền trung tính cho các bài dự thi Cuộc thi Logo.

## Colors

Bảng màu đặt sự trang trọng của **Institutional Navy** làm trục chính, kết hợp **Deep Cyan-Teal** cho các tín hiệu kỹ thuật và liên kết tương tác, cùng **Scholarly Gold** cho giải thưởng và điểm nhấn biên tập hiếm gặp.

### Primary
- **Institutional Navy** (`institutional-navy`, hover `institutional-navy-deep`, tint `institutional-navy-soft`): Màu neo thương hiệu cho nút hành động chính, trạng thái điều hướng đang chọn và điểm nhấn cấu trúc ở Light Mode. Trong Dark Mode, chuyển sang **Nocturne Navy** (`nocturne-navy`, hover `nocturne-navy-hover`) cho nền nút có chữ trắng đạt tương phản cao, kết hợp **Nocturne Navy Ink** (`nocturne-navy-ink`) trên nền `nocturne-navy-soft` cho văn bản và icon.

### Secondary
- **Deep Cyan-Teal** (`deep-cyan-teal`, hover `deep-cyan-teal-hover`, tint `deep-cyan-teal-soft`): Dùng cho liên kết nội tuyến, chỉ báo công nghệ, icon chuyên mục và viền focus bàn phím ở Light Mode. Trong Dark Mode, chuyển sang **Muted Slate-Cerulean** (`luminous-teal`, hover `luminous-teal-hover`, nền chữ tối `luminous-teal-ink` khi làm nền nút, tint `luminous-teal-soft`) — sắc xanh đá trầm ấm hài hòa trên nền than ấm, tránh cảm giác xanh neon AI chói mắt.

### Tertiary
- **Scholarly Gold** (`scholarly-gold`, chữ trên nền nhạt `scholarly-gold-ink`, tint `scholarly-gold-soft`): Dành riêng cho huy hiệu giải thưởng (`awardRank`), bài viết/dự án được ghim nổi bật và các mốc thành tựu học thuật. Trong Dark Mode dùng **Luminous Gold** (`luminous-gold`, nền `luminous-gold-soft`, chữ `luminous-gold-ink`).

### Neutral
- **Light Mode (Warm Paper)**: Nền trang dùng **Paper Canvas** (`paper-canvas`) ấm nhẹ giúp giảm mỏi mắt khi đọc bài nghiên cứu dài, nâng bởi **Paper Surface** (`paper-surface`) cho card/header và **Paper Subtle** (`paper-subtle`) cho footer, callout, khối code. Hệ mực gồm **Ink Primary** (`ink-primary`), **Ink Secondary** (`ink-secondary`) và **Ink Tertiary** (`ink-tertiary`), phân cách bởi đường kẻ mảnh **Hairline Light** (`hairline-light`) và **Hairline Light Strong** (`hairline-light-strong`).
- **Dark Mode (Nocturne Ink)**: Nền trang **Nocturne Canvas** (`nocturne-canvas`), card **Nocturne Surface** (`nocturne-surface`) và vùng phụ **Nocturne Subtle** (`nocturne-subtle`), kết hợp hệ mực ngà **Nocturne Ink Primary** (`nocturne-ink-primary`), **Nocturne Ink Secondary** (`nocturne-ink-secondary`) và **Nocturne Ink Tertiary** (`nocturne-ink-tertiary`), phân cách bởi **Hairline Dark** (`hairline-dark`) và **Hairline Dark Strong** (`hairline-dark-strong`).
- **Semantic Status**: `status-success`, `status-warning`, `status-danger` được ánh xạ sang các cặp nền/chữ riêng cho Light và Dark Mode để nhãn trạng thái sự kiện, cảnh báo nội bộ và lỗi biểu mẫu luôn dễ phân biệt.

### Named Rules
**The Paper & Ink Rule.** Nền trang công khai ưu tiên tông giấy ấm (`paper-canvas`) hoặc mực đêm (`nocturne-canvas`) thay vì trắng lạnh hay đen tuyệt đối `#000000`, tạo độ tương phản tự nhiên cho đọc sâu.
**The Dual-Mode Contrast Parity Rule.** Mọi token chữ, đường viền và trạng thái hover/focus/disabled đều phải đạt chuẩn tương phản WCAG AA (`>= 4.5:1` cho chữ thường, `>= 3:1` cho thành phần UI) độc lập ở cả Light Mode lẫn Dark Mode.
**The Logo-Agnostic Palette Rule.** Không trích màu neon từ logo tạm thời làm màu chủ đạo hoặc màu nhấn giao diện; bảng màu Navy + Cyan-Teal + Gold đứng vững ngay cả khi CLB thay logo mới.

## Typography

**Display Font:** `Newsreader` (fallback: `Georgia, serif`)
**Body Font:** `Be Vietnam Pro` (fallback: `ui-sans-serif, system-ui, sans-serif`)
**Label/Mono Font:** `JetBrains Mono` (fallback: `ui-monospace, monospace`)

**Character:** Sự đối thoại giữa nét serif biên tập của `Newsreader` và cấu trúc hình học rõ ràng, hỗ trợ dấu tiếng Việt cân xứng của `Be Vietnam Pro` mang lại khí chất của một tạp chí nghiên cứu AI hiện đại; `JetBrains Mono` Neo giữ phần siêu dữ liệu kỹ thuật và khối code sắc sảo, thẳng hàng số liệu (`tabular-nums`).

### Hierarchy
- **Display** (Weight `600`, `clamp(2.25rem, 4vw, 3.375rem)`, line-height `1.12`, tracking `-0.02em`, `Newsreader`): Tiêu đề Hero Trang chủ và tiêu đề chính các trang đích công khai.
- **Headline** (Weight `600`, `clamp(1.625rem, 2.5vw, 2.125rem)`, line-height `1.2`, tracking `-0.015em`, `Newsreader`): Tiêu đề mục lớn (Sự kiện, Dự án, Cơ cấu tổ chức, Đối tác) và `H1` chi tiết bài viết.
- **Title** (Weight `600`, `1.25rem`, line-height `1.32`, `Newsreader` trên Public/Read hoặc `Be Vietnam Pro` trong CMS/Operate): Tiêu đề card sự kiện, card dự án và tiểu mục nội dung.
- **Body** (Weight `400`, `1rem` UI / `1.0625rem` bài viết, line-height `1.68`, độ dài dòng tối đa `68ch` / `740px`, `Be Vietnam Pro`): Đoạn văn bản, mô tả, nội dung Markdown và điều khiển giao diện.
- **Label** (Weight `600`, `0.75rem`, letter-spacing `0.08em`, uppercase, `Be Vietnam Pro`): Kicker phía trên tiêu đề, nhãn mục điều hướng và phân nhóm thông tin.
- **Mono** (Weight `500`, `0.8125rem`, `tabular-nums`, `JetBrains Mono`): Mã ban (`BCN`, `TECH`, `MED`), năm công bố, bộ đếm lượt quét QR, điểm chấm Vòng 2 và mã nguồn.

### Named Rules
**The Serif-for-Voice, Sans-for-Work Rule.** Dùng `Newsreader` cho tiếng nói biên tập và tiêu đề bài viết; chuyển toàn bộ nhãn điều khiển, biểu mẫu và bảng thao tác ở `/quan-tri` sang `Be Vietnam Pro` để tối ưu tốc độ quét mắt.
**The 68ch Monograph Measure Rule.** Cột đọc học thuật (`MarkdownArticle`) không bao giờ giãn quá `740px` (`~68ch`), giữ nhịp đọc thoải mái trên màn hình rộng.

## Layout

Hệ thống dùng nhịp khoảng cách **4px / 8px** (`4`, `8`, `16`, `24`, `32`, `48`, `64`, `80px`). Các trang Public Portal neo trong khung `max-w-6xl` (`1200px`, lề ngang `16px` trên mobile và `24px` từ `640px` trở lên), phân chia bằng các dải section ngăn cách bởi đường kẻ ngang `1px` mảnh.

- **Trang chủ (Editorial Bento + Asymmetric Hero)**: Hero chia tỷ lệ `7:5` hoặc khối chữ biên tập kèm bảng tóm tắt chỉ số / điểm nhấn CLB ở cột phải trên desktop (`>= 1024px`), xếp dọc gọn gàng trên mobile (`375px`). Các lưới Sự kiện và Dự án dùng 3 cột đều hoặc thẻ nổi bật span 2 cột có kiểm soát.
- **Trang Đọc Học thuật (`/du-an/[slug]`, `/su-kien/[slug]`)**: Cột nội dung `740px` đi cùng thanh Mục lục (`240px`, `position: sticky`, `top: 96px`) trên màn hình `>= 1024px`, tự động thu gọn thành hộp `<details>` trên mobile/tablet.
- **Không gian CMS (`/quan-tri`)**: Mở rộng khung `max-w-7xl` (`1280px`) với lưới `12 cột` (`3 cột` sidebar điều hướng + `9 cột` nội dung biên tập), khoảng cách chặt hơn ở mức `16px–24px` để hiển thị được nhiều trường nhập liệu và danh sách hơn.

## Elevation & Depth

Hệ thống áp dụng triết lý **Tonal Layering + Hairline Borders** (phân tầng bằng sắc độ nền và đường kẻ `1px` thay vì đổ bóng dày). Ở trạng thái tĩnh, mọi card, panel và thanh điều hướng đều phẳng hoàn toàn. Độ nổi chỉ xuất hiện khi người dùng tương tác trực tiếp hoặc ở các lớp phủ nổi trên bề mặt trang.

### Shadow Vocabulary
- **Card Hover Lift** (`box-shadow: 0 8px 24px -12px rgba(17, 24, 39, 0.12)` ở Light Mode; `0 10px 28px -10px rgba(0, 0, 0, 0.55)` ở Dark Mode): Chỉ áp dụng khi hover các card có thể nhấn vào, đi kèm chuyển dịch `-2px` theo trục dọc và đổi viền sang `hairline-strong`.
- **Floating Popover / Modal** (`box-shadow: 0 18px 40px -16px rgba(17, 24, 39, 0.18)` ở Light Mode; `0 20px 44px -14px rgba(0, 0, 0, 0.72)` ở Dark Mode): Dành riêng cho menu chuông thông báo (`NotificationBell`), hộp thoại xác nhận và drawer di động.

### Named Rules
**The Hairline-First Rule.** Bề mặt mặc định phải phẳng; ranh giới giữa các vùng thông tin được định nghĩa bằng đường kẻ `1px` sắc nét và bước nhảy sắc độ nền (`canvas` -> `surface` -> `subtle`), không dùng bóng đổ để trang trí tĩnh.

## Shapes

Ngôn ngữ hình khối tiết chế, góc bo vừa phải phản ánh sự chuẩn xác kỹ thuật:
- **Góc nhỏ sắc nét (`6px`)**: Dùng cho nút bấm, ô nhập liệu, tag phân loại và nút chuyển trang để giao diện giữ cảm giác gọn gàng, không quá tròn kiểu ứng dụng giải trí.
- **Góc vừa (`10px`–`12px`)**: Dùng cho card nội dung (`10px`), panel mục lục, callout tuyển thành viên và modal (`12px`).
- **Hình viên thuốc (`9999px`)**: Giới hạn nghiêm ngặt cho badge trạng thái nhỏ gọn, nút chọn lọc dạng pill và khung ảnh đại diện/logo tròn.
- **Khung trưng bày tác phẩm & Logo**: Biểu trưng tạm thời `ClubLogo` và bài dự thi Cuộc thi Logo luôn được đặt trong khung nền trung tính có viền mảnh (`1px`) để tách bạch sạch sẽ trên cả nền giấy sáng và nền đêm tối.

## Components

Mọi thành phần tương tác đảm bảo vùng chạm tối thiểu `44×44px`, con trỏ `pointer` và vòng focus `:focus-visible` `2px` rõ ràng.

### Buttons
- **Shape:** Bo góc nhỏ tiết chế (`6px`), chiều cao tối thiểu `44px`.
- **Primary:** Nền `institutional-navy` (Dark: `nocturne-navy`), chữ trắng tinh, `Be Vietnam Pro` weight `600`, padding ngang `20px`.
- **Hover / Focus:** Nền chuyển sang `institutional-navy-deep` (Dark: `nocturne-navy-hover`) trong `180ms`, hiển thị vòng focus `2px` màu `deep-cyan-teal` (Dark: `luminous-teal-hover`) cách viền `2px`.
- **Secondary / Ghost:** Secondary dùng nền `paper-surface` (Dark: `nocturne-surface`), viền `1px` `hairline-light-strong` (Dark: `hairline-dark-strong`); Ghost dùng nền trong suốt, chuyển sang `paper-subtle` / `nocturne-subtle` khi hover.

### Chips
- **Style:** Bo góc `6px` cho tag kỹ thuật/chủ đề (`JetBrains Mono` `12px`) hoặc `9999px` cho badge trạng thái sống (`Đang diễn ra`, `Nội bộ`, `Giải thưởng`).
- **State:** Tab/chip lọc có trạng thái chưa chọn (nền `surface`, viền `hairline`) và đang chọn (nền `institutional-navy` / `nocturne-navy`, chữ trắng).

### Cards / Containers
- **Corner Style:** Bo góc vừa (`10px`).
- **Background:** `paper-surface` trên nền `paper-canvas` (Dark: `nocturne-surface` trên `nocturne-canvas`); các card thống kê/đối tác tĩnh có thể dùng nền `subtle`.
- **Shadow Strategy:** Phẳng mặc định; card tương tác (Sự kiện, Dự án) áp dụng Shadow Hover Lift khi hover.
- **Border:** `1px solid` `hairline-light` (Dark: `hairline-dark`).
- **Internal Padding:** `24px` (`20px` trên mobile nhỏ).

### Inputs / Fields
- **Style:** Nền `paper-surface` (Dark: `nocturne-canvas` để tạo độ sâu lún vào trong card `nocturne-surface`), viền `1px` `hairline-light-strong` (Dark: `hairline-dark-strong`), bo góc `6px`, chiều cao tối thiểu `44px`.
- **Focus:** Viền chuyển sang `deep-cyan-teal` (Dark: `luminous-teal`) kèm outline ngoài `2px` không làm xê dịch bố cục.
- **Error / Disabled:** Lỗi dùng viền `status-danger` kèm dòng thông báo văn bản và icon Lucide bên dưới; trạng thái vô hiệu giảm opacity xuống `0.55` và khóa con trỏ.

### Navigation
- **Top Bar & Theme Toggle:** Thanh header dính (`backdrop-blur`), cao khoảng `68px`, giữ nguyên `ClubLogo`, 5 liên kết tiếng Việt (`Trang chủ`, `Giới thiệu`, `Sự kiện`, `Dự án`, `Đối tác`), `NotificationBell`, nút chuyển **Light / Dark Mode** (`>= 44×44px`, có `aria-label` rõ ràng) và khối tài khoản thành viên. Trên mobile (`< 768px`), menu mở dạng drawer dọc với từng mục cao tối thiểu `44px`.
- **CMS Navigation (`/quan-tri`):** Thanh bên `3 cột` trên desktop và dải tab cuộn ngang trên mobile, toàn bộ nhãn dùng `Be Vietnam Pro`.

### Academic Reader (`MarkdownArticle`)
- **Typography & Math:** Tiêu đề bên trong bài dùng `Newsreader`, thân bài dùng `Be Vietnam Pro` `17px` (`line-height: 1.75`), công thức toán KaTeX kế thừa màu mực hiện hành và cuộn ngang mượt khi vượt chiều rộng.
- **Dual-Theme Code Blocks:** Khối mã nguồn dùng Shiki hai chế độ (`github-light` cho Light Mode, `github-dark-dimmed` cho Dark Mode) trong khung nền `subtle` có viền `1px`.

### Logo Contest Gallery (`/events/logo-contest`)
- **Neutral Stage:** Mỗi bài dự thi (`1:1`) được đặt trong khung nền trung tính bảo toàn màu sắc gốc của tác phẩm; modal soi chi tiết cung cấp công tắc nền Sáng / Tối / Ô bàn cờ để BCN kiểm tra tính ứng dụng của logo mà không bị ảnh hưởng bởi chế độ Light/Dark của trang.

## Do's and Don'ts

### Do:
- **Do** sử dụng cặp font `Newsreader` + `Be Vietnam Pro` + `JetBrains Mono` với subset `vietnamese` đầy đủ và giữ độ rộng cột bài viết tối đa `740px` (`~68ch`).
- **Do** kiểm tra độc lập độ tương phản WCAG AA (`>= 4.5:1` chữ thường, `>= 3:1` UI) trên cả Warm Paper Light Mode và Nocturne Dark Mode trước khi bàn giao.
- **Do** nâng cấp Shiki trong trình đọc Markdown sang dual-theme (`github-light` + `github-dark-dimmed`) và gắn script chống chớp sáng (anti-FOUC) cho Theme Toggle.
- **Do** giữ `ClubLogo` tách biệt khỏi bảng màu thương hiệu chính và đặt bài thi Logo Contest trên nền trình bày trung tính.
- **Do** giữ nguyên toàn bộ icon từ `lucide-react` (SVG) với vùng chạm `>= 44×44px` và `:focus-visible` `2px`.

### Don't:
- **Don't** dùng màu cyan neon `#00FFFF` từ logo tạm thời làm màu nền, màu chữ hoặc màu nhấn giao diện.
- **Don't** giữ lại bảng màu Tailwind mặc định `#0284C7` / Slate generic hoặc Shiki một theme `github-light` khi bật Dark Mode.
- **Don't** dùng emoji làm icon điều hướng, nút thao tác hay tiêu đề danh mục.
- **Don't** dùng tiêu đề serif `Newsreader` cho các bảng dày đặc, nhãn form hoặc màn hình thao tác nhanh trong CMS `/quan-tri`.
- **Don't** làm thay đổi độ dài vùng chứa khi hover (tránh `scale` lớn gây xô lệch layout) và luôn tôn trọng `prefers-reduced-motion: reduce`.
