# Hướng dẫn Khởi động, Sử dụng và Kiểm thử UET AI Core Portal (`uet-ai-hub`)

Tài liệu này hướng dẫn đầy đủ từ bước **khởi động web lần đầu**, **cấu hình Google Sheets 7 cột**, **quy trình sử dụng theo từng vai trò** cho đến **checklist kiểm thử toàn hệ thống**.

---

## 1. Yêu cầu môi trường & Khởi động web từ đầu

- **Node.js**: Phiên bản `20.x` trở lên (đi kèm `npm`).
- **Tài khoản / Dịch vụ bên ngoài** *(bắt buộc khi chạy luồng đăng nhập Google, lưu Supabase, Upload ảnh hoặc đồng bộ Google Sheets; nếu chỉ mở xem giao diện công khai `/` thì chưa cần `.env.local`)*:
  - **Supabase Project**: PostgreSQL + Supabase Auth (bật Google OAuth provider) + 2 Storage Buckets (`public-media` và `internal-media`).
  - **Google Service Account + Google Sheets** *(cho nút Đồng bộ Whitelist / Cron)*.

### Bước 1: Cài đặt thư viện
Mở terminal tại thư mục `e:\UET-AI\uet-ai-hub`:

```powershell
cd e:\UET-AI\uet-ai-hub
npm install
```

### Bước 2: Tạo file `.env.local`
Sao chép từ `.env.example` sang `e:\UET-AI\uet-ai-hub\.env.local` và điền các biến sau:

| Biến môi trường | Bắt buộc | Mô tả |
| :--- | :---: | :--- |
| `NEXT_PUBLIC_APP_URL` | Có | URL gốc (local là `http://localhost:3000`) |
| `NEXT_PUBLIC_SUPABASE_URL` | Có | URL của Supabase project (`https://<ref>.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Có | Public Anon Key trong Supabase Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Có | Service Role Key (chỉ chạy phía server, không lộ ra client) |
| `ADMIN_GATE_PATH` | Có | Đường dẫn bí mật cổng Admin (mặc định `/system-gate-admin`) |
| `ADMIN_SESSION_SECRET` | Có | Chuỗi bí mật JWT Admin (>= 32 ký tự ngẫu nhiên) |
| `ADMIN_TOTP_ENCRYPTION_KEY` | Có | Khóa mã hóa AES-256-GCM cho TOTP (>= 32 ký tự) |
| `CRON_SECRET` | Có | Bí mật cho `/api/cron/sync-whitelist` (>= 16 ký tự) |
| `ROOT_ADMIN_USERNAME` | Khi seed | Tên đăng nhập tài khoản **Admin gốc** (VD: `rootadmin`) |
| `ROOT_ADMIN_PASSWORD` | Khi seed | Mật khẩu **Admin gốc** (>= 8 ký tự) |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | Khi sync Sheet | Email Service Account có quyền Xem trên Google Sheet |
| `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` | Khi sync Sheet | Private key Service Account (giữ nguyên `\n`) |
| `GOOGLE_SHEETS_ID` | Khi sync Sheet | ID bảng tính Google Sheets (chuỗi giữa `/d/` và `/edit`) |
| `GOOGLE_SHEETS_RANGE` | Tùy chọn | Vùng đọc sheet — mặc định **`Sheet1!A:G`** |

### Bước 3: Khởi tạo Database (Supabase SQL Editor) & Seed Admin gốc
1. Mở **Supabase Dashboard → SQL Editor**, chạy lần lượt **5 file migration** trên **cùng 1 database Supabase duy nhất** của project theo đúng thứ tự (file `0005` chỉ bổ sung cột vào bảng `members` có sẵn, **không** tạo thêm database mới):
   1. `supabase/migrations/0001_core_schema.sql` *(11 bảng cốt lõi, RLS, Storage Buckets)*
   2. `supabase/migrations/0002_logo_contest.sql` *(5 bảng Cuộc thi Logo + RLS; idempotent, tự seed/cập nhật giải thưởng mặc định: `Logo chính thức CLB UET AI, giấy chứng nhận và nhiều phần thưởng hấp dẫn khác`)*
   3. `supabase/migrations/0003_notifications.sql` *(Hệ thống thông báo)*
   4. `supabase/migrations/0004_member_onboarding.sql` *(Cột xác nhận hồ sơ lần đầu: `cohort_class_major`, `bio`, `profile_completed_at`)*
   5. `supabase/migrations/0005_member_sheet_and_approval.sql` *(Cột `school`, `position_override`, `pending_profile_json`, `profile_review_status`, `profile_review_note`)*
2. Chạy `supabase/seed.sql` để tạo cấu hình mặc định `club_settings` (`id = 1`).
3. Chạy lệnh tạo **Admin gốc (`Root Admin`)** và lưu lại 8 mã khôi phục dự phòng:
   ```powershell
   npx tsx scripts/seed-root-admin.ts
   ```
4. Trong **Supabase → Authentication → URL Configuration**, thêm Redirect URL:
   `http://localhost:3000/auth/callback`
5. Chia sẻ quyền **Người xem (Viewer)** Google Sheet danh sách thành viên cho email `GOOGLE_SERVICE_ACCOUNT_EMAIL`.

### Bước 4: Khởi động web & kiểm tra lệnh
Chạy trong `e:\UET-AI\uet-ai-hub`:

| Lệnh | Mục đích | Kết quả kỳ vọng |
| :--- | :--- | :--- |
| `npm run dev` | Khởi động server dev tại `http://localhost:3000` | Terminal báo `✓ Ready`, mở `http://localhost:3000` hoạt động mượt |
| `npm run typecheck` | Kiểm tra kiểu dữ liệu TypeScript (`tsc --noEmit`) | Thoát mã `0`, 0 lỗi |
| `npm test` | Chạy toàn bộ bộ unit & integration test (Vitest) | Pass `24/24` files, `265/265` tests |
| `npm run build` | Build bản Production (`next build`, `standalone`) | Build sạch 0 lỗi |
| `npm start` | Chạy bản Production vừa build trên cổng `3000` | Phục vụ ổn định |

> **Lưu ý khi chưa có `.env.local`:** Bạn vẫn chạy được `npm run dev`, `npm run typecheck`, `npm test` và `npm run build`. Trang chủ `/` hiển thị dữ liệu mẫu `DEFAULT_CLUB_SETTINGS`; các luồng đăng nhập Google, lưu/duyệt hồ sơ, Admin Gate và CMS cần kết nối Supabase thật trong `.env.local`.

---

## 2. Quy chuẩn bảng Google Sheets Whitelist (`Sheet1!A:G`)

Hàng 1 là tiêu đề 7 cột đúng theo mẫu: **`STT | EMAIL | HỌ VÀ TÊN | CHỨC VỤ | BAN | LỚP | TRƯỜNG`**

| Cột | Nội dung trên Sheet | Cách hệ thống đồng bộ & xử lý |
| :--- | :--- | :--- |
| `A. STT` | Số thứ tự (`1, 2, 3...`) | Tự động bỏ qua khi sync. |
| `B. EMAIL` *(bắt buộc)* | Email Google của thành viên (`@vnu.edu.vn`, `@gmail.com`...) | Dùng làm **khóa chính đối soát** (tự chuẩn hóa chữ thường). Không hiển thị công khai ra ngoài. |
| `C. HỌ VÀ TÊN` | Họ tên đầy đủ | Điền sẵn trên pop-up lần đầu. Sau khi thành viên được Admin duyệt bổ sung, lần sync sau không ghi đè mất tên đã duyệt. |
| `D. CHỨC VỤ` | VD: `Chủ nhiệm`, `Phó Chủ nhiệm`, `Trưởng ban`, `Thành viên`... | Lưu vào `position_label` để hiển thị (thành viên không tự sửa được). Mặc định mọi chức vụ **khác `Thành viên`** (Chủ nhiệm, PCN, Trưởng/Phó ban...) tự bật `is_bcn = true`; Admin có thể chỉnh tay nếu phát sinh. |
| `E. BAN` | VD: `Ban Truyền Thông`, `Ban Thành Viên`, `Nội dung`, `Thiết kế`, `Tài chính`, `Đối ngoại`, `Sự kiện`, `Chuyên môn` (hỗ trợ viết tắt `TT`, `TV`) | Tự chuẩn hóa về 2 Ban hiển thị chính (**Ban Truyền Thông** và **Ban Thành Viên** + các tiểu ban tương ứng). |
| `F. LỚP` | Lớp / Khóa / Ngành (VD: `K68-CS1`) | Lưu vào `cohort_class_major` và điền sẵn trong pop-up. |
| `G. TRƯỜNG` | Trường / Đơn vị (VD: `ĐH Công nghệ - ĐHQGHN`) | Lưu vào `school` và điền sẵn trong pop-up. |

### Quy tắc đồng bộ tự động (Active / Alumni / Role)
1. **Trạng thái mặc định (`status`):**
   - Email **có mặt trong Google Sheet** → mặc định `active` (**Thành viên đang hoạt động**).
   - Khi bấm **Đồng bộ danh sách** (hoặc Cron chạy) mà email đang `active` **không còn trong Sheet** → tự động chuyển sang **`alumni` (Cựu thành viên)**, không xóa dữ liệu lịch sử.
   - Nếu Admin đã khóa trạng thái thủ công (`status_override`) hoặc khóa tài khoản (`locked`) → sync giữ nguyên không đổi.
2. **Quyền mặc định (`role`):**
   - Mọi dòng đồng bộ từ Google Sheet **mặc định `role = 'member'`**.
   - Admin có thể gán quyền **`editor`** cho thành viên (tự bật `role_override` để lần sync sau không bị hạ quyền).
   - **Chỉ tài khoản Admin gốc (`Root Admin`) mới có quyền hủy quyền `editor` (đưa về `member`) bất cứ lúc nào.** Sub-admin không thể thu hồi quyền `editor` của người khác.

---

## 3. Hướng dẫn sử dụng theo từng vai trò

### A. Thành viên (`member`, `status = active`) & Cựu thành viên (`alumni`)
1. **Đăng nhập lần đầu (`/dang-nhap`):**
   - Đăng nhập bằng đúng Google Email có trong Google Sheet (hoặc được Admin thêm thủ công).
   - Ngay khi vào web, **Pop-up Xác nhận thông tin thành viên lần đầu** sẽ mở ra và **hiển thị sẵn thông tin từ Google Sheet** (`Email`, `Chức vụ` chỉ đọc; `Họ tên`, `Lớp/Khóa/Ngành`, `Trường`, `Ban/Tiểu ban`, kèm ô `Mô tả bản thân` tùy chọn).
   - **Trường hợp 1 — Thông tin Sheet đã đúng, không cần sửa/bổ sung:** Bấm **Xác nhận & Tiếp tục** → hoàn tất ngay, sử dụng web bình thường.
   - **Trường hợp 2 — Sửa hoặc bổ sung thông tin (thêm mô tả, sửa lớp/ban/tên...):** Bấm **Xác nhận & Tiếp tục** → đề xuất được lưu vào hàng chờ duyệt (`pending`), pop-up đóng lại để bạn **vẫn xem và sử dụng web bình thường bằng thông tin gốc từ Google Sheet**. Khi Admin duyệt hoặc từ chối, bạn sẽ nhận thông báo ở **Chuông thông báo**.
3. **Chỉnh sửa hồ sơ & Tách biệt phiên đăng nhập:**
   - Bấm vào **tên của bạn trên thanh Header** (góc phải, có badge `Chờ duyệt` hoặc `Cần sửa` nếu đang có đề xuất) → mở lại form để cập nhật và gửi Admin duyệt.
   - **Tách phiên Admin / Thành viên (chỉ trên từng trình duyệt):** Khi đăng nhập Google Thành viên trên một trình duyệt, hệ thống tự xóa cookie phiên Admin của đúng trình duyệt đó (và ngược lại khi đăng nhập cổng Admin sẽ tự đăng xuất `scope: 'local'` trên đúng trình duyệt hiện tại). Điều này **không** ảnh hưởng tới tài khoản hay thiết bị của các thành viên khác khi deploy.
4. **Quyền xem & tham gia:**
   - Thành viên `active`: xem danh bạ nội bộ tại `/gioi-thieu`, xem sự kiện nội bộ, nộp bài & bình chọn cuộc thi Logo (`/events/logo-contest`). Thành viên có cờ `BCN` (`is_bcn = true`) được tăng hạn mức bình chọn Vòng 1 (5 phiếu) và chấm điểm chuyên môn BCN ở Vòng 2, **không có quyền điều hành hay duyệt sơ loại cuộc thi**.
   - Cựu thành viên `alumni`: xem được nội dung nội bộ và kết quả đã công bố, nhưng không tham gia thao tác dành riêng cho thành viên đang hoạt động (chấm điểm, bình chọn, nộp bài đang mở, CMS).

### B. Biên tập viên (`editor`)
- Được Admin gán `role = 'editor'` (chỉ có hiệu lực khi `status = 'active'`).
- Có nút **Quản trị** trên Header để vào CMS `/quan-tri` tạo/sửa **Sự kiện** (kèm mã Dynamic QR), **Dự án & Trò chơi**, **Cấu hình CLB / FAQ / Đối tác**.

### C. Quản trị viên (`Sub-admin` & `Root Admin` tại Hidden Admin Gate)
Truy cập cổng ẩn theo `ADMIN_GATE_PATH` (mặc định `http://localhost:3000/system-gate-admin`):
1. **Đồng bộ Google Sheet:** Bấm **Đồng bộ danh sách** để kéo danh sách mới nhất từ Sheet `A:G` và xem log chi tiết (thêm mới / cập nhật / chuyển Alumni).
2. **Duyệt thông tin thành viên bổ sung:**
   - Bấm bộ lọc **`Chờ duyệt bổ sung (N)`** để xem tất cả thành viên có đề xuất chỉnh sửa/bổ sung.
   - So sánh trực tiếp **Thông tin gốc (Sheet)** → **Đề xuất mới** trên từng dòng:
     - Bấm **Duyệt cập nhật**: ghi dữ liệu mới vào hồ sơ chính, xóa hàng chờ và tự động bắn thông báo cá nhân cho thành viên.
     - Nhập lý do (nếu cần) và bấm **Từ chối**: giữ nguyên dữ liệu gốc từ Sheet, thông báo để thành viên chỉnh sửa lại.
3. **Quản lý Role, Chức vụ & BCN:**
   - Gán `Editor`, sửa `Chức vụ hiển thị`, bật/tắt cờ `BCN`, hoặc đổi `Trạng thái` (`Active` / `Alumni` / `Locked`).
   - Mọi chỉnh sửa thủ công tự động bật cờ ghi đè (`role_override`, `status_override`, `position_override`) để lần sync Sheet sau không bị ghi đè. Bấm **Đồng bộ lại theo Sheet** nếu muốn khôi phục theo Sheet.
   - **Đặc quyền Admin gốc (`Root Admin`):** Chỉ tài khoản `Root Admin` mới có nút **Hủy Editor** / chuyển `Editor → Member` và quyền quản lý tài khoản Sub-admin + mã khôi phục ở tab **Bảo mật & Tài khoản**.
4. **Điều hành & Duyệt sơ loại Cuộc thi Logo (`/events/logo-contest`):**
   - Chỉ tài khoản **Admin** (đăng nhập qua Hidden Admin Gate) mới thấy tab **Duyệt sơ loại**, **Điều hành cuộc thi** để chuyển pha, cấu hình giải thưởng/deadline và công bố kết quả. Ở giai đoạn bổ sung Vòng 2, tác giả lọt Top chỉ cần gửi **mô tả ý nghĩa logo** (không bắt buộc file `.svg`).

---

## 4. Checklist kiểm thử thực tế

### Phần A — Trang chủ, Giao diện Sáng/Tối & Các trang công khai
1. Mở `http://localhost:3000`: kiểm tra font `Plus Jakarta Sans` + `JetBrains Mono`, Hero, 3 ô thông số, 3 trụ cột hoạt động, Dự án/Trò chơi/Đối tác, Footer.
2. Bấm **Chế độ giao diện tối/sáng** trên Header, F5 tải lại kiểm tra không nháy sai theme; kiểm tra responsive ở màn hình `375px` (không tràn ngang, chuông thông báo đóng bằng `Esc` hoặc bấm ra ngoài).
3. Mở `/gioi-thieu`:
   - Khi chưa đăng nhập: không thấy danh sách thành viên.
   - Sau khi đăng nhập: bấm **Xem thành viên** kiểm tra danh bạ phân tầng (Chủ nhiệm/PCN → Trưởng ban → Phó ban → Thành viên → Cố vấn), bộ lọc ban, thông tin lớp/trường/mô tả và **không lộ email**.

### Phần B — Đồng bộ Google Sheet 7 cột
1. Chuẩn bị Google Sheet 7 cột `STT | EMAIL | HỌ VÀ TÊN | CHỨC VỤ | BAN | LỚP | TRƯỜNG` (có 1 dòng `Chủ nhiệm`, 1 dòng `Ban Truyền Thông` hoặc `TT`, 1 dòng `Ban Thành Viên` hoặc `TV`).
2. Vào Hidden Admin Gate → bấm **Đồng bộ danh sách**:
   - Mọi dòng mới đều có `role = Member`, `status = Active`.
   - Dòng có chức vụ khác `Thành viên` (VD: `Chủ nhiệm`, `Phó Chủ nhiệm`, `Trưởng ban`, `Phó ban`...) tự động bật tick `BCN` (`is_bcn = true`) và hiển thị đúng `Chức vụ`; dòng `Thành viên` hoặc để trống có `is_bcn = false`.
   - Cột `BAN` tự chuẩn hóa về `Ban Truyền Thông` / `Ban Thành Viên` (+ tiểu ban); `LỚP` và `TRƯỜNG` hiển thị thành badge trên bảng Admin.
3. Xóa thử 1 email khỏi Sheet rồi bấm **Đồng bộ danh sách** lại → thành viên đó tự chuyển sang `Alumni` (Cựu thành viên).

### Phần C — Pop-up lần đầu, Xem web bình thường & Admin duyệt
1. Đăng nhập lần đầu bằng thành viên mới đồng bộ từ Sheet:
   - Pop-up tự mở, điền sẵn `Họ tên`, `Lớp`, `Trường`, `Ban`, kèm badge `Email` và `Chức vụ` chỉ đọc.
   - Bấm `Esc` hoặc click ra ngoài → pop-up không tự tắt.
2. **Test xác nhận không đổi:** không sửa gì, bấm **Xác nhận & Tiếp tục** → đóng pop-up, không phát sinh yêu cầu chờ duyệt ở Admin Gate.
3. **Test bổ sung/chỉnh sửa chờ duyệt:**
   - Mở lại hồ sơ từ tên trên Header (hoặc dùng 1 tài khoản mới sửa tên/thêm mô tả >= 10 ký tự) → bấm gửi.
   - **Kỳ vọng:** Pop-up đóng, thành viên **vẫn xem mọi trang bình thường bằng thông tin gốc từ Sheet** (trên Header hiện badge `Chờ duyệt`, danh bạ `/gioi-thieu` chưa hiện thông tin chưa duyệt).
   - Ở Hidden Admin Gate → lọc **Chờ duyệt bổ sung** → kiểm tra khối đối chiếu `Gốc → Đề xuất`:
     - Thử **Từ chối** kèm lý do → dữ liệu gốc giữ nguyên, thành viên nhận thông báo + badge `Cần sửa`.
     - Gửi lại rồi bấm **Duyệt cập nhật** → dữ liệu chính cập nhật ngay, hiển thị trên danh bạ `/gioi-thieu`, thành viên nhận thông báo đã duyệt.

### Phần D — Phân quyền Editor (Sub-admin vs Root Admin)
1. Đăng nhập **Sub-admin**: gán 1 `Member` lên `Editor` → thành công; thử hạ `Editor` xuống `Member` → bị khóa trên giao diện và API trả `403`.
2. Đăng nhập **Root Admin** (`rootadmin`): bấm **Hủy Editor** hoặc đổi `Editor` → `Member` → thành công ngay bất cứ lúc nào.
