# Tài liệu Bàn giao & Vận hành Hệ thống — UET AI Core Portal

Tài liệu này hướng dẫn Ban Chủ nhiệm (BCN) và Ban Kỹ thuật Câu lạc bộ Trí tuệ Nhân tạo UET (UET AI) thiết lập, vận hành và bàn giao hệ thống qua các nhiệm kỳ một cách an toàn, không phụ thuộc vào tài khoản cá nhân.

---

## 1. Chính sách Email chung của CLB (Shared-Email Policy)

Tất cả hạ tầng cốt lõi **bắt buộc** phải đăng ký bằng tài khoản email chính thức của CLB (ví dụ: `uetai@vnu.edu.vn` hoặc Google Workspace / Gmail chung của BCN), tuyệt đối không dùng email cá nhân của Chủ nhiệm hay Trưởng ban Kỹ thuật:

1. **Tên miền (Domain & DNS)**: Tài khoản quản lý tên miền phải thuộc email chung của CLB; bật khóa chuyển nhượng (Registrar Lock) và 2FA dùng trình quản lý mật khẩu dùng chung của BCN.
2. **GitHub Organization**: Tạo Organization thuộc sở hữu của tài khoản CLB; thành viên nhiệm kỳ chỉ được cấp quyền `Maintain`/`Write` và thu hồi quyền khi hết nhiệm kỳ.
3. **Vercel**: Project triển khai nằm trong Team/Account gắn email CLB.
4. **Supabase**: Organization và Project nằm trên tài khoản email CLB.
5. **Google Cloud Platform (GCP)**: Project chứa OAuth Consent Screen, OAuth Client ID và Service Account phải thuộc quyền Owner của email CLB.

---

## 2. Thiết lập Google Cloud OAuth & Google Sheets Private Sync

### 2.1. Google OAuth cho đăng nhập thành viên (`members`)

1. Truy cập Google Cloud Console bằng email chung CLB -> chọn hoặc tạo Project cho UET AI Portal.
2. Cấu hình **OAuth consent screen** (External/Internal tùy loại email; điền tên ứng dụng, email hỗ trợ của CLB và domain chính thức).
3. Tạo **OAuth 2.0 Client ID** (Application type: **Web application**):
   - **Authorized redirect URIs**: thêm URL callback của Supabase Auth:
     `https://<project-ref>.supabase.co/auth/v1/callback`
4. Trong **Supabase Dashboard -> Authentication -> Providers -> Google**, bật Google Provider và nhập `Client ID` + `Client Secret`.
5. Trong **Supabase Dashboard -> Authentication -> URL Configuration**:
   - Đặt **Site URL** là `NEXT_PUBLIC_APP_URL` (ví dụ `https://uetai.vn`).
   - Thêm `<NEXT_PUBLIC_APP_URL>/auth/callback` vào **Redirect URLs**.
6. **Cơ chế kiểm tra Whitelist**: Khi thành viên đăng nhập Google tại `/dang-nhap`, route `/auth/callback` kiểm tra email đã xác thực trong bảng `members`. Nếu chưa có trong whitelist, hệ thống tự động đăng xuất phiên OAuth và hiển thị:
   `"Email chưa nằm trong danh sách thành viên CLB, vui lòng liên hệ BCN"`.

### 2.2. Google Sheets Service Account (Đồng bộ Whitelist riêng tư)

1. Trong Google Cloud Console -> **APIs & Services -> Enable APIs**, bật **Google Sheets API**.
2. Vào **IAM & Admin -> Service Accounts -> Create Service Account**:
   - Đặt tên (ví dụ `uet-ai-whitelist-reader`), **không** cấp role chỉnh sửa hạ tầng (chỉ cần Service Account không có role GCP nhạy cảm).
   - Tạo khóa JSON mới (**Keys -> Add Key -> JSON**), lưu an toàn.
3. Mở file Google Sheet danh sách thành viên CLB (chế độ **Private / Hạn chế**, không công khai link):
   - Nhấn **Share**, dán địa chỉ `client_email` của Service Account và cấp quyền **Viewer (Chỉ xem)**.
4. Chuẩn hóa 6 cột đầu tiên trong Sheet (khớp `GOOGLE_SHEETS_RANGE=Sheet1!A:F`; parser đối chiếu theo tên tiêu đề chuẩn không phân biệt hoa thường/dấu):
   - Cột A: `Email` (`Email` hoặc `E-mail` — bắt buộc, khóa chính)
   - Cột B: `Họ tên` (chấp nhận `Họ tên`, `Họ và tên`, `Full name`, `Fullname`, `Tên` — lưu ý tên cột `full_name` có dấu gạch dưới `_` **không** khớp)
   - Cột C: `Vai trò` (`Vai trò` hoặc `Role`: nhận `Editor` / `Biên tập` / `Biên tập viên` -> `editor`; để trống hoặc giá trị khác mặc định `member`; cột này không bao giờ cấp quyền Admin)
   - Cột D: `Ban` (`Ban` hoặc `Department` -> `department`)
   - Cột E: `Khóa/Gen` (chấp nhận `Khóa/Gen`, `Khóa`, `Gen`, `Generation` -> `generation`)
   - Cột F: `Trạng thái` (`Trạng thái` hoặc `Status`: `Hoạt động` / để trống -> `active`; `Cựu thành viên` / `Đã rời` / `Alumni` -> `alumni`)
5. Điền biến môi trường:
   - `GOOGLE_SERVICE_ACCOUNT_EMAIL` = giá trị `client_email`
   - `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` = giá trị `private_key` (giữ nguyên ký tự `\n` khi dán lên Vercel/Docker env)
   - `GOOGLE_SHEETS_ID` = ID trên URL Google Sheet
   - `GOOGLE_SHEETS_RANGE` = `Sheet1!A:F` (hoặc tên tab tương ứng)

> **Lưu ý đồng bộ**:
> - Thành viên có `status = 'active'` trong DB nhưng không còn trên Sheet sẽ tự động chuyển sang `alumni` (trừ trường hợp đã bật `status_override = true` trên Admin Dashboard).
> - Các trường `is_bcn`, `position_label` (nhãn chức vụ hiển thị) và trạng thái khóa kỷ luật `locked` **không** đồng bộ từ Google Sheets — chúng được quản lý trực tiếp trong **Cổng Admin ẩn** (`PATCH /api/admin/members/[id]`), kèm cờ `role_override` và `status_override` để giữ nguyên giá trị chỉnh tay qua các lần sync hằng ngày.

---

## 3. Thiết lập Supabase (Migrations, RLS, Storage Buckets)

1. Mở **Supabase Dashboard -> SQL Editor** (hoặc dùng Supabase CLI) và chạy lần lượt:
   - `supabase/migrations/0001_core_schema.sql`
   - `supabase/seed.sql` (khởi tạo bản ghi mặc định `club_settings` với `id = 1`)
2. Kiểm tra danh sách bảng đã được bật **Row Level Security (RLS)**:
   - `members`, `admin_accounts`, `admin_recovery_codes`, `whitelist_sync_logs`
   - `club_settings`, `club_org_members`, `club_faqs`, `events`, `event_resources`, `projects`, `partners`
3. Kiểm tra Storage Buckets đã được tạo trong `0001_core_schema.sql`:
   - `public-media`: bucket công khai cho ảnh dự án, đối tác, nhân sự và sự kiện `public`.
   - `internal-media`: bucket **private** cho ảnh bìa và ảnh recap của sự kiện `internal`. Chỉ được truy cập qua Signed URL (TTL 3600 giây) do server cấp sau khi xác thực phiên thành viên hợp lệ.
4. Kiểm tra trigger bảo vệ Root Admin `trg_prevent_root_admin_mutation` trên bảng `admin_accounts` hoạt động bình thường (chặn xóa Root Admin hoặc sửa `username`, `is_root`, `is_active`).

---

## 4. Cấu hình Biến môi trường & Khởi tạo Root Admin

### 4.1. Biến môi trường bắt buộc (`.env.example`)

| Biến | Mô tả |
| --- | --- |
| `NEXT_PUBLIC_APP_URL` | URL công khai của portal (không có dấu `/` ở cuối) |
| `NEXT_PUBLIC_SUPABASE_URL` | URL dự án Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase Anon Public Key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase Service Role Key (**chỉ dùng ở server**) |
| `ADMIN_GATE_PATH` | Đường dẫn cổng Admin ẩn (mặc định `/system-gate-admin`, đúng 1 segment URL-safe) |
| `ADMIN_SESSION_SECRET` | Chuỗi ngẫu nhiên tối thiểu 32 ký tự để ký JWT Admin |
| `ADMIN_TOTP_ENCRYPTION_KEY` | Chuỗi ngẫu nhiên tối thiểu 32 ký tự để mã hóa AES-256-GCM khóa TOTP |
| `CRON_SECRET` | Chuỗi ngẫu nhiên tối thiểu 16 ký tự xác thực endpoint `/api/cron/sync-whitelist` |
| `ROOT_ADMIN_USERNAME` | Tên đăng nhập Root Admin dùng khi chạy script seed |
| `ROOT_ADMIN_PASSWORD` | Mật khẩu khởi tạo Root Admin (tối thiểu 8 ký tự) |

### 4.2. Chạy Seed Root Admin & Lưu 8 Mã khôi phục

```bash
npx tsx scripts/seed-root-admin.ts
```

- Script kiểm tra nếu chưa có Root Admin (`is_root = true`) thì tạo tài khoản Root Admin bất biến và sinh **8 mã khôi phục một lần (one-time recovery codes)** chỉ hiển thị **một lần duy nhất** trên terminal.
- **Bắt buộc**: In hoặc lưu offline 8 mã này vào kho lưu trữ bảo mật của BCN CLB. Không commit lên Git và không lưu trên Google Sheet công khai.

### 4.3. Thiết lập 3 Câu hỏi bảo mật & TOTP 2FA ngay sau khi Seed

1. Truy cập `<NEXT_PUBLIC_APP_URL><ADMIN_GATE_PATH>` (ví dụ `https://uetai.vn/system-gate-admin`) và đăng nhập bằng `ROOT_ADMIN_USERNAME` / `ROOT_ADMIN_PASSWORD`.
2. Vào `<ADMIN_GATE_PATH>/dashboard` -> mục **Bảo mật tài khoản**:
   - **Thiết lập 3 câu hỏi bảo mật** (`update_root_recovery`): điền đủ 3 câu hỏi và 3 câu trả lời mà BCN nhiệm kỳ nắm giữ (có thể tùy chọn tạo lại bộ 8 mã khôi phục mới nếu cần).
   - **Bật TOTP 2FA**: quét mã QR/secret bằng ứng dụng Authenticator dùng chung của BCN và nhập mã 6 số để kích hoạt.
3. **Quy trình Khôi phục khẩn cấp Root Admin**:
   - Truy cập `<ADMIN_GATE_PATH>/recovery`.
   - Nhập `username` (nếu cần), trả lời đúng **3 câu hỏi bảo mật**, nhập **1 mã khôi phục một lần** chưa sử dụng, và đặt mật khẩu mới (≥ 8 ký tự).
   - Khi khôi phục thành công, hệ thống **tự động tắt (reset) TOTP 2FA** (`totp_enabled = false`) để BCN mới đăng nhập lại và gắn Authenticator mới.

---

## 5. Vận hành Cron (Vercel) & Hướng dẫn chuyển sang Docker / VPS

### 5.1. Vercel Free Tier

- File `vercel.json` cấu hình sẵn Vercel Cron:
  - Endpoint: `GET /api/cron/sync-whitelist`
  - Lịch chạy: `0 2 * * *` (02:00 UTC hằng ngày, tức 09:00 giờ Việt Nam)
- Đảm bảo biến `CRON_SECRET` đã được khai báo trong Vercel Project Settings -> Environment Variables (Vercel tự gửi `Authorization: Bearer <CRON_SECRET>` khi gọi Cron).

### 5.2. Chuyển sang Docker / VPS (Self-Host Portable)

`next.config.ts` đã cấu hình sẵn `output: 'standalone'`. Khi cần chuyển từ Vercel sang VPS:

1. **Build Docker Image** (truyền `NEXT_PUBLIC_*` qua `--build-arg` để nhúng vào bundle client):
   ```bash
   docker build \
     --build-arg NEXT_PUBLIC_APP_URL=https://uetai.vn \
     --build-arg NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co \
     --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key> \
     -t uet-ai-portal:latest .
   ```
2. **Chạy Container** (image chạy non-root user `nextjs` trên cổng `3000`, `HOSTNAME=0.0.0.0`):
   ```bash
   docker run -d \
     --name uet-ai-portal \
     --restart unless-stopped \
     --env-file .env.production \
     -p 3000:3000 \
     uet-ai-portal:latest
   ```
3. **Thiết lập Cron trên VPS** (gọi `POST /api/cron/sync-whitelist` hằng ngày):
   ```cron
   0 2 * * * curl -fsS -X POST -H "Authorization: Bearer <CRON_SECRET>" https://uetai.vn/api/cron/sync-whitelist > /dev/null
   ```
4. Cấu hình Reverse Proxy (Nginx / Caddy / Cloudflare Tunnel) trỏ HTTPS vào `127.0.0.1:3000`.

---

## 6. Checklist Chuyển giao Nhiệm kỳ Hằng năm

Thực hiện đầy đủ các bước sau vào mỗi kỳ chuyển giao Ban Chủ nhiệm:

- [ ] **Tài khoản chung CLB**: Đổi mật khẩu email chung CLB, cập nhật số điện thoại/2FA khôi phục của BCN mới; rà soát thành viên trong GitHub Org, Vercel Team, Supabase Org và Google Cloud Project, gỡ quyền người đã rời BCN.
- [ ] **Danh sách thành viên (Google Sheet & Cổng Admin ẩn)**: Cập nhật danh sách nhiệm kỳ mới trên Google Sheet theo đúng 6 cột (`Email`, `Họ tên`, `Vai trò`, `Ban`, `Khóa/Gen`, `Trạng thái`). Vào `<ADMIN_GATE_PATH>/dashboard` bấm **Đồng bộ ngay** (`POST /api/admin/whitelist/sync`), kiểm tra `whitelist_sync_logs`, sau đó cập nhật `is_bcn`, `position_label` và trạng thái `locked` (nếu có) trực tiếp trong tab quản lý thành viên (`PATCH /api/admin/members/[id]`).
- [ ] **Xác nhận quyền Alumni**: Thành viên khóa trước chuyển sang `alumni` vẫn xem được sự kiện nội bộ đã tham gia nhưng nút đăng ký bị khóa với thông báo `"Hoạt động chỉ dành cho thành viên đang hoạt động"`.
- [ ] **Bàn giao Root Admin**:
  - Đăng nhập (hoặc khôi phục tại `<ADMIN_GATE_PATH>/recovery`) để đổi mật khẩu Root Admin.
  - Cập nhật lại **3 câu hỏi bảo mật** và **tạo mới 8 mã khôi phục offline** cho nhiệm kỳ mới.
  - Thiết lập lại **TOTP 2FA** trên thiết bị của BCN mới.
  - Vô hiệu hóa hoặc xóa các tài khoản Sub-Admin (`is_root = false`) của nhiệm kỳ cũ.
- [ ] **Xoay vòng bí mật (Secret Rotation)**: Tạo mới `ADMIN_SESSION_SECRET`, `ADMIN_TOTP_ENCRYPTION_KEY`, `CRON_SECRET` và cân nhắc đổi `ADMIN_GATE_PATH` sang đường dẫn bí mật mới cho nhiệm kỳ mới.
- [ ] **Cập nhật Cơ cấu tổ chức**: Vào `/quan-tri/cau-hinh` cập nhật danh sách BCN, Trưởng/Phó ban chuyên môn và Cố vấn cho trang `/gioi-thieu`.

---

## 7. Hướng dẫn Vận hành dành cho Editor (`/quan-tri`)

Người dùng có `role = 'editor'` và `status = 'active'` (hoặc Admin đang đăng nhập Hidden Admin Gate) có thể truy cập `/quan-tri`.

### 7.1. Quản lý Sự kiện, Dynamic QR & Recap (`/quan-tri/su-kien`)

1. **Phân quyền Công khai / Nội bộ (`visibility`)**:
   - `public`: Hiển thị trên `/su-kien`, trang chủ và `sitemap.xml`. Ảnh tải lên lưu ở bucket `public-media`.
   - `internal`: Chỉ hiển thị cho thành viên đã đăng nhập; ẩn hoàn toàn với khách và công cụ tìm kiếm (`noindex`). Ảnh tải lên lưu ở bucket private `internal-media`.
   - Khi đổi `visibility` của một sự kiện đã có ảnh, hệ thống tự động di chuyển ảnh giữa `public-media` và `internal-media`.
2. **Dynamic QR (PNG & SVG)**:
   - Mỗi sự kiện sau khi lưu có đường dẫn đăng ký thông minh `/dang-ky/<slug>` (tự động đếm lượt click `registration_clicks` và chuyển hướng đến `registrationUrl`).
   - Editor bấm tải **QR PNG** hoặc **QR SVG** ngay trong trang chỉnh sửa sự kiện (`GET /api/cms/events/[id]/qr?format=png|svg`). Nếu cần đổi link Google Form đích sau khi đã in poster, chỉ cần sửa `registrationUrl` trong CMS mà không cần in lại mã QR.
3. **Recap & Kiểm soát quyền Google Drive**:
   - Sau khi sự kiện kết thúc, chuyển `lifecycleStatus` sang `ended`, điền nội dung tổng kết Markdown (`recapMd`), tải ảnh recap (`recapGallery` — tự động nén sang WebP) và thêm tài liệu đính kèm (`resources`).
   - **Quy tắc kiểm tra link Drive**: Nếu tài liệu/ảnh/slide trên Google Drive chỉ chia sẻ nội bộ CLB, **bắt buộc** chọn `visibility = 'internal'` cho tài nguyên đó (ngay cả khi sự kiện là `public`) để khách vãng lai không thấy liên kết nội bộ.

### 7.2. Quản lý Dự án & Trò chơi (`/quan-tri/du-an`)

- Hỗ trợ soạn thảo Markdown học thuật (bảng biểu GFM, công thức toán LaTeX với `$ ... $` / `$$ ... $$`, code block tô sáng cú pháp với Shiki).
- Gắn link Live Demo / Trò chơi và Repository GitHub; có thể ghim `isFeatured` để xuất hiện tại Bento Grid trên Trang chủ.

### 7.3. Cấu hình CLB & Banner Tuyển thành viên (`/quan-tri/cau-hinh`)

- **Thông tin chung & Banner tuyển thành viên**: Bật `recruitmentEnabled`, nhập `recruitmentTitle`, `recruitmentUrl` để hiển thị banner tuyển quân nổi bật trên Trang chủ; tắt đi khi kết thúc đợt tuyển.
- **Cơ cấu tổ chức, FAQ & Đối tác**: Thêm/sửa/ẩn các mục; hệ thống áp dụng **Conditional Rendering** (mục nào có 0 bản ghi active sẽ tự động ẩn hoàn toàn khỏi trang công khai, không hiện khung trống).
