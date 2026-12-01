# Tài liệu Thiết kế: Cổng thông tin CLB UET AI — Milestone 1 (Core MVP)

**Ngày tạo:** 2026-12-01  
**Trạng thái:** Đã phê duyệt (Approved)  
**Phạm vi tài liệu:** Milestone 1 — Core Portal MVP (bao gồm kiến trúc Plugin-ready cho Milestone 2 `/events/logo-contest`)

---

## 1. Mục đích & Bối cảnh (Intent & Why)

Cổng thông tin **UET AI** phục vụ vai trò kép cho Câu lạc bộ AI — Trường Đại học Công nghệ (ĐHQGHN):

1. **Bộ mặt truyền thông công khai:** Thể hiện năng lực chuyên môn thực chất của UET AI trước 3 nhóm đối tượng bên ngoài — **tân sinh viên** (tìm hiểu CLB, trải nghiệm game/sự kiện), **giảng viên** (xem dự án AI, nghiên cứu, giải thưởng), và **đối tác/doanh nghiệp/CLB bạn** (đánh giá quy mô, uy tín và liên hệ hợp tác).
2. **Nền tảng vận hành & không gian nội bộ bảo mật:** Tập trung quản lý thông tin sự kiện (công khai & nội bộ), lưu trữ recap và tài nguyên Google Drive có phân quyền, đồng thời xây dựng nền tảng xác thực/phân quyền chặt chẽ để cắm nhanh các module sự kiện chuyên biệt (như Cuộc thi Thiết kế Logo 2 vòng ở Milestone 2) và mở rộng thành Kho Kiến thức & Trao đổi nội bộ ở Giai đoạn 2.

Vì đây là hệ thống của CLB sinh viên, thiết kế ưu tiên tuyệt đối cho **chi phí duy trì tối thiểu (Free Tier)**, **tính tự chủ nội dung của các ban không chuyên code** (Ban Truyền thông, Ban Sự kiện, BCN), **bảo mật tuyệt đối dữ liệu thành viên**, và **khả năng bàn giao trơn tru qua nhiều nhiệm kỳ**.

---

## 2. Mục tiêu, Phi mục tiêu & Tiêu chí chống thất bại

### 2.1. Mục tiêu (Goals — Milestone 1 Core MVP)
- Ra mắt bộ mặt công khai chuyên nghiệp bằng Tiếng Việt gồm đúng 5 mục điều hướng ngắn gọn: **Trang chủ**, **Giới thiệu**, **Sự kiện**, **Dự án**, **Đối tác**.
- Vận hành hoàn chỉnh **Cổng Sự kiện (Event Hub)** cho cả sự kiện Công khai và Nội bộ, tích hợp **Dynamic QR** (`/dang-ky/<slug>`, tải PNG/SVG, đếm lượt nhấn), **Recap sau sự kiện** (bài viết + bộ ảnh trong web, tài liệu nặng gắn link Google Drive có phân quyền riêng từng link).
- Trưng bày năng lực thực tế qua **Dự án & Thành tích** (4 nhóm: `Dự án AI`, `Nghiên cứu`, `Giải thưởng`, `Trò chơi`) và **Thư viện Trò chơi công khai** làm điểm neo trải nghiệm cho tân sinh viên.
- Áp dụng nghiêm ngặt **Conditional Rendering** để không bao giờ để mục trống trên giao diện công khai.
- Triển khai **2 luồng xác thực tách biệt hoàn toàn**: Google OAuth đồng bộ từ **Google Sheets Private** cho Thành viên/Editor/Cựu thành viên, và **Cổng Admin ẩn** độc lập (Username/Password + 2FA + Root Admin cố định + khôi phục dự phòng) cho Quản trị viên hệ thống.
- Cung cấp sẵn **giao diện lập trình Plugin-ready** (phiên đăng nhập dùng chung `user_id`, `role`, `status`, `is_bcn` + không gian định tuyến `/events/<slug>`) để cắm Milestone 2 (`/events/logo-contest`) không cần sửa Core.
- Đóng gói sẵn tài liệu bàn giao nhiệm kỳ (`docs/HANDOVER.md`) và `Dockerfile` dự phòng chuyển VPS.

### 2.2. Phi mục tiêu ở Milestone 1 (Non-Goals)
- **Chưa triển khai Kho Kiến thức, Lộ trình thành viên mới và Góc Chia sẻ / Trao đổi / Bình luận** (dời sang Giai đoạn 2).
- **Chưa triển khai nghiệp vụ & giao diện Cuộc thi Thiết kế Logo** (tách thành Milestone 2 ngay sau khi Milestone 1 hoàn tất, có spec và plan riêng).
- **Chưa xây hệ thống đăng ký sự kiện / phát vé / check-in QR nội bộ** (dùng link Google Form / Luma / web ngoài qua Dynamic QR).
- **Chưa làm hệ thống đa ngôn ngữ (i18n VI/EN)** và **chưa làm Dark Mode toggle**.
- **Chưa làm Form liên hệ đối tác lưu database** (trang Đối tác dùng thông tin liên hệ tĩnh quản trị được trong CMS).
- **Chưa viết công cụ di chuyển dữ liệu tự động** từ Facebook / Notion / Drive cũ (khởi tạo dữ liệu mới sạch sẽ).

### 2.3. Tiêu chí chống thất bại (Anti-Goals)
- **Không để lộ dữ liệu nội bộ:** Sự kiện nội bộ, tài nguyên Drive nội bộ, đường dẫn file Google Sheets Whitelist và danh sách email thành viên tuyệt đối không được xuất hiện trong API public, SSR HTML công khai, sitemap, hay bundle phía trình duyệt.
- **Không bảo mật kiểu "ẩn nút Frontend":** Mọi API endpoint và truy vấn dữ liệu bắt buộc kiểm tra phiên đăng nhập, `role` và `status` tại tầng Backend kết hợp PostgreSQL RLS.
- **Không để mục trống phản cảm:** Không hiển thị các khung ghi *"Chưa có dữ liệu"* trên giao diện công khai.
- **Không bị khóa khỏi hệ thống khi chuyển giao nhiệm kỳ:** Root Admin không thể bị xóa/đổi tên, có cơ chế khôi phục offline; mọi dịch vụ cốt lõi quy định dùng email chung của CLB.

---

## 3. Các ràng buộc (Constraints)

- **Ngân sách & Hạ tầng:** Ưu tiên Free Tier (`Vercel` + `Supabase Free Tier`), chỉ cần ngân sách nhỏ cho tên miền CLB; mã nguồn không phụ thuộc độc quyền vào Vercel và có sẵn `Dockerfile` (Next.js standalone) để triển khai lên VPS nhỏ nếu cần.
- **Ngôn ngữ & Từ khóa:** Toàn bộ giao diện tiếng Việt mặc định; các mục điều hướng chính ngắn gọn, thuần Việt. Nội dung bài viết/dự án/công trình hỗ trợ tự nhiên thuật ngữ và tiêu đề tiếng Anh.
- **Tối ưu dung lượng Media:** Ảnh poster, ảnh bìa dự án/game, ảnh Recap hiển thị trên web được tự động nén sang **WebP** trước khi lưu lên **Supabase Storage**; tài liệu nặng (PDF, Slide, Dataset, Album ảnh gốc) lưu trên **Google Drive chung của CLB** và chỉ gắn link vào web.
- **SEO & Chia sẻ MXH:** Các trang công khai và trang sự kiện công khai phải có đầy đủ meta tags & Open Graph preview khi chia sẻ lên Facebook. Các trang nội bộ và cổng Admin ẩn phải gắn `noindex, nofollow` và không lộ tồn tại slug với khách chưa đăng nhập.
- **Ưu tiên di động (Mobile-first):** Tối ưu bố cục 1 cột gọn gàng, cỡ chữ dễ đọc và vùng bấm thuận tiện trên điện thoại.

---

## 4. Các hướng kiến trúc đã cân nhắc (Approaches)

### Hướng 1 (Đã chọn): Modular Monolith Next.js (App Router) + Supabase + Cổng Admin ẩn tự chủ phía Server
- **Kiến trúc:** 1 codebase Next.js (TypeScript + Tailwind CSS) duy nhất chia theo domain modules (`auth`, `admin-auth`, `whitelist-sync`, `events`, `projects`, `club-settings`, và không gian sẵn cho `plugins/logo-contest`). Member/Editor/Alumni dùng Supabase Google OAuth đối chiếu bảng `members`; Admin dùng bảng `admin_accounts` tách biệt hoàn toàn (khóa RLS với `anon`/`authenticated`, chỉ server truy cập qua `service_role`) + cookie phiên `HttpOnly` ký riêng + mật khẩu băm + tùy chọn TOTP 2FA + mã khôi phục.
- **Đánh đổi:** Phải tự xây các trang form CMS cho Editor/Admin, nhưng đổi lại 1 codebase gọn nhẹ, chạy 0đ trên Free Tier, kiểm soát tuyệt đối luồng bảo mật 2 cổng auth tách biệt, cắm plugin sự kiện dễ dàng và thân thiện nhất khi bàn giao cho sinh viên khóa sau.

### Hướng 2 (Loại): Next.js + Payload CMS v3 nhúng trên Supabase PostgreSQL
- **Đánh đổi:** Sinh sẵn giao diện Admin CRUD, nhưng phải can thiệp sâu vào hệ thống auth/access mặc định của Payload để hỗ trợ đồng thời Cổng Admin ẩn (Root Admin + recovery codes), Google Sheets Private Sync và plugin ẩn danh `/events/logo-contest`; tăng độ phức tạp khi bàn giao nhiệm kỳ.

### Hướng 3 (Loại): Tách Frontend (Next.js) + Backend API độc lập (FastAPI / NestJS)
- **Đánh đổi:** Tách biệt tuyệt đối FE/BE nhưng đòi hỏi duy trì thêm hạ tầng backend riêng tránh ngủ đông, tăng chi phí và số dịch vụ cần bàn giao qua nhiều nhiệm kỳ — trái với mục tiêu tối ưu Free Tier.

---

## 5. Đặc tả Chức năng & Kiến trúc Chi tiết (Milestone 1)

### 5.1. Sơ đồ Đường dẫn (Sitemap & Route Map)

| Đường dẫn | Quyền truy cập | Vai trò & Nội dung chính |
| :--- | :--- | :--- |
| `/` | Public | **Trang chủ**: Hero + CTA, Banner Tuyển thành viên (bật/tắt động), Bento Grid (3–4 chỉ số nổi bật, sự kiện mới nhất, dự án ghim nổi bật, lối tắt Thư viện Trò chơi), Footer cố định. |
| `/gioi-thieu` | Public | **Giới thiệu**: Tuyên ngôn & Sứ mệnh, 3 Trụ cột (Nghiên cứu · Thực chiến · Chia sẻ), Cơ cấu bộ máy tổ chức (BCN, các Ban, Cố vấn), Hỏi đáp định hướng (FAQ), Dấu ấn hoạt động (ẩn nếu rỗng), CTA cuối trang. |
| `/su-kien` | Public + Internal | **Cổng Sự kiện**: Danh sách sự kiện công khai (lọc theo trạng thái & tag, tìm kiếm). Khi thành viên đăng nhập (`active`/`alumni`), tự động hiển thị thêm tab/bộ lọc **Sự kiện Nội bộ**. |
| `/su-kien/[slug]` | Public hoặc Internal | **Chi tiết Sự kiện**: Poster, thời gian + Thêm vào Google Calendar, hình thức/địa điểm, Diễn giả, Timeline, mô tả Markdown (LaTeX + Code + TOC), nút đăng ký + mã QR, và khối Recap + link Drive (khi `ended`). Nếu sự kiện `internal` và khách chưa đăng nhập → trả `404`. |
| `/dang-ky/[slug]` | Dynamic Redirect | **Dynamic QR Redirect**: Tăng bộ đếm lượt truy cập (`registration_clicks`) và chuyển hướng `302` tới `registration_url` của sự kiện. Nếu sự kiện `internal`: khách chưa đăng nhập được chuyển hướng sang `/dang-nhap?next=/dang-ky/[slug]` (không hiển thị bất kỳ thông tin sự kiện nào trước khi đăng nhập); chỉ tài khoản thành viên `active` trong Whitelist Google Sheets mới được chuyển tiếp tham gia, tài khoản `alumni` hoặc không thuộc Whitelist bị chặn (`403` / thông báo). |
| `/du-an` | Public | **Dự án & Thành tích**: 4 nhóm lọc (`Dự án AI`, `Nghiên cứu`, `Giải thưởng`, `Trò chơi`) + lọc theo năm. Tab không có bản ghi kích hoạt sẽ tự ẩn. |
| `/du-an/[slug]` | Public | **Chi tiết Dự án / Công trình / Giải thưởng**: Bố cục Minimalist đọc bài (680–760px), thông tin tác giả/nhóm, lĩnh vực, năm, link GitHub/Demo/Paper/PDF. *(Riêng nhóm `Trò chơi` ưu tiên nút "Chơi ngay" mở tab mới trực tiếp từ thẻ, có thể vẫn có trang chi tiết nếu cần).* |
| `/doi-tac` | Public | **Đối tác**: Danh sách đơn vị đồng hành/CLB bạn (ẩn nếu chưa có), các hình thức hợp tác, và thông tin liên hệ tĩnh (Email, Fanpage, GitHub, Địa chỉ). |
| `/dang-nhap` | Public | Trang đăng nhập dành cho thành viên CLB bằng nút **Đăng nhập với Google**, hiển thị thông báo rõ ràng khi email chưa có trong Whitelist hoặc bị khóa. |
| `/quan-tri` *(và các sub-route)* | `editor` (`active`) hoặc `admin` | **Không gian Quản trị Nội dung (CMS)**: Quản lý Sự kiện (kèm tải ảnh QR PNG/SVG & link Drive phân quyền), Dự án/Trò chơi, Nội dung Giới thiệu/Cơ cấu/FAQ, Đối tác và Cài đặt hiển thị CLB. |
| `${ADMIN_GATE_PATH}` *(mặc định `/system-gate-admin`)* | Ẩn (chỉ `admin`) | **Cổng Admin ẩn**: Đăng nhập Username/Password (+ 2FA), đổi mật khẩu / khôi phục Root Admin, quản lý Admin phụ, Đồng bộ Google Sheets Whitelist + xem lịch sử sync, quản lý danh sách Thành viên (gán `editor`, nhập `position_label` tự do, bật/tắt cờ `is_bcn`, chuyển trạng thái `active`/`alumni`/`locked`). |
| `/events/[slug]` | Plugin Namespace | Không gian định tuyến dành sẵn cho các module sự kiện chuyên biệt (Milestone 2: `/events/logo-contest`), kế thừa trực tiếp hàm đọc phiên từ Core. |

### 5.2. Cơ chế Hiển thị Có Điều kiện (Conditional Rendering)
- Mọi khối nội dung công khai mang tính danh sách (*Đối tác*, *Dự án AI*, *Nghiên cứu*, *Giải thưởng*, *Trò chơi*, *Sự kiện sắp diễn ra*, *Workshop/Cuộc thi nổi bật trên trang Giới thiệu*) phải kiểm tra số lượng bản ghi đang kích hoạt trước khi render.
- Khi số lượng = 0: **ẩn hoàn toàn section/tab đó** trên giao diện công khai (tránh hiển thị khung trống ghi *"Chưa có dữ liệu"*). Riêng trong trang `/quan-tri`, Editor/Admin luôn thấy đầy đủ mọi mục để thêm mới dữ liệu.

### 5.3. Cổng Sự kiện (Event Core) & Dynamic QR
- **Vòng đời trạng thái (`lifecycle_status`):**
  - `draft` (Nháp): Chỉ hiển thị trong `/quan-tri`.
  - `open` (Đang mở): Hiển thị công khai (hoặc nội bộ theo `visibility`), cho phép đăng ký qua nút CTA & Dynamic QR.
  - `ended` (Đã kết thúc): Chuyển sang nhóm Sự kiện đã diễn ra; **mở hiển thị khối Tổng kết (Recap)** gồm bài viết tổng kết (Markdown trong DB), bộ ảnh Recap (WebP trên Supabase Storage) và danh sách tài nguyên Google Drive.
  - *(Giao diện tự hiển thị thêm nhãn thời gian trực quan: `Sắp diễn ra`, `Đang diễn ra`, `Đã kết thúc` dựa trên `start_at` / `end_at` kết hợp `lifecycle_status`.)*
- **Phạm vi hiển thị (`visibility`):** `public` hoặc `internal`.
- **Liên kết hành động (CTA) & Dynamic QR:**
  - Trường `registration_url` chấp nhận URL ngoài (`https://forms.gle/...`, Luma, web cuộc thi riêng) hoặc đường dẫn nội bộ (`/events/<slug>`).
  - Hệ thống sinh mã QR từ đường dẫn đầy đủ `${APP_URL}/dang-ky/${slug}` (trừ khi sự kiện chưa có `registration_url`).
  - Trong `/quan-tri`, Editor/Admin có nút **Tải QR (PNG)** và **Tải QR (SVG)** để dùng cho poster/Facebook; khi sửa `registration_url`, mã QR cũ vẫn trỏ đúng đích mới.
  - Bảng thống kê trong `/quan-tri` hiển thị `registration_clicks`.
- **Quy tắc cho `alumni` & khách chưa đăng nhập với sự kiện nội bộ:**
  - Khách chưa đăng nhập truy cập `/su-kien/[slug]` của sự kiện `internal` nhận `404` (ẩn hoàn toàn dữ liệu). Khi quét mã QR `/dang-ky/[slug]` của sự kiện `internal`, khách chưa đăng nhập được chuyển sang `/dang-nhap?next=/dang-ky/[slug]` (đã kiểm tra an toàn same-origin relative path) để đăng nhập bằng Google OAuth đối chiếu Whitelist trước khi tham gia.
  - Tài khoản `status = 'alumni'` vẫn nhìn thấy thẻ và nội dung thông báo sự kiện `internal`, nhưng nút CTA tham gia bị **vô hiệu hóa (disabled)** kèm chú thích *"Hoạt động chỉ dành cho thành viên đang hoạt động"*, và endpoint `/dang-ky/[slug]` từ chối chuyển hướng (HTTP `403` / trang thông báo) nếu sự kiện là `internal`.
- **Tài nguyên Google Drive (`event_resources`):** Mỗi sự kiện có danh sách 0..N tài nguyên gồm: `title` (vd: *"Slide buổi Workshop"*, *"Album ảnh Recap"*), `resource_type` (`slides` / `photos` / `video` / `document` / `dataset` / `other`), `url` (Google Drive / GitHub / YouTube...), và `visibility` (`public` hoặc `internal`). Link có `visibility = 'internal'` bị lọc bỏ ngay tại server trước khi trả dữ liệu cho khách chưa đăng nhập.

### 5.4. Xác thực, RBAC (3 Vai trò + 3 Trạng thái) & Đồng bộ Google Sheets

#### A. Luồng Thành viên & Editor (Google OAuth + Whitelist)
1. Người dùng bấm đăng nhập Google qua Supabase Auth.
2. Callback phía server lấy `email` từ Google (chuẩn hóa `trim().toLowerCase()`), tra cứu bảng `members` (đã đồng bộ từ Google Sheets):
   - **Không tồn tại:** Hủy phiên OAuth ngay lập tức và điều hướng về `/dang-nhap?error=not_whitelisted` với thông báo đúng nguyên văn: *"Email chưa nằm trong danh sách thành viên CLB, vui lòng liên hệ BCN"*.
   - **`status = 'locked'`:** Hủy phiên và hiển thị thông báo tài khoản đã bị khóa.
   - **`status IN ('active', 'alumni')`:** Gắn `auth_user_id` vào bản ghi `members` (nếu chưa liên kết), cấp phiên đăng nhập và chuyển hướng về trang trước đó.

#### B. Luồng Cổng Admin ẩn (Tách biệt hoàn toàn)
- Đường dẫn đăng nhập: `${ADMIN_GATE_PATH}` (mặc định `/system-gate-admin`), cấu hình qua biến môi trường, không xuất hiện ở bất kỳ menu hay sitemap nào.
- Xác thực bằng `username` + `password` (băm `scrypt` hoặc `argon2id`) lưu trong bảng `admin_accounts` (RLS khóa hoàn toàn quyền đọc/ghi với `anon` và `authenticated`; chỉ Backend dùng `SUPABASE_SERVICE_ROLE_KEY` mới truy cập được).
- Hỗ trợ bật/tắt **TOTP 2FA** cho từng tài khoản Admin; phiên đăng nhập cấp qua **HttpOnly, Secure, SameSite=Lax** cookie ký bằng `ADMIN_SESSION_SECRET` (hết hạn sau 12 giờ, trượt hoặc yêu cầu đăng nhập lại). Áp dụng giới hạn số lần thử sai (rate limiting) theo IP + username.
- **Root Admin (`is_root = true`):** Được khởi tạo 1 lần bằng script seed/setup ban đầu (tài khoản cố định, database constraint/logic chặn xóa và chặn đổi `username`). Hỗ trợ:
  - Đổi mật khẩu định kỳ khi bàn giao nhiệm kỳ.
  - Thiết lập & cập nhật **bộ 3 câu hỏi bảo mật** (đáp án chuẩn hóa và băm) + sinh **bộ 8 mã khôi phục dùng một lần (one-time recovery codes)** lưu dạng băm để in/lưu offline trong hồ sơ bàn giao.
  - *(Đề xuất kỹ thuật đã chốt)* **Chính sách khôi phục Root Admin:** Bắt buộc khớp đồng thời **đủ 3 câu hỏi bảo mật VÀ 1 mã khôi phục chưa sử dụng** để đặt lại mật khẩu; khi khôi phục thành công, hệ thống **đánh dấu mã đã dùng và tự động tắt/reset TOTP 2FA** để đảm bảo không bao giờ bị khóa vĩnh viễn nếu mất điện thoại cũ lúc bàn giao nhiệm kỳ.
- *(Đề xuất kỹ thuật đã chốt)* **Phân tầng quyền giữa Root Admin và Admin phụ (`is_root = false`):**
  - **Chỉ Root Admin (`is_root = true`)** mới có quyền tạo/vô hiệu hóa/xóa/reset 2FA tài khoản Admin phụ và cấu hình câu hỏi bảo mật / sinh lại mã khôi phục của Root Admin.
  - **Admin phụ (`is_root = false`)** thực hiện đầy đủ vận hành hệ thống thường nhật: đồng bộ Whitelist Google Sheets, quản lý vai trò/nhãn chức vụ/`is_bcn`/trạng thái thành viên, hỗ trợ kỹ thuật nội dung, và tự đổi mật khẩu/2FA của chính mình.

#### C. Ma trận Phân quyền (3 Vai trò + Trạng thái)

| Hành động / API | Khách | `member` (`alumni`) | `member` (`active`) | `editor` (`active`) | `admin` (Cổng ẩn) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Xem Trang chủ, Giới thiệu, Sự kiện công khai, Dự án/Trò chơi, Đối tác | ✅ | ✅ | ✅ | ✅ | ✅ |
| Xem Sự kiện nội bộ & Link Drive nội bộ | ❌ | ✅ | ✅ | ✅ | ✅ |
| Tham gia / mở link đăng ký Sự kiện nội bộ | ❌ | ❌ *(vô hiệu hóa)* | ✅ | ✅ | ❌ |
| Truy cập `/quan-tri`: Tạo/Sửa/Xuất bản Sự kiện, Recap, Dự án, Trò chơi, Giới thiệu, FAQ, Đối tác, Cài đặt CLB | ❌ | ❌ | ❌ | ✅ | ✅ *(hỗ trợ kỹ thuật)* |
| Đồng bộ Google Sheets Whitelist & xem log sync | ❌ | ❌ | ❌ | ❌ | ✅ |
| Gán/gỡ vai trò `editor`, nhập `position_label`, bật/tắt cờ `is_bcn`, đổi `status` (`active`/`alumni`/`locked`) | ❌ | ❌ | ❌ | ❌ | ✅ |
| Quản lý Admin phụ & Root Admin recovery | ❌ | ❌ | ❌ | ❌ | ✅ *(chỉ Root Admin)* |
| Cấu hình hệ thống & đổi mật khẩu/2FA cá nhân | ❌ | ❌ | ❌ | ❌ | ✅ |

*(Ghi chú: Nếu một tài khoản `editor` bị chuyển `status` sang `alumni` hoặc `locked`, mọi guard Backend lập tức thu hồi quyền truy cập `/quan-tri` và các API ghi.)*

#### D. Đồng bộ Google Sheets Whitelist (Bảo mật tuyệt đối)
- File Google Sheets luôn ở chế độ **Private**, chỉ chia sẻ quyền *Viewer* cho `GOOGLE_SERVICE_ACCOUNT_EMAIL`.
- Cấu trúc cột chuẩn trên tab đầu tiên (cấu hình được tên sheet/range qua env `GOOGLE_SHEETS_RANGE`):
  - `Email` *(bắt buộc, khóa chính)*
  - `Họ tên`
  - `Vai trò` *(`Editor` hoặc `Member`; để trống mặc định `Member`; cột này không bao giờ cấp quyền `Admin`)*
  - `Ban`
  - `Khóa/Gen`
  - `Trạng thái` *(`Hoạt động` → `active`; `Cựu thành viên` hoặc `Đã rời` → `alumni`)*
- Kích hoạt đồng bộ qua 2 kênh:
  1. Nút **"Đồng bộ danh sách"** trong Cổng Admin (yêu cầu phiên `admin`).
  2. *(Đề xuất kỹ thuật đã chốt)* Endpoint Cron (`/api/cron/sync-whitelist`) chấp nhận cả **`GET`** (cho Vercel Cron Jobs cấu hình trong `vercel.json`) và **`POST`** (cho VPS crontab / gọi thủ công bên ngoài), cả hai đều bảo vệ bằng so sánh an toàn (timing-safe) header `Authorization: Bearer ${CRON_SECRET}` (chạy 1 lần/ngày).
- **Quy tắc gộp dữ liệu khi đồng bộ:**
  - Email mới trên Sheet → tạo mới bản ghi trong `members`.
  - Email đang tồn tại trên Sheet → cập nhật `full_name`, `department`, `generation`.
  - **Bảo toàn ghi đè thủ công của Admin:**
    - Nếu `status_override = false` và `status != 'locked'` → cập nhật `status` theo Sheet (`active`/`alumni`). Nếu Admin đã chỉnh tay `status` (`status_override = true`) hoặc khóa kỷ luật (`locked`) → giữ nguyên qua các lần đồng bộ cho đến khi Admin bấm **"Đồng bộ lại theo Sheet"** để gỡ cờ `status_override`.
    - Nếu `role_override = false` → cập nhật `role` theo Sheet; nếu `role_override = true` → giữ nguyên `role`, `position_label` và `is_bcn` do Admin gán thủ công.
  - Email đang có `status = 'active'` và `status_override = false` trong DB nhưng **biến mất khỏi Sheet** → tự động **khóa mềm** sang `status = 'alumni'` (không xóa dòng khỏi DB để giữ nguyên lịch sử và quan hệ khóa ngoại).
  - Nếu Sheet trả về rỗng hoàn toàn hoặc lỗi đọc API Google → hủy giao dịch đồng bộ (fail-safe), không khóa nhầm thành viên nào, ghi lỗi vào `whitelist_sync_logs`.

### 5.5. Giao diện Plugin-ready cho Milestone 2 (`/events/logo-contest`)
Core bắt buộc cung cấp hợp đồng nội bộ ổn định để các module sự kiện phụ cắm vào `/events/<slug>` không cần chỉnh sửa Core:
- Hàm server `getCoreMemberSession()` trả về đối tượng chuẩn hóa:
  ```ts
  export type CoreMemberSession = {
    userId: string;        // members.id (UUID)
    email: string;
    fullName: string;
    role: 'editor' | 'member';
    status: 'active' | 'alumni' | 'locked';
    isBcn: boolean;        // Phân biệt ban chấm điểm BCN (Milestone 2) với Editor Ban Truyền thông
    positionLabel: string | null;
  } | null;
  ```
- Hàm server `getCoreAdminSession()` trả về `{ adminId: string; username: string; isRoot: boolean } | null`.
- Bảng `events` hỗ trợ gắn `registration_url = '/events/logo-contest'` để Cổng Sự kiện điều hướng thẳng sang module phụ.

### 5.6. Mô hình Dữ liệu Cốt lõi (PostgreSQL / Supabase)
Các bảng chính (toàn bộ bật RLS; mọi bảng quản trị hoặc dữ liệu nhạy cảm chỉ ghi qua Backend đã xác thực RBAC):
1. `members`: `id (uuid PK)`, `auth_user_id (uuid unique nullable)`, `email (text unique indexed)`, `full_name`, `role ('editor'|'member')`, `role_override (bool default false)`, `status ('active'|'alumni'|'locked' indexed)`, `status_override (bool default false)`, `is_bcn (bool default false)`, `position_label (text nullable)`, `department`, `generation`, `last_synced_at`, `created_at`, `updated_at`.
2. `admin_accounts`: `id (uuid PK)`, `username (text unique)`, `password_hash`, `is_root (bool)`, `is_active (bool)`, `totp_secret_encrypted (nullable)`, `totp_enabled (bool)`, `security_questions_json (nullable)`, `created_at`, `updated_at`.
3. `admin_recovery_codes`: `id (uuid PK)`, `admin_id (FK)`, `code_hash`, `used_at (nullable)`, `created_at`.
4. `whitelist_sync_logs`: `id (uuid PK)`, `triggered_by ('manual'|'cron')`, `admin_id (nullable)`, `status ('success'|'failed')`, `added_count`, `updated_count`, `moved_to_alumni_count`, `error_message`, `created_at`.
5. `events`: `id (uuid PK)`, `slug (text unique indexed)`, `title`, `summary`, `content_md`, `cover_image_url`, `visibility ('public'|'internal' indexed)`, `lifecycle_status ('draft'|'open'|'ended' indexed)`, `event_type`, `tags (text[])`, `start_at`, `end_at`, `format ('online'|'offline'|'hybrid')`, `location`, `registration_url`, `registration_clicks (int default 0)`, `speakers_json (jsonb)`, `timeline_json (jsonb)`, `recap_md`, `recap_gallery_json (jsonb)`, `is_featured (bool)`, `created_by_member_id`, `updated_by_label`, `created_at`, `updated_at`.
6. `event_resources`: `id (uuid PK)`, `event_id (FK -> events ON DELETE CASCADE)`, `title`, `resource_type`, `url`, `visibility ('public'|'internal')`, `sort_order`.
7. `projects`: `id (uuid PK)`, `slug (text unique indexed)`, `category ('ai_project'|'research'|'award'|'game' indexed)`, `title`, `summary`, `content_md`, `cover_image_url`, `domain_tags (text[])`, `year (int indexed)`, `authors_text`, `venue_or_competition`, `award_rank`, `repo_url`, `demo_or_play_url`, `paper_url`, `is_featured (bool)`, `is_published (bool)`, `created_at`, `updated_at`.
8. `club_settings`: bảng singleton (`id = 1`) lưu JSON/cột cấu hình động theo nhiệm kỳ: `hero_tagline`, `mission_text`, `pillars_json`, `stats_json`, `recruitment_enabled`, `recruitment_title`, `recruitment_url`, `contact_email`, `facebook_url`, `github_url`, `linkedin_url`, `youtube_url`, `address_text`, `governing_unit_text`, `partnership_models_json`.
9. `club_org_members`: Cơ cấu bộ máy hiển thị công khai trên `/gioi-thieu` (`id`, `full_name`, `role_title`, `group_type ('bcn'|'department'|'advisor')`, `department_name`, `avatar_url`, `bio`, `sort_order`, `is_active`).
10. `club_faqs`: Hỏi đáp định hướng trên `/gioi-thieu` (`id`, `question`, `answer_md`, `sort_order`, `is_published`).
11. `partners`: Danh sách đối tác/CLB bạn (`id`, `name`, `partner_type`, `logo_url`, `website_url`, `description`, `sort_order`, `is_active`).

### 5.7. Hệ thống Giao diện (UI/UX Design System)
- **Light Mode chuẩn duy nhất:** Nền chính `#FFFFFF`, nền phụ/bề mặt thẻ `#F8FAFC`, chữ chính `#1E293B`, chữ phụ `#475569`, viền mảnh `#E2E8F0`.
- **Màu nhấn thương hiệu (~15% diện tích):** 1 tông Xanh dương công nghệ (`--brand-primary: #0284C7`, `--brand-primary-hover: #0369A1`, `--brand-soft: #E0F2FE`) khai báo tập trung qua CSS custom properties + thành phần `<ClubLogo />` tách riêng để thay nhanh bằng logo & mã màu chính thức của UET AI.
- **2 ngôn ngữ bố cục song song:**
  - **Bento Grid** (Trang chủ, Cổng Sự kiện, Dự án/Trò chơi, 3 Trụ cột Giới thiệu): thẻ bo góc mềm (`rounded-2xl`), viền mảnh, hover nâng nhẹ, phân cấp thị giác rõ ràng.
  - **Minimalist Reading** (Chi tiết Sự kiện, Recap, Chi tiết Dự án — và sẵn sàng cho Kho tài liệu Giai đoạn 2): cột chữ tối ưu `680px–760px`, hỗ trợ Markdown đầy đủ, **công thức toán LaTeX (KaTeX)**, **Code block tô màu cú pháp**, và **Mục lục (Table of Contents)** dính bên lề trên desktop (thu gọn trên mobile).
- **Mobile-first:** Thanh điều hướng có menu ngăn kéo gọn trên mobile, lưới Bento tự gập thành 1 cột rõ ràng, nút bấm tối thiểu 44px.

### 5.8. Lưu trữ Ảnh, Hạ tầng & Bàn giao (`HANDOVER.md`)
- **Nén ảnh WebP tự động & Tách bucket Công khai / Nội bộ *(Đề xuất kỹ thuật đã chốt)*:** Mọi ảnh tải lên qua CMS được kiểm tra định dạng/dung lượng và tự động nén sang **WebP** (chiều rộng tối đa 1600px, riêng logo/icon giữ sắc nét hoặc PNG an toàn) trước khi lưu vào **Supabase Storage** theo 2 bucket tách biệt:
  - `public-media` *(Public bucket)*: poster & ảnh Recap của sự kiện `public`, ảnh bìa dự án/game, avatar tổ chức, logo đối tác.
  - `internal-media` *(Private bucket, khóa RLS hoàn toàn với khách)*: poster & ảnh Recap của sự kiện `internal`; chỉ được Backend cấp **Signed URL ngắn hạn** (TTL ~1 giờ) sau khi xác thực phiên thành viên (`active`/`alumni`). Khi Editor chuyển đổi một sự kiện giữa `public` và `internal`, Backend tự động di chuyển file ảnh tương ứng sang đúng bucket để không bao giờ rò rỉ ảnh nội bộ.
  - Toàn bộ tài liệu nặng (PDF, Slide, Dataset, Album ảnh gốc) lưu trên **Google Drive chung của CLB** và chỉ gắn link vào web.
- **Triển khai & Tính di động:** Deploy chính trên **Vercel Free Tier + Supabase Free Tier + Tên miền CLB**. Cấu hình `output: 'standalone'` trong Next.js kèm `Dockerfile` và `.env.example` đầy đủ để có thể chuyển sang VPS chạy Docker bất cứ lúc nào.
- **Tài liệu Bàn giao (`docs/HANDOVER.md`):** Nằm trực tiếp trong repository, hướng dẫn chi tiết:
  1. Quy tắc dùng **email chung của CLB** cho toàn bộ tài khoản (Domain, GitHub, Vercel, Supabase, Google Cloud).
  2. Hướng dẫn thiết lập Google Cloud OAuth & Google Service Account cho Google Sheets Private.
  3. Quy trình bàn giao Root Admin, đổi mật khẩu định kỳ và lưu trữ offline bộ câu hỏi bảo mật + mã khôi phục.
  4. Hướng dẫn vận hành thường nhật cho Editor (tạo sự kiện, tải QR, cập nhật Recap & link Drive, bật/tắt chiến dịch tuyển thành viên).

---

## 6. Phần để lại cho Kỹ sư Triển khai (Left to the Builder)

Các chi tiết nội bộ sau đây do người lập kế hoạch & triển khai tự quyết định sao cho sạch, gọn và dễ bảo trì:
- Lựa chọn cụ thể thư viện npm trong hệ sinh thái Next.js/TypeScript (ví dụ: `qrcode`, `jose`, `otplib`, `sharp`, `googleapis`, `unified`/`remark`/`rehype` + `katex` + `shiki`, `lucide-react`, `zod`).
- Cấu trúc chi tiết các thư mục con, component React và bố cục form cụ thể bên trong `/quan-tri` và `${ADMIN_GATE_PATH}`.
- Thiết lập công cụ kiểm thử (`vitest` cho unit/integration test RBAC, sync, QR, recovery codes; kiểm thử build & typecheck) và cấu hình CI/linting.
- Thiết kế vi tương tác (hover, skeleton loading, toast thông báo, modal xác nhận).
