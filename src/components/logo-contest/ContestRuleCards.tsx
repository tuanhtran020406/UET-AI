'use client';

import React from 'react';

/**
 * Explains Round 1 -> Round 2 Top selection thresholds, tie-break, and voting quotas.
 */
export function R1CutoffRulesCard() {
  return (
    <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm">
      <h3 className="text-sm font-bold text-[var(--ink-primary)]">
        Thể lệ chọn Top vào Chung kết Vòng 2
      </h3>
      <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-[var(--ink-secondary)] sm:text-sm">
        <li>
          <strong>Số lượng lọt Vòng 2:</strong> Chọn <strong>Top 5 phương án</strong> có số phiếu
          Vòng 1 cao nhất nếu có dưới 10 tác giả hợp lệ; mở rộng lên <strong>Top 8 phương án</strong>{' '}
          nếu có từ 10 tác giả hợp lệ trở lên (1 tác giả có thể có nhiều phương án lọt Top).
        </li>
        <li>
          <strong>Xử lý đồng phiếu ranh giới (Tie-break Vòng 1):</strong> Nếu có nhiều bài bằng
          phiếu ngay tại ranh giới hạng 5 (hoặc hạng 8), Ban Chủ nhiệm sẽ phân xử ẩn danh để chọn đủ
          số suất vào Vòng 2.
        </li>
        <li>
          <strong>Hạn mức bình chọn Vòng 1:</strong> Thành viên thường tối đa{' '}
          <strong>3 phiếu</strong>, Ban Chủ nhiệm tối đa <strong>5 phiếu</strong>; khóa tự bình chọn
          bài của chính mình và ẩn bảng xếp hạng chung trong suốt thời gian bỏ phiếu.
        </li>
      </ul>
    </div>
  );
}

/**
 * Explains Round 2 SVG supplement purpose, 70/30 normalized 10.00 scoring scale, and 24h Tie-break.
 */
export function R2ScoringGuideCard() {
  return (
    <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] p-5 shadow-sm">
      <h3 className="text-sm font-bold text-[var(--brand-primary-ink)]">
        Cách thức tính điểm &amp; quy trình Chung kết Vòng 2 (Thang tối đa 10.00 điểm)
      </h3>
      <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-[var(--ink-secondary)] sm:text-sm">
        <li>
          <strong>Hồ sơ Vòng 2 (Mô tả ý nghĩa logo):</strong> Tác giả lọt Top nộp thêm phần giải
          thích ý nghĩa, thông điệp và bảng màu của thiết kế để thành viên và BCN tham khảo khi
          chấm điểm Chung kết.
        </li>
        <li>
          <strong>Điểm Bình chọn thành viên (70% — tối đa 7.00đ):</strong> Mỗi thành viên thường
          chọn tối đa <strong>1 phương án</strong> xuất sắc nhất (khóa tự bình chọn). Điểm Vote được
          chuẩn hóa về thang 10 theo công thức{' '}
          <code>Điểm Vote = (Số phiếu của bài / Số phiếu cao nhất Vòng 2) × 10</code> — dù có 10
          hay 100 người vote, bài nhiều phiếu nhất luôn đạt <code>10.00</code> điểm Vote (đóng góp{' '}
          <code>7.00</code> điểm vào tổng).
        </li>
        <li>
          <strong>Điểm Chuyên môn BCN (30% — tối đa 3.00đ):</strong> Trung bình cộng điểm chấm của
          Ban Chủ nhiệm trên thang <code>0.0 – 10.0</code> (BCN không vote thành viên Vòng 2 và
          khóa tự chấm bài của chính mình).
        </li>
        <li>
          <strong>Tổng điểm chung cuộc (tối đa 10.00 điểm):</strong>{' '}
          <code>0.7 × Điểm Vote + 0.3 × Điểm BCN</code>.
        </li>
        <li>
          <strong>Vòng phụ Tie-break 24 giờ:</strong> Nếu từ 2 phương án trở lên đồng tổng điểm
          hạng #1 tuyệt đối, hệ thống mở bình chọn phụ 24 giờ chỉ giữa các bài đồng hạng #1 để chọn
          Quán quân duy nhất.
        </li>
      </ul>
    </div>
  );
}
