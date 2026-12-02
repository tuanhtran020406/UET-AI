# Tài liệu Thiết kế: Module Cuộc thi Thiết kế Logo Nội bộ — Milestone 2 (`/events/logo-contest`)

**Ngày tạo:** 2026-12-02  
**Trạng thái:** Đã phê duyệt (Approved)  
**Phạm vi tài liệu:** Milestone 2 — Plugin sự kiện thi thiết kế & bình chọn 2 vòng ẩn danh `/events/logo-contest` (thiết kế tái sử dụng theo `contest_slug`)

---

## 1. Mục đích & Bối cảnh (Intent & Why)

Sau khi hoàn thiện Cổng thông tin lõi (Milestone 1 — Core MVP), CLB UET AI cần vận hành **Cuộc thi Thiết kế Logo Nội bộ** diễn ra trong **2 tuần** (quy mô ~100 thành viên đang hoạt động, ~8 thành viên BCN) với yêu cầu công bằng tuyệt đối, ẩn danh nghiêm ngặt và chống xung đột lợi ích vì chính các thành viên BCN cũng có thể nộp bài dự thi.

Thay vì xây lại một hệ thống quản lý nội dung sự kiện riêng, module này phối hợp trực tiếp với **Event Hub của Core**:
- **Core Event Hub (`/su-kien/<slug>`)** đảm nhận phần nội dung sự kiện thông thường: poster, thông báo, thể lệ chi tiết (Markdown), lịch trình, Dynamic QR, và bài/ảnh Recap sau khi cuộc thi kết thúc.
- **Plugin `/events/logo-contest`** chỉ tập trung vào **động cơ thi đấu tương tác 2 vòng**: nộp bài, duyệt sơ loại ẩn danh, bình chọn có hạn mức, kiểm tra & làm sạch file `.svg` chống XSS, chấm điểm BCN theo trọng số 70/30 có khóa tự chấm, vòng phụ Tie-break 24h và chế độ lưu trữ chỉ đọc (Read-only Archive).

Ngoài ra, mô hình phân quyền phản ánh đúng thực tế vận hành của CLB:
- **BCN (`isBcn = true` & `status = 'active'`)** là những người đứng đầu CLB, đóng vai trò **sub-admin điều hành toàn diện cuộc thi ngang quyền Admin** (chuyển giai đoạn, đặt hạn chót, xử lý quá hạn SVG, bật Tie-break, công bố kết quả, tải `.svg` kiểm tra in ấn) nhưng vẫn chịu ràng buộc **ẩn danh 100% và chặn xung đột lợi ích** ở tầng Backend trước khi công bố.
- **Admin (Cổng Admin ẩn)** là chủ hệ thống/người bảo vệ kỹ thuật (phòng chống sự cố, xâm nhập hoặc phá hoại và hỗ trợ vận hành dự phòng khi cần), không tham gia nộp bài/vote/chấm điểm.

---

## 2. Mục tiêu, Phi mục tiêu & Tiêu chí chống thất bại

### 2.1. Mục tiêu (Goals)
- Vận hành trọn vẹn quy trình 2 vòng thi ẩn danh (Nộp bài & Duyệt sơ loại → Vote Vòng 1 → Nộp bổ sung Ý nghĩa & `.svg` → Vote & Chấm điểm Vòng 2 → Tie-break 24h nếu đồng hạng #1 → Công bố & Read-only Archive) cho thành viên đang hoạt động và BCN.
- Thực thi **ẩn danh tuyệt đối ở tầng Backend**: mọi API trả danh sách bài thi cho Thành viên và BCN trước giai đoạn `published` không bao giờ chứa `author_member_id`, `author_name`, hay `author_email`; chỉ trả cờ boolean `is_own_submission` cho đúng chủ nhân bài thi.
- Trao đầy đủ quyền điều hành cuộc thi cho cả **BCN** (sub-admin lãnh đạo CLB) và **Admin** (chủ web kỹ thuật), kèm nhật ký kiểm toán (`logo_contest_audit_logs`) và cơ chế chống xung đột lợi ích khi BCN có bài dự thi.
- Đảm bảo an toàn file tải lên: kiểm tra ảnh 1:1 tối thiểu `1024×1024px` (PNG/JPEG), xóa toàn bộ EXIF metadata; kiểm tra & làm sạch (sanitize) file `.svg` thực sự, tuyệt đối không render mã SVG thô lên trình duyệt.
- Tách biệt sạch khỏi Core theo đúng 3 điểm chạm và định danh bằng `contest_slug` (mặc định `logo-contest`) để có thể tái sử dụng cho các cuộc thi thiết kế nội bộ tương lai (áo CLB, poster, mascot...).

### 2.2. Phi mục tiêu (Non-Goals)
- **Không xây lại CMS soạn thảo bài sự kiện / poster / Recap** bên trong plugin (tận dụng trực tiếp `/su-kien/<slug>` của Core Event Hub).
- **Không hỗ trợ thi theo nhóm (team submission)** — chỉ dự thi cá nhân theo tài khoản thành viên.
- **Không làm bình luận/thảo luận công khai dưới bài dự thi** (tránh lộ danh tính hoặc kéo phiếu).
- **Không gửi email/push notification tự động** cho từng sự kiện duyệt/chuyển vòng ở Milestone 2 (tác giả theo dõi trực tiếp tại mục *"Bài nộp của tôi"* kèm huy hiệu trạng thái rõ ràng; BCN thông báo mốc thời gian trên kênh chung CLB và trang sự kiện Core).
- **Không làm trình xem/chỉnh sửa SVG trực tiếp trên trình duyệt** (file `.svg` chỉ để BCN/Admin tải về dưới dạng file đính kèm kiểm tra in ấn).

### 2.3. Tiêu chí chống thất bại (Anti-Goals)
- **Tuyệt đối không rò rỉ danh tính tác giả trước khi `published`:** Không lộ `author_member_id`, tên, email, tên file gốc của người dùng, hay EXIF metadata trong API JSON, HTML SSR, hay URL ảnh.
- **Tuyệt đối không để lỗ hổng XSS qua file `.svg`:** File `.svg` chưa kiểm tra/chưa làm sạch không được phép lưu; file `.svg` đã lưu không bao giờ được nhúng vào `<img>` / `<svg>` / `<iframe>` trực tiếp hay trả về dạng `inline` trong trình duyệt.
- **Không thể vượt hạn mức vote hoặc tự vote/tự chấm qua API trực tiếp:** Mọi quy tắc (hạn mức 3/5/1 phiếu, khóa tự duyệt/tự vote/tự chấm, đóng cổng theo giai đoạn, chặn `alumni` trong các vòng đang diễn ra) bắt buộc kiểm tra ở Backend + ràng buộc `UNIQUE` ở PostgreSQL.
- **Không làm sai lệch kết quả lịch sử:** Sau khi `published`, kết quả (Quán quân, điểm vote, điểm BCN, tên tác giả) được đóng băng ở dạng snapshot bất biến — kể cả khi thành viên sau này chuyển sang `alumni` hoặc rời CLB.

---

## 3. Các ràng buộc (Constraints)

- **Kế thừa Core SDK:** Chỉ sử dụng `getCoreMemberSession()`, `getCoreAdminSession()`, `canJoinInternalEvent()`, `canScoreAsBcn()` từ `src/modules/plugins/index.ts`; không sửa schema của 11 bảng Core trong `0001_core_schema.sql`.
- **Hạ tầng Free Tier:** Chạy trên cùng Next.js App Router + Supabase PostgreSQL + Supabase Storage (`internal-media` private bucket) đã thiết lập ở Milestone 1, không thêm dịch vụ trả phí mới.
- **Ngôn ngữ & Hệ thống thiết kế:** Giao diện tiếng Việt chuẩn, Light Mode đồng bộ Core (`#FFFFFF`, `#F8FAFC`, `#1E293B`, `--brand-primary: #0284C7`), bố cục Bento Grid gọn nhẹ, tối ưu di động (nút bấm tối thiểu `44px`).
- **Không lộ dữ liệu với công cụ tìm kiếm:** Gắn `robots: { index: false, follow: false }` cho toàn bộ `/events/logo-contest/**`.

---

## 4. Các hướng kiến trúc đã cân nhắc (Approaches)

### Hướng 1 (Đã chọn): Plugin độc lập theo chuẩn Modular Monolith (`src/modules/logo-contest` + `/events/logo-contest`)
- **Kiến trúc:** Toàn bộ mã nguồn nghiệp vụ nằm trong `src/modules/logo-contest/`, route hiển thị nằm tại `src/app/events/logo-contest/` (dùng chung layout/shell xác thực plugin, nhưng kiểm soát chặn `alumni` rõ ràng theo giai đoạn), API riêng tại `src/app/api/events/logo-contest/**`, và 1 migration độc lập `supabase/migrations/0002_logo_contest.sql` có khóa `contest_slug`. Toàn bộ bảng `logo_contest_*` bật RLS và từ chối truy cập trực tiếp từ `anon`/`authenticated`, bắt buộc đi qua Server/API Next.js bằng `service_role` để đảm bảo tước sạch thông tin tác giả. Ảnh và `.svg` lưu trong bucket private `internal-media` dưới tiền tố `logo-contest/<contest_slug>/`.
- **Đánh đổi:** Phải viết các Route Handler phía server cho từng thao tác thay vì gọi Supabase SDK trực tiếp từ trình duyệt, nhưng đổi lại đảm bảo **100% ẩn danh ở tầng Backend**, tách biệt hoàn toàn với Core, dễ kiểm thử tự động bằng Vitest, không pha trộn quyền `editor` (Ban Truyền thông) với `isBcn`, tái sử dụng được cho các cuộc thi tương lai nhờ `contest_slug`, và vận hành 0đ trên Free Tier.

### Hướng 2 (Loại): Nhúng quản trị cuộc thi vào `/quan-tri` và bảng `events` của Core
- **Đánh đổi:** Tận dụng sẵn khung giao diện CMS của Core, nhưng trộn lẫn quyền `editor` (Ban Truyền thông — không phải BCN) với quyền duyệt/chấm/điều hành của BCN, vi phạm ranh giới 3 điểm chạm giữa Core và Plugin, đồng thời khó đóng băng hoặc tháo gọn sau khi cuộc thi kết thúc.

### Hướng 3 (Loại): Gọi Supabase Client trực tiếp với PostgreSQL RLS Views + Realtime
- **Đánh đổi:** Cho phép tự cập nhật trạng thái chuyển vòng theo thời gian thực không cần reload, nhưng buộc phải xẻ đôi nghiệp vụ ẩn danh, ẩn số phiếu, trộn thứ tự hiển thị và chặn tự chấm vào nhiều Security-Definer Views/RPC trong SQL — tăng rủi ro rò rỉ dữ liệu và rất khó kiểm thử, bảo trì khi bàn giao qua nhiều nhiệm kỳ sinh viên.

---

## 5. Đặc tả Chức năng & Kiến trúc Chi tiết

### 5.1. Ma trận Phân quyền & Quy tắc Ẩn danh

| Nhóm người dùng | Điều kiện từ Core | Quyền thao tác trong `/events/logo-contest` | Thông tin tác giả được thấy |
| :--- | :--- | :--- | :--- |
| **Khách** | Chưa đăng nhập | Chuyển hướng `/dang-nhap?next=/events/logo-contest`; API trả `401`. | Không có quyền truy cập |
| **Tài khoản bị khóa** | `member.status === 'locked'` (không phải Admin) | Chặn hoàn toàn (`403`), hiển thị thông báo khóa tài khoản. | Không có quyền truy cập |
| **Cựu thành viên (`alumni`)** | `member.status === 'alumni'` (không phải Admin) | **Giai đoạn đang diễn ra:** Chặn (`403`, thông báo chỉ dành cho thành viên hoạt động).<br>**Sau `published` *(đề xuất đã chốt)*:** Xem Read-only Archive (Quán quân, bảng điểm, tác giả). | Chỉ thấy sau khi `published` |
| **Thành viên hoạt động** | `status === 'active' && !isBcn` *(gồm cả `member` và `editor` không phải BCN)* | Nộp/sửa/xóa tối đa 3 bài ở Vòng 1; Vote Vòng 1 (tối đa 3 phiếu, khóa tự vote); Nộp bổ sung Ý nghĩa + `.svg` nếu bài lọt Top 5/8; Vote Vòng 2 (1 phiếu, khóa tự vote); Vote Tie-break 24h (1 phiếu, khóa tự vote); Xem Archive khi `published`. | **Trước `published`:** Chỉ thấy `is_own_submission` cho bài của chính mình.<br>**Sau `published`:** Thấy đầy đủ tên tác giả. |
| **BCN (Sub-admin lãnh đạo CLB)** | `status === 'active' && isBcn === true` | **Quyền dự thi & chuyên môn:** Nộp tối đa 3 bài; Duyệt/từ chối sơ loại Vòng 1 ẩn danh (khóa tự duyệt); Vote Vòng 1 (tối đa 5 phiếu, khóa tự vote); Phân xử đồng phiếu ranh giới Top 5/8 ẩn danh (khóa nếu có bài của mình trong nhóm đồng phiếu); Chấm điểm Vòng 2 thang 0–10 (khóa tự chấm, **bị khóa nút vote Thành viên Vòng 2**); Vote Tie-break 24h (1 phiếu, khóa tự vote).<br>**Quyền điều hành ngang Admin:** Mở/chuyển giai đoạn, cấu hình deadline & liên kết sự kiện Core, tải file `.svg` kiểm tra in ấn, loại bài quá hạn SVG & đôn bài kế tiếp (khóa thao tác trực tiếp trên bài của chính mình), kích hoạt Tie-break 24h, bấm Công bố kết quả, xem nhật ký thao tác. | **Trước `published`:** **Ẩn danh tuyệt đối** (chỉ thấy mã `#01..#NN`, chỉ có `is_own_submission` cho bài của mình; kể cả ở bảng điều hành & nhật ký thao tác cũng ẩn danh tác giả).<br>**Sau `published`:** Thấy đầy đủ tên tác giả. |
| **Admin (Chủ web / Cổng Admin ẩn)** | `admin !== null` | Toàn quyền điều hành kỹ thuật ngang BCN (chuyển giai đoạn, xử lý quá hạn SVG, phân xử ranh giới dự phòng nếu mọi BCN đều có bài trong nhóm đồng phiếu, kích hoạt Tie-break, Công bố kết quả, tải `.svg`, xem nhật ký thao tác). **Không nộp bài, không vote, không chấm điểm BCN.** | Trên bảng điều hành chuẩn vẫn dùng mã ẩn danh để đồng nhất với BCN; tên tác giả chỉ mở khóa công khai khi `published`. |

*(Ghi chú — Đề xuất đã chốt: Khóa tự vote cho cả Thành viên lẫn BCN ở Vòng 1, Vòng 2 và Tie-break để khớp hoàn toàn cờ `is_own_submission` tại mục 1.3 đặc tả gốc.)*

#### Quy tắc xử lý phiên kép (`Admin` + `Member/BCN` đăng nhập cùng lúc trên 1 trình duyệt) *(Quyết định kỹ thuật)*
Vì ở CLB sinh viên, người giữ Cổng Admin ẩn thường đồng thời là thành viên/BCN đang hoạt động trên cùng trình duyệt, plugin **không** để cookie `Admin` khóa quyền dự thi/bình chọn của `member` nhưng đồng thời **khóa tuyệt đối đường vòng xung đột lợi ích**:
- Các hành động **dự thi / bình chọn / chấm điểm BCN** luôn chạy theo phiên `member` (`status === 'active'`), áp dụng đầy đủ luật hạn mức và khóa tự vote/tự chấm theo `member.userId`.
- Các hành động **điều hành cuộc thi** cho phép khi `admin !== null || canScoreAsBcn(member)`; nhưng nếu trình duyệt đang có đồng thời phiên `member`, mọi guard chống xung đột lợi ích (khóa tự duyệt, khóa tự loại bài, khóa tự phân xử ranh giới/đồng điểm trên bài của mình) **bắt buộc kiểm tra thêm `author_member_id !== member.userId`**.
- Nếu chỉ đăng nhập `admin` (không có phiên `member`), người dùng chỉ thấy giao diện Điều hành kỹ thuật (không có tab dự thi/vote/chấm điểm).

---

### 5.2. Máy trạng thái 9 giai đoạn (Contest State Machine — Tiến một chiều)

Cuộc thi lưu trạng thái hiện tại trong `logo_contest_contests.phase`. Mọi chuyển đổi giai đoạn là **một chiều đi tới** (không lùi vòng khi đã mở vote/chấm điểm để bảo toàn tính toàn vẹn lá phiếu). Việc chuyển giai đoạn do **BCN hoặc Admin** thực hiện có chủ đích từ Bảng Điều hành (kèm hiển thị mốc deadline tham khảo `phase_deadline_at` cho các vòng thông thường; riêng `final_tiebreak` tự động khóa nhận phiếu khi quá `tiebreak_ends_at`).

```mermaid
flowchart LR
  draft["draft (Chuẩn bị)"] --> r1_sub["r1_submission (Nộp & Duyệt V1)"]
  r1_sub --> r1_vote["r1_voting (Vote V1 ẩn danh)"]
  r1_vote -->|"Đủ rõ Top 5/8"| r2_sup["r2_supplement (Nộp & Kiểm SVG/Ý nghĩa)"]
  r1_vote -->|"Đồng phiếu ranh giới Top 5/8"| r1_tb["r1_tiebreak (BCN chọn ẩn danh)"]
  r1_tb --> r2_sup
  r2_sup --> r2_vote["r2_voting (Vote 70% + Chấm BCN 30%)"]
  r2_vote --> r2_lock["r2_locked (Khóa sổ & Tổng hợp V2)"]
  r2_lock -->|"1 bài cao điểm nhất"| pub["published (Công bố & Archive)"]
  r2_lock -->|"Đồng điểm hạng #1"| fin_tb["final_tiebreak (Tie-break 24h)"]
  fin_tb --> pub
```

#### Chi tiết từng giai đoạn & chuyển tiếp:

1. **`draft` (Chuẩn bị):**
   - BCN/Admin cấu hình tiêu đề cuộc thi, mô tả ngắn, `core_event_slug` (liên kết sang bài sự kiện gốc trên `/su-kien/<slug>`), và thông tin giải thưởng hiển thị khi vinh danh (mặc định: *"Logo chính thức CLB UET AI, 100.000đ và Giấy chứng nhận"*).
   - Thành viên thường thấy màn hình thông báo *"Cuộc thi chuẩn bị mở cổng nộp bài"*.

2. **`r1_submission` (Giai đoạn 1 — Nộp bài & Duyệt sơ loại Vòng 1):**
   - **Nộp bài (Thành viên `active` & BCN):**
     - Tối đa **3 phương án** chưa xóa / 1 tài khoản.
     - Đầu vào: Tiêu đề ngắn (`3–100` ký tự) + Ảnh tỷ lệ 1:1 (PNG hoặc JPEG, `<= 10MB`, kích thước gốc `width >= 1024 && height >= 1024` và `width === height`).
     - Backend kiểm tra magic bytes + kích thước bằng `sharp`, **xóa sạch toàn bộ EXIF/IPTC/XMP metadata**, nén sang WebP tỷ lệ 1:1 sắc nét (giữ tối đa `1600×1600`) và lưu tại `internal-media:logo-contest/<contest_slug>/images/<uuid>.webp`.
     - Trạng thái mặc định của bài mới: `screening_status = 'pending'`.
   - **Trang *"Bài nộp của tôi"*:** Tác giả thấy danh sách tối đa 3 bài của mình kèm trạng thái (`Chờ duyệt` / `Đã duyệt` / `Bị từ chối` + lý do từ chối cụ thể). Trước khi đóng `r1_submission`:
     - Bài `pending` hoặc `rejected`: tác giả được sửa tiêu đề / thay ảnh mới (nộp lại sẽ tự đưa về `pending` và xóa lý do từ chối cũ) hoặc xóa bài để nhường suất.
     - Bài `approved`: khóa sửa nội dung (chỉ được rút/xóa nếu tác giả muốn thay bằng phương án khác trước khi hết hạn).
   - **BCN duyệt sơ loại ẩn danh:**
     - Danh sách hàng chờ hiển thị dạng ẩn danh (chỉ ảnh + tiêu đề + nhãn `Bài chờ duyệt #...`, tuyệt đối không có tên tác giả).
     - Hiển thị checklist 5 quy chuẩn cứng để BCN đối chiếu:
       1. Không phải bài rác / meme / phản cảm.
       2. Đúng định dạng tỷ lệ 1:1, tối thiểu `1024×1024px`, rõ nét.
       3. Không lỗi chính tả / lỗi font chữ.
       4. Không dính watermark / logo nền tảng tạo ảnh.
       5. Phù hợp bản sắc & định hướng CLB UET AI.
     - Hành động: **Chấp nhận** (`approved`) hoặc **Từ chối** (`rejected`, bắt buộc nhập `rejection_reason` từ `5–500` ký tự).
     - **Chống xung đột lợi ích:** Nếu bài có `is_own_submission === true`, nút Chấp nhận/Từ chối bị khóa ở cả UI và Backend (`403`) kèm ghi chú *"Bài của bạn — thành viên BCN khác sẽ duyệt"*.

3. **Chuyển `r1_submission` → `r1_voting` (Khởi tạo mã ẩn danh):**
   - Bắt buộc có ít nhất 1 bài `approved` (nếu còn bài `pending`, hiển thị cảnh báo cho BCN/Admin xác nhận trước khi đóng nộp bài — bài `pending` còn sót sẽ không được đưa vào Vòng 1).
   - Backend dùng `crypto.randomInt` xáo trộn ngẫu nhiên toàn bộ bài `approved` và gán mã ẩn danh cố định `anonymous_code` (`#01`, `#02`, ..., `#NN`).

4. **`r1_voting` (Giai đoạn 2 — Bình chọn Vòng 1 ẩn danh):**
   - Hiển thị toàn bộ bài `approved` với mã `#01..#NN`, ảnh 1:1, tiêu đề ngắn. **Ẩn hoàn toàn số phiếu** với tất cả mọi người (kể cả BCN và Admin trên màn hình bình chọn; chỉ khi đóng cổng Vòng 1 mới tính kết quả).
   - Thứ tự hiển thị trên lưới được trộn quyết định theo hàm băm `(contest_slug, 'r1', viewer_member_id, submission_id)` để chống thiên vị vị trí đầu trang mà vẫn giữ vị trí ổn định khi người dùng tải lại trang.
   - **Quy tắc bỏ phiếu:**
     - Thành viên thường (`!isBcn`): tối đa **3 phiếu** trên 3 bài khác nhau.
     - BCN (`isBcn`): tối đa **5 phiếu** trên 5 bài khác nhau.
     - Khóa tự vote (`is_own_submission === true`) cho tất cả mọi người ở cả UI và Backend.
     - Cho phép chọn/bỏ chọn (toggle vote) tự do cho đến khi cổng Vòng 1 đóng.
     - Ràng buộc DB: `UNIQUE (contest_id, round, voter_member_id, submission_id)`.

5. **Chốt Vòng 1 → Tính Top 5 / Top 8 & xử lý đồng phiếu (`r1_tiebreak` nếu cần):**
   - Đếm số **tác giả hợp lệ duy nhất** (`unique_approved_authors`): số `author_member_id` phân biệt có ít nhất 1 bài `approved`.
     - Nếu `unique_approved_authors < 10` → ngưỡng `finalist_quota = 5`.
     - Nếu `unique_approved_authors >= 10` → ngưỡng `finalist_quota = 8`.
   - Không giới hạn số bài của cùng 1 tác giả lọt Vòng 2.
   - Xếp hạng toàn bộ bài `approved` theo `r1_vote_count` giảm dần (đồng thời lưu snapshot `r1_vote_count` vào bảng `logo_contest_submissions`):
     - **Trường hợp rõ ràng** (hoặc tổng số bài `approved <= finalist_quota`): Gán ngay `r2_status = 'finalist'` cho Top `finalist_quota` bài và chuyển thẳng sang `r2_supplement`. Các bài còn lại xếp thứ tự dự bị theo `r1_vote_count` giảm dần (`r2_status = 'reserve'`).
     - **Trường hợp đồng phiếu tại ranh giới hạng `finalist_quota`:** Các bài có số phiếu lớn hơn hẳn mức ranh giới được chọn chắc chắn (`finalist`); các bài đúng bằng mức phiếu ranh giới được đánh dấu `r2_status = 'cutoff_tied'` và hệ thống chuyển sang giai đoạn **`r1_tiebreak`**.
   - **Tại `r1_tiebreak`:**
     - Hiển thị riêng nhóm bài `cutoff_tied` dưới mã ẩn danh `#XX` (không hiện tên tác giả) và số suất còn trống `K = finalist_quota - confirmed_count`.
     - BCN (không có bài nằm trong nhóm `cutoff_tied`) hoặc Admin chọn đúng `K` bài đi tiếp → cập nhật `r2_status = 'finalist'`, các bài còn lại trong nhóm đồng phiếu thành `reserve`, rồi chuyển sang `r2_supplement`.

6. **`r2_supplement` (Giai đoạn 3 — Nộp & Kiểm tra bổ sung Ý nghĩa + File `.svg`):**
   - Chỉ các tác giả có bài `r2_status = 'finalist'` thấy form nộp bổ sung cho từng bài lọt Vòng 2 của mình tại *"Bài nộp của tôi"* (và biểu ngữ nhắc nộp ngay đầu trang):
     - **Giải thích ý nghĩa logo (`meaning_text`):** Bắt buộc (`20–3000` ký tự, văn bản thuần nhiều đoạn).
     - **File vector `.svg` (`svg_file_ref`):** Bắt buộc (`<= 2MB`), kiểm tra & làm sạch nghiêm ngặt ở Backend (mục 5.4). Khi nộp thành công, đặt `supplement_status = 'submitted'` và xóa `supplement_revision_reason` cũ.
   - **Kiểm tra chất lượng in ấn & Yêu cầu nộp lại `.svg` ngay tại `r2_supplement` *(Quyết định kỹ thuật)*:**
     - Ngay trong `r2_supplement`, BCN và Admin đã có thể **tải file `.svg`** (qua endpoint đính kèm an toàn) để mở kiểm tra trực quan (tránh trường hợp file SVG hợp lệ về XML nhưng bị trống, lỗi nét hoặc không khớp ảnh Vòng 1).
     - Nếu file `.svg` hoặc phần ý nghĩa chưa đạt, BCN (không phải tác giả bài đó) hoặc Admin có nút **"Yêu cầu nộp lại"** kèm lý do bắt buộc (`supplement_revision_reason`, 5–500 ký tự) → đặt `supplement_status = 'revision_requested'`; tác giả thấy thông báo lý do trên *"Bài nộp của tôi"* và tải lại bản mới.
   - **Quy chế dự phòng quá hạn SVG (chống rò rỉ thứ hạng dự bị) *(Quyết định kỹ thuật)*:**
     - Trên Bảng Điều hành hiển thị danh sách `finalist` theo mã ẩn danh `#XX` kèm trạng thái bổ sung (`Chưa nộp` / `Đã nộp` / `Cần nộp lại`).
     - Nếu bài nào quá hạn chưa hoàn tất, BCN (**chỉ chặn nếu là tác giả của chính bài `finalist` bị loại**, không chặn theo thứ hạng `reserve` ẩn để tránh làm lộ thứ tự dự bị) hoặc Admin bấm **"Loại bài quá hạn & đôn bài kế tiếp"**:
       - Bài quá hạn chuyển `r2_status = 'disqualified_overdue'` (ghi audit log theo mã `#XX`).
       - **Đôn tự động không cần can thiệp tay:** Nếu có đúng 1 bài `reserve` dẫn đầu về `r1_vote_count`, Backend tự động đôn bài đó lên `finalist` (BCN không biết trước ai được đôn, bảo toàn ẩn danh 100%).
       - Nếu nhiều bài `reserve` đồng mức `r1_vote_count` cao nhất, hiển thị hộp chọn ẩn danh nhóm đồng hạng đó cho BCN không có bài trong nhóm đồng hạng (hoặc Admin) chọn 1 bài đôn lên.
       - Nếu **không còn bài `reserve` nào**, vẫn cho phép loại bài quá hạn (giảm số lượng `finalist`) miễn là còn tối thiểu **1 bài `finalist`** khác; nếu đó là bài duy nhất còn lại thì từ chối thao tác.
       - Tác giả của bài vừa được đôn lập tức mở form nộp Ý nghĩa + `.svg`.
   - Điều kiện chuyển sang `r2_voting`: Có tối thiểu 1 bài `finalist` và **toàn bộ bài `finalist`** đang ở `supplement_status = 'submitted'` (đủ `meaning_text` + `svg_file_ref` và không có bài nào đang bị `revision_requested`).

7. **`r2_voting` (Giai đoạn 4 — Chung kết: Vote Thành viên 70% & Chấm điểm BCN 30%):**
   - Hiển thị danh sách `finalist` gồm: mã ẩn danh `#XX`, ảnh 1:1, tiêu đề ngắn, và **đoạn văn giải thích ý nghĩa logo**. Vẫn giữ **ẩn danh tuyệt đối** và **ẩn số phiếu / điểm chấm của người khác**.
   - **Luồng Vote Thành viên (70%):**
     - Chỉ tài khoản `active` & `isBcn === false` được chọn đúng **1 phiếu duy nhất** (khóa tự vote; được đổi lựa chọn trước khi đóng cổng).
     - Tài khoản `isBcn === true` bị khóa hoàn toàn nút vote Vòng 2 (UI hiển thị rõ *"BCN thực hiện chấm điểm chuyên môn thay vì bỏ phiếu Vòng 2"*; Backend trả `403`).
   - **Luồng Chấm điểm BCN (30%):**
     - Chỉ tài khoản `active` & `isBcn === true` được chấm điểm từng bài `finalist` theo thang **`0.0` đến `10.0`** (tối đa 1 chữ số thập phân; bước chọn nhanh `0.5` hoặc nhập tay) kèm ghi chú nội bộ tùy chọn của giám khảo (`note`, chỉ cá nhân BCN đó thấy).
     - **Chống xung đột lợi ích:** Nếu bài có `is_own_submission === true`, ô chấm điểm tự động khóa trên UI và Backend trả `403` khi cố gửi điểm — các BCN khác không hề thấy bất kỳ dấu hiệu nào cho biết bài đó thuộc về thành viên BCN nào.
     - Trên Bảng Điều hành hiển thị tiến độ tổng hợp ẩn danh (vd: *"Đã có 6/8 BCN chấm xong đủ bài hợp lệ; 42 thành viên đã bỏ phiếu"*) mà không lộ bài nào đang dẫn đầu.
   - **Tải file `.svg` kiểm tra in ấn:** BCN và Admin tiếp tục tải được file `.svg` (đã sanitize) cho từng bài `finalist` qua endpoint đính kèm.

8. **Khóa sổ Vòng 2 (`r2_locked`), Xử lý Đồng điểm (`final_tiebreak`) & Công bố (`published`):**
   - **Bước 8a — Chuyển `r2_voting` → `r2_locked` ("Khóa sổ & Tổng hợp điểm Vòng 2") *(Quyết định kỹ thuật — tách bước khóa sổ riêng để tránh công bố nhầm và đóng băng tuyệt đối phiếu/điểm trước khi quyết định)*:**
     - Thao tác khóa sổ lập tức đóng băng vĩnh viễn mọi vote & điểm chấm Vòng 2.
     - Backend tính điểm chính thức cho từng bài `finalist` và lưu snapshot vào `logo_contest_submissions`:
       - $V_i$: số phiếu Vòng 2 hợp lệ của bài $i$; $\max(V) = \max_k V_k$.
       - $\text{ĐiểmVote}_i = \begin{cases} \frac{V_i}{\max(V)} \times 10 & \text{nếu } \max(V) > 0 \\ 0 & \text{nếu } \max(V) = 0 \end{cases}$
       - $N_i$: số lượng BCN thực tế đã chấm điểm hợp lệ cho bài $i$ (tự động không có tác giả nếu tác giả là BCN).
       - $\text{ĐiểmBCN}_i = \begin{cases} \frac{1}{N_i} \sum_{j=1}^{N_i} S_{i,j} & \text{nếu } N_i > 0 \\ 0 & \text{nếu } N_i = 0 \end{cases}$
       - $\text{TổngĐiểm}_i = 0.7 \times \text{ĐiểmVote}_i + 0.3 \times \text{ĐiểmBCN}_i$
       - Làm tròn 2 chữ số thập phân (`round2`) cho bảng điểm và kiểm tra đồng hạng #1.
     - Trong giai đoạn `r2_locked`, người tham gia thấy thông báo *"Vòng 2 đã khóa sổ, đang tổng hợp kết quả"*; riêng BCN/Admin thấy **bảng tổng hợp điểm ẩn danh** (chỉ mã `#XX` và điểm, vẫn **chưa lộ tên tác giả**) để đối chiếu kết quả trước khi bấm bước tiếp theo:
       - Nếu có **duy nhất 1 bài** đạt `TổngĐiểm` cao nhất → Mở nút **"Công bố kết quả"** (`r2_locked` → `published`).
       - Nếu có **từ 2 bài trở lên** đồng `TổngĐiểm` cao nhất (sau `round2`) → Mở nút **"Kích hoạt Vòng phụ Tie-break 24 giờ"** (`r2_locked` → `final_tiebreak`), đánh dấu các bài đồng hạng #1 (`is_tiebreak_candidate = true`) và đặt `tiebreak_ends_at = now() + 24 hours`.
   - **Bước 8b — Vòng phụ `final_tiebreak` (Tie-break 24h) *(Quyết định kỹ thuật chi tiết)*:**
     - Chỉ hiển thị các bài đồng hạng #1 ở dạng ẩn danh (`#XX`, ảnh + ý nghĩa) kèm đồng hồ đếm ngược 24h.
     - Mọi thành viên `active` (gồm cả Thành viên thường và BCN, khóa tự vote) được **1 phiếu duy nhất** (được đổi lựa chọn cho đến khi hết `tiebreak_ends_at`).
     - **Khóa cứng sau 24h:** Khi `now() > tiebreak_ends_at`, Backend tự động chặn mọi phiếu mới/đổi phiếu. Trước khi hết 24h, BCN/Admin vẫn có thể bấm đóng sớm nếu đã có xác nhận cảnh báo thời gian còn lại.
     - **Chốt sau Tie-break:**
       - Nếu có **1 bài** nhiều phiếu Tie-break nhất → Mở nút **"Công bố kết quả"** (`final_tiebreak` → `published`).
       - Nếu hết 24h vẫn **tiếp tục hòa phiếu** ở hạng #1, BCN/Admin có 2 lựa chọn rõ ràng:
         1. **Gia hạn thêm 24h:** Cập nhật `tiebreak_ends_at = now() + 24 hours` và **giữ nguyên các phiếu đã bầu** (thành viên chưa bầu có thể bầu bổ sung, người đã bầu có thể đổi phiếu).
         2. **Chốt Quán quân thủ công:** Chỉ BCN không có bài nằm trong nhóm đồng hạng #1 (hoặc Admin không có phiên thành viên sở hữu bài đồng hạng) mới được chọn 1 bài thắng kèm **lý do quyết định bắt buộc (`tiebreak_resolution_reason`, 10–500 ký tự)**; lý do này được ghi vào audit log và hiển thị công khai minh bạch trong `published` archive.
   - **Bước 8c — Tại `published` (Read-only Archive):**
     - Khóa cứng toàn bộ API ghi (nộp bài, duyệt, vote, chấm điểm, sửa đổi đều trả `409 Conflict`).
     - Đóng băng snapshot tên tác giả + bảng điểm + lý do phân xử nếu có (`final_snapshot_json`) và gán `winner_submission_id`.
     - Hiển thị trang vinh danh Quán quân (Logo chiến thắng, tác giả, ý nghĩa, giải thưởng CLB), bảng điểm chi tiết minh bạch (`V_i`, `Điểm Vote 70%`, `N_i`, `Điểm BCN 30%`, `Tổng điểm`, số phiếu Tie-break nếu có), danh sách tất cả bài dự thi đã duyệt kèm tên tác giả thật, và đường dẫn quay về trang sự kiện Core để đọc Recap.

---

### 5.3. Mô hình Dữ liệu (`supabase/migrations/0002_logo_contest.sql`)

Toàn bộ bảng đặt tiền tố `logo_contest_`, bật RLS và từ chối trực tiếp mọi thao tác từ `anon`/`authenticated` (chỉ Backend Next.js truy cập bằng `service_role` sau khi kiểm tra RBAC và tước thông tin tác giả).

1. **`logo_contest_contests`** *(hỗ trợ nhiều cuộc thi qua `slug`)*:
   - `id (uuid PK)`, `slug (text unique not null)` *(seed sẵn `'logo-contest'`)*, `title (text not null)`, `description (text not null default '')`, `core_event_slug (text nullable)` *(trỏ tới `/su-kien/<slug>`)*, `prize_summary (text not null)`, `phase (text not null check in ('draft','r1_submission','r1_voting','r1_tiebreak','r2_supplement','r2_voting','r2_locked','final_tiebreak','published'))`, `phase_deadline_at (timestamptz nullable)`, `r2_locked_at (timestamptz nullable)`, `tiebreak_ends_at (timestamptz nullable)`, `tiebreak_resolution_reason (text nullable)`, `finalist_quota (int nullable)`, `winner_submission_id (uuid nullable)`, `published_at (timestamptz nullable)`, `final_snapshot_json (jsonb nullable)`, `created_at`, `updated_at`.
2. **`logo_contest_submissions`**:
   - `id (uuid PK)`, `contest_id (uuid FK -> logo_contest_contests on delete cascade)`, `author_member_id (uuid FK -> members on delete restrict)`, `title (text not null)`, `image_ref (text not null)` *(`internal-media:logo-contest/<slug>/images/<uuid>.webp`)*, `image_width (int not null)`, `image_height (int not null)`, `screening_status (text not null default 'pending' check in ('pending','approved','rejected'))`, `rejection_reason (text nullable)`, `screened_by_label (text nullable)`, `screened_at (timestamptz nullable)`, `anonymous_code (text nullable)` *(vd `#01`, unique per contest when not null)*, `r1_vote_count (int not null default 0)`, `r2_status (text not null default 'none' check in ('none','cutoff_tied','finalist','reserve','disqualified_overdue'))`, `r2_rank_order (int nullable)`, `meaning_text (text nullable)`, `svg_file_ref (text nullable)` *(`internal-media:logo-contest/<slug>/svg/<uuid>.svg`)*, `svg_uploaded_at (timestamptz nullable)`, `supplement_status (text not null default 'pending' check in ('pending','submitted','revision_requested'))`, `supplement_revision_reason (text nullable)`, `is_tiebreak_candidate (bool not null default false)`, `r2_vote_count (int not null default 0)`, `r2_vote_score (numeric(5,2) nullable)`, `r2_bcn_count (int not null default 0)`, `r2_bcn_score (numeric(5,2) nullable)`, `r2_total_score (numeric(5,2) nullable)`, `tiebreak_vote_count (int not null default 0)`, `deleted_at (timestamptz nullable)`, `created_at`, `updated_at`.
   - Indexes: `(contest_id, author_member_id)`, `(contest_id, screening_status)`, `(contest_id, r2_status)`, unique partial index `(contest_id, anonymous_code) where anonymous_code is not null`.
3. **`logo_contest_votes`**:
   - `id (uuid PK)`, `contest_id (uuid FK)`, `round (text not null check in ('r1','r2','final_tiebreak'))`, `voter_member_id (uuid FK -> members on delete restrict)`, `submission_id (uuid FK -> logo_contest_submissions on delete cascade)`, `created_at`.
   - **Constraint chống vote trùng:** `UNIQUE (contest_id, round, voter_member_id, submission_id)`.
   - Index: `(contest_id, round, voter_member_id)` để đếm nhanh hạn mức 3 / 5 / 1 phiếu.
4. **`logo_contest_bcn_scores`**:
   - `id (uuid PK)`, `contest_id (uuid FK)`, `submission_id (uuid FK -> logo_contest_submissions on delete cascade)`, `judge_member_id (uuid FK -> members on delete restrict)`, `score (numeric(4,2) not null check (score >= 0 and score <= 10))`, `note (text nullable)`, `created_at`, `updated_at`.
   - **Constraint chống chấm trùng:** `UNIQUE (contest_id, submission_id, judge_member_id)`.
5. **`logo_contest_audit_logs`**:
   - `id (uuid PK)`, `contest_id (uuid FK)`, `actor_type (text not null check in ('admin','bcn'))`, `actor_id (uuid not null)`, `actor_label (text not null)`, `action (text not null)` *(vd `phase_changed`, `submission_approved`, `submission_rejected`, `r1_cutoff_resolved`, `overdue_disqualified`, `tiebreak_started`, `results_published`)*, `target_submission_id (uuid nullable)`, `details_json (jsonb not null default '{}'::jsonb)`, `created_at`.
   - *(Lưu ý bảo mật: `details_json` chỉ lưu `anonymous_code` và thông số không chứa danh tính tác giả để BCN xem log trong lúc thi cũng không lộ tác giả).*

---

### 5.4. Yêu cầu Bảo mật Chuyên biệt cho File Ảnh, File `.svg` & API Ẩn danh

1. **Tầng chuyển đổi DTO ẩn danh bắt buộc (`toAnonymousSubmissionDTO`):**
   - Mọi hàm trả danh sách bài thi ở Backend trước khi `phase === 'published'` bắt buộc đi qua 1 hàm mapper tập trung chỉ pick các trường cho phép (`id`, `anonymousCode`, `title`, `imageUrl`, `meaningText`, `screeningStatus`, `r2Status`, `hasSvg`, `isOwnSubmission`, `hasVoted`, `myBcnScore`, `isTiebreakCandidate`).
   - **Tuyệt đối loại bỏ** `author_member_id`, `author_name`, `author_email`, `svg_file_ref` (URL tải SVG đi qua route API riêng) ở các response trước `published`.
   - Riêng ở chế độ `published`, mapper `toPublishedSubmissionDTO` mở thêm `authorName` và bảng điểm chính thức từ snapshot.
2. **Xác thực ảnh Vòng 1:**
   - Nhận `multipart/form-data`, kiểm tra kích thước `<= 10MB`, đọc metadata thật bằng `sharp`: chỉ chấp nhận `format === 'png' || format === 'jpeg'`, `width >= 1024`, `height >= 1024`, `width === height`.
   - Xuất WebP (tối đa `1600×1600`, không giữ EXIF/IPTC/XMP) với tên file ngẫu nhiên `randomUUID()`.
3. **Xác thực & Làm sạch (Sanitize) file `.svg` Vòng 2:**
   - Kiểm tra dung lượng `<= 2MB`, giải mã UTF-8 không chứa null-byte, xác nhận cấu trúc XML có thẻ gốc `<svg>` hợp lệ (từ chối tuyệt đối file PNG/JPG/PDF/HTML đổi đuôi giả `.svg`).
   - Sanitize bằng thư viện/bộ lọc XML-SVG nghiêm ngặt phía server: chỉ giữ allowlist thẻ vector an toàn (`svg`, `g`, `path`, `circle`, `ellipse`, `rect`, `polygon`, `polyline`, `line`, `defs`, `linearGradient`, `radialGradient`, `stop`, `clipPath`, `mask`, `title`, `desc`, `text`, `tspan`, `use` nội bộ `#id`), xóa sạch mọi `<script>`, `<foreignObject>`, `<iframe>`, `<object>`, `<embed>`, `<image>` trỏ nguồn ngoài, mọi thuộc tính `on*`, mọi `javascript:` / `data:` nguy hiểm, và `<!DOCTYPE>`/`<!ENTITY>` (chống XXE / Billion Laughs).
   - **Tải về an toàn cho BCN/Admin:** Endpoint `GET /api/events/logo-contest/submissions/[id]/svg` kiểm tra quyền `admin || isBcn`, tải tệp từ `internal-media`, trả về với header:
     - `Content-Type: application/octet-stream`
     - `Content-Disposition: attachment; filename="logo-<code_or_id>.svg"`
     - `X-Content-Type-Options: nosniff`
     - `Content-Security-Policy: sandbox`
     - `Cache-Control: private, no-store`

---

### 5.5. Giao diện Người dùng (UI/UX) & Điều hướng

Trang chính đặt tại **`/events/logo-contest`** (dùng thanh điều hướng & chân trang của Core qua layout plugin riêng có kiểm soát chặn `alumni` trong lúc thi):

- **Thanh tiêu đề cuộc thi (Contest Header):** Tên cuộc thi, huy hiệu giai đoạn hiện tại, đếm ngược hạn chót (nếu có), nút *"Xem thể lệ chi tiết"* (dẫn tới `/su-kien/<core_event_slug>` nếu đã gắn), và thanh tiến trình 5 bước trực quan.
- **Các tab thích ứng theo vai trò & giai đoạn:**
  1. **Tab chính theo giai đoạn:**
     - `r1_submission`: Hướng dẫn quy cách ảnh 1:1 + nút nộp bài nhanh.
     - `r1_voting`: Lưới Bento các bài ẩn danh `#01..#NN`, thanh đếm phiếu nổi *(vd: "Đã chọn 2/3 phiếu" hoặc "Đã chọn 3/5 phiếu (BCN)")*, hộp xem phóng to (Lightbox) ảnh sắc nét, nút chọn/bỏ chọn (khóa trên bài của chính mình).
     - `r2_supplement`: Thông báo danh sách mã `#XX` đã lọt Top 5/8; tác giả lọt Top thấy nút nhảy thẳng vào form bổ sung Ý nghĩa + `.svg`.
     - `r2_voting`: Lưới/thẻ lớn Top 5/8 gồm ảnh + đoạn giải thích ý nghĩa đầy đủ:
       - Với Thành viên thường: nút bình chọn 1 phiếu duy nhất (khóa tự vote).
       - Với BCN: khối chấm điểm 0–10 trực tiếp trên từng thẻ (tự khóa bài của chính mình mà không có dấu hiệu gì với người khác) + nút tải `.svg`.
     - `r2_locked`: Thông báo *"Vòng 2 đã khóa sổ, đang tổng hợp kết quả"* cho thành viên; BCN/Admin xem bảng tổng hợp điểm ẩn danh ở tab Điều hành để kích hoạt Tie-break 24h (nếu đồng hạng #1) hoặc bấm Công bố kết quả.
     - `final_tiebreak`: Hiển thị riêng các bài đồng hạng #1 + đồng hồ đếm ngược 24h + 1 phiếu quyết định.
     - `published`: Sân khấu vinh danh Quán quân (ảnh lớn, tác giả, ý nghĩa, giải thưởng), bảng điểm chi tiết từng bài Top 5/8, và thư viện toàn bộ bài dự thi kèm tác giả.
  2. **Tab *"Bài nộp của tôi"*** *(Thành viên & BCN)*: Quản lý tối đa 3 bài, xem trạng thái duyệt, lý do từ chối, sửa/nộp lại, xóa bài, và nộp/nộp lại bổ sung Ý nghĩa + `.svg` khi bài lọt Top 5/8.
  3. **Tab *"Duyệt sơ loại"*** *(BCN & Admin)*: Hàng chờ ẩn danh + checklist 5 quy chuẩn cứng + nút Chấp nhận / form Từ chối bắt buộc nhập lý do (tự khóa bài của chính mình).
  4. **Tab *"Điều hành cuộc thi"*** *(BCN & Admin)*:
     - Điều khiển chuyển giai đoạn một chiều (hiển thị rõ điều kiện tiên quyết, cảnh báo trước khi chuyển, cập nhật mốc deadline, cấu hình `core_event_slug` và giải thưởng).
     - Bảng phân xử đồng phiếu ranh giới Vòng 1 (khi ở `r1_tiebreak`).
     - Bảng theo dõi tình trạng nộp SVG & Ý nghĩa của Top 5/8: nút tải `.svg` kiểm tra in ấn, nút **"Yêu cầu nộp lại"** (kèm lý do), và nút **"Loại bài quá hạn & đôn bài kế tiếp"** (khi ở `r2_supplement`).
     - Bảng theo dõi tiến độ vote/chấm Vòng 2 (chỉ tổng số lượt trước khi khóa sổ) + nút **"Khóa sổ & Tổng hợp điểm Vòng 2"** → bảng tổng hợp ẩn danh tại `r2_locked` → nút kích hoạt Tie-break 24h / gia hạn / chốt thủ công / **"Công bố kết quả"**.
     - Nhật ký thao tác ẩn danh (`audit_logs`).

---

### 5.6. Điểm giao tiếp với Core (Đúng 3 điểm chạm)

1. **Core → Plugin (Xác thực & Vai trò):** Đọc phiên qua `getCoreMemberSession()` và `getCoreAdminSession()` từ `src/modules/plugins/index.ts`; đọc tiêu đề/liên kết sự kiện gốc (nếu có `core_event_slug`) từ bảng `events`.
2. **Core → Plugin (Điều hướng):** BCN tạo 1 sự kiện nội bộ trong Event Hub (`/quan-tri/su-kien`) và gắn `registration_url = '/events/logo-contest'` (không cần sửa code Core).
3. **Plugin → Core (Lưu trữ & Bàn giao sau công bố):** Khi `phase = 'published'`, module tự chuyển thành Read-only Archive; BCN tải ảnh/SVG Quán quân để đăng bài Recap lên Event Hub và cập nhật nhận diện CLB trên Core.

---

## 6. Các quyết định đề xuất đã ghi nhận & Phần để lại cho Kỹ sư Triển khai

### Các quyết định đã thống nhất / đề xuất mặc định
- **Phân quyền BCN = Sub-admin lãnh đạo CLB, Admin = Chủ web kỹ thuật** *(do người dùng quyết định)*: Cả BCN và Admin cùng có quyền điều hành cuộc thi, nhưng BCN chịu ràng buộc ẩn danh tuyệt đối và chặn xung đột lợi ích trước `published`.
- **Phân tách Core Event Hub vs Plugin tái sử dụng theo `contest_slug`** *(do người dùng chốt)*: Core lo nội dung sự kiện thông thường; Plugin lo cơ chế thi đấu và dùng khóa `contest_slug` để tái sử dụng về sau.
- **Khóa tự vote cho cả Thành viên lẫn BCN** ở mọi vòng *(đề xuất của kiến trúc sư, đã chốt)*.
- **Luật Tie-break 24h:** 1 phiếu duy nhất cho mỗi thành viên `active` (gồm Thành viên thường & BCN, khóa tự vote) trên các bài đồng hạng #1 *(đề xuất của kiến trúc sư, đã chốt)*.
- **Cựu thành viên (`alumni`):** Bị chặn trong suốt các vòng thi, được xem Read-only Archive sau khi `published` *(đề xuất của kiến trúc sư, đã chốt)*.
- **Các điểm kỹ thuật bổ sung sau rà soát (Architect Calls):**
  1. Thêm giai đoạn khóa sổ trung gian **`r2_locked`** giữa `r2_voting` và `published`/`final_tiebreak` để đóng băng tuyệt đối phiếu/điểm Vòng 2 trước khi kiểm tra đồng hạng #1 hoặc công bố kết quả (và giữ toàn bộ quy trình chuyển vòng **một chiều đi tới**).
  2. Cho phép BCN/Admin tải file `.svg` kiểm tra in ấn và bấm **"Yêu cầu nộp lại"** (kèm lý do) ngay trong giai đoạn `r2_supplement` trước khi mở `r2_voting`.
  3. Khi loại bài quá hạn SVG ở `r2_supplement`, chỉ chặn BCN là tác giả bài bị loại và để Backend **tự động đôn bài dự bị cao phiếu nhất** nhằm không bao giờ làm lộ thứ hạng dự bị Vòng 1; nếu hết bài dự bị vẫn cho loại xuống tối thiểu 1 bài `finalist`.
  4. Xử lý phiên kép (`Admin` + `Member/BCN` cùng trình duyệt): không khóa người quản trị web khỏi việc dự thi/vote với tư cách thành viên, nhưng mọi guard chống xung đột lợi ích trên thao tác điều hành vẫn kiểm tra `author_member_id !== member.userId`.
  5. Tie-break 24h: tự khóa nhận phiếu khi hết `tiebreak_ends_at`; nếu gia hạn thêm 24h thì giữ nguyên phiếu cũ; nếu chốt Quán quân thủ công khi tiếp tục hòa thì chặn BCN có bài đồng hạng và bắt buộc ghi lý do hiển thị minh bạch trên Archive.

### Phần để lại cho Kỹ sư Triển khai (Left to the Builder)
- Cấu trúc chi tiết các file con trong `src/modules/logo-contest/` (repository, service, scoring, svg-sanitizer, image-validator, types, auth-guard) và các component React dưới `src/components/logo-contest/`.
- Lựa chọn cụ thể thư viện/cài đặt phân tích XML để làm sạch SVG (ưu tiên bộ parse nhẹ, không cần DOM trình duyệt nặng hoặc sử dụng thư viện chuẩn Node.js không gây vấn đề trên Vercel Serverless).
- Chi tiết các endpoint REST dưới `src/app/api/events/logo-contest/**` (hoặc `/api/events/[contestSlug]/...` nếu muốn bật sẵn đa cuộc thi ở tầng API) và mã lỗi tiếng Việt thân thiện.
- Thiết kế vi tương tác (Lightbox xem ảnh full-screen, toast thông báo, modal xác nhận trước khi chuyển giai đoạn/công bố, skeleton loading).
- Bộ unit & integration test bằng Vitest phủ toàn bộ state machine, thuật toán chọn Top 5/8 & đồng phiếu, công thức chấm điểm 70/30, khóa xung đột lợi ích BCN, kiểm tra ảnh 1:1 & sanitize SVG chống XSS, và kiểm tra ẩn danh DTO (đảm bảo không có khóa `author` nào rò rỉ trước `published`).
