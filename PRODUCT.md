# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

1. **Sinh viên UET & ứng viên cộng đồng**: Tìm hiểu sứ mệnh, cơ cấu ban/tiểu ban, sự kiện công khai, dự án nghiên cứu và theo dõi đợt tuyển thành viên của Câu lạc bộ Trí tuệ Nhân tạo UET (UET AI).
2. **Thành viên CLB (`active` và `alumni`)**: Đăng nhập qua Google OAuth (đối chiếu whitelist thành viên), xem danh bạ thành viên nội bộ (ẩn email), tham gia sự kiện nội bộ, nhận thông báo theo phân tầng (`members`, `active_members`, `personal`), và dự thi/bình chọn tại Cuộc thi Thiết kế Logo (`/events/logo-contest`).
3. **Ban Chủ nhiệm & Editor CMS (`editor`, `is_bcn`, Root/Sub-Admin)**: Biên tập sự kiện, tạo Dynamic QR điểm danh/đăng ký, xuất bản bài viết dự án học thuật (Markdown + LaTeX KaTeX + Shiki code), cập nhật cấu hình CLB/FAQ/nhân sự/đối tác tại `/quan-tri`, đồng bộ whitelist Google Sheets và điều phối chấm/duyệt ẩn danh trong cổng Admin (`/system-gate-admin`) và Cuộc thi Logo.
4. **Đối tác học thuật & doanh nghiệp**: Xem thông tin hợp tác, năng lực nghiên cứu, sản phẩm AI ứng dụng, giải thưởng và kênh liên hệ chính thức của CLB trực thuộc Trường Đại học Công nghệ - ĐHQGHN.

## Product Purpose

UET AI Core Portal (`uet-ai-hub`) là cổng thông tin chính thức, nền tảng xuất bản nội dung học thuật và hệ thống vận hành nội bộ của Câu lạc bộ Trí tuệ Nhân tạo UET (Trường Đại học Công nghệ - ĐHQGHN). Sản phẩm giúp cộng đồng tiếp cận hoạt động nghiên cứu và sự kiện của CLB một cách minh bạch, đồng thời cung cấp cho Ban Chủ nhiệm công cụ tự chủ nội dung và tổ chức các hoạt động nội bộ có tính công bằng cao.

## Positioning

Khác với website giới thiệu CLB tĩnh thông thường, `uet-ai-hub` hợp nhất trong một nền tảng duy nhất:
- Trình đọc học thuật hỗ trợ Markdown, công thức toán LaTeX (KaTeX) và tô sáng mã nguồn (Shiki) cho các bài nghiên cứu, dự án AI và recap sự kiện.
- CMS biên tập theo vai trò (`/quan-tri`) gắn với cơ chế đồng bộ whitelist thành viên từ Google Sheets và Dynamic QR theo dõi lượt đăng ký (`/dang-ky/[slug]`).
- Kiến trúc plugin mở rộng, tiêu biểu là **Cuộc thi Thiết kế Logo (`/events/logo-contest`)** vận hành quy trình 9 giai đoạn với cơ chế ẩn danh tác giả, tách bạch vai trò duyệt/chấm/vote và khóa tự chấm/tự duyệt ở tầng dịch vụ.

## Operating Context

- **Public Portal**: Trang chủ (`/`), Giới thiệu (`/gioi-thieu` với cơ cấu 3 Ban + 6 Tiểu ban, FAQ, và danh bạ thành viên cho thành viên đã đăng nhập), Sự kiện (`/su-kien`, `/su-kien/[slug]`), Dự án & Trò chơi (`/du-an`, `/du-an/[slug]`), Đối tác (`/doi-tac`), và chuyển hướng Dynamic QR (`/dang-ky/[slug]`).
- **Member Auth & Notification Center**: Đăng nhập Google OAuth qua Supabase (`/dang-nhap`, `/auth/callback`), trung tâm thông báo `NotificationBell` trên header phân tầng `public`, `members`, `active_members`, `personal`.
- **Editor CMS (`/quan-tri`)**: Trang tổng quan, quản lý sự kiện (công khai/nội bộ, QR PNG/SVG, ảnh recap), quản lý dự án & trò chơi, và cấu hình CLB/nhân sự/FAQ/đối tác.
- **Hidden Admin Gate (`/[adminGate]`, mặc định `/system-gate-admin`)**: Đăng nhập kỹ thuật (mật khẩu + TOTP 2FA tùy chọn), đồng bộ Google Sheets Whitelist, phân quyền `editor` / `is_bcn` / `locked` / `alumni`, và khôi phục khẩn cấp Root Admin.
- **Logo Contest Plugin (`/events/logo-contest`)**: Quy trình 9 pha (`draft` -> `r1_submission` -> `r1_voting` -> `r1_tiebreak` -> `r2_supplement` -> `r2_voting` -> `r2_locked` -> `final_tiebreak` -> `published`), upload ảnh `1:1` xóa EXIF/nén WebP và xử lý `.svg` ở Vòng 2 chỉ cho tải attachment an toàn.
- **Tài liệu bàn giao**: Vận hành qua nhiều nhiệm kỳ BCN theo `docs/HANDOVER.md` và `README.md`.

## Capabilities and Constraints

- **Ngôn ngữ & Điều hướng**: Giao diện tiếng Việt chuẩn (`lang="vi"`), giữ nguyên 5 liên kết điều hướng công khai cốt lõi (`Trang chủ`, `Giới thiệu`, `Sự kiện`, `Dự án`, `Đối tác`) cùng toàn bộ route, API và hành vi nghiệp vụ hiện có.
- **Phạm vi nâng cấp & Chế độ hiển thị**: Nâng cấp giao diện đồng bộ trên cả Public Portal, CMS `/quan-tri` và Plugin `/events/logo-contest`; hỗ trợ đầy đủ **Light Mode và Dark Mode** với nút chuyển đổi trên toàn hệ thống.
- **Ràng buộc bảo mật & riêng tư**:
  - Giấu email thành viên trong giao diện xem thành viên nội bộ trên `/gioi-thieu`.
  - Giữ ẩn danh tác giả và số phiếu trước pha `published` trong `/events/logo-contest`.
  - Không bao giờ render `.svg` bài dự thi trực tiếp inline trên trình duyệt.
  - Bảo toàn Row Level Security (RLS), phân quyền `editor`/`is_bcn`/`admin` và cổng Admin ẩn `ADMIN_GATE_PATH`.
- **Khả năng đọc học thuật**: Bài viết dài dùng Markdown + KaTeX + Shiki; các khối mã nguồn và công thức phải đọc rõ ràng ở cả Light Mode và Dark Mode.

## Brand Commitments

- **Tên chính thức**: **UET AI** — Câu lạc bộ Trí tuệ Nhân tạo, Trường Đại học Công nghệ - ĐHQGHN.
- **Thông điệp lõi**: *"Nơi kết nối tư duy học thuật và năng lực thực chiến."*
- **Logo tạm thời (ràng buộc bắt buộc)**: Tập tin `public/images/uet-ai-logo.png` (hiển thị qua `src/components/brand/ClubLogo.tsx`) là **logo tạm thời** và sẽ được thay thế bằng biểu trưng chiến thắng sau khi Cuộc thi Thiết kế Logo (`/events/logo-contest`) kết thúc. Hệ thống nhận diện giao diện **không được phụ thuộc hoặc khóa cứng theo màu cyan neon của logo tạm**, đồng thời `ClubLogo` phải giữ vai trò nguồn đơn lẻ dễ thay thế (PNG hoặc SVG) và hiển thị sạch trên cả nền sáng lẫn nền tối.

## Evidence on Hand

- Mã nguồn Next.js 15 App Router tại `src/app/`, components theo domain tại `src/components/`, và module nghiệp vụ tại `src/modules/`.
- Logo tạm thời tại `public/images/uet-ai-logo.png` và tài liệu hệ thống tại `README.md`, `docs/HANDOVER.md`.
- Dữ liệu hiển thị thực tế được lấy động từ Supabase (`club_settings`, `events`, `projects`, `partners`, `faqs`, `org_members`, `logo_contest_*`). Tuyệt đối không bịa đặt số liệu thống kê, trích dẫn chứng thực, đối tác hay giải thưởng không có trong dữ liệu thực của CLB.

## Product Principles

1. **Học thuật đi cùng thực chiến**: Ngôn ngữ sản phẩm phải cân bằng giữa sự chỉn chu, tin cậy của môi trường đại học với sức sống công nghệ AI ứng dụng.
2. **Tách bạch mục đích từng bề mặt**: Trang công khai thuyết phục và kể chuyện rõ ràng (*Persuade*); trang dự án/bài viết tối ưu cho đọc sâu công thức và mã nguồn (*Read*); CMS `/quan-tri` và Cuộc thi Logo ưu tiên thao tác nhanh, chính xác và rõ trạng thái (*Operate*).
3. **Nhận diện bền vững, độc lập với logo tạm**: Mọi quyết định về cấu trúc và hệ thống thông tin phải đứng vững khi CLB thay logo chính thức sau cuộc thi.
4. **Minh bạch và kế thừa liên nhiệm kỳ**: Bố cục thông tin, nhãn thao tác và trạng thái quy trình phải tự giải thích cho thành viên mới và BCN nhiệm kỳ kế tiếp.
5. **Nhanh, gọn và tiếp cận được trên mọi thiết bị**: Giữ hiệu năng tải trang gọn nhẹ, phản hồi tức thì và tương tác tin cậy từ màn hình điện thoại (`375px`) đến máy tính bàn (`1440px+`).

## Accessibility & Inclusion

- Đạt tối thiểu **WCAG 2.1 AA**: tỷ lệ tương phản chữ thường `>= 4.5:1`, chữ lớn và thành phần UI/icon chức năng `>= 3:1` được kiểm chứng độc lập trên **cả Light Mode và Dark Mode**.
- Vùng chạm/click tối thiểu `44×44px` trên điều hướng, nút hành động, tab lọc và điều khiển biểu mẫu.
- Hiển thị vòng focus bàn phím rõ ràng (`>= 2px` với độ tương phản tối thiểu `3:1`) và không bị che khuất bởi header dính.
- Tôn trọng `prefers-reduced-motion: reduce` cho mọi chuyển động giao diện.
- Hỗ trợ hiển thị sắc nét dấu tiếng Việt ở tất cả các kích thước chữ và không dùng emoji làm icon cấu trúc giao diện.
