# UET AI Core Portal (`uet-ai-hub`)

Cổng thông tin chính thức, CMS quản trị nội dung và nền tảng tổ chức hoạt động nội bộ của **Câu lạc bộ Trí tuệ Nhân tạo UET (UET AI — Trường Đại học Công nghệ, ĐHQGHN)**.

> **Lưu ý về cấu hình môi trường (`.env.local`) & Google Sheets:**
> Toàn bộ khóa bí mật (`SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_SESSION_SECRET`, `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`, v.v.) không được lưu trên GitHub. Thành viên tham gia phát triển hoặc kiểm thử **vui lòng liên hệ trực tiếp chủ dự án (`@TTins1702`)** để được cấp file `.env.local` và quyền truy cập Google Sheets Whitelist ([Google Sheets](https://docs.google.com/spreadsheets/u/0/)).

---

## 1. Công nghệ sử dụng

- **Framework:** Next.js 15 (App Router, `output: 'standalone'`), React 19, TypeScript 5
- **Giao diện:** Tailwind CSS v4, Lucide Icons, Light Mode Bento Design
- **Backend & Dữ liệu:** Supabase (PostgreSQL, Row Level Security, Google OAuth, Private/Public Storage Buckets)
- **Xử lý nội dung & đa phương tiện:**
  - `sharp`: kiểm tra tỷ lệ/kích thước ảnh, xóa EXIF metadata, nén sang WebP
  - `qrcode`: sinh Dynamic QR dạng PNG/SVG cho sự kiện
  - `unified` / `remark` / `rehype` / `katex` / `shiki`: render Markdown học thuật, công thức toán LaTeX và tô sáng cú pháp code
  - `jose` & `otplib`: xác thực phiên JWT/JWKS, mã hóa AES-256-GCM và TOTP 2FA cho cổng Admin ẩn
  - `zod`: chuẩn hóa và kiểm tra dữ liệu đầu vào toàn hệ thống
- **Kiểm thử:** Vitest (`npx vitest run`) + TypeScript (`tsc --noEmit`)

---

## 2. Kiến trúc chức năng & Bản đồ Route

### 2.1. Cổng thông tin công khai (Public Portal)
| Đường dẫn | Chức năng |
| :--- | :--- |
| `/` | Trang chủ Bento showcase (Giới thiệu nhanh, Dự án/Trò chơi nổi bật, Sự kiện, Đối tác, Banner tuyển thành viên) |
| `/gioi-thieu` | Cơ cấu 3 Ban + 6 Tiểu ban, FAQ, và nút **Xem thành viên** (chỉ mở cho thành viên đã đăng nhập, ẩn email) |
| `/su-kien` | Danh sách sự kiện công khai & nội bộ (tự động hiện banner Cuộc thi Logo cho thành viên hợp lệ), bộ lọc trạng thái/tag/từ khóa |
| `/su-kien/[slug]` | Chi tiết sự kiện, lịch trình, diễn giả, nút đăng ký, Dynamic QR, tài liệu & Recap sau sự kiện |
| `/dang-ky/[slug]` | Endpoint Dynamic QR: ghi nhận lượt quét (`registration_clicks`) và chuyển hướng tới link đăng ký đích |
| `/du-an` & `/du-an/[slug]` | Thư viện dự án AI, nghiên cứu, giải thưởng và trò chơi tương tác (Markdown + LaTeX + Code) |
| `/doi-tac` | Danh sách đối tác đồng hành cùng CLB |

### 2.2. Xác thực & CMS Biên tập (`/quan-tri`)
| Đường dẫn | Quyền truy cập | Chức năng |
| :--- | :--- | :--- |
| `/dang-nhap` | Mọi người | Đăng nhập Google OAuth qua Supabase, kiểm tra whitelist bảng `members` |
| `/quan-tri` | `editor` (active) hoặc Admin | Trang tổng quan CMS |
| `/quan-tri/su-kien` | `editor` (active) hoặc Admin | Tạo/sửa sự kiện công khai/nội bộ, tải QR PNG/SVG, đăng ảnh Recap & tài liệu |
| `/quan-tri/du-an` | `editor` (active) hoặc Admin | Quản lý dự án AI và trò chơi tương tác |
| `/quan-tri/cau-hinh` | `editor` (active) hoặc Admin | Cấu hình thông tin CLB, banner tuyển thành viên, nhân sự tổ chức, FAQ, đối tác |

### 2.3. Cổng Admin ẩn (`ADMIN_GATE_PATH`, mặc định `/system-gate-admin`)
- `/system-gate-admin`: Đăng nhập kỹ thuật (username + password + TOTP 2FA tùy chọn, có rate-limit)
- `/system-gate-admin/dashboard`: Đồng bộ Google Sheets Whitelist (`POST /api/admin/whitelist/sync`), quản lý quyền `editor`/`is_bcn`/`locked`/`alumni`, cấu hình 3 câu hỏi bảo mật & 8 mã khôi phục offline, bật TOTP 2FA, tạo Sub-Admin
- `/system-gate-admin/recovery`: Khôi phục khẩn cấp Root Admin bằng 3 câu hỏi bảo mật + 1 mã khôi phục dùng một lần

### 2.4. Plugin Cuộc thi Thiết kế Logo (`/events/logo-contest`)
Plugin sự kiện thi đấu 2 vòng ẩn danh theo `contest_slug`:
1. **`draft`**: BCN/Admin cấu hình tiêu đề, mô tả, giải thưởng, hạn chót, liên kết sự kiện Core.
2. **`r1_submission`**: Thành viên `active` & BCN nộp tối đa 3 phương án ảnh `1:1` (PNG/JPG `>= 1024×1024px`, `<= 10MB`, tự xóa EXIF & nén WebP); BCN/Admin duyệt sơ loại ẩn danh (khóa tự duyệt).
3. **`r1_voting`**: Bình chọn ẩn danh (Thành viên: tối đa 3 phiếu; BCN: tối đa 5 phiếu; khóa tự vote; ẩn số phiếu & danh tính tác giả).
4. **`r1_tiebreak`** *(nếu đồng phiếu ranh giới)*: Chọn **Top 5** (nếu `< 10` tác giả hợp lệ) hoặc **Top 8** (nếu `>= 10` tác giả hợp lệ); nếu bằng phiếu ở hạng ranh giới, BCN phân xử ẩn danh.
5. **`r2_supplement`**: Top Vòng 2 nộp bổ sung ý nghĩa thiết kế + file `.svg` sạch (sanitize chặt, chỉ cho BCN/Admin tải dạng attachment `application/octet-stream`, không bao giờ render inline). Hỗ trợ yêu cầu nộp lại hoặc loại quá hạn & đôn bài dự bị.
6. **`r2_voting`**: Thành viên bình chọn tối đa 1 phiếu (**70%** trọng số) + BCN chấm thang `0.0 – 10.0` (**30%** trọng số, khóa tự chấm, BCN không vote). Công thức chuẩn hóa thang tối đa `10.00`:
   - `Điểm Vote = (V_i / V_max) × 10`
   - `Tổng điểm = 0.7 × Điểm Vote + 0.3 × Điểm BCN`
7. **`r2_locked`**: Khóa sổ tổng hợp điểm (vẫn ẩn danh trước khi công bố).
8. **`final_tiebreak`** *(nếu đồng tổng điểm #1)*: Bình chọn phụ **24 giờ** giữa các phương án đồng hạng #1.
9. **`published`**: Đóng băng kết quả (`final_snapshot_json`), mở khóa tên tác giả, chuyển sang chế độ lưu trữ chỉ đọc (Read-only Archive, cho phép cả `alumni` xem).

### 2.5. Trung tâm Thông báo trên Header (`NotificationBell`)
- Biểu tượng chuông trên thanh điều hướng (`GET /api/notifications`, `POST /api/notifications/read`).
- Tự động phát thông báo ngôn ngữ tự nhiên khi:
  - Đăng sự kiện mới (công khai hoặc nội bộ), dự án/trò chơi mới, đối tác mới, cập nhật giới thiệu/nhân sự CLB.
  - Cuộc thi Logo chuyển vòng mới, duyệt/từ chối bài thi, lọt Top Vòng 2, yêu cầu sửa SVG, và **thông báo riêng cho tác giả kèm số lượt bình chọn hiện tại trên bài của mình** (tuyệt đối không lộ người vote).
- Phân tầng hiển thị theo `scope`: `public` (mọi người), `members` (`active` + `alumni`), `active_members` (`active`), `personal` (chỉ đúng người nhận).

---

## 3. Cấu trúc thư mục

```text
src/
  app/
    page.tsx, gioi-thieu/, su-kien/, du-an/, doi-tac/, dang-ky/[slug]/
    dang-nhap/, auth/callback/
    quan-tri/                      # CMS cho Editor & Admin
    [adminGate]/                   # Hidden Admin Gate
    events/logo-contest/           # Plugin Cuộc thi Thiết kế Logo
    api/                           # Route Handlers (auth, cms, admin, cron, events, logo-contest, notifications)
  components/                      # UI components theo domain (brand, club, cms, content, events, layout, logo-contest, ui)
  lib/                             # Supabase clients, server cache, validation, CMS route helpers
  modules/                         # Nghiệp vụ lõi tách biệt (admin-auth, auth, club, content, events, logo-contest, media, notifications, pages, plugins, projects, whitelist-sync)
supabase/
  seed.sql                         # Khởi tạo club_settings mặc định
  migrations/
    0001_core_schema.sql           # 11 bảng Core + RLS + storage buckets
    0002_logo_contest.sql          # 5 bảng plugin Logo Contest + RLS deny-all
    0003_notifications.sql         # 2 bảng thông báo + RLS deny-all
scripts/
  seed-root-admin.ts               # Script tạo tài khoản Root Admin & 8 recovery codes
tests/                             # Toàn bộ unit & integration tests (Vitest)
docs/
  HANDOVER.md                      # Tài liệu vận hành & bàn giao nhiệm kỳ BCN
  superpowers/                     # Specs và plans kỹ thuật
```

---

## 4. Hướng dẫn cài đặt & chạy Local cho thành viên

### Bước 1: Clone & cài đặt thư viện
```bash
git clone https://github.com/TTins1702/uet-ai-hub.git
cd uet-ai-hub
npm install
```

### Bước 2: Thiết lập biến môi trường (`.env.local`)
Tạo file `.env.local` ở thư mục gốc dựa trên mẫu `.env.example`:

> **Liên hệ lấy giá trị thật:** Nhắn trực tiếp chủ dự án (`@TTins1702`) để nhận file `.env.local` cấu hình sẵn Supabase, Secret Keys và Google Service Account. **Tuyệt đối không commit `.env.local` lên Git.**

| Biến | Mục đích |
| :--- | :--- |
| `NEXT_PUBLIC_APP_URL` | URL gốc ứng dụng (local: `http://localhost:3000`, không có `/` cuối) |
| `NEXT_PUBLIC_SUPABASE_URL` | URL project Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase Publishable / Anon Key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase Secret / Service Role Key (chỉ chạy ở server) |
| `ADMIN_GATE_PATH` | Đường dẫn cổng Admin ẩn (mặc định `/system-gate-admin`) |
| `ADMIN_SESSION_SECRET` | Chuỗi bí mật `>= 32` ký tự để ký JWT Admin |
| `ADMIN_TOTP_ENCRYPTION_KEY` | Chuỗi bí mật `>= 32` ký tự để mã hóa khóa TOTP 2FA |
| `CRON_SECRET` | Token bảo vệ endpoint `/api/cron/sync-whitelist` (`>= 16` ký tự) |
| `ROOT_ADMIN_USERNAME` / `ROOT_ADMIN_PASSWORD` | Tài khoản khởi tạo khi chạy `scripts/seed-root-admin.ts` |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` / `_PRIVATE_KEY` | Service Account đọc Google Sheets danh sách thành viên (chỉ cần quyền Viewer) |
| `GOOGLE_SHEETS_ID` / `GOOGLE_SHEETS_RANGE` | ID Google Sheet & vùng dữ liệu 6 cột (`Email`, `Họ tên`, `Vai trò`, `Ban`, `Khóa/Gen`, `Trạng thái`) |

### Bước 3: Khởi tạo Database (chỉ làm khi dựng Supabase project mới)
Nếu dùng Supabase chung của CLB đã chạy sẵn migration thì bỏ qua bước này. Nếu tự dựng project Supabase riêng:
1. Mở **Supabase Dashboard → SQL Editor** và chạy lần lượt theo đúng thứ tự:
   - `supabase/migrations/0001_core_schema.sql`
   - `supabase/seed.sql`
   - `supabase/migrations/0002_logo_contest.sql`
   - `supabase/migrations/0003_notifications.sql`
2. Bật Google Provider trong **Supabase Auth → Providers** và thêm callback `<NEXT_PUBLIC_APP_URL>/auth/callback`.
3. Chạy seed Root Admin một lần:
   ```bash
   npx tsx scripts/seed-root-admin.ts
   ```
   *(Lưu lại 8 mã khôi phục hiển thị một lần trên terminal.)*

### Bước 4: Chạy ứng dụng
```bash
# Chạy môi trường phát triển (hot-reload)
npm run dev

# Hoặc build & chạy giống môi trường production
npm run build
npm run start
```
Mở trình duyệt tại `http://localhost:3000`.

---

## 5. Hướng dẫn sử dụng & kiểm thử dành cho thành viên dự án

### 5.1. Kiểm thử tự động (Automated Verification)
Trước khi commit hoặc tạo Pull Request, luôn chạy đủ 3 lệnh sau:
```bash
npm run typecheck    # Kiểm tra TypeScript (0 lỗi)
npx vitest run       # Chạy toàn bộ bộ test tự động (22 file test / 242 test cases)
npm run build        # Kiểm tra biên dịch Next.js production
```

### 5.2. Checklist kiểm thử thủ công theo vai trò (Manual E2E)

1. **Khách chưa đăng nhập:**
   - Truy cập `/`, `/gioi-thieu`, `/su-kien`, `/du-an`, `/doi-tac`: chỉ hiển thị dữ liệu công khai (`public`); danh sách thành viên chi tiết trên `/gioi-thieu` và sự kiện `internal` phải ẩn hoàn toàn.
   - Truy cập `/events/logo-contest`: tự chuyển hướng sang `/dang-nhap?next=%2Fevents%2Flogo-contest`.
   - Chuông thông báo trên Header chỉ hiện các thông báo `public` và lưu trạng thái đã đọc vào `localStorage`.

2. **Đăng nhập Google OAuth (`/dang-nhap`) & Phân quyền thành viên:**
   - Email nằm trong Google Sheet whitelist (đã đồng bộ vào bảng `members`) mới đăng nhập được; email ngoài danh sách bị từ chối với thông báo rõ ràng.
   - **Thành viên `active`:** thấy sự kiện nội bộ, xem được modal **Xem thành viên** ở `/gioi-thieu`, thấy banner Cuộc thi Logo trên `/su-kien` (khi cuộc thi khác `draft`), nhận thông báo `members` / `active_members` / `personal`.
   - **Cựu thành viên (`alumni`):** bị chặn truy cập `/events/logo-contest` khi cuộc thi đang diễn ra (`403`), chỉ xem được kết quả lưu trữ khi cuộc thi ở trạng thái `published`.
   - **Tài khoản `locked`:** bị chặn đăng nhập và chặn toàn bộ khu vực nội bộ.

3. **Kiểm thử CMS (`/quan-tri` — dành cho `editor` hoặc Admin):**
   - Tạo một sự kiện mới ở `/quan-tri/su-kien`, kiểm tra tải QR PNG/SVG, thử mở `/dang-ky/<slug>` để xác nhận bộ đếm click tăng và redirect đúng.
   - Kiểm tra chuông thông báo trên Header có xuất hiện thông báo tự động cho sự kiện/dự án/đối tác vừa tạo.

4. **Kiểm thử luồng Cuộc thi Logo (`/events/logo-contest`):**
   - Vào `/system-gate-admin` đăng nhập Root Admin (hoặc dùng tài khoản `is_bcn = true`).
   - Tại tab **Điều hành cuộc thi**: cấu hình thông tin, mở cổng `r1_submission`.
   - Dùng tài khoản thành viên nộp ảnh PNG/JPG tỷ lệ **1:1**, kích thước tối thiểu **`1024×1024px`** (và thử nộp ảnh sai tỷ lệ để xác nhận backend từ chối).
   - Dùng tài khoản BCN/Admin khác tác giả để duyệt sơ loại tại tab **Duyệt sơ loại** (xác nhận không lộ tên tác giả và **khóa tự duyệt** nếu là bài của chính mình).
   - Chuyển sang `r1_voting` → thử bình chọn (tối đa 3 phiếu thành viên / 5 phiếu BCN, khóa tự vote) → chuyển sang `r2_supplement`.
   - Nộp bổ sung ý nghĩa thiết kế + file `.svg` sạch cho bài Top Vòng 2 → kiểm tra Admin tải `.svg` dạng đính kèm (`attachment`) và thử nút loại quá hạn nếu thiếu hồ sơ.
   - Chuyển sang `r2_voting` → Thành viên bỏ 1 phiếu, BCN chấm điểm `0.0–10.0` (khóa tự chấm & BCN không vote) → chuyển `r2_locked` (kiểm tra bảng điểm 70/30 vẫn ẩn danh) → `published` (kiểm tra mở khóa tên tác giả và khóa chỉnh sửa cấu hình).

---

## 6. Tài liệu kỹ thuật liên quan

- Hướng dẫn vận hành, đồng bộ Google Sheets & bàn giao nhiệm kỳ BCN: [docs/HANDOVER.md](docs/HANDOVER.md)
- Tài liệu thiết kế kiến trúc Milestone 1 & Milestone 2: thư mục [docs/superpowers/](docs/superpowers/)
