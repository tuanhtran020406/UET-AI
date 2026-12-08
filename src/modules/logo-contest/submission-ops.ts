import {
  assertCanOperateContest,
  assertCanParticipate,
  assertNoSelfConflict,
  type LogoContestViewer,
} from '@/modules/logo-contest/auth';
import {
  downloadLogoContestSvg,
  uploadLogoContestImage,
  uploadLogoContestSvg,
} from '@/modules/logo-contest/media';
import type { SubmissionUpdatePatch } from '@/modules/logo-contest/repository';
import {
  selectNextReservePromotion,
  toAnonymousSubmissionDTO,
} from '@/modules/logo-contest/rules';
import {
  DEFAULT_SUBMISSION_TITLE,
  LogoContestError,
  MAX_SUBMISSIONS_PER_MEMBER,
  screeningDecisionSchema,
  submissionTitleSchema,
  supplementMeaningSchema,
  supplementRevisionSchema,
  type AnonymousSubmissionDTO,
  type ContestPhase,
  type SubmissionRow,
} from '@/modules/logo-contest/types';
import {
  buildOverdueDisqualifiedNotification,
  buildReservePromotedNotification,
  buildSubmissionScreenedNotification,
  buildSupplementRevisionNotification,
} from '@/modules/notifications/copy';
import {
  assertNotPublished,
  formatAnonymousCodes,
  parseOrThrow,
  uuidSchema,
  type LogoContestServiceContext,
} from './service-shared';

export function createSubmissionOps(ctx: LogoContestServiceContext) {
  async function createSubmission(
    slug: string,
    viewer: LogoContestViewer,
    input: { title?: string; fileBuffer: Buffer },
  ): Promise<AnonymousSubmissionDTO> {
    const member = assertCanParticipate(viewer);
    const contest = await ctx.requireContest(slug);
    assertNotPublished(contest);

    if (contest.phase !== 'r1_submission') {
      throw new LogoContestError(
        'Hiện tại không trong giai đoạn nhận bài dự thi Vòng 1',
        409,
        'SUBMISSION_CLOSED',
      );
    }

    const existingCount = await ctx.getRepo().countMemberSubmissions(contest.id, member.userId);
    if (existingCount >= MAX_SUBMISSIONS_PER_MEMBER) {
      throw new LogoContestError(
        `Mỗi thành viên chỉ được nộp tối đa ${MAX_SUBMISSIONS_PER_MEMBER} phương án dự thi`,
        400,
        'SUBMISSION_LIMIT_REACHED',
      );
    }

    const rawTitle = typeof input.title === 'string' ? input.title.trim() : '';
    const title =
      rawTitle.length > 0 ? parseOrThrow(submissionTitleSchema, rawTitle) : DEFAULT_SUBMISSION_TITLE;
    const uploaded = await uploadLogoContestImage(
      { contestSlug: contest.slug, fileBuffer: input.fileBuffer },
      ctx.getStorage(),
    );

    let created: SubmissionRow;
    try {
      created = await ctx.getRepo().createSubmission({
        contest_id: contest.id,
        author_member_id: member.userId,
        title,
        image_ref: uploaded.storedRef,
        image_width: uploaded.width,
        image_height: uploaded.height,
      });
    } catch (error) {
      await ctx.bestEffortRemoveInternalMedia([uploaded.storedRef]);
      throw error;
    }

    // Re-check member quota after insert so concurrent uploads cannot exceed MAX_SUBMISSIONS_PER_MEMBER.
    const allContestSubmissions = await ctx.getRepo().listSubmissions(contest.id);
    const ownOrdered = allContestSubmissions
      .filter((s) => s.author_member_id === member.userId)
      .sort((a, b) => {
        const diff = a.created_at.localeCompare(b.created_at);
        return diff !== 0 ? diff : a.id.localeCompare(b.id);
      });
    if (ownOrdered.length > MAX_SUBMISSIONS_PER_MEMBER) {
      const ownIndex = ownOrdered.findIndex((s) => s.id === created.id);
      if (ownIndex >= MAX_SUBMISSIONS_PER_MEMBER) {
        try {
          await ctx.getRepo().updateSubmission(contest.id, created.id, {
            deleted_at: ctx.getNow().toISOString(),
          });
        } catch {
          // Best-effort soft-delete rollback only
        }
        await ctx.bestEffortRemoveInternalMedia([uploaded.storedRef]);
        throw new LogoContestError(
          `Mỗi thành viên chỉ được nộp tối đa ${MAX_SUBMISSIONS_PER_MEMBER} phương án dự thi`,
          400,
          'SUBMISSION_LIMIT_REACHED',
        );
      }
    }

    const imageUrl = await ctx.signSingleImage(created.image_ref);
    return toAnonymousSubmissionDTO(created, {
      imageUrl,
      viewerMemberId: member.userId,
      hasVoted: false,
      myBcnScore: null,
      myBcnNote: null,
    });
  }

  async function updateSubmission(
    slug: string,
    viewer: LogoContestViewer,
    submissionId: string,
    input: { title?: string; fileBuffer?: Buffer },
  ): Promise<AnonymousSubmissionDTO> {
    const member = assertCanParticipate(viewer);
    const contest = await ctx.requireContest(slug);
    assertNotPublished(contest);

    if (contest.phase !== 'r1_submission') {
      throw new LogoContestError(
        'Chỉ có thể chỉnh sửa bài dự thi trong giai đoạn nộp bài Vòng 1',
        409,
        'SUBMISSION_CLOSED',
      );
    }

    const submission = await ctx.requireActiveSubmission(contest.id, submissionId);
    if (submission.author_member_id !== member.userId) {
      throw new LogoContestError(
        'Bạn không có quyền chỉnh sửa bài dự thi của thành viên khác',
        403,
        'NOT_SUBMISSION_OWNER',
      );
    }

    if (submission.screening_status === 'approved') {
      throw new LogoContestError(
        'Bài dự thi đã được duyệt sơ loại không thể chỉnh sửa',
        409,
        'APPROVED_SUBMISSION_LOCKED',
      );
    }

    if (input.title === undefined && input.fileBuffer === undefined) {
      throw new LogoContestError(
        'Vui lòng cung cấp tiêu đề hoặc tệp ảnh mới để cập nhật',
        400,
        'VALIDATION_ERROR',
      );
    }

    const patch: SubmissionUpdatePatch = {
      screening_status: 'pending',
      rejection_reason: null,
      screened_at: null,
      screened_by_label: null,
    };

    if (input.title !== undefined) {
      patch.title = parseOrThrow(submissionTitleSchema, input.title);
    }

    const oldImageRef = submission.image_ref;
    let replacedImage = false;
    if (input.fileBuffer !== undefined) {
      const uploaded = await uploadLogoContestImage(
        { contestSlug: contest.slug, fileBuffer: input.fileBuffer },
        ctx.getStorage(),
      );
      patch.image_ref = uploaded.storedRef;
      patch.image_width = uploaded.width;
      patch.image_height = uploaded.height;
      replacedImage = true;
    }

    let updated: SubmissionRow;
    try {
      updated = await ctx.getRepo().updateSubmission(contest.id, submission.id, patch);
    } catch (error) {
      if (replacedImage && typeof patch.image_ref === 'string') {
        await ctx.bestEffortRemoveInternalMedia([patch.image_ref]);
      }
      throw error;
    }

    if (replacedImage && oldImageRef && oldImageRef !== updated.image_ref) {
      await ctx.bestEffortRemoveInternalMedia([oldImageRef]);
    }

    const imageUrl = await ctx.signSingleImage(updated.image_ref);
    return toAnonymousSubmissionDTO(updated, {
      imageUrl,
      viewerMemberId: member.userId,
      hasVoted: false,
      myBcnScore: null,
      myBcnNote: null,
    });
  }

  async function deleteSubmission(
    slug: string,
    viewer: LogoContestViewer,
    submissionId: string,
  ): Promise<void> {
    const member = assertCanParticipate(viewer);
    const contest = await ctx.requireContest(slug);
    assertNotPublished(contest);

    if (contest.phase !== 'r1_submission') {
      throw new LogoContestError(
        'Chỉ có thể rút bài dự thi trong giai đoạn nộp bài Vòng 1',
        409,
        'SUBMISSION_CLOSED',
      );
    }

    const submission = await ctx.requireActiveSubmission(contest.id, submissionId);
    if (submission.author_member_id !== member.userId) {
      throw new LogoContestError(
        'Bạn không có quyền xóa bài dự thi của thành viên khác',
        403,
        'NOT_SUBMISSION_OWNER',
      );
    }

    await ctx.getRepo().updateSubmission(contest.id, submission.id, {
      deleted_at: ctx.getNow().toISOString(),
    });

    await ctx.bestEffortRemoveInternalMedia([submission.image_ref, submission.svg_file_ref]);
  }

  async function screenSubmission(
    slug: string,
    viewer: LogoContestViewer,
    submissionId: string,
    input: unknown,
  ): Promise<AnonymousSubmissionDTO> {
    const operator = assertCanOperateContest(viewer);
    const contest = await ctx.requireContest(slug);
    assertNotPublished(contest);

    if (contest.phase !== 'r1_submission') {
      throw new LogoContestError(
        'Chỉ có thể duyệt sơ loại trong giai đoạn nộp bài Vòng 1',
        409,
        'SCREENING_CLOSED',
      );
    }

    const submission = await ctx.requireActiveSubmission(contest.id, submissionId);
    assertNoSelfConflict(
      viewer,
      [submission.author_member_id],
      'Không thể tự duyệt hoặc từ chối bài dự thi của chính bạn',
    );

    const parsed = parseOrThrow(screeningDecisionSchema, input);
    const rejectionReason =
      parsed.decision === 'rejected' ? (parsed.rejectionReason?.trim() ?? null) : null;

    const updated = await ctx.getRepo().updateSubmission(contest.id, submission.id, {
      screening_status: parsed.decision,
      rejection_reason: rejectionReason,
      screened_by_label: operator.actorLabel,
      screened_at: ctx.getNow().toISOString(),
    });

    await ctx.getRepo().insertAuditLog({
      contest_id: contest.id,
      actor_type: operator.actorType,
      actor_id: operator.actorId,
      actor_label: operator.actorLabel,
      action: parsed.decision === 'approved' ? 'submission_approved' : 'submission_rejected',
      target_submission_id: submission.id,
      details_json: {
        decision: parsed.decision,
        title: updated.title,
        ...(rejectionReason ? { reason: rejectionReason } : {}),
      },
    });

    await ctx.notifyBestEffort(
      buildSubmissionScreenedNotification({
        submissionId: updated.id,
        recipientMemberId: updated.author_member_id,
        submissionTitle: updated.title,
        decision: parsed.decision,
        rejectionReason,
      }),
    );

    const imageUrl = await ctx.signSingleImage(updated.image_ref);
    return toAnonymousSubmissionDTO(updated, {
      imageUrl,
      viewerMemberId: viewer.member?.userId ?? null,
      hasVoted: false,
      myBcnScore: null,
      myBcnNote: null,
    });
  }

  async function submitR2Supplement(
    slug: string,
    viewer: LogoContestViewer,
    submissionId: string,
    input: { meaningText: string; svgBuffer?: Buffer },
  ): Promise<AnonymousSubmissionDTO> {
    const member = assertCanParticipate(viewer);
    const contest = await ctx.requireContest(slug);
    assertNotPublished(contest);

    if (contest.phase !== 'r2_supplement') {
      throw new LogoContestError(
        'Hiện tại không trong giai đoạn bổ sung mô tả ý nghĩa logo Vòng 2',
        409,
        'SUPPLEMENT_CLOSED',
      );
    }

    const submission = await ctx.requireActiveSubmission(contest.id, submissionId);
    if (submission.author_member_id !== member.userId) {
      throw new LogoContestError(
        'Bạn không có quyền bổ sung tài liệu cho bài dự thi của thành viên khác',
        403,
        'NOT_SUBMISSION_OWNER',
      );
    }
    if (submission.r2_status !== 'finalist') {
      throw new LogoContestError(
        'Chỉ các phương án lọt vào Vòng 2 mới cần bổ sung mô tả ý nghĩa logo',
        403,
        'NOT_FINALIST',
      );
    }

    const meaningText = parseOrThrow(supplementMeaningSchema, input.meaningText);

    const updatePatch: {
      meaning_text: string;
      supplement_status: 'submitted';
      supplement_revision_reason: null;
      svg_file_ref?: string;
      svg_uploaded_at?: string;
    } = {
      meaning_text: meaningText,
      supplement_status: 'submitted',
      supplement_revision_reason: null,
    };

    const oldSvgRef = submission.svg_file_ref;
    let newSvgRef: string | null = null;

    if (input.svgBuffer && input.svgBuffer.length > 0) {
      const uploadedSvg = await uploadLogoContestSvg(
        { contestSlug: contest.slug, fileBuffer: input.svgBuffer },
        ctx.getStorage(),
      );
      newSvgRef = uploadedSvg.storedRef;
      updatePatch.svg_file_ref = uploadedSvg.storedRef;
      updatePatch.svg_uploaded_at = ctx.getNow().toISOString();
    }

    let updated: SubmissionRow;
    try {
      updated = await ctx.getRepo().updateSubmission(contest.id, submission.id, updatePatch);
    } catch (error) {
      if (newSvgRef) {
        await ctx.bestEffortRemoveInternalMedia([newSvgRef]);
      }
      throw error;
    }

    if (newSvgRef && oldSvgRef && oldSvgRef !== newSvgRef) {
      await ctx.bestEffortRemoveInternalMedia([oldSvgRef]);
    }

    const imageUrl = await ctx.signSingleImage(updated.image_ref);
    return toAnonymousSubmissionDTO(updated, {
      imageUrl,
      viewerMemberId: member.userId,
      hasVoted: false,
      myBcnScore: null,
      myBcnNote: null,
    });
  }

  async function requestSupplementRevision(
    slug: string,
    viewer: LogoContestViewer,
    submissionId: string,
    input: unknown,
  ): Promise<AnonymousSubmissionDTO> {
    const operator = assertCanOperateContest(viewer);
    const contest = await ctx.requireContest(slug);
    assertNotPublished(contest);

    if (contest.phase !== 'r2_supplement') {
      throw new LogoContestError(
        'Chỉ có thể yêu cầu nộp lại hồ sơ bổ sung trong giai đoạn R2 Supplement',
        409,
        'SUPPLEMENT_CLOSED',
      );
    }

    const submission = await ctx.requireActiveSubmission(contest.id, submissionId);
    assertNoSelfConflict(
      viewer,
      [submission.author_member_id],
      'Không thể yêu cầu chỉnh sửa hồ sơ bổ sung trên bài dự thi của chính bạn',
    );

    if (submission.r2_status !== 'finalist') {
      throw new LogoContestError(
        'Bài dự thi không nằm trong danh sách chung kết Vòng 2',
        409,
        'NOT_FINALIST',
      );
    }

    const parsed = parseOrThrow(supplementRevisionSchema, input);
    const updated = await ctx.getRepo().updateSubmission(contest.id, submission.id, {
      supplement_status: 'revision_requested',
      supplement_revision_reason: parsed.reason,
    });

    await ctx.getRepo().insertAuditLog({
      contest_id: contest.id,
      actor_type: operator.actorType,
      actor_id: operator.actorId,
      actor_label: operator.actorLabel,
      action: 'supplement_revision_requested',
      target_submission_id: submission.id,
      details_json: {
        anonymousCode: updated.anonymous_code,
        reason: parsed.reason,
      },
    });

    await ctx.notifyBestEffort(
      buildSupplementRevisionNotification({
        submissionId: updated.id,
        recipientMemberId: updated.author_member_id,
        submissionTitle: updated.title,
        anonymousCode: updated.anonymous_code,
        reason: parsed.reason,
      }),
    );

    const imageUrl = await ctx.signSingleImage(updated.image_ref);
    return toAnonymousSubmissionDTO(updated, {
      imageUrl,
      viewerMemberId: viewer.member?.userId ?? null,
      hasVoted: false,
      myBcnScore: null,
      myBcnNote: null,
    });
  }

  async function downloadSubmissionSvg(
    slug: string,
    viewer: LogoContestViewer,
    submissionId: string,
  ): Promise<{ buffer: Buffer; filename: string }> {
    assertCanOperateContest(viewer);
    const contest = await ctx.requireContest(slug);

    const allowedSvgPhases: ReadonlySet<ContestPhase> = new Set([
      'r2_supplement',
      'r2_voting',
      'r2_locked',
      'final_tiebreak',
      'published',
    ]);
    if (!allowedSvgPhases.has(contest.phase)) {
      throw new LogoContestError(
        'Tệp SVG chỉ khả dụng kể từ giai đoạn bổ sung Vòng 2',
        409,
        'SVG_NOT_AVAILABLE',
      );
    }

    const submission = await ctx.requireActiveSubmission(contest.id, submissionId);
    if (!submission.svg_file_ref) {
      throw new LogoContestError('Bài dự thi chưa có tệp SVG', 404, 'SVG_NOT_FOUND');
    }

    const buffer = await downloadLogoContestSvg(submission.svg_file_ref, ctx.getStorage());
    const codePart = submission.anonymous_code
      ? submission.anonymous_code.replace(/[^a-zA-Z0-9_-]/g, '')
      : submission.id.slice(0, 8);
    const safeCode = codePart || submission.id.slice(0, 8);

    return {
      buffer,
      filename: `logo-${safeCode}.svg`,
    };
  }

  async function disqualifyOverdueFinalist(
    slug: string,
    viewer: LogoContestViewer,
    submissionId: string,
    input?: { promoteSubmissionId?: string },
  ): Promise<{ disqualifiedId: string; promotedId: string | null }> {
    const operator = assertCanOperateContest(viewer);
    const contest = await ctx.requireContest(slug);
    assertNotPublished(contest);

    if (contest.phase !== 'r2_supplement') {
      throw new LogoContestError(
        'Chỉ có thể loại thí sinh quá hạn bổ sung trong giai đoạn R2 Supplement',
        409,
        'INVALID_PHASE',
      );
    }

    const target = await ctx.requireActiveSubmission(contest.id, submissionId);
    if (target.r2_status !== 'finalist') {
      throw new LogoContestError(
        'Chỉ có thể loại các bài dự thi đang ở trạng thái chung kết Vòng 2',
        409,
        'NOT_FINALIST',
      );
    }

    // Conflict guard runs ONLY against the target finalist author (never reserve authors)
    assertNoSelfConflict(
      viewer,
      [target.author_member_id],
      'Không thể tự loại bài dự thi của chính bạn',
    );

    const allSubmissions = await ctx.getRepo().listSubmissions(contest.id);
    const remainingFinalists = allSubmissions.filter(
      (s) => s.r2_status === 'finalist' && s.id !== target.id,
    );
    const reserves = allSubmissions.filter((s) => s.r2_status === 'reserve');

    if (remainingFinalists.length === 0 && reserves.length === 0) {
      throw new LogoContestError(
        'Không thể loại thí sinh chung kết cuối cùng khi không còn bài dự bị',
        409,
        'LAST_FINALIST_CANNOT_DISQUALIFY',
      );
    }

    const promotion = selectNextReservePromotion(
      reserves.map((r) => ({ id: r.id, voteCount: r.r1_vote_count })),
    );

    let promotedSubmission: SubmissionRow | null = null;
    if (promotion.kind === 'tied') {
      const tiedSet = new Set(promotion.tiedSubmissionIds);
      const tiedReserves = reserves
        .filter((r) => tiedSet.has(r.id))
        .sort((a, b) => (a.anonymous_code ?? a.id).localeCompare(b.anonymous_code ?? b.id));

      const promoteId = input?.promoteSubmissionId;
      if (!promoteId) {
        const codeList = formatAnonymousCodes(tiedReserves).join(', ');
        throw new LogoContestError(
          `Nhiều bài dự bị đồng hạng phiếu Vòng 1 (${codeList}), vui lòng chọn một phương án để đôn lên thay thế`,
          409,
          'RESERVE_TIE_SELECTION_REQUIRED',
        );
      }

      const validPromoteId = parseOrThrow(uuidSchema, promoteId);
      if (!tiedSet.has(validPromoteId)) {
        throw new LogoContestError(
          'Phương án dự bị được chọn không thuộc nhóm đồng hạng cao nhất',
          400,
          'INVALID_RESERVE_SELECTION',
        );
      }

      assertNoSelfConflict(
        viewer,
        tiedReserves.map((r) => r.author_member_id),
        'Không thể chọn đôn bài dự bị khi có bài của chính bạn trong nhóm đồng hạng',
      );

      promotedSubmission = tiedReserves.find((r) => r.id === validPromoteId) ?? null;
    } else if (promotion.kind === 'auto') {
      promotedSubmission = reserves.find((r) => r.id === promotion.submissionId) ?? null;
    }

    const updates: Array<{ id: string; patch: SubmissionUpdatePatch }> = [
      {
        id: target.id,
        patch: {
          r2_status: 'disqualified_overdue',
        },
      },
    ];

    if (promotedSubmission) {
      updates.push({
        id: promotedSubmission.id,
        patch: {
          r2_status: 'finalist',
          supplement_status: 'pending',
          supplement_revision_reason: null,
        },
      });
    }

    await ctx.getRepo().updateSubmissionsBulk(contest.id, updates);

    await ctx.getRepo().insertAuditLog({
      contest_id: contest.id,
      actor_type: operator.actorType,
      actor_id: operator.actorId,
      actor_label: operator.actorLabel,
      action: 'overdue_disqualified',
      target_submission_id: target.id,
      details_json: {
        disqualifiedCode: target.anonymous_code,
        promotedCode: promotedSubmission?.anonymous_code ?? null,
      },
    });

    await ctx.notifyBestEffort(
      buildOverdueDisqualifiedNotification({
        submissionId: target.id,
        recipientMemberId: target.author_member_id,
        submissionTitle: target.title,
        anonymousCode: target.anonymous_code,
      }),
    );
    if (promotedSubmission) {
      await ctx.notifyBestEffort(
        buildReservePromotedNotification({
          submissionId: promotedSubmission.id,
          recipientMemberId: promotedSubmission.author_member_id,
          submissionTitle: promotedSubmission.title,
          anonymousCode: promotedSubmission.anonymous_code,
        }),
      );
    }

    return {
      disqualifiedId: target.id,
      promotedId: promotedSubmission?.id ?? null,
    };
  }

  return {
    createSubmission,
    updateSubmission,
    deleteSubmission,
    screenSubmission,
    submitR2Supplement,
    requestSupplementRevision,
    downloadSubmissionSvg,
    disqualifyOverdueFinalist,
  };
}
