-- UET AI Core Portal (Milestone 1 MVP) — Initial Club Settings Seed

insert into public.club_settings (
  id,
  hero_tagline,
  mission_text,
  pillars_json,
  stats_json,
  recruitment_enabled,
  recruitment_title,
  recruitment_url,
  contact_email,
  address_text,
  governing_unit_text,
  partnership_models_json
)
values (
  1,
  'UET AI — Nơi kết nối tư duy học thuật và năng lực thực chiến.',
  'Câu lạc bộ Trí tuệ Nhân tạo Trường Đại học Công nghệ (ĐHQGHN) là môi trường để sinh viên nghiên cứu khoa học bài bản, xây dựng sản phẩm AI thực tế và lan tỏa tri thức công nghệ tới cộng đồng.',
  '[
    {
      "title": "Nghiên cứu",
      "subtitle": "Academic Research",
      "description": "Đọc hiểu bài báo khoa học, thực hiện đề tài nghiên cứu AI/ML cùng giảng viên và công bố tại các hội nghị uy tín."
    },
    {
      "title": "Thực chiến",
      "subtitle": "Applied Engineering",
      "description": "Xây dựng ứng dụng AI hoàn chỉnh, phát triển trò chơi tương tác và chinh phục các cuộc thi Hackathon, AI Challenge."
    },
    {
      "title": "Chia sẻ",
      "subtitle": "Community & Mentoring",
      "description": "Tổ chức Workshop, Seminar chuyên môn và đồng hành định hướng lộ trình học tập cho thế hệ tân sinh viên UET."
    }
  ]'::jsonb,
  '[
    {
      "label": "Trụ cột hoạt động",
      "value": "3",
      "description": "Nghiên cứu · Thực chiến · Chia sẻ"
    },
    {
      "label": "Đơn vị trực thuộc",
      "value": "UET - VNU",
      "description": "Trường Đại học Công nghệ, ĐHQGHN"
    },
    {
      "label": "Định hướng cốt lõi",
      "value": "AI Core",
      "description": "Học thuật vững chắc · Sản phẩm thực tế"
    }
  ]'::jsonb,
  false,
  'Tuyển thành viên UET AI',
  null,
  'uetai@vnu.edu.vn',
  'Nhà E3, 144 Xuân Thủy, Cầu Giấy, Hà Nội',
  'Trường Đại học Công nghệ — Đại học Quốc gia Hà Nội (UET - VNU)',
  '[
    {
      "title": "Đồng hành Workshop & Tech Talk",
      "description": "Phối hợp tổ chức tọa đàm chuyên môn, chia sẻ kinh nghiệm thực tế từ kỹ sư và chuyên gia AI."
    },
    {
      "title": "Tài trợ Cuộc thi & Hackathon",
      "description": "Đặt bài toán thực tế, bảo trợ chuyên môn và trao học bổng/giải thưởng cho các đội thi sinh viên."
    },
    {
      "title": "Kết nối Nghiên cứu & Thực tập",
      "description": "Giới thiệu dự án nghiên cứu ứng dụng và cơ hội thực tập kỹ sư AI/ML cho thành viên CLB."
    }
  ]'::jsonb
)
on conflict (id) do nothing;
