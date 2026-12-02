import { describe, expect, it } from 'vitest';

import {
  assignAnonymousCodes,
  computeR1Cutoff,
  computeR2Scoring,
  round2,
  selectNextReservePromotion,
  sortSubmissionsForViewer,
  toAnonymousSubmissionDTO,
  toPublishedSubmissionDTO,
} from '@/modules/logo-contest/rules';
import type { SubmissionRow } from '@/modules/logo-contest/types';

function makeSubmissionRow(overrides: Partial<SubmissionRow> = {}): SubmissionRow {
  return {
    id: 'sub-1',
    contest_id: 'contest-1',
    author_member_id: 'author-secret-uuid-9999',
    title: 'UET AI Orbit',
    image_ref: 'submissions/contest-1/sub-1.png',
    image_width: 1024,
    image_height: 1024,
    screening_status: 'approved',
    rejection_reason: null,
    screened_by_label: 'BCN Admin',
    screened_at: '2026-12-01T10:00:00.000Z',
    anonymous_code: '#01',
    r1_vote_count: 12,
    r2_status: 'finalist',
    r2_rank_order: 1,
    meaning_text: 'Biểu tượng đại diện cho tinh thần kết nối và sáng tạo AI tại UET.',
    svg_file_ref: 'submissions/contest-1/secret-original-upload.svg',
    svg_uploaded_at: '2026-12-02T10:00:00.000Z',
    supplement_status: 'submitted',
    supplement_revision_reason: null,
    is_tiebreak_candidate: false,
    r2_vote_count: 42,
    r2_vote_score: 9.1,
    r2_bcn_count: 7,
    r2_bcn_score: 8.85,
    r2_total_score: 9.03,
    tiebreak_vote_count: 0,
    deleted_at: null,
    created_at: '2026-12-01T08:00:00.000Z',
    updated_at: '2026-12-02T10:00:00.000Z',
    ...overrides,
  };
}

describe('round2', () => {
  it('rounds boundary decimals to 2 decimal places safely', () => {
    expect(round2(8.504)).toBe(8.5);
    expect(round2(8.496)).toBe(8.5);
    expect(round2(1.005)).toBe(1.01);
    expect(round2(0)).toBe(0);
    expect(round2(-0)).toBe(0);
  });

  it('throws RangeError for non-finite values', () => {
    expect(() => round2(Number.NaN)).toThrow(RangeError);
    expect(() => round2(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});

describe('assignAnonymousCodes', () => {
  it('produces unique #01..#NN codes, uses injected RNG, and does not mutate input', () => {
    const ids = Array.from({ length: 15 }, (_, idx) => `sub-${idx + 1}`);
    const snapshot = [...ids];
    // Deterministic RNG returning 0 forces cyclic shift in Fisher-Yates
    const codes = assignAnonymousCodes(ids, () => 0);

    expect(ids).toEqual(snapshot);
    expect(codes.size).toBe(15);

    const assignedValues = [...codes.values()];
    expect(new Set(assignedValues).size).toBe(15);
    expect([...assignedValues].sort()).toEqual([
      '#01',
      '#02',
      '#03',
      '#04',
      '#05',
      '#06',
      '#07',
      '#08',
      '#09',
      '#10',
      '#11',
      '#12',
      '#13',
      '#14',
      '#15',
    ]);
    for (const id of ids) {
      expect(codes.has(id)).toBe(true);
    }
    // With RNG always returning 0, Fisher-Yates shifts every element left by 1:
    // index 0 is sub-2 (#01), index 13 is sub-15 (#14), index 14 is sub-1 (#15)
    expect(codes.get('sub-2')).toBe('#01');
    expect(codes.get('sub-15')).toBe('#14');
    expect(codes.get('sub-1')).toBe('#15');
  });

  it('zero-pads to 3 digits when 100 or more submissions exist', () => {
    const ids = Array.from({ length: 100 }, (_, idx) => `sub-${idx + 1}`);
    const codes = assignAnonymousCodes(ids, (max) => max - 1);

    expect(codes.size).toBe(100);
    expect(codes.get('sub-1')).toBe('#001');
    expect(codes.get('sub-100')).toBe('#100');
  });

  it('works with default crypto.randomInt and handles empty list', () => {
    expect(assignAnonymousCodes([]).size).toBe(0);
    const ids = ['a', 'b', 'c', 'd'];
    const codes = assignAnonymousCodes(ids);
    expect(codes.size).toBe(4);
    expect([...codes.values()].sort()).toEqual(['#01', '#02', '#03', '#04']);
  });
});

describe('sortSubmissionsForViewer', () => {
  it('returns deterministic ordering for same seed and different ordering across viewerKeys', () => {
    const items = Array.from({ length: 12 }, (_, idx) => ({
      id: `submission-${idx + 1}`,
      title: `Title ${idx + 1}`,
    }));
    const originalOrder = items.map((item) => item.id);

    const orderA1 = sortSubmissionsForViewer(items, {
      contestSlug: 'logo-contest',
      round: 'r1',
      viewerKey: 'member-111',
    });
    const orderA2 = sortSubmissionsForViewer(items, {
      contestSlug: 'logo-contest',
      round: 'r1',
      viewerKey: 'member-111',
    });
    const orderB = sortSubmissionsForViewer(items, {
      contestSlug: 'logo-contest',
      round: 'r1',
      viewerKey: 'member-222',
    });

    // Does not mutate input
    expect(items.map((item) => item.id)).toEqual(originalOrder);
    // Deterministic for same seed
    expect(orderA1.map((item) => item.id)).toEqual(orderA2.map((item) => item.id));
    // Different across viewerKeys
    expect(orderA1.map((item) => item.id)).not.toEqual(orderB.map((item) => item.id));
    // Preserves all items
    expect(orderA1.map((item) => item.id).sort()).toEqual([...originalOrder].sort());
  });
});

describe('computeR1Cutoff', () => {
  it('sets quota to 5 when uniqueAuthors is 9 with 15 approved submissions and allows multiple entries per author', () => {
    const submissions = [
      // Author A has 3 top-voted entries — all 3 can advance
      { id: 's1', authorMemberId: 'author-1', voteCount: 20 },
      { id: 's2', authorMemberId: 'author-1', voteCount: 18 },
      { id: 's3', authorMemberId: 'author-1', voteCount: 16 },
      { id: 's4', authorMemberId: 'author-2', voteCount: 14 },
      { id: 's5', authorMemberId: 'author-3', voteCount: 12 },
      // Reserves
      { id: 's6', authorMemberId: 'author-4', voteCount: 10 },
      { id: 's7', authorMemberId: 'author-5', voteCount: 9 },
      { id: 's8', authorMemberId: 'author-6', voteCount: 8 },
      { id: 's9', authorMemberId: 'author-7', voteCount: 7 },
      { id: 's10', authorMemberId: 'author-8', voteCount: 6 },
      { id: 's11', authorMemberId: 'author-9', voteCount: 5 },
      { id: 's12', authorMemberId: 'author-2', voteCount: 4 },
      { id: 's13', authorMemberId: 'author-3', voteCount: 3 },
      { id: 's14', authorMemberId: 'author-4', voteCount: 2 },
      { id: 's15', authorMemberId: 'author-5', voteCount: 1 },
    ];

    const result = computeR1Cutoff(submissions);

    expect(result.uniqueAuthors).toBe(9);
    expect(result.quota).toBe(5);
    expect(result.confirmedFinalistIds).toEqual(['s1', 's2', 's3', 's4', 's5']);
    expect(result.cutoffTiedIds).toEqual([]);
    expect(result.remainingSlotsForTiebreak).toBe(0);
    expect(result.reserveRankedIds).toHaveLength(10);
    expect(result.reserveRankedIds[0]).toBe('s6');
  });

  it('sets quota to 8 when uniqueAuthors reaches 10', () => {
    const submissions = Array.from({ length: 10 }, (_, idx) => ({
      id: `s-${idx + 1}`,
      authorMemberId: `author-${idx + 1}`,
      voteCount: 20 - idx,
    }));

    const result = computeR1Cutoff(submissions);

    expect(result.uniqueAuthors).toBe(10);
    expect(result.quota).toBe(8);
    expect(result.confirmedFinalistIds).toEqual([
      's-1',
      's-2',
      's-3',
      's-4',
      's-5',
      's-6',
      's-7',
      's-8',
    ]);
    expect(result.cutoffTiedIds).toEqual([]);
    expect(result.reserveRankedIds).toEqual(['s-9', 's-10']);
    expect(result.remainingSlotsForTiebreak).toBe(0);
  });

  it('detects exact tie across rank 5 boundary and calculates remainingSlotsForTiebreak', () => {
    const submissions = [
      { id: 's1', authorMemberId: 'a1', voteCount: 10 },
      { id: 's2', authorMemberId: 'a2', voteCount: 9 },
      { id: 's3', authorMemberId: 'a3', voteCount: 8 },
      { id: 's4', authorMemberId: 'a4', voteCount: 7 },
      { id: 's5', authorMemberId: 'a5', voteCount: 5 },
      { id: 's6', authorMemberId: 'a6', voteCount: 5 },
      { id: 's7', authorMemberId: 'a7', voteCount: 5 },
      { id: 's8', authorMemberId: 'a8', voteCount: 2 },
    ];

    const result = computeR1Cutoff(submissions);

    expect(result.quota).toBe(5);
    expect(result.confirmedFinalistIds).toEqual(['s1', 's2', 's3', 's4']);
    expect(result.cutoffTiedIds).toEqual(['s5', 's6', 's7']);
    expect(result.remainingSlotsForTiebreak).toBe(1);
    expect(result.reserveRankedIds).toEqual(['s8']);
  });

  it('has no cutoff tie when 5th and 6th entries have different vote counts even if 3rd-5th share votes', () => {
    const submissions = [
      { id: 's1', authorMemberId: 'a1', voteCount: 10 },
      { id: 's2', authorMemberId: 'a2', voteCount: 9 },
      { id: 's3', authorMemberId: 'a3', voteCount: 5 },
      { id: 's4', authorMemberId: 'a4', voteCount: 5 },
      { id: 's5', authorMemberId: 'a5', voteCount: 5 },
      { id: 's6', authorMemberId: 'a6', voteCount: 4 },
    ];

    const result = computeR1Cutoff(submissions);

    expect(result.quota).toBe(5);
    expect(result.confirmedFinalistIds).toEqual(['s1', 's2', 's3', 's4', 's5']);
    expect(result.cutoffTiedIds).toEqual([]);
    expect(result.remainingSlotsForTiebreak).toBe(0);
    expect(result.reserveRankedIds).toEqual(['s6']);
  });

  it('confirms all entries when fewer approved entries than quota', () => {
    const submissions = [
      { id: 's1', authorMemberId: 'a1', voteCount: 3 },
      { id: 's2', authorMemberId: 'a2', voteCount: 7 },
      { id: 's3', authorMemberId: 'a3', voteCount: 5 },
    ];

    const result = computeR1Cutoff(submissions);

    expect(result.uniqueAuthors).toBe(3);
    expect(result.quota).toBe(5);
    expect(result.confirmedFinalistIds).toEqual(['s2', 's3', 's1']);
    expect(result.cutoffTiedIds).toEqual([]);
    expect(result.reserveRankedIds).toEqual([]);
    expect(result.remainingSlotsForTiebreak).toBe(0);
  });
});

describe('selectNextReservePromotion', () => {
  it('handles empty, single highest, and tied highest reserves', () => {
    expect(selectNextReservePromotion([])).toEqual({ kind: 'none' });

    expect(
      selectNextReservePromotion([
        { id: 'r1', voteCount: 3 },
        { id: 'r2', voteCount: 6 },
        { id: 'r3', voteCount: 5 },
      ]),
    ).toEqual({ kind: 'auto', submissionId: 'r2' });

    expect(
      selectNextReservePromotion([
        { id: 'r1', voteCount: 6 },
        { id: 'r2', voteCount: 4 },
        { id: 'r3', voteCount: 6 },
      ]),
    ).toEqual({ kind: 'tied', tiedSubmissionIds: ['r1', 'r3'] });
  });
});

describe('computeR2Scoring', () => {
  it('computes exact 70/30 weighted scores and handles differing BCN judge counts N_i', () => {
    const scoring = computeR2Scoring([
      { id: 'e1', voteCount: 20, bcnScores: [8, 9, 8.5, 9, 8, 8.5, 9] }, // 7 judges: avg = 60/7 = 8.571428...
      { id: 'e2', voteCount: 15, bcnScores: [9, 9, 9, 9, 9, 9, 9, 9] }, // 8 judges: avg = 9
    ]);

    expect(scoring.results).toEqual([
      {
        id: 'e1',
        voteCount: 20,
        voteScore: 10,
        bcnCount: 7,
        bcnScore: 8.57,
        totalScore: 9.57, // 0.7 * 10 + 0.3 * (60/7) = 7 + 2.571428... = 9.571428... -> 9.57
      },
      {
        id: 'e2',
        voteCount: 15,
        voteScore: 7.5,
        bcnCount: 8,
        bcnScore: 9,
        totalScore: 7.95, // 0.7 * 7.5 + 0.3 * 9 = 5.25 + 2.7 = 7.95
      },
    ]);
    expect(scoring.topTotalScore).toBe(9.57);
    expect(scoring.leaderIds).toEqual(['e1']);
    expect(scoring.hasTieAtFirst).toBe(false);
  });

  it('handles zero votes and zero BCN scores without NaN or Infinity', () => {
    const scoring = computeR2Scoring([
      { id: 'e1', voteCount: 0, bcnScores: [] },
      { id: 'e2', voteCount: 0, bcnScores: [8.0] },
    ]);

    expect(scoring.results).toEqual([
      {
        id: 'e1',
        voteCount: 0,
        voteScore: 0,
        bcnCount: 0,
        bcnScore: 0,
        totalScore: 0,
      },
      {
        id: 'e2',
        voteCount: 0,
        voteScore: 0,
        bcnCount: 1,
        bcnScore: 8,
        totalScore: 2.4,
      },
    ]);
    expect(scoring.topTotalScore).toBe(2.4);
    expect(scoring.leaderIds).toEqual(['e2']);
    expect(scoring.hasTieAtFirst).toBe(false);
  });

  it('detects tie at first after round2 when 8.504 and 8.496 both round to 8.5', () => {
    const scoring = computeR2Scoring([
      { id: 'e-top-a', voteCount: 1526, bcnScores: [8.0] }, // 0.7*(1526/1750*10) + 0.3*8 = 6.104 + 2.4 = 8.504 -> 8.5
      { id: 'e-top-b', voteCount: 1524, bcnScores: [8.0] }, // 0.7*(1524/1750*10) + 0.3*8 = 6.096 + 2.4 = 8.496 -> 8.5
      { id: 'e-max-v', voteCount: 1750, bcnScores: [3.0] }, // 0.7*10 + 0.3*3 = 7.9
    ]);

    expect(scoring.topTotalScore).toBe(8.5);
    expect(scoring.leaderIds).toEqual(['e-top-a', 'e-top-b']);
    expect(scoring.hasTieAtFirst).toBe(true);
  });

  it('handles empty entries safely', () => {
    expect(computeR2Scoring([])).toEqual({
      results: [],
      topTotalScore: 0,
      leaderIds: [],
      hasTieAtFirst: false,
    });
  });
});

describe('Strict DTO mappers', () => {
  it('toAnonymousSubmissionDTO strips all author identity and raw SVG refs and sets isOwnSubmission accurately', () => {
    const row = makeSubmissionRow({
      author_member_id: 'author-secret-uuid-9999',
      svg_file_ref: 'submissions/contest-1/secret-original-upload.svg',
    });

    const otherViewerDto = toAnonymousSubmissionDTO(row, {
      imageUrl: 'https://cdn.example.com/signed/sub-1.png',
      viewerMemberId: 'other-member-1234',
      hasVoted: true,
      myBcnScore: 8.5,
      myBcnNote: 'Bố cục rõ ràng.',
    });

    const json = JSON.stringify(otherViewerDto);
    expect(json).not.toContain('authorMemberId');
    expect(json).not.toContain('author_member_id');
    expect(json).not.toContain('authorName');
    expect(json).not.toContain('authorEmail');
    expect(json).not.toContain('svgFileRef');
    expect(json).not.toContain('svg_file_ref');
    expect(json).not.toContain('author-secret-uuid-9999');
    expect(json).not.toContain('secret-original-upload.svg');

    expect(otherViewerDto).toEqual({
      id: 'sub-1',
      anonymousCode: '#01',
      title: 'UET AI Orbit',
      imageUrl: 'https://cdn.example.com/signed/sub-1.png',
      imageWidth: 1024,
      imageHeight: 1024,
      meaningText: 'Biểu tượng đại diện cho tinh thần kết nối và sáng tạo AI tại UET.',
      screeningStatus: 'approved',
      rejectionReason: null,
      r2Status: 'finalist',
      supplementStatus: 'submitted',
      supplementRevisionReason: null,
      hasSvg: true,
      isOwnSubmission: false,
      hasVoted: true,
      myBcnScore: 8.5,
      myBcnNote: 'Bố cục rõ ràng.',
      isTiebreakCandidate: false,
      createdAt: '2026-12-01T08:00:00.000Z',
    });

    const ownerDto = toAnonymousSubmissionDTO(
      makeSubmissionRow({ svg_file_ref: null }),
      {
        imageUrl: 'https://cdn.example.com/signed/sub-1.png',
        viewerMemberId: 'author-secret-uuid-9999',
        hasVoted: false,
        myBcnScore: null,
        myBcnNote: null,
      },
    );
    expect(ownerDto.isOwnSubmission).toBe(true);
    expect(ownerDto.hasSvg).toBe(false);

    const anonViewerDto = toAnonymousSubmissionDTO(row, {
      imageUrl: 'https://cdn.example.com/signed/sub-1.png',
      viewerMemberId: null,
      hasVoted: false,
      myBcnScore: null,
      myBcnNote: null,
    });
    expect(anonViewerDto.isOwnSubmission).toBe(false);
  });

  it('toPublishedSubmissionDTO exposes official authorName, frozen scores, and isWinner', () => {
    const row = makeSubmissionRow();
    const publishedDto = toPublishedSubmissionDTO(row, {
      authorName: 'Nguyễn Văn An',
      imageUrl: 'https://cdn.example.com/signed/sub-1.png',
      viewerMemberId: null,
      hasVoted: false,
      myBcnScore: null,
      myBcnNote: null,
      isWinner: true,
    });

    expect(publishedDto.authorName).toBe('Nguyễn Văn An');
    expect(publishedDto.r1VoteCount).toBe(12);
    expect(publishedDto.r2RankOrder).toBe(1);
    expect(publishedDto.r2VoteCount).toBe(42);
    expect(publishedDto.r2VoteScore).toBe(9.1);
    expect(publishedDto.r2BcnCount).toBe(7);
    expect(publishedDto.r2BcnScore).toBe(8.85);
    expect(publishedDto.r2TotalScore).toBe(9.03);
    expect(publishedDto.tiebreakVoteCount).toBe(0);
    expect(publishedDto.isWinner).toBe(true);
    expect(JSON.stringify(publishedDto)).not.toContain('author-secret-uuid-9999');
    expect(JSON.stringify(publishedDto)).not.toContain('secret-original-upload.svg');
  });
});
