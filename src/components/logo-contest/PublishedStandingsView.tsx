'use client';

import React from 'react';
import { Award, Trophy, ZoomIn } from 'lucide-react';
import type {
  LogoContestWorkspaceDTO,
  PublishedSubmissionDTO,
} from '@/modules/logo-contest/types';
import { formatDateTimeVi, type LightboxImageState } from './utils';

export function PublishedStandingsView({
  contest,
  publishedList,
  finalistsOnly = false,
  onOpenLightbox,
}: {
  contest: LogoContestWorkspaceDTO['contest'];
  viewer?: LogoContestWorkspaceDTO['viewer'];
  publishedList: PublishedSubmissionDTO[];
  finalistsOnly?: boolean;
  onOpenLightbox: (image: LightboxImageState) => void;
}) {
  const winner = publishedList.find((item) => item.isWinner) ?? publishedList[0] ?? null;
  const finalistRows = publishedList.filter((item) => item.r2Status === 'finalist');
  const galleryCards = finalistsOnly && finalistRows.length > 0 ? finalistRows : publishedList;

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
        <section className="overflow-hidden rounded-2xl border-2 border-[var(--brand-primary)]/40 bg-[var(--bg-surface)] p-6 shadow-sm sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full bg-[var(--brand-primary-soft)] px-3.5 py-1 text-xs font-bold text-[var(--brand-primary-ink)]">
            <Trophy className="h-4 w-4" aria-hidden="true" />
            <span>QUÁN QUÂN CHÍNH THỨC — {winner.anonymousCode ?? '#01'}</span>
          </div>

          <div className="mt-5 grid gap-6 lg:grid-cols-[300px_1fr]">
            <div className="relative aspect-square rounded-[10px] border border-[var(--border-hairline)] artwork-stage-light">
              <img
                src={winner.imageUrl}
                alt={`Logo Quán quân - ${winner.authorName}`}
                className="h-full w-full object-contain p-4"
              />
              <button
                type="button"
                onClick={() =>
                  onOpenLightbox({
                    imageUrl: winner.imageUrl,
                    title: `Tác giả: ${winner.authorName}`,
                    code: winner.anonymousCode,
                  })
                }
                aria-label={`Phóng to logo Quán quân của ${winner.authorName}`}
                className="absolute bottom-3 right-3 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 text-[var(--ink-primary)] shadow-sm hover:bg-[var(--brand-primary-soft)]"
              >
                <ZoomIn className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-secondary)]">
                  Tác giả Quán quân
                </p>
                <h2 className="mt-1 text-2xl font-bold text-[var(--brand-teal)]">
                  {winner.authorName}
                </h2>
              </div>

              <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--brand-primary-soft)]/50 p-3.5 text-sm text-[var(--brand-primary-ink)]">
                <span className="font-semibold">Giải thưởng: </span>
                {contest.prizeSummary}
              </div>

              {winner.meaningText && (
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-secondary)]">
                    Ý nghĩa thiết kế
                  </p>
                  <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-[var(--ink-primary)]">
                    {winner.meaningText}
                  </p>
                </div>
              )}

              {contest.tiebreakResolutionReason && (
                <div className="rounded-xl border border-[var(--status-warning)]/30 bg-[var(--status-warning-soft)] p-4 text-sm text-[var(--status-warning)]">
                  <p className="font-semibold">Ghi chú phân xử Tie-break:</p>
                  <p className="mt-1">{contest.tiebreakResolutionReason}</p>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {finalistRows.length > 0 && (
        <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm sm:p-6">
          <h3 className="text-lg font-bold text-[var(--ink-primary)]">
            Bảng điểm minh bạch Chung kết Vòng 2
          </h3>
          <p className="mt-1 text-xs text-[var(--ink-secondary)]">
            Tổng điểm = 70% quy đổi bình chọn thành viên (V_i) + 30% quy đổi điểm BCN (N_i).
          </p>

          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-xs font-semibold uppercase text-[var(--ink-secondary)]">
                  <th className="px-3 py-3">Mã</th>
                  <th className="px-3 py-3">Tác giả</th>
                  <th className="px-3 py-3 text-right">V_i</th>
                  <th className="px-3 py-3 text-right">Vote 70%</th>
                  <th className="px-3 py-3 text-right">N_i</th>
                  <th className="px-3 py-3 text-right">BCN 30%</th>
                  <th className="px-3 py-3 text-right">Tổng điểm</th>
                  <th className="px-3 py-3 text-right">Tie-break</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {finalistRows.map((row) => (
                  <tr
                    key={row.id}
                    className={row.isWinner ? 'bg-[var(--brand-primary-soft)]/40 font-semibold' : 'bg-[var(--bg-surface)]'}
                  >
                    <td className="whitespace-nowrap px-3 py-3 text-[var(--ink-primary)]">
                      {row.anonymousCode ?? '-'}
                      {row.isWinner ? ' ★' : ''}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-[var(--brand-primary-ink)]">
                      {row.authorName}
                    </td>
                    <td className="px-3 py-3 text-right text-[var(--ink-secondary)]">{row.r2VoteCount}</td>
                    <td className="px-3 py-3 text-right text-[var(--ink-secondary)]">
                      {row.r2VoteScore !== null ? row.r2VoteScore.toFixed(2) : '-'}
                    </td>
                    <td className="px-3 py-3 text-right text-[var(--ink-secondary)]">{row.r2BcnCount}</td>
                    <td className="px-3 py-3 text-right text-[var(--ink-secondary)]">
                      {row.r2BcnScore !== null ? row.r2BcnScore.toFixed(2) : '-'}
                    </td>
                    <td className="px-3 py-3 text-right font-bold text-[var(--ink-primary)]">
                      {row.r2TotalScore !== null ? row.r2TotalScore.toFixed(2) : '-'}
                    </td>
                    <td className="px-3 py-3 text-right text-[var(--ink-secondary)]">
                      {row.tiebreakVoteCount > 0 ? row.tiebreakVoteCount : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-[var(--ink-secondary)]">
            Quy đổi: <code>Vote 70% = (V_i / V_max) × 10</code>,{' '}
            <code>BCN 30% = Trung bình N_i lượt chấm (0–10)</code>,{' '}
            <code>Tổng điểm = 0.7 × Vote + 0.3 × BCN</code> (thang điểm tối đa{' '}
            <strong>10.00</strong>).
          </p>
        </section>
      )}

      <section className="space-y-4">
        <h3 className="text-lg font-bold text-[var(--ink-primary)]">
          {finalistsOnly && finalistRows.length > 0
            ? `Các phương án Chung kết Vòng 2 (${galleryCards.length})`
            : `Thư viện toàn bộ phương án đã duyệt (${galleryCards.length})`}
        </h3>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {galleryCards.map((item) => (
            <article
              key={item.id}
              className="flex flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-sm"
            >
              <div className="relative aspect-square artwork-stage-light">
                <img
                  src={item.imageUrl}
                  alt={`Logo dự thi - ${item.authorName}`}
                  className="h-full w-full object-contain p-3"
                />
                {item.anonymousCode && (
                  <span className="absolute left-3 top-3 rounded-full bg-[var(--brand-primary)]/90 px-3 py-1 text-xs font-bold text-white">
                    {item.anonymousCode}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() =>
                    onOpenLightbox({
                      imageUrl: item.imageUrl,
                      title: `Tác giả: ${item.authorName}`,
                      code: item.anonymousCode,
                    })
                  }
                  aria-label={`Phóng to logo của ${item.authorName}`}
                  className="absolute bottom-3 right-3 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 text-[var(--ink-primary)] shadow-sm hover:bg-[var(--brand-primary-soft)]"
                >
                  <ZoomIn className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <div className="flex flex-1 flex-col justify-between gap-2 p-4">
                <div>
                  <p className="text-sm font-semibold text-[var(--brand-teal)]">
                    Tác giả: {item.authorName}
                  </p>
                  <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                    Phiếu Vòng 1: {item.r1VoteCount}
                    {item.r2TotalScore !== null
                      ? ` • Tổng điểm Vòng 2: ${item.r2TotalScore.toFixed(2)}`
                      : ''}
                  </p>
                </div>
                {item.meaningText && (
                  <p className="whitespace-pre-wrap text-xs leading-relaxed text-[var(--ink-secondary)]">
                    {item.meaningText}
                  </p>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
