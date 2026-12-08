'use client';

import React from 'react';
import { History, Users } from 'lucide-react';
import type { LogoContestWorkspaceDTO } from '@/modules/logo-contest/types';
import { ConfigFormPanel } from './ConfigFormPanel';
import { PhaseAdvanceCard } from './PhaseAdvanceCard';
import { R2SupplementOpsPanel } from './R2SupplementOpsPanel';
import { FinalTiebreakOpsPanel, R1TiebreakPanel } from './TiebreakOpsPanels';
import { formatDateTimeVi, type NotifyFn } from './utils';

type OperationsTabProps = {
  workspace: LogoContestWorkspaceDTO;
  nowMs: number | null;
  onRefresh: () => Promise<void>;
  onNotify: NotifyFn;
};

/**
 * BCN & Admin contest operations console (config, transitions, tiebreaks, R2 supplement ops, audit log).
 */
export function OperationsTab({
  workspace,
  nowMs,
  onRefresh,
  onNotify,
}: OperationsTabProps) {
  const { contest, ops } = workspace;
  if (!ops) return null;

  return (
    <div className="space-y-6">
      <ConfigFormPanel contest={contest} onRefresh={onRefresh} onNotify={onNotify} />

      <PhaseAdvanceCard contest={contest} ops={ops} onRefresh={onRefresh} onNotify={onNotify} />

      {contest.phase === 'r1_tiebreak' && (
        <R1TiebreakPanel ops={ops} onRefresh={onRefresh} onNotify={onNotify} />
      )}

      {contest.phase === 'r2_supplement' && (
        <R2SupplementOpsPanel ops={ops} onRefresh={onRefresh} onNotify={onNotify} />
      )}

      {contest.phase === 'r2_voting' && ops.r2Progress && (
        <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm sm:p-6">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-[var(--brand-teal)]" aria-hidden="true" />
            <h2 className="text-lg font-bold text-[var(--ink-primary)]">Tiến độ chấm điểm & bình chọn Vòng 2</h2>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4">
              <p className="text-xs font-semibold uppercase text-[var(--ink-secondary)]">Thành viên đã bỏ phiếu</p>
              <p className="mt-1 text-2xl font-bold text-[var(--ink-primary)]">
                {ops.r2Progress.totalMemberVoters}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4">
              <p className="text-xs font-semibold uppercase text-[var(--ink-secondary)]">
                Giám khảo BCN hoàn tất chấm điểm
              </p>
              <p className="mt-1 text-2xl font-bold text-[var(--brand-teal)]">
                {ops.r2Progress.completedBcnJudges} / {ops.r2Progress.totalActiveBcnJudges}
              </p>
            </div>
          </div>
        </section>
      )}

      {(contest.phase === 'r2_locked' || contest.phase === 'final_tiebreak') &&
        ops.r2LockedStandings.length > 0 && (
          <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm sm:p-6">
            <h2 className="text-lg font-bold text-[var(--ink-primary)]">
              Bảng tổng hợp điểm ẩn danh (Vòng 2 đã khóa sổ)
            </h2>
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-xs font-semibold uppercase text-[var(--ink-secondary)]">
                    <th className="px-3 py-3">Mã</th>
                    <th className="px-3 py-3 text-right">V_i</th>
                    <th className="px-3 py-3 text-right">Vote 70%</th>
                    <th className="px-3 py-3 text-right">N_i</th>
                    <th className="px-3 py-3 text-right">BCN 30%</th>
                    <th className="px-3 py-3 text-right">Tổng điểm</th>
                    <th className="px-3 py-3">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {ops.r2LockedStandings.map((row) => (
                    <tr
                      key={row.submissionId}
                      className={row.isTiebreakCandidate ? 'bg-[var(--status-danger-soft)]/70' : 'bg-[var(--bg-surface)]'}
                    >
                      <td className="px-3 py-3 font-bold text-[var(--ink-primary)]">
                        {row.anonymousCode ?? '-'}
                      </td>
                      <td className="px-3 py-3 text-right text-[var(--ink-secondary)]">{row.r2VoteCount}</td>
                      <td className="px-3 py-3 text-right text-[var(--ink-secondary)]">
                        {row.r2VoteScore.toFixed(2)}
                      </td>
                      <td className="px-3 py-3 text-right text-[var(--ink-secondary)]">{row.r2BcnCount}</td>
                      <td className="px-3 py-3 text-right text-[var(--ink-secondary)]">
                        {row.r2BcnScore.toFixed(2)}
                      </td>
                      <td className="px-3 py-3 text-right font-bold text-[var(--ink-primary)]">
                        {row.r2TotalScore.toFixed(2)}
                      </td>
                      <td className="px-3 py-3">
                        {row.isTiebreakCandidate ? (
                          <span className="rounded-full border border-[var(--status-danger)]/30 bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
                            Đồng hạng #1
                          </span>
                        ) : (
                          <span className="text-xs text-[var(--ink-secondary)]">-</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-[var(--ink-secondary)]">
              Công thức: <code>Vote 70% = (V_i / V_max) × 10</code>,{' '}
              <code>BCN 30% = Trung bình N_i lượt chấm (0–10)</code>,{' '}
              <code>Tổng điểm = 0.7 × Vote + 0.3 × BCN</code> (thang điểm tối đa{' '}
              <strong>10.00</strong>).
            </p>
          </section>
        )}

      {contest.phase === 'final_tiebreak' && (
        <FinalTiebreakOpsPanel
          contest={contest}
          ops={ops}
          nowMs={nowMs}
          onRefresh={onRefresh}
          onNotify={onNotify}
        />
      )}

      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm sm:p-6">
        <div className="flex items-center gap-2">
          <History className="h-5 w-5 text-[var(--brand-teal)]" aria-hidden="true" />
          <h2 className="text-lg font-bold text-[var(--ink-primary)]">
            Nhật ký điều hành ({ops.auditLogs.length})
          </h2>
        </div>

        {ops.auditLogs.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--ink-secondary)]">Chưa có thao tác điều hành nào được ghi nhận.</p>
        ) : (
          <ul className="mt-4 divide-y divide-[var(--border-hairline)]">
            {ops.auditLogs.map((log) => (
              <li key={log.id} className="py-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--ink-primary)]">
                    {log.actorLabel} — <code className="text-[var(--brand-primary-ink)]">{log.action}</code>
                  </span>
                  <span className="text-xs text-[var(--ink-secondary)]">{formatDateTimeVi(log.createdAt)}</span>
                </div>
                {Object.keys(log.details).length > 0 && (
                  <p className="mt-1 break-words font-mono text-xs text-[var(--ink-secondary)]">
                    {JSON.stringify(log.details)}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
