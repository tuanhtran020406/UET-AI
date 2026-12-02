'use client';

import React, { useState } from 'react';
import {
  Award,
  Check,
  Clock,
  Download,
  Lock,
  Sparkles,
  Trophy,
  Upload,
  Vote,
  ZoomIn,
} from 'lucide-react';
import {
  SCREENING_HARD_RULES,
  type AnonymousSubmissionDTO,
  type LogoContestWorkspaceDTO,
  type PublishedSubmissionDTO,
} from '@/modules/logo-contest/types';
import {
  ApiClientError,
  SUPPLEMENT_STATUS_META,
  apiRequest,
  formatCountdownText,
  formatDateTimeVi,
  getSvgDownloadUrl,
  type ContestTabKey,
  type LightboxImageState,
  type NotifyFn,
} from './utils';

type ContestStageViewProps = {
  workspace: LogoContestWorkspaceDTO;
  nowMs: number | null;
  onRefresh: () => Promise<void>;
  onSwitchTab: (tab: ContestTabKey) => void;
  onOpenLightbox: (image: LightboxImageState) => void;
  onNotify: NotifyFn;
};

const QUICK_BCN_SCORES = [5.0, 6.0, 7.0, 7.5, 8.0, 8.5, 9.0, 9.5, 10.0] as const;

function BcnJudgeScorePanel({
  submission,
  onSaved,
  onNotify,
}: {
  submission: AnonymousSubmissionDTO;
  onSaved: () => Promise<void>;
  onNotify: NotifyFn;
}) {
  const [scoreInput, setScoreInput] = useState<string>(
    submission.myBcnScore !== null ? String(submission.myBcnScore) : '',
  );
  const [noteInput, setNoteInput] = useState<string>(submission.myBcnNote ?? '');
  const [saving, setSaving] = useState(false);

  if (submission.isOwnSubmission) {
    return (
      <div className="mt-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-sm text-[#475569]">
        <span className="inline-flex items-center gap-1.5 font-medium text-[#1E293B]">
          <Lock className="h-4 w-4 text-[#0284C7]" aria-hidden="true" />
          Bài của bạn
        </span>
        <p className="mt-1 text-xs text-[#475569]">
          Giám khảo không tự chấm điểm bài dự thi của chính mình.
        </p>
      </div>
    );
  }

  async function handleSaveScore(event: React.FormEvent) {
    event.preventDefault();
    const numeric = Number(scoreInput);
    if (Number.isNaN(numeric) || scoreInput.trim() === '') {
      onNotify('error', 'Vui lòng nhập điểm từ 0.0 đến 10.0');
      return;
    }

    setSaving(true);
    try {
      await apiRequest('/api/events/logo-contest/scores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          submissionId: submission.id,
          score: numeric,
          note: noteInput.trim() || null,
        }),
      });
      await onSaved();
      onNotify('success', `Đã lưu điểm BCN cho phương án ${submission.anonymousCode ?? ''}`);
    } catch (error) {
      const msg = error instanceof ApiClientError ? error.message : 'Không thể lưu điểm BCN';
      onNotify('error', msg);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSaveScore}
      className="mt-4 space-y-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-[#0369A1]">
          Chấm điểm chuyên môn BCN (0.0 – 10.0)
        </span>
        {submission.myBcnScore !== null && (
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
            Đã chấm: {submission.myBcnScore.toFixed(1)}
          </span>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {QUICK_BCN_SCORES.map((val) => {
          const isSelected = Number(scoreInput) === val && scoreInput.trim() !== '';
          return (
            <button
              key={val}
              type="button"
              onClick={() => setScoreInput(val.toFixed(1))}
              className={`min-h-[44px] min-w-[44px] rounded-lg border px-3 text-xs font-semibold transition-colors ${
                isSelected
                  ? 'border-[#0284C7] bg-[#0284C7] text-white'
                  : 'border-[#E2E8F0] bg-[#FFFFFF] text-[#1E293B] hover:border-[#0284C7] hover:bg-[#E0F2FE]'
              }`}
            >
              {val.toFixed(1)}
            </button>
          );
        })}
      </div>

      <div className="grid gap-3 sm:grid-cols-[140px_1fr]">
        <div>
          <label className="mb-1 block text-xs font-medium text-[#475569]">Điểm (bước 0.1)</label>
          <input
            type="number"
            min="0"
            max="10"
            step="0.1"
            value={scoreInput}
            onChange={(e) => setScoreInput(e.target.value)}
            placeholder="8.5"
            className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3 text-sm text-[#1E293B] focus:border-[#0284C7] focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-[#475569]">
            Nhận xét nội bộ (tuỳ chọn)
          </label>
          <input
            type="text"
            maxLength={500}
            value={noteInput}
            onChange={(e) => setNoteInput(e.target.value)}
            placeholder="Ghi chú chuyên môn riêng của giám khảo..."
            className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3 text-sm text-[#1E293B] focus:border-[#0284C7] focus:outline-none"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[var(--brand-primary)] px-4 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
      >
        {saving ? 'Đang lưu...' : 'Lưu điểm'}
      </button>
    </form>
  );
}

/**
 * Explains Round 1 -> Round 2 Top selection thresholds, tie-break, and voting quotas.
 */
function R1CutoffRulesCard() {
  return (
    <div className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 shadow-sm">
      <h3 className="text-sm font-bold text-[#1E293B]">
        Thể lệ chọn Top vào Chung kết Vòng 2
      </h3>
      <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-[#475569] sm:text-sm">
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
function R2ScoringGuideCard() {
  return (
    <div className="rounded-2xl border border-[#BAE6FD] bg-[#F8FAFC] p-5 shadow-sm">
      <h3 className="text-sm font-bold text-[#0369A1]">
        Cách thức tính điểm &amp; quy trình Chung kết Vòng 2 (Thang tối đa 10.00 điểm)
      </h3>
      <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-[#475569] sm:text-sm">
        <li>
          <strong>Hồ sơ Vòng 2 (.svg &amp; Ý nghĩa):</strong> Tác giả lọt Top nộp thêm phần giải
          thích ý nghĩa thiết kế và file vector <code>.svg</code> sạch để đảm bảo chất lượng in ấn
          chính thức cho CLB.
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

/**
 * Stage-aware public/member gallery and action view inside the Cuộc thi tab.
 */
export function ContestStageView({
  workspace,
  nowMs,
  onRefresh,
  onSwitchTab,
  onOpenLightbox,
  onNotify,
}: ContestStageViewProps) {
  const { contest, viewer, mySubmissions, gallerySubmissions } = workspace;
  const [votingId, setVotingId] = useState<string | null>(null);
  const isAnyVotePending = votingId !== null;

  async function handleToggleVote(submissionId: string) {
    setVotingId(submissionId);
    try {
      await apiRequest('/api/events/logo-contest/votes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ submissionId }),
      });
      await onRefresh();
    } catch (error) {
      const msg = error instanceof ApiClientError ? error.message : 'Không thể ghi nhận bình chọn';
      onNotify('error', msg);
    } finally {
      setVotingId(null);
    }
  }

  if (contest.phase === 'draft') {
    return (
      <div className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 shadow-sm sm:p-8">
        <div className="flex items-start gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E0F2FE] text-[#0284C7]">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#1E293B]">
              Cuộc thi chuẩn bị mở cổng nộp bài
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#475569]">
              Ban Tổ chức đang hoàn tất cấu hình và thể lệ chi tiết. Hãy chuẩn bị sẵn ý tưởng thiết
              kế logo 1:1 (tối thiểu 1024×1024px) để tham gia ngay khi cổng nộp bài chính thức mở!
            </p>
            <div className="mt-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-sm text-[#475569]">
              <p className="font-semibold text-[#1E293B]">Giải thưởng dự kiến:</p>
              <p className="mt-1">{contest.prizeSummary}</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (contest.phase === 'r1_submission') {
    return (
      <div className="space-y-6">
        <div className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 shadow-sm sm:p-8">
          <h2 className="text-lg font-bold text-[#1E293B]">
            Thể lệ nộp bài Vòng 1 — Thiết kế Logo CLB UET AI
          </h2>
          <p className="mt-2 text-sm text-[#475569]">
            Cổng nhận bài đang mở. Tất cả bài dự thi đều được gắn mã ẩn danh trước khi bước vào
            bình chọn Vòng 1.
          </p>

          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#0369A1]">
                Định dạng ảnh
              </p>
              <p className="mt-1 text-sm font-medium text-[#1E293B]">
                PNG hoặc JPG tỷ lệ 1:1, tối thiểu 1024×1024px
              </p>
            </div>
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#0369A1]">
                Số lượng tối đa
              </p>
              <p className="mt-1 text-sm font-medium text-[#1E293B]">
                Tối đa 3 phương án / thành viên
              </p>
            </div>
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#0369A1]">
                Công cụ thiết kế
              </p>
              <p className="mt-1 text-sm font-medium text-[#1E293B]">
                Cho phép sử dụng AI hỗ trợ thiết kế (cần SVG sạch ở Vòng 2)
              </p>
            </div>
          </div>

          <div className="mt-5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <p className="text-sm font-semibold text-[#1E293B]">5 tiêu chí duyệt sơ loại:</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[#475569]">
              {SCREENING_HARD_RULES.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
          </div>

          {viewer.canParticipate && (
            <div className="mt-6">
              <button
                type="button"
                onClick={() => onSwitchTab('my_submissions')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-primary-hover)]"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>Chuyển tới Bài nộp của tôi ({mySubmissions.length}/3)</span>
              </button>
            </div>
          )}
        </div>

        <R1CutoffRulesCard />
      </div>
    );
  }

  if (contest.phase === 'r1_voting') {
    const r1CounterText = `Đã chọn ${viewer.r1VotesUsed}/${viewer.r1VoteLimit} phiếu${
      viewer.r1VoteLimit > 3 ? ' (BCN)' : ''
    }`;

    return (
      <div className="space-y-5">
        <div className="sticky top-[72px] z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#BAE6FD] bg-[#E0F2FE]/95 px-4 py-3 shadow-sm backdrop-blur-sm">
          <div>
            <p className="text-sm font-bold text-[#0369A1]">Bình chọn ẩn danh Vòng 1</p>
            <p className="text-xs text-[#475569]">
              Nhấn vào phương án bạn yêu thích để bình chọn hoặc bỏ chọn. Không thể tự vote bài của
              mình.
            </p>
          </div>
          {viewer.canVoteR1 ? (
            <span className="inline-flex min-h-[36px] items-center rounded-full border border-[#0284C7]/30 bg-[#FFFFFF] px-3.5 text-sm font-bold text-[#0284C7]">
              {r1CounterText}
            </span>
          ) : (
            <span className="inline-flex min-h-[36px] items-center rounded-full border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 text-xs font-semibold text-[#475569]">
              Chế độ xem điều hành
            </span>
          )}
        </div>

        <R1CutoffRulesCard />

        {gallerySubmissions.length === 0 ? (
          <div className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-8 text-center text-sm text-[#475569]">
            Chưa có bài dự thi nào được hiển thị.
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {gallerySubmissions.map((item) => {
              const isBusy = votingId === item.id;
              return (
                <article
                  key={item.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] shadow-sm transition-shadow hover:shadow-md"
                >
                  <div className="relative aspect-square w-full bg-[#F8FAFC]">
                    <img
                      src={item.imageUrl}
                      alt={`${item.anonymousCode ?? ''} - ${item.title}`}
                      className="h-full w-full object-contain p-3"
                    />
                    <span className="absolute left-3 top-3 rounded-full bg-[#1E293B]/90 px-3 py-1 text-xs font-bold text-white">
                      {item.anonymousCode ?? '#--'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenLightbox({
                          imageUrl: item.imageUrl,
                          title: item.title,
                          code: item.anonymousCode,
                        })
                      }
                      aria-label={`Phóng to ${item.anonymousCode ?? item.title}`}
                      className="absolute bottom-3 right-3 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#FFFFFF]/95 text-[#1E293B] shadow-sm hover:bg-[#E0F2FE] hover:text-[#0284C7]"
                    >
                      <ZoomIn className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                    <div>
                      <h3 className="line-clamp-2 text-base font-bold text-[#1E293B]">
                        {item.title}
                      </h3>
                      {item.isOwnSubmission && (
                        <span className="mt-2 inline-block rounded-full border border-[#BAE6FD] bg-[#E0F2FE] px-2.5 py-0.5 text-xs font-semibold text-[#0369A1]">
                          Bài của bạn
                        </span>
                      )}
                    </div>

                    {viewer.canVoteR1 && (
                      <button
                        type="button"
                        disabled={item.isOwnSubmission || isAnyVotePending}
                        onClick={() => handleToggleVote(item.id)}
                        className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors ${
                          item.isOwnSubmission
                            ? 'cursor-not-allowed border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]'
                            : item.hasVoted
                              ? 'border border-[#0284C7] bg-[#0284C7] text-white hover:bg-[#0369A1]'
                              : 'border border-[#E2E8F0] bg-[#FFFFFF] text-[#1E293B] hover:border-[#0284C7] hover:bg-[#E0F2FE]'
                        } disabled:opacity-70`}
                      >
                        {item.hasVoted ? (
                          <Check className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Vote className="h-4 w-4" aria-hidden="true" />
                        )}
                        <span>
                          {item.isOwnSubmission
                            ? 'Bài của bạn'
                            : isBusy
                              ? 'Đang lưu...'
                              : item.hasVoted
                                ? 'Đã bình chọn'
                                : 'Bình chọn'}
                        </span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  if (contest.phase === 'r1_tiebreak') {
    return (
      <div className="space-y-6">
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 shadow-sm">
          <h2 className="text-lg font-bold text-amber-900">
            Đang phân xử đồng phiếu ranh giới Vòng 1
          </h2>
          <p className="mt-1.5 text-sm text-amber-800">
            Có nhiều phương án bằng phiếu tại ngưỡng vào Vòng 2. Ban Chủ nhiệm / Quản trị viên đang
            xem xét phân xử để chốt danh sách Top Vòng 2.
          </p>
          {viewer.canOperate && (
            <button
              type="button"
              onClick={() => onSwitchTab('operations')}
              className="mt-4 inline-flex min-h-[44px] items-center rounded-xl bg-amber-700 px-4 text-sm font-semibold text-white hover:bg-amber-800"
            >
              Mở Điều hành cuộc thi để phân xử
            </button>
          )}
        </div>

        {gallerySubmissions.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {gallerySubmissions.map((item) => (
              <div
                key={item.id}
                className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-3 shadow-sm"
              >
                <div className="relative aspect-square w-full rounded-xl bg-[#F8FAFC]">
                  <img
                    src={item.imageUrl}
                    alt={`${item.anonymousCode ?? ''} - ${item.title}`}
                    className="h-full w-full object-contain p-2"
                  />
                  <span className="absolute left-2 top-2 rounded-full bg-[#1E293B]/90 px-2.5 py-0.5 text-xs font-bold text-white">
                    {item.anonymousCode}
                  </span>
                </div>
                <p className="mt-2 truncate text-sm font-semibold text-[#1E293B]">{item.title}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (contest.phase === 'r2_supplement') {
    const myPendingFinalists = mySubmissions.filter(
      (s) => s.r2Status === 'finalist' && s.supplementStatus !== 'submitted',
    );

    return (
      <div className="space-y-6">
        {myPendingFinalists.length > 0 && (
          <div className="rounded-2xl border border-[#0284C7]/40 bg-[#E0F2FE] p-5 shadow-sm">
            <h2 className="text-base font-bold text-[#0369A1]">
              Chúc mừng! Bạn có {myPendingFinalists.length} phương án vào Top Vòng 2 cần bổ sung hồ
              sơ
            </h2>
            <p className="mt-1 text-sm text-[#1E293B]">
              Vui lòng nộp phần giải thích ý nghĩa thiết kế và tệp vector <code>.svg</code> đúng hạn
              để đủ điều kiện thi đấu Chung kết Vòng 2.
            </p>
            <button
              type="button"
              onClick={() => onSwitchTab('my_submissions')}
              className="mt-3 inline-flex min-h-[44px] items-center rounded-xl bg-[var(--brand-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)]"
            >
              Bổ sung SVG & Ý nghĩa ngay
            </button>
          </div>
        )}

        <R2ScoringGuideCard />

        <div className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 shadow-sm">
          <h2 className="text-lg font-bold text-[#1E293B]">
            Danh sách Top Vòng 2 (Đang hoàn thiện hồ sơ SVG)
          </h2>
          <p className="mt-1 text-sm text-[#475569]">
            Các tác giả lọt vào Vòng 2 đang bổ sung giải thích ý nghĩa và file vector trước khi mở
            bình chọn Chung kết.
          </p>

          <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {gallerySubmissions.map((item) => {
              const supMeta = SUPPLEMENT_STATUS_META[item.supplementStatus];
              return (
                <article
                  key={item.id}
                  className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] shadow-sm"
                >
                  <div className="relative aspect-square bg-[#F8FAFC]">
                    <img
                      src={item.imageUrl}
                      alt={`${item.anonymousCode ?? ''} - ${item.title}`}
                      className="h-full w-full object-contain p-3"
                    />
                    <span className="absolute left-3 top-3 rounded-full bg-[#1E293B]/90 px-3 py-1 text-xs font-bold text-white">
                      {item.anonymousCode}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenLightbox({
                          imageUrl: item.imageUrl,
                          title: item.title,
                          code: item.anonymousCode,
                        })
                      }
                      aria-label={`Phóng to ${item.anonymousCode ?? item.title}`}
                      className="absolute bottom-3 right-3 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#FFFFFF]/95 text-[#1E293B] shadow-sm hover:bg-[#E0F2FE]"
                    >
                      <ZoomIn className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="p-4">
                    <h3 className="font-bold text-[#1E293B]">{item.title}</h3>
                    <span
                      className={`mt-2 inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${supMeta.className}`}
                    >
                      Hồ sơ Vòng 2: {supMeta.label}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  if (contest.phase === 'r2_voting') {
    const votedCount = gallerySubmissions.filter((s) => s.hasVoted).length;

    return (
      <div className="space-y-6">
        {viewer.canScoreBcn && (
          <div className="rounded-2xl border border-[#BAE6FD] bg-[#E0F2FE] p-4 text-sm text-[#0369A1]">
            <p className="font-bold">BCN chấm điểm chuyên môn thay vì bỏ phiếu Vòng 2</p>
            <p className="mt-1 text-xs text-[#1E293B]">
              Điểm thành viên chiếm 70% và điểm trung bình BCN chiếm 30% tổng điểm. Bạn có thể tải
              tệp vector <code>.svg</code> để kiểm tra chất lượng nét vẽ.
            </p>
          </div>
        )}

        {viewer.canVoteR2 && (
          <div className="sticky top-[72px] z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#BAE6FD] bg-[#E0F2FE]/95 px-4 py-3 shadow-sm backdrop-blur-sm">
            <div>
              <p className="text-sm font-bold text-[#0369A1]">Bình chọn Chung kết Vòng 2</p>
              <p className="text-xs text-[#475569]">
                Mỗi thành viên được chọn tối đa 1 phương án xuất sắc nhất.
              </p>
            </div>
            <span className="inline-flex min-h-[36px] items-center rounded-full border border-[#0284C7]/30 bg-[#FFFFFF] px-3.5 text-sm font-bold text-[#0284C7]">
              Đã chọn {votedCount}/1 phương án
            </span>
          </div>
        )}

        <R2ScoringGuideCard />

        <div className="space-y-6">
          {gallerySubmissions.map((item) => {
            const isBusy = votingId === item.id;
            return (
              <article
                key={item.id}
                className="grid gap-6 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 shadow-sm lg:grid-cols-[320px_1fr] lg:p-6"
              >
                <div className="relative aspect-square w-full overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]">
                  <img
                    src={item.imageUrl}
                    alt={`${item.anonymousCode ?? ''} - ${item.title}`}
                    className="h-full w-full object-contain p-4"
                  />
                  <span className="absolute left-3 top-3 rounded-full bg-[#1E293B]/90 px-3 py-1 text-xs font-bold text-white">
                    {item.anonymousCode}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenLightbox({
                        imageUrl: item.imageUrl,
                        title: item.title,
                        code: item.anonymousCode,
                      })
                    }
                    aria-label={`Phóng to ${item.anonymousCode ?? item.title}`}
                    className="absolute bottom-3 right-3 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#FFFFFF]/95 text-[#1E293B] shadow-sm hover:bg-[#E0F2FE]"
                  >
                    <ZoomIn className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="flex flex-col justify-between">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xl font-bold text-[#1E293B]">{item.title}</h3>
                      {item.isOwnSubmission && (
                        <span className="rounded-full border border-[#BAE6FD] bg-[#E0F2FE] px-3 py-1 text-xs font-semibold text-[#0369A1]">
                          Bài của bạn
                        </span>
                      )}
                    </div>

                    <div className="mt-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
                        Ý nghĩa thiết kế
                      </p>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#1E293B]">
                        {item.meaningText || 'Chưa có mô tả ý nghĩa.'}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 space-y-3">
                    {viewer.canOperate && item.hasSvg && (
                      <a
                        href={getSvgDownloadUrl(item.id)}
                        download
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 text-sm font-semibold text-[#1E293B] transition-colors hover:border-[#0284C7] hover:bg-[#E0F2FE]"
                      >
                        <Download className="h-4 w-4 text-[#0284C7]" aria-hidden="true" />
                        <span>Tải tệp vector (.svg)</span>
                      </a>
                    )}

                    {viewer.canVoteR2 && (
                      <button
                        type="button"
                        disabled={item.isOwnSubmission || isAnyVotePending}
                        onClick={() => handleToggleVote(item.id)}
                        className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold transition-colors ${
                          item.isOwnSubmission
                            ? 'cursor-not-allowed border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]'
                            : item.hasVoted
                              ? 'bg-[#0284C7] text-white hover:bg-[#0369A1]'
                              : 'border border-[#0284C7] bg-[#FFFFFF] text-[#0284C7] hover:bg-[#E0F2FE]'
                        } disabled:opacity-70`}
                      >
                        {item.hasVoted ? (
                          <Check className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Vote className="h-4 w-4" aria-hidden="true" />
                        )}
                        <span>
                          {item.isOwnSubmission
                            ? 'Bài của bạn'
                            : isBusy
                              ? 'Đang lưu...'
                              : item.hasVoted
                                ? 'Đã chọn phương án này'
                                : 'Bình chọn phương án này'}
                        </span>
                      </button>
                    )}

                    {viewer.canScoreBcn && (
                      <BcnJudgeScorePanel
                        submission={item}
                        onSaved={onRefresh}
                        onNotify={onNotify}
                      />
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    );
  }

  if (contest.phase === 'r2_locked') {
    return (
      <div className="space-y-6">
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 shadow-sm">
          <h2 className="text-lg font-bold text-amber-900">
            Vòng 2 đã khóa sổ, đang tổng hợp kết quả
          </h2>
          <p className="mt-1.5 text-sm text-amber-800">
            Hệ thống đã đóng cổng bình chọn & chấm điểm Vòng 2. Ban Tổ chức đang rà soát bảng tổng
            hợp trước khi công bố kết quả chính thức hoặc mở vòng Tie-break nếu có đồng điểm #1.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {gallerySubmissions.map((item) => (
            <div
              key={item.id}
              className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-4 shadow-sm"
            >
              <div className="relative aspect-square rounded-xl bg-[#F8FAFC]">
                <img
                  src={item.imageUrl}
                  alt={`${item.anonymousCode ?? ''} - ${item.title}`}
                  className="h-full w-full object-contain p-2"
                />
                <span className="absolute left-2 top-2 rounded-full bg-[#1E293B]/90 px-2.5 py-0.5 text-xs font-bold text-white">
                  {item.anonymousCode}
                </span>
              </div>
              <p className="mt-3 font-bold text-[#1E293B]">{item.title}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (contest.phase === 'final_tiebreak') {
    const countdown = formatCountdownText(contest.tiebreakEndsAt, nowMs);
    const isExpired = countdown?.expired ?? false;

    return (
      <div className="space-y-6">
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-rose-900">
                Vòng phụ Tie-break phân định Quán quân (24 giờ)
              </h2>
              <p className="mt-1 text-sm text-rose-800">
                Các phương án dưới đây đang đồng tổng điểm cao nhất. Thành viên và BCN được chọn 1
                phương án để quyết định Quán quân chính thức.
              </p>
            </div>
            {countdown && (
              <span className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-rose-300 bg-[#FFFFFF] px-3.5 text-sm font-bold text-rose-700">
                <Clock className="h-4 w-4" aria-hidden="true" />
                {countdown.text}
              </span>
            )}
          </div>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {gallerySubmissions.map((item) => {
            const isBusy = votingId === item.id;
            return (
              <article
                key={item.id}
                className="flex flex-col overflow-hidden rounded-2xl border-2 border-rose-200 bg-[#FFFFFF] p-5 shadow-sm"
              >
                <div className="relative aspect-square rounded-xl bg-[#F8FAFC]">
                  <img
                    src={item.imageUrl}
                    alt={`${item.anonymousCode ?? ''} - ${item.title}`}
                    className="h-full w-full object-contain p-4"
                  />
                  <span className="absolute left-3 top-3 rounded-full bg-rose-600 px-3 py-1 text-xs font-bold text-white">
                    {item.anonymousCode} — Đồng hạng #1
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenLightbox({
                        imageUrl: item.imageUrl,
                        title: item.title,
                        code: item.anonymousCode,
                      })
                    }
                    aria-label={`Phóng to ${item.anonymousCode ?? item.title}`}
                    className="absolute bottom-3 right-3 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#FFFFFF]/95 text-[#1E293B] shadow-sm hover:bg-[#E0F2FE]"
                  >
                    <ZoomIn className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <h3 className="mt-4 text-lg font-bold text-[#1E293B]">{item.title}</h3>
                {item.meaningText && (
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#475569]">
                    {item.meaningText}
                  </p>
                )}

                {viewer.canVoteTiebreak && (
                  <button
                    type="button"
                    disabled={item.isOwnSubmission || isExpired || isAnyVotePending}
                    onClick={() => handleToggleVote(item.id)}
                    className={`mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors ${
                      item.isOwnSubmission || isExpired
                        ? 'cursor-not-allowed border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]'
                        : item.hasVoted
                          ? 'bg-rose-600 text-white hover:bg-rose-700'
                          : 'border border-rose-600 bg-[#FFFFFF] text-rose-700 hover:bg-rose-50'
                    } disabled:opacity-70`}
                  >
                    {item.hasVoted ? (
                      <Check className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Vote className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>
                      {item.isOwnSubmission
                        ? 'Bài của bạn'
                        : isExpired
                          ? 'Đã hết thời gian bình chọn'
                          : isBusy
                            ? 'Đang lưu...'
                            : item.hasVoted
                              ? 'Đã chọn Quán quân'
                              : 'Bình chọn Tie-break'}
                    </span>
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </div>
    );
  }

  // phase === 'published'
  const publishedList = gallerySubmissions as PublishedSubmissionDTO[];
  const winner = publishedList.find((item) => item.isWinner) ?? publishedList[0] ?? null;
  const finalistRows = publishedList.filter((item) => item.r2Status === 'finalist');

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 px-5 py-3.5 text-sm text-indigo-900">
        <div className="flex items-center gap-2 font-semibold">
          <Award className="h-4 w-4 text-indigo-700" aria-hidden="true" />
          <span>Lưu trữ kết quả chính thức (Chế độ chỉ đọc)</span>
        </div>
        {contest.publishedAt && (
          <span className="text-xs text-indigo-700">
            Công bố lúc: {formatDateTimeVi(contest.publishedAt)}
          </span>
        )}
      </div>

      {winner && (
        <section className="overflow-hidden rounded-2xl border-2 border-[#0284C7]/40 bg-[#FFFFFF] p-6 shadow-sm sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#E0F2FE] px-3.5 py-1 text-xs font-bold text-[#0369A1]">
            <Trophy className="h-4 w-4" aria-hidden="true" />
            <span>QUÁN QUÂN CHÍNH THỨC — {winner.anonymousCode ?? '#01'}</span>
          </div>

          <div className="mt-5 grid gap-6 lg:grid-cols-[300px_1fr]">
            <div className="relative aspect-square rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]">
              <img
                src={winner.imageUrl}
                alt={`${winner.title} - ${winner.authorName}`}
                className="h-full w-full object-contain p-4"
              />
              <button
                type="button"
                onClick={() =>
                  onOpenLightbox({
                    imageUrl: winner.imageUrl,
                    title: `${winner.title} (${winner.authorName})`,
                    code: winner.anonymousCode,
                  })
                }
                aria-label={`Phóng to logo Quán quân ${winner.title}`}
                className="absolute bottom-3 right-3 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#FFFFFF]/95 text-[#1E293B] shadow-sm hover:bg-[#E0F2FE]"
              >
                <ZoomIn className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <h2 className="text-2xl font-bold text-[#1E293B]">{winner.title}</h2>
                <p className="mt-1 text-base font-semibold text-[#0284C7]">
                  Tác giả: {winner.authorName}
                </p>
              </div>

              <div className="rounded-xl border border-[#BAE6FD] bg-[#E0F2FE]/50 p-3.5 text-sm text-[#0369A1]">
                <span className="font-semibold">Giải thưởng: </span>
                {contest.prizeSummary}
              </div>

              {winner.meaningText && (
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
                    Ý nghĩa thiết kế
                  </p>
                  <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-[#1E293B]">
                    {winner.meaningText}
                  </p>
                </div>
              )}

              {contest.tiebreakResolutionReason && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  <p className="font-semibold">Ghi chú phân xử Tie-break:</p>
                  <p className="mt-1">{contest.tiebreakResolutionReason}</p>
                </div>
              )}

              {viewer.canOperate && winner.hasSvg && (
                <div className="pt-1">
                  <a
                    href={getSvgDownloadUrl(winner.id)}
                    download
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 text-sm font-semibold text-[#1E293B] transition-colors hover:border-[#0284C7] hover:bg-[#E0F2FE]"
                  >
                    <Download className="h-4 w-4 text-[#0284C7]" aria-hidden="true" />
                    <span>Tải tệp vector (.svg)</span>
                  </a>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {finalistRows.length > 0 && (
        <section className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 shadow-sm sm:p-6">
          <h3 className="text-lg font-bold text-[#1E293B]">
            Bảng điểm minh bạch Chung kết Vòng 2
          </h3>
          <p className="mt-1 text-xs text-[#475569]">
            Tổng điểm = 70% quy đổi bình chọn thành viên (V_i) + 30% quy đổi điểm BCN (N_i).
          </p>

          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold uppercase text-[#475569]">
                  <th className="px-3 py-3">Mã</th>
                  <th className="px-3 py-3">Tên phương án</th>
                  <th className="px-3 py-3">Tác giả</th>
                  <th className="px-3 py-3 text-right">V_i</th>
                  <th className="px-3 py-3 text-right">Vote 70%</th>
                  <th className="px-3 py-3 text-right">N_i</th>
                  <th className="px-3 py-3 text-right">BCN 30%</th>
                  <th className="px-3 py-3 text-right">Tổng điểm</th>
                  <th className="px-3 py-3 text-right">Tie-break</th>
                  {viewer.canOperate && <th className="px-3 py-3 text-right">Vector</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {finalistRows.map((row) => (
                  <tr
                    key={row.id}
                    className={row.isWinner ? 'bg-[#E0F2FE]/40 font-semibold' : 'bg-[#FFFFFF]'}
                  >
                    <td className="whitespace-nowrap px-3 py-3 text-[#1E293B]">
                      {row.anonymousCode ?? '-'}
                      {row.isWinner ? ' ★' : ''}
                    </td>
                    <td className="px-3 py-3 text-[#1E293B]">{row.title}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-[#0369A1]">
                      {row.authorName}
                    </td>
                    <td className="px-3 py-3 text-right text-[#475569]">{row.r2VoteCount}</td>
                    <td className="px-3 py-3 text-right text-[#475569]">
                      {row.r2VoteScore !== null ? row.r2VoteScore.toFixed(2) : '-'}
                    </td>
                    <td className="px-3 py-3 text-right text-[#475569]">{row.r2BcnCount}</td>
                    <td className="px-3 py-3 text-right text-[#475569]">
                      {row.r2BcnScore !== null ? row.r2BcnScore.toFixed(2) : '-'}
                    </td>
                    <td className="px-3 py-3 text-right font-bold text-[#1E293B]">
                      {row.r2TotalScore !== null ? row.r2TotalScore.toFixed(2) : '-'}
                    </td>
                    <td className="px-3 py-3 text-right text-[#475569]">
                      {row.tiebreakVoteCount > 0 ? row.tiebreakVoteCount : '-'}
                    </td>
                    {viewer.canOperate && (
                      <td className="whitespace-nowrap px-3 py-3 text-right">
                        {row.hasSvg ? (
                          <a
                            href={getSvgDownloadUrl(row.id)}
                            download
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-3 text-xs font-semibold text-[#0369A1] transition-colors hover:border-[#0284C7] hover:bg-[#E0F2FE]"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>.svg</span>
                          </a>
                        ) : (
                          '-'
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-[#475569]">
            Quy đổi: <code>Vote 70% = (V_i / V_max) × 10</code>,{' '}
            <code>BCN 30% = Trung bình N_i lượt chấm (0–10)</code>,{' '}
            <code>Tổng điểm = 0.7 × Vote + 0.3 × BCN</code> (thang điểm tối đa{' '}
            <strong>10.00</strong>).
          </p>
        </section>
      )}

      <section className="space-y-4">
        <h3 className="text-lg font-bold text-[#1E293B]">
          Thư viện toàn bộ phương án đã duyệt ({publishedList.length})
        </h3>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {publishedList.map((item) => (
            <article
              key={item.id}
              className="flex flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] shadow-sm"
            >
              <div className="relative aspect-square bg-[#F8FAFC]">
                <img
                  src={item.imageUrl}
                  alt={`${item.title} - ${item.authorName}`}
                  className="h-full w-full object-contain p-3"
                />
                {item.anonymousCode && (
                  <span className="absolute left-3 top-3 rounded-full bg-[#1E293B]/90 px-3 py-1 text-xs font-bold text-white">
                    {item.anonymousCode}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() =>
                    onOpenLightbox({
                      imageUrl: item.imageUrl,
                      title: `${item.title} — ${item.authorName}`,
                      code: item.anonymousCode,
                    })
                  }
                  aria-label={`Phóng to ${item.title}`}
                  className="absolute bottom-3 right-3 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#FFFFFF]/95 text-[#1E293B] shadow-sm hover:bg-[#E0F2FE]"
                >
                  <ZoomIn className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <div className="flex flex-1 flex-col justify-between gap-2 p-4">
                <div>
                  <h4 className="font-bold text-[#1E293B]">{item.title}</h4>
                  <p className="mt-1 text-sm font-medium text-[#0284C7]">
                    Tác giả: {item.authorName}
                  </p>
                  <p className="mt-1 text-xs text-[#475569]">
                    Phiếu Vòng 1: {item.r1VoteCount}
                    {item.r2TotalScore !== null
                      ? ` • Tổng điểm Vòng 2: ${item.r2TotalScore.toFixed(2)}`
                      : ''}
                  </p>
                </div>
                {item.meaningText && (
                  <p className="line-clamp-3 whitespace-pre-wrap text-xs text-[#475569]">
                    {item.meaningText}
                  </p>
                )}
                {viewer.canOperate && item.hasSvg && (
                  <a
                    href={getSvgDownloadUrl(item.id)}
                    download
                    className="mt-1 inline-flex min-h-[44px] items-center gap-2 self-start rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 text-xs font-semibold text-[#1E293B] transition-colors hover:border-[#0284C7] hover:bg-[#E0F2FE]"
                  >
                    <Download className="h-3.5 w-3.5 text-[#0284C7]" aria-hidden="true" />
                    <span>Tải tệp vector (.svg)</span>
                  </a>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
