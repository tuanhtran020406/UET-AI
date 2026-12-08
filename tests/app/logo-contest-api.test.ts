import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LogoContestError, DEFAULT_CONTEST_SLUG } from '@/modules/logo-contest/types';
import type { LogoContestViewer } from '@/modules/logo-contest/auth';

const mockResolveLogoContestViewer = vi.hoisted(() => vi.fn());

const mockService = vi.hoisted(() => ({
  getWorkspace: vi.fn(),
  updateConfig: vi.fn(),
  createSubmission: vi.fn(),
  updateSubmission: vi.fn(),
  deleteSubmission: vi.fn(),
  screenSubmission: vi.fn(),
  submitR2Supplement: vi.fn(),
  requestSupplementRevision: vi.fn(),
  disqualifyOverdueFinalist: vi.fn(),
  downloadSubmissionSvg: vi.fn(),
  castOrToggleVote: vi.fn(),
  upsertBcnScore: vi.fn(),
  handlePhaseAction: vi.fn(),
}));

vi.mock('@/modules/logo-contest/auth', async () => {
  const actual = await vi.importActual<typeof import('@/modules/logo-contest/auth')>(
    '@/modules/logo-contest/auth',
  );
  return {
    ...actual,
    resolveLogoContestViewer: mockResolveLogoContestViewer,
  };
});

vi.mock('@/modules/logo-contest/service', () => ({
  logoContestService: mockService,
}));

import { GET as getWorkspaceRoute, PATCH as patchContestRoute } from '@/app/api/events/logo-contest/route';
import { POST as createSubmissionRoute } from '@/app/api/events/logo-contest/submissions/route';
import {
  PATCH as updateSubmissionRoute,
  DELETE as deleteSubmissionRoute,
} from '@/app/api/events/logo-contest/submissions/[id]/route';
import { POST as screenSubmissionRoute } from '@/app/api/events/logo-contest/submissions/[id]/screen/route';
import { POST as supplementSubmissionRoute } from '@/app/api/events/logo-contest/submissions/[id]/supplement/route';
import { POST as reviewSupplementRoute } from '@/app/api/events/logo-contest/submissions/[id]/supplement/review/route';
import { POST as disqualifyRoute } from '@/app/api/events/logo-contest/submissions/[id]/disqualify/route';
import { GET as downloadSvgRoute } from '@/app/api/events/logo-contest/submissions/[id]/svg/route';
import { POST as voteRoute } from '@/app/api/events/logo-contest/votes/route';
import { POST as scoreRoute } from '@/app/api/events/logo-contest/scores/route';
import { POST as phaseRoute } from '@/app/api/events/logo-contest/phase/route';

const GUEST_VIEWER: LogoContestViewer = { admin: null, member: null };

const MEMBER_VIEWER: LogoContestViewer = {
  admin: null,
  member: {
    userId: '11111111-1111-4111-8111-111111111111',
    email: 'member@uet.vnu.edu.vn',
    fullName: 'Nguyen Van A',
    role: 'member',
    status: 'active',
    isBcn: false,
    positionLabel: null,
  },
};

const ALUMNI_VIEWER: LogoContestViewer = {
  admin: null,
  member: {
    userId: '22222222-2222-4222-8222-222222222222',
    email: 'alumni@uet.vnu.edu.vn',
    fullName: 'Tran Van B',
    role: 'member',
    status: 'alumni',
    isBcn: false,
    positionLabel: null,
  },
};

const BCN_VIEWER: LogoContestViewer = {
  admin: null,
  member: {
    userId: '33333333-3333-4333-8333-333333333333',
    email: 'bcn@uet.vnu.edu.vn',
    fullName: 'Le Thi C',
    role: 'editor',
    status: 'active',
    isBcn: true,
    positionLabel: 'Phó Chủ nhiệm',
  },
};

const ADMIN_VIEWER: LogoContestViewer = {
  admin: {
    adminId: '44444444-4444-4444-8444-444444444444',
    username: 'admin-uet',
    isRoot: true,
  },
  member: null,
};

function makeRouteContext(id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') {
  return { params: Promise.resolve({ id }) };
}

describe('/api/events/logo-contest REST routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockResolveLogoContestViewer.mockResolvedValue(MEMBER_VIEWER);
  });

  describe('GET /api/events/logo-contest', () => {
    it('returns 401 with Cache-Control: no-store for unauthenticated guest', async () => {
      mockResolveLogoContestViewer.mockResolvedValue(GUEST_VIEWER);
      mockService.getWorkspace.mockRejectedValue(
        new LogoContestError('Vui lòng đăng nhập để truy cập cuộc thi', 401, 'UNAUTHENTICATED'),
      );

      const res = await getWorkspaceRoute(new Request('http://localhost/api/events/logo-contest'));
      const json = await res.json();

      expect(res.status).toBe(401);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      expect(json).toEqual({
        ok: false,
        error: 'Vui lòng đăng nhập để truy cập cuộc thi',
        code: 'UNAUTHENTICATED',
      });
    });

    it('returns 403 for alumni during active phase and 200 when published', async () => {
      mockResolveLogoContestViewer.mockResolvedValue(ALUMNI_VIEWER);
      mockService.getWorkspace.mockRejectedValueOnce(
        new LogoContestError('Hoạt động chỉ dành cho thành viên đang hoạt động', 403, 'ALUMNI_BLOCKED'),
      );

      const blockedRes = await getWorkspaceRoute(new Request('http://localhost/api/events/logo-contest'));
      expect(blockedRes.status).toBe(403);
      expect(blockedRes.headers.get('Cache-Control')).toBe('no-store');
      expect((await blockedRes.json()).code).toBe('ALUMNI_BLOCKED');

      const publishedWorkspace = {
        contest: { slug: DEFAULT_CONTEST_SLUG, phase: 'published' },
        viewer: { role: 'member' },
        mySubmissions: [],
        gallerySubmissions: [],
        ops: null,
      };
      mockService.getWorkspace.mockResolvedValueOnce(publishedWorkspace);

      const okRes = await getWorkspaceRoute(
        new Request('http://localhost/api/events/logo-contest?slug=custom-contest-2026'),
      );
      expect(okRes.status).toBe(200);
      expect(okRes.headers.get('Cache-Control')).toBe('no-store');
      expect(mockService.getWorkspace).toHaveBeenLastCalledWith('custom-contest-2026', ALUMNI_VIEWER);
      expect(await okRes.json()).toEqual({ ok: true, workspace: publishedWorkspace });
    });

    it('returns 200 with Cache-Control: no-store for active member/BCN/Admin', async () => {
      const workspace = { contest: { slug: DEFAULT_CONTEST_SLUG, phase: 'r1_submission' } };
      mockService.getWorkspace.mockResolvedValue(workspace);

      const res = await getWorkspaceRoute(new Request('http://localhost/api/events/logo-contest'));
      expect(res.status).toBe(200);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      expect(mockService.getWorkspace).toHaveBeenCalledWith(DEFAULT_CONTEST_SLUG, MEMBER_VIEWER);
      expect(await res.json()).toEqual({ ok: true, workspace });
    });

    it('maps unexpected errors to 500 with Cache-Control: no-store', async () => {
      mockService.getWorkspace.mockRejectedValue(new Error('DB connection dropped'));

      const res = await getWorkspaceRoute(new Request('http://localhost/api/events/logo-contest'));
      expect(res.status).toBe(500);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      expect(await res.json()).toMatchObject({ ok: false });
    });
  });

  describe('PATCH /api/events/logo-contest', () => {
    it('returns 400 on invalid JSON', async () => {
      mockResolveLogoContestViewer.mockResolvedValue(ADMIN_VIEWER);
      const res = await patchContestRoute(
        new Request('http://localhost/api/events/logo-contest', {
          method: 'PATCH',
          body: '{invalid-json',
        }),
      );
      expect(res.status).toBe(400);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      expect((await res.json()).code).toBe('INVALID_JSON');
    });

    it('returns 200 with updated contest for operator', async () => {
      mockResolveLogoContestViewer.mockResolvedValue(ADMIN_VIEWER);
      const updatedContest = { id: 'c1', title: 'Logo UET AI 2026' };
      mockService.updateConfig.mockResolvedValue(updatedContest);

      const res = await patchContestRoute(
        new Request('http://localhost/api/events/logo-contest', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: 'Logo UET AI 2026' }),
        }),
      );
      expect(res.status).toBe(200);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      expect(mockService.updateConfig).toHaveBeenCalledWith(DEFAULT_CONTEST_SLUG, ADMIN_VIEWER, {
        title: 'Logo UET AI 2026',
      });
      expect(await res.json()).toEqual({ ok: true, contest: updatedContest });
    });
  });

  describe('POST /api/events/logo-contest/submissions', () => {
    it('returns 401 before parsing formData when unauthenticated', async () => {
      mockResolveLogoContestViewer.mockResolvedValue({ admin: null, member: null });
      const badReq = {
        url: 'http://localhost/api/events/logo-contest/submissions',
        headers: new Headers(),
        formData: vi.fn(() => Promise.reject(new Error('should not be buffered'))),
      } as unknown as Request;

      const res = await createSubmissionRoute(badReq);
      expect(res.status).toBe(401);
      expect((badReq.formData as ReturnType<typeof vi.fn>)).not.toHaveBeenCalled();
    });

    it('returns 400 when file is missing and allows omitted title (defaults server-side)', async () => {
      const formMissingFile = new FormData();
      formMissingFile.set('title', 'Logo Alpha');

      const resNoFile = await createSubmissionRoute(
        new Request('http://localhost/api/events/logo-contest/submissions', {
          method: 'POST',
          body: formMissingFile,
        }),
      );
      expect(resNoFile.status).toBe(400);
      expect(resNoFile.headers.get('Cache-Control')).toBe('no-store');
      expect(mockService.createSubmission).not.toHaveBeenCalled();

      const createdWithoutTitle = { id: 'sub-no-title', title: 'Phương án dự thi' };
      mockService.createSubmission.mockResolvedValueOnce(createdWithoutTitle);

      const formMissingTitle = new FormData();
      formMissingTitle.set('file', new File([new Uint8Array([1, 2, 3])], 'logo.png', { type: 'image/png' }));

      const resNoTitle = await createSubmissionRoute(
        new Request('http://localhost/api/events/logo-contest/submissions', {
          method: 'POST',
          body: formMissingTitle,
        }),
      );
      expect(resNoTitle.status).toBe(201);
      expect(resNoTitle.headers.get('Cache-Control')).toBe('no-store');
      expect(mockService.createSubmission).toHaveBeenCalledWith(
        DEFAULT_CONTEST_SLUG,
        MEMBER_VIEWER,
        {
          fileBuffer: Buffer.from([1, 2, 3]),
        },
      );
      expect(await resNoTitle.json()).toEqual({ ok: true, submission: createdWithoutTitle });
    });

    it('returns 201 and delegates Buffer + title to createSubmission', async () => {
      const created = { id: 'sub-1', title: 'Logo Beta' };
      mockService.createSubmission.mockResolvedValue(created);

      const form = new FormData();
      form.set('title', 'Logo Beta');
      form.set('file', new File([new Uint8Array([137, 80, 78, 71])], 'logo.png', { type: 'image/png' }));

      const res = await createSubmissionRoute(
        new Request('http://localhost/api/events/logo-contest/submissions', {
          method: 'POST',
          body: form,
        }),
      );
      const json = await res.json();

      expect(res.status).toBe(201);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      expect(json).toEqual({ ok: true, submission: created });
      expect(mockService.createSubmission).toHaveBeenCalledWith(
        DEFAULT_CONTEST_SLUG,
        MEMBER_VIEWER,
        {
          title: 'Logo Beta',
          fileBuffer: Buffer.from([137, 80, 78, 71]),
        },
      );
    });
  });

  describe('PATCH & DELETE /api/events/logo-contest/submissions/[id]', () => {
    it('returns 400 on empty PATCH multipart payload', async () => {
      const form = new FormData();
      const res = await updateSubmissionRoute(
        new Request('http://localhost/api/events/logo-contest/submissions/sub-1', {
          method: 'PATCH',
          body: form,
        }),
        makeRouteContext('sub-1'),
      );
      expect(res.status).toBe(400);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      expect(mockService.updateSubmission).not.toHaveBeenCalled();
    });

    it('awaits params and returns 200 on valid PATCH and DELETE', async () => {
      const updated = { id: 'sub-1', title: 'Updated Logo' };
      mockService.updateSubmission.mockResolvedValue(updated);

      const form = new FormData();
      form.set('title', 'Updated Logo');
      form.set('image', new File([new Uint8Array([10, 20])], 'new.png', { type: 'image/png' }));

      const patchRes = await updateSubmissionRoute(
        new Request('http://localhost/api/events/logo-contest/submissions/sub-1', {
          method: 'PATCH',
          body: form,
        }),
        makeRouteContext('sub-1'),
      );
      expect(patchRes.status).toBe(200);
      expect(patchRes.headers.get('Cache-Control')).toBe('no-store');
      expect(mockService.updateSubmission).toHaveBeenCalledWith(
        DEFAULT_CONTEST_SLUG,
        MEMBER_VIEWER,
        'sub-1',
        {
          title: 'Updated Logo',
          fileBuffer: Buffer.from([10, 20]),
        },
      );
      expect(await patchRes.json()).toEqual({ ok: true, submission: updated });

      mockService.deleteSubmission.mockResolvedValue(undefined);
      const deleteRes = await deleteSubmissionRoute(
        new Request('http://localhost/api/events/logo-contest/submissions/sub-1', {
          method: 'DELETE',
        }),
        makeRouteContext('sub-1'),
      );
      expect(deleteRes.status).toBe(200);
      expect(deleteRes.headers.get('Cache-Control')).toBe('no-store');
      expect(mockService.deleteSubmission).toHaveBeenCalledWith(
        DEFAULT_CONTEST_SLUG,
        MEMBER_VIEWER,
        'sub-1',
      );
      expect(await deleteRes.json()).toEqual({ ok: true });
    });
  });

  describe('POST /api/events/logo-contest/submissions/[id]/screen', () => {
    it('awaits params, parses JSON, and delegates to screenSubmission', async () => {
      mockResolveLogoContestViewer.mockResolvedValue(BCN_VIEWER);
      const screened = { id: 'sub-1', screeningStatus: 'approved' };
      mockService.screenSubmission.mockResolvedValue(screened);

      const res = await screenSubmissionRoute(
        new Request('http://localhost/api/events/logo-contest/submissions/sub-1/screen', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ decision: 'approved' }),
        }),
        makeRouteContext('sub-1'),
      );
      expect(res.status).toBe(200);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      expect(mockService.screenSubmission).toHaveBeenCalledWith(
        DEFAULT_CONTEST_SLUG,
        BCN_VIEWER,
        'sub-1',
        { decision: 'approved' },
      );
      expect(await res.json()).toEqual({ ok: true, submission: screened });
    });
  });

  describe('POST /api/events/logo-contest/submissions/[id]/supplement', () => {
    it('returns 400 when meaningText is missing and 200 on meaningText-only JSON without requiring SVG', async () => {
      const formMissingText = new FormData();
      formMissingText.set('svg', new File(['<svg></svg>'], 'logo.svg', { type: 'image/svg+xml' }));

      const resNoText = await supplementSubmissionRoute(
        new Request('http://localhost/api/events/logo-contest/submissions/sub-1/supplement', {
          method: 'POST',
          body: formMissingText,
        }),
        makeRouteContext('sub-1'),
      );
      expect(resNoText.status).toBe(400);
      expect(resNoText.headers.get('Cache-Control')).toBe('no-store');
      expect(mockService.submitR2Supplement).not.toHaveBeenCalled();

      const updatedTextOnly = { id: 'sub-1', hasSvg: false };
      mockService.submitR2Supplement.mockResolvedValueOnce(updatedTextOnly);

      const resTextOnly = await supplementSubmissionRoute(
        new Request('http://localhost/api/events/logo-contest/submissions/sub-1/supplement', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            meaningText: 'Ý nghĩa thiết kế mang tinh thần công nghệ UET AI.',
          }),
        }),
        makeRouteContext('sub-1'),
      );
      expect(resTextOnly.status).toBe(200);
      expect(resTextOnly.headers.get('Cache-Control')).toBe('no-store');
      expect(mockService.submitR2Supplement).toHaveBeenCalledWith(
        DEFAULT_CONTEST_SLUG,
        MEMBER_VIEWER,
        'sub-1',
        {
          meaningText: 'Ý nghĩa thiết kế mang tinh thần công nghệ UET AI.',
        },
      );
      expect(await resTextOnly.json()).toEqual({ ok: true, submission: updatedTextOnly });
    });

    it('also accepts optional svg in multipart upload and returns 200', async () => {
      const updated = { id: 'sub-1', hasSvg: true };
      mockService.submitR2Supplement.mockResolvedValue(updated);

      const svgContent = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"></svg>';
      const form = new FormData();
      form.set('meaningText', 'Biểu tượng kết nối mạng nơ-ron và chữ UET AI.');
      form.set('svg', new File([svgContent], 'vector.svg', { type: 'image/svg+xml' }));

      const res = await supplementSubmissionRoute(
        new Request('http://localhost/api/events/logo-contest/submissions/sub-1/supplement', {
          method: 'POST',
          body: form,
        }),
        makeRouteContext('sub-1'),
      );
      expect(res.status).toBe(200);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      expect(mockService.submitR2Supplement).toHaveBeenCalledWith(
        DEFAULT_CONTEST_SLUG,
        MEMBER_VIEWER,
        'sub-1',
        {
          meaningText: 'Biểu tượng kết nối mạng nơ-ron và chữ UET AI.',
          svgBuffer: Buffer.from(svgContent),
        },
      );
      expect(await res.json()).toEqual({ ok: true, submission: updated });
    });
  });

  describe('POST /api/events/logo-contest/submissions/[id]/supplement/review', () => {
    it('delegates revision request and returns 200', async () => {
      mockResolveLogoContestViewer.mockResolvedValue(ADMIN_VIEWER);
      const reviewed = { id: 'sub-1', supplementStatus: 'revision_requested' };
      mockService.requestSupplementRevision.mockResolvedValue(reviewed);

      const res = await reviewSupplementRoute(
        new Request('http://localhost/api/events/logo-contest/submissions/sub-1/supplement/review', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: 'SVG thiếu đường viền vector chuẩn' }),
        }),
        makeRouteContext('sub-1'),
      );
      expect(res.status).toBe(200);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      expect(mockService.requestSupplementRevision).toHaveBeenCalledWith(
        DEFAULT_CONTEST_SLUG,
        ADMIN_VIEWER,
        'sub-1',
        { reason: 'SVG thiếu đường viền vector chuẩn' },
      );
      expect(await res.json()).toEqual({ ok: true, submission: reviewed });
    });
  });

  describe('POST /api/events/logo-contest/submissions/[id]/disqualify', () => {
    it('supports empty body as {} and forwards optional promoteSubmissionId', async () => {
      mockResolveLogoContestViewer.mockResolvedValue(ADMIN_VIEWER);
      mockService.disqualifyOverdueFinalist.mockResolvedValue({
        disqualifiedId: 'sub-1',
        promotedId: 'sub-9',
      });

      const emptyRes = await disqualifyRoute(
        new Request('http://localhost/api/events/logo-contest/submissions/sub-1/disqualify', {
          method: 'POST',
        }),
        makeRouteContext('sub-1'),
      );
      expect(emptyRes.status).toBe(200);
      expect(emptyRes.headers.get('Cache-Control')).toBe('no-store');
      expect(mockService.disqualifyOverdueFinalist).toHaveBeenCalledWith(
        DEFAULT_CONTEST_SLUG,
        ADMIN_VIEWER,
        'sub-1',
        {},
      );
      expect(await emptyRes.json()).toEqual({
        ok: true,
        disqualifiedId: 'sub-1',
        promotedId: 'sub-9',
      });

      const withPromoteRes = await disqualifyRoute(
        new Request('http://localhost/api/events/logo-contest/submissions/sub-1/disqualify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ promoteSubmissionId: 'sub-10' }),
        }),
        makeRouteContext('sub-1'),
      );
      expect(withPromoteRes.status).toBe(200);
      expect(mockService.disqualifyOverdueFinalist).toHaveBeenLastCalledWith(
        DEFAULT_CONTEST_SLUG,
        ADMIN_VIEWER,
        'sub-1',
        { promoteSubmissionId: 'sub-10' },
      );
    });
  });

  describe('GET /api/events/logo-contest/submissions/[id]/svg', () => {
    it('returns 403 when service throws LogoContestError 403', async () => {
      mockService.downloadSubmissionSvg.mockRejectedValue(
        new LogoContestError(
          'Chỉ thành viên Ban Chủ nhiệm hoặc Quản trị viên mới có quyền điều hành cuộc thi',
          403,
          'BCN_OR_ADMIN_REQUIRED',
        ),
      );

      const res = await downloadSvgRoute(
        new Request('http://localhost/api/events/logo-contest/submissions/sub-1/svg'),
        makeRouteContext('sub-1'),
      );
      expect(res.status).toBe(403);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      expect(await res.json()).toEqual({
        ok: false,
        error: 'Chỉ thành viên Ban Chủ nhiệm hoặc Quản trị viên mới có quyền điều hành cuộc thi',
        code: 'BCN_OR_ADMIN_REQUIRED',
      });
    });

    it('returns 200 for BCN/Admin with ALL 5 exact attachment-only security headers and raw bytes', async () => {
      mockResolveLogoContestViewer.mockResolvedValue(BCN_VIEWER);
      const rawSvg = '<svg xmlns="http://www.w3.org/2000/svg"><circle cx="10" cy="10" r="5"/></svg>';
      mockService.downloadSubmissionSvg.mockResolvedValue({
        buffer: Buffer.from(rawSvg, 'utf8'),
        filename: 'logo-C01.svg',
      });

      const res = await downloadSvgRoute(
        new Request('http://localhost/api/events/logo-contest/submissions/sub-1/svg'),
        makeRouteContext('sub-1'),
      );

      expect(res.status).toBe(200);
      expect(res.headers.get('Content-Type')).toBe('application/octet-stream');
      expect(res.headers.get('Content-Disposition')).toBe('attachment; filename="logo-C01.svg"');
      expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
      expect(res.headers.get('Content-Security-Policy')).toBe('sandbox');
      expect(res.headers.get('Cache-Control')).toBe('private, no-store');

      const bytes = Buffer.from(await res.arrayBuffer());
      expect(bytes.toString('utf8')).toBe(rawSvg);
    });
  });

  describe('POST /votes, /scores, /phase', () => {
    it('returns 400 with Cache-Control: no-store on invalid JSON across all three endpoints', async () => {
      const badInit = { method: 'POST', body: 'not-json' };
      const [voteRes, scoreRes, phaseRes] = await Promise.all([
        voteRoute(new Request('http://localhost/api/events/logo-contest/votes', badInit)),
        scoreRoute(new Request('http://localhost/api/events/logo-contest/scores', badInit)),
        phaseRoute(new Request('http://localhost/api/events/logo-contest/phase', badInit)),
      ]);

      for (const res of [voteRes, scoreRes, phaseRes]) {
        expect(res.status).toBe(400);
        expect(res.headers.get('Cache-Control')).toBe('no-store');
        expect((await res.json()).code).toBe('INVALID_JSON');
      }
    });

    it('maps LogoContestError 401/403/404/409 statuses cleanly with Cache-Control: no-store', async () => {
      const cases: Array<{ status: 401 | 403 | 404 | 409; code: string }> = [
        { status: 401, code: 'UNAUTHENTICATED' },
        { status: 403, code: 'BCN_REQUIRED' },
        { status: 404, code: 'SUBMISSION_NOT_FOUND' },
        { status: 409, code: 'VOTE_LIMIT_REACHED' },
      ];

      for (const c of cases) {
        mockService.castOrToggleVote.mockRejectedValueOnce(
          new LogoContestError(`Error ${c.code}`, c.status, c.code),
        );
        const res = await voteRoute(
          new Request('http://localhost/api/events/logo-contest/votes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ submissionId: 'sub-1' }),
          }),
        );
        expect(res.status).toBe(c.status);
        expect(res.headers.get('Cache-Control')).toBe('no-store');
        expect(await res.json()).toEqual({
          ok: false,
          error: `Error ${c.code}`,
          code: c.code,
        });
      }
    });

    it('returns 200 for valid /votes, /scores, and /phase calls', async () => {
      mockResolveLogoContestViewer.mockResolvedValue(BCN_VIEWER);
      mockService.castOrToggleVote.mockResolvedValue({ voted: true, votesUsed: 1, voteLimit: 5 });
      mockService.upsertBcnScore.mockResolvedValue({ submissionId: 'sub-1', score: 8.5, note: 'Good' });
      mockService.handlePhaseAction.mockResolvedValue({ phase: 'r1_voting' });

      const vRes = await voteRoute(
        new Request('http://localhost/api/events/logo-contest/votes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ submissionId: 'sub-1' }),
        }),
      );
      expect(vRes.status).toBe(200);
      expect(vRes.headers.get('Cache-Control')).toBe('no-store');
      expect(await vRes.json()).toEqual({ ok: true, voted: true, votesUsed: 1, voteLimit: 5 });

      const sRes = await scoreRoute(
        new Request('http://localhost/api/events/logo-contest/scores', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ submissionId: 'sub-1', score: 8.5, note: 'Good' }),
        }),
      );
      expect(sRes.status).toBe(200);
      expect(sRes.headers.get('Cache-Control')).toBe('no-store');
      expect(await sRes.json()).toEqual({
        ok: true,
        score: { submissionId: 'sub-1', score: 8.5, note: 'Good' },
      });

      const pRes = await phaseRoute(
        new Request('http://localhost/api/events/logo-contest/phase', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'advance_phase' }),
        }),
      );
      expect(pRes.status).toBe(200);
      expect(pRes.headers.get('Cache-Control')).toBe('no-store');
      expect(await pRes.json()).toEqual({ ok: true, phase: 'r1_voting' });
    });
  });
});
