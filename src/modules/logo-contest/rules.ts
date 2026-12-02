import { createHash, randomInt } from 'node:crypto';

import type {
  AnonymousSubmissionDTO,
  PublishedSubmissionDTO,
  SubmissionRow,
} from '@/modules/logo-contest/types';

function compareStringsLexicographically(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/**
 * Rounds a finite number to 2 decimal places using half-up epsilon adjustment.
 */
export function round2(value: number): number {
  if (!Number.isFinite(value)) {
    throw new RangeError('round2 expects a finite number');
  }
  const sign = value < 0 ? -1 : 1;
  const rounded = (Math.round((Math.abs(value) + Number.EPSILON) * 100) / 100) * sign;
  return rounded === 0 ? 0 : rounded;
}

/**
 * Fisher-Yates shuffles a copy of submission IDs and assigns zero-padded anonymous codes (#01, #02, ...).
 */
export function assignAnonymousCodes(
  submissionIds: string[],
  randomIntFn: (max: number) => number = (max) => randomInt(max),
): Map<string, string> {
  const shuffled = [...submissionIds];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = randomIntFn(i + 1);
    const current = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = current;
  }

  const padWidth = Math.max(2, String(shuffled.length).length);
  const codeMap = new Map<string, string>();
  shuffled.forEach((id, index) => {
    codeMap.set(id, `#${String(index + 1).padStart(padWidth, '0')}`);
  });
  return codeMap;
}

/**
 * Deterministically orders submissions per (contestSlug, round, viewerKey) using SHA-256 digests.
 */
export function sortSubmissionsForViewer<T extends { id: string }>(
  submissions: T[],
  seed: { contestSlug: string; round: string; viewerKey: string },
): T[] {
  const decorated = submissions.map((item) => ({
    item,
    digest: createHash('sha256')
      .update(`${seed.contestSlug}:${seed.round}:${seed.viewerKey}:${item.id}`)
      .digest('hex'),
  }));

  decorated.sort((a, b) => {
    const digestDiff = compareStringsLexicographically(a.digest, b.digest);
    if (digestDiff !== 0) {
      return digestDiff;
    }
    return compareStringsLexicographically(a.item.id, b.item.id);
  });

  return decorated.map((entry) => entry.item);
}

/**
 * Computes Round 1 finalist quota (5 if <10 unique authors, else 8), cutoff tie detection, and reserve ordering.
 */
export function computeR1Cutoff(
  approvedSubmissions: Array<{ id: string; authorMemberId: string; voteCount: number }>,
): {
  uniqueAuthors: number;
  quota: 5 | 8;
  confirmedFinalistIds: string[];
  cutoffTiedIds: string[];
  reserveRankedIds: string[];
  remainingSlotsForTiebreak: number;
} {
  const uniqueAuthors = new Set(approvedSubmissions.map((entry) => entry.authorMemberId)).size;
  const quota: 5 | 8 = uniqueAuthors < 10 ? 5 : 8;

  const sorted = [...approvedSubmissions].sort((a, b) => {
    if (b.voteCount !== a.voteCount) {
      return b.voteCount - a.voteCount;
    }
    return compareStringsLexicographically(a.id, b.id);
  });

  if (sorted.length <= quota) {
    return {
      uniqueAuthors,
      quota,
      confirmedFinalistIds: sorted.map((entry) => entry.id),
      cutoffTiedIds: [],
      reserveRankedIds: [],
      remainingSlotsForTiebreak: 0,
    };
  }

  const cutoffVotes = sorted[quota - 1].voteCount;
  const hasBoundaryTie = sorted[quota].voteCount === cutoffVotes;

  if (!hasBoundaryTie) {
    return {
      uniqueAuthors,
      quota,
      confirmedFinalistIds: sorted.slice(0, quota).map((entry) => entry.id),
      cutoffTiedIds: [],
      reserveRankedIds: sorted.slice(quota).map((entry) => entry.id),
      remainingSlotsForTiebreak: 0,
    };
  }

  const confirmedFinalistIds = sorted
    .filter((entry) => entry.voteCount > cutoffVotes)
    .map((entry) => entry.id);
  const cutoffTiedIds = sorted
    .filter((entry) => entry.voteCount === cutoffVotes)
    .map((entry) => entry.id);
  const reserveRankedIds = sorted
    .filter((entry) => entry.voteCount < cutoffVotes)
    .map((entry) => entry.id);

  return {
    uniqueAuthors,
    quota,
    confirmedFinalistIds,
    cutoffTiedIds,
    reserveRankedIds,
    remainingSlotsForTiebreak: quota - confirmedFinalistIds.length,
  };
}

/**
 * Selects the next reserve submission to promote when a finalist slot opens, or reports a tie.
 */
export function selectNextReservePromotion(
  reserves: Array<{ id: string; voteCount: number }>,
): { kind: 'none' } | { kind: 'auto'; submissionId: string } | { kind: 'tied'; tiedSubmissionIds: string[] } {
  if (reserves.length === 0) {
    return { kind: 'none' };
  }

  const maxVote = Math.max(...reserves.map((entry) => entry.voteCount));
  const tiedSubmissionIds = reserves
    .filter((entry) => entry.voteCount === maxVote)
    .map((entry) => entry.id);

  if (tiedSubmissionIds.length === 1) {
    return { kind: 'auto', submissionId: tiedSubmissionIds[0] };
  }

  return { kind: 'tied', tiedSubmissionIds };
}

/**
 * Computes Round 2 70/30 weighted scores (70% normalized member votes, 30% BCN average) and detects #1 ties.
 */
export function computeR2Scoring(
  entries: Array<{ id: string; voteCount: number; bcnScores: number[] }>,
): {
  results: Array<{
    id: string;
    voteCount: number;
    voteScore: number;
    bcnCount: number;
    bcnScore: number;
    totalScore: number;
  }>;
  topTotalScore: number;
  leaderIds: string[];
  hasTieAtFirst: boolean;
} {
  if (entries.length === 0) {
    return {
      results: [],
      topTotalScore: 0,
      leaderIds: [],
      hasTieAtFirst: false,
    };
  }

  const maxVotes = Math.max(0, ...entries.map((entry) => entry.voteCount));

  const results = entries.map((entry) => {
    const voteScoreRaw = maxVotes > 0 ? (entry.voteCount / maxVotes) * 10 : 0;
    const bcnCount = entry.bcnScores.length;
    const bcnScoreRaw =
      bcnCount > 0
        ? entry.bcnScores.reduce((sum, score) => sum + score, 0) / bcnCount
        : 0;
    const totalScoreRaw = 0.7 * voteScoreRaw + 0.3 * bcnScoreRaw;

    return {
      id: entry.id,
      voteCount: entry.voteCount,
      voteScore: round2(voteScoreRaw),
      bcnCount,
      bcnScore: round2(bcnScoreRaw),
      totalScore: round2(totalScoreRaw),
    };
  });

  const topTotalScore = Math.max(...results.map((entry) => entry.totalScore));
  const leaderIds = results
    .filter((entry) => entry.totalScore === topTotalScore)
    .map((entry) => entry.id);

  return {
    results,
    topTotalScore,
    leaderIds,
    hasTieAtFirst: leaderIds.length > 1,
  };
}

/**
 * Maps a submission row to a strict AnonymousSubmissionDTO with zero author identity or raw SVG path exposure.
 */
export function toAnonymousSubmissionDTO(
  row: SubmissionRow,
  context: {
    imageUrl: string;
    viewerMemberId: string | null;
    hasVoted: boolean;
    myBcnScore: number | null;
    myBcnNote: string | null;
  },
): AnonymousSubmissionDTO {
  return {
    id: row.id,
    anonymousCode: row.anonymous_code,
    title: row.title,
    imageUrl: context.imageUrl,
    imageWidth: row.image_width,
    imageHeight: row.image_height,
    meaningText: row.meaning_text,
    screeningStatus: row.screening_status,
    rejectionReason: row.rejection_reason,
    r2Status: row.r2_status,
    supplementStatus: row.supplement_status,
    supplementRevisionReason: row.supplement_revision_reason,
    hasSvg: Boolean(row.svg_file_ref),
    isOwnSubmission:
      context.viewerMemberId !== null && row.author_member_id === context.viewerMemberId,
    hasVoted: context.hasVoted,
    myBcnScore: context.myBcnScore,
    myBcnNote: context.myBcnNote,
    isTiebreakCandidate: row.is_tiebreak_candidate,
    createdAt: row.created_at,
  };
}

/**
 * Maps a submission row to a PublishedSubmissionDTO exposing official author name and frozen scores.
 */
export function toPublishedSubmissionDTO(
  row: SubmissionRow,
  context: {
    authorName: string;
    imageUrl: string;
    viewerMemberId: string | null;
    hasVoted: boolean;
    myBcnScore: number | null;
    myBcnNote: string | null;
    isWinner: boolean;
  },
): PublishedSubmissionDTO {
  return {
    ...toAnonymousSubmissionDTO(row, context),
    authorName: context.authorName,
    r1VoteCount: row.r1_vote_count,
    r2RankOrder: row.r2_rank_order,
    r2VoteCount: row.r2_vote_count,
    r2VoteScore: row.r2_vote_score,
    r2BcnCount: row.r2_bcn_count,
    r2BcnScore: row.r2_bcn_score,
    r2TotalScore: row.r2_total_score,
    tiebreakVoteCount: row.tiebreak_vote_count,
    isWinner: context.isWinner,
  };
}
