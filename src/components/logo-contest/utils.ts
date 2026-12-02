import type {
  ContestPhase,
  R2Status,
  ScreeningStatus,
  SupplementStatus,
} from '@/modules/logo-contest/types';

export type ContestTabKey = 'contest' | 'my_submissions' | 'screening' | 'operations';

export type LightboxImageState = {
  imageUrl: string;
  title: string;
  code?: string | null;
};

export type NotifyFn = (type: 'success' | 'error', message: string) => void;

export const PHASE_META: Record<
  ContestPhase,
  { label: string; badgeClass: string; description: string }
> = {
  draft: {
    label: 'Chuẩn bị mở cổng',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    description: 'Ban Tổ chức đang hoàn thiện thể lệ và chuẩn bị mở cổng nhận bài.',
  },
  r1_submission: {
    label: 'Vòng 1: Nộp & Sơ loại',
    badgeClass: 'bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]',
    description: 'Thành viên gửi tối đa 3 phương án 1:1 (PNG/JPG ≥ 1024px); BCN duyệt sơ loại.',
  },
  r1_voting: {
    label: 'Vòng 1: Bình chọn ẩn danh',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    description: 'Bình chọn ẩn danh trên các phương án đã qua sơ loại để chọn Top vào Vòng 2.',
  },
  r1_tiebreak: {
    label: 'Phân xử đồng phiếu Vòng 1',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    description: 'BCN/Admin đang phân xử các phương án đồng phiếu ở ranh giới vào Vòng 2.',
  },
  r2_supplement: {
    label: 'Vòng 2: Bổ sung SVG & Ý nghĩa',
    badgeClass: 'bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]',
    description: 'Các phương án Top Vòng 2 nộp file vector SVG và phần giải thích ý nghĩa.',
  },
  r2_voting: {
    label: 'Vòng 2: Chung kết & Chấm điểm',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    description: 'Thành viên bình chọn (70%) và Ban Chủ nhiệm chấm điểm chuyên môn (30%).',
  },
  r2_locked: {
    label: 'Đã khóa sổ Vòng 2',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    description: 'Cổng bình chọn Vòng 2 đã đóng, đang tổng hợp và kiểm tra kết quả.',
  },
  final_tiebreak: {
    label: 'Vòng phụ Tie-break 24 giờ',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    description: 'Bình chọn phân định Quán quân giữa các phương án đồng điểm dẫn đầu.',
  },
  published: {
    label: 'Đã công bố kết quả',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    description: 'Kết quả chính thức và hồ sơ lưu trữ cuộc thi đã được công bố.',
  },
};

export const CONTEST_STEPPER_STAGES = [
  { key: 's1', label: '1. Nộp & Duyệt' },
  { key: 's2', label: '2. Vote Vòng 1' },
  { key: 's3', label: '3. Bổ sung SVG' },
  { key: 's4', label: '4. Chung kết Vòng 2' },
  { key: 's5', label: '5. Công bố' },
] as const;

export function getStepperStageIndex(phase: ContestPhase): number {
  switch (phase) {
    case 'draft':
    case 'r1_submission':
      return 0;
    case 'r1_voting':
    case 'r1_tiebreak':
      return 1;
    case 'r2_supplement':
      return 2;
    case 'r2_voting':
    case 'r2_locked':
    case 'final_tiebreak':
      return 3;
    case 'published':
      return 4;
  }
}

export const SCREENING_STATUS_META: Record<
  ScreeningStatus,
  { label: string; className: string }
> = {
  pending: {
    label: 'Chờ duyệt',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  approved: {
    label: 'Đã duyệt',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  rejected: {
    label: 'Bị từ chối',
    className: 'bg-red-50 text-red-700 border-red-200',
  },
};

export const SUPPLEMENT_STATUS_META: Record<
  SupplementStatus,
  { label: string; className: string }
> = {
  pending: {
    label: 'Chưa nộp',
    className: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  submitted: {
    label: 'Đã nộp',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  revision_requested: {
    label: 'Cần nộp lại',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
};

export const R2_STATUS_LABELS: Record<R2Status, string> = {
  none: 'Vòng 1',
  cutoff_tied: 'Đồng phiếu ranh giới',
  finalist: 'Chung kết Vòng 2',
  reserve: 'Dự bị',
  disqualified_overdue: 'Bị loại quá hạn',
};

/**
 * Returns the attachment-only SVG download route for authorized BCN/Admin operators.
 * Never use this URL in <img>, <svg>, or <iframe>.
 */
export function getSvgDownloadUrl(submissionId: string): string {
  return `/api/events/logo-contest/submissions/${encodeURIComponent(submissionId)}/svg`;
}

export function formatDateTimeVi(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(date);
}

export function formatCountdownText(
  targetIso: string | null | undefined,
  nowMs: number | null,
): { text: string; expired: boolean } | null {
  if (!targetIso) return null;
  const targetMs = new Date(targetIso).getTime();
  if (Number.isNaN(targetMs)) return null;
  if (nowMs === null) {
    return { text: `Hạn chót: ${formatDateTimeVi(targetIso)}`, expired: false };
  }

  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) {
    return { text: 'Đã hết thời hạn', expired: true };
  }

  const totalSeconds = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) {
    return { text: `Còn ${days} ngày ${hours} giờ ${minutes} phút`, expired: false };
  }
  return {
    text: `Còn ${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`,
    expired: false,
  };
}

export function toLocalDatetimeInputValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function localDatetimeInputToIso(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

export async function apiRequest<T = Record<string, unknown>>(
  url: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(url, {
    ...init,
    cache: 'no-store',
  });

  let data: Record<string, unknown> | null = null;
  try {
    data = (await response.json()) as Record<string, unknown>;
  } catch {
    data = null;
  }

  if (!response.ok || data?.ok === false) {
    const message =
      (typeof data?.error === 'string' && data.error) ||
      `Yêu cầu thất bại (mã ${response.status})`;
    const code = typeof data?.code === 'string' ? data.code : undefined;
    throw new ApiClientError(message, response.status, code);
  }

  return (data ?? {}) as T;
}
