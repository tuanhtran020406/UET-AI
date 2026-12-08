'use client';

import { useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import { ImageUploader } from '@/components/cms/ImageUploader';
import { cmsInputClass, cmsTextareaClass, toSlug } from '@/components/cms/cms-utils';
import type { ProjectCategory, ProjectRecord } from '@/modules/projects/schemas';

type ProjectDraft = {
  id?: string;
  slug: string;
  category: ProjectCategory;
  title: string;
  summary: string;
  contentMd: string;
  coverImageUrl: string | null;
  domainTagsText: string;
  year: number;
  authorsText: string;
  venueOrCompetition: string;
  awardRank: string;
  repoUrl: string;
  demoOrPlayUrl: string;
  paperUrl: string;
  isFeatured: boolean;
  isPublished: boolean;
};

const CATEGORY_LABELS: Record<ProjectCategory, string> = {
  ai_project: 'Dự án AI',
  research: 'Nghiên cứu khoa học',
  award: 'Giải thưởng',
  game: 'Trò chơi tương tác',
};

function createEmptyProjectDraft(): ProjectDraft {
  return {
    slug: '',
    category: 'ai_project',
    title: '',
    summary: '',
    contentMd: '',
    coverImageUrl: null,
    domainTagsText: '',
    year: new Date().getFullYear(),
    authorsText: '',
    venueOrCompetition: '',
    awardRank: '',
    repoUrl: '',
    demoOrPlayUrl: '',
    paperUrl: '',
    isFeatured: false,
    isPublished: true,
  };
}

function projectToDraft(project: ProjectRecord): ProjectDraft {
  return {
    id: project.id,
    slug: project.slug,
    category: project.category,
    title: project.title,
    summary: project.summary,
    contentMd: project.contentMd,
    coverImageUrl: project.coverImageUrl,
    domainTagsText: project.domainTags.join(', '),
    year: project.year,
    authorsText: project.authorsText ?? '',
    venueOrCompetition: project.venueOrCompetition ?? '',
    awardRank: project.awardRank ?? '',
    repoUrl: project.repoUrl ?? '',
    demoOrPlayUrl: project.demoOrPlayUrl ?? '',
    paperUrl: project.paperUrl ?? '',
    isFeatured: project.isFeatured,
    isPublished: project.isPublished,
  };
}

type ProjectEditorFormProps = {
  initialProjects: ProjectRecord[];
};

/**
 * Full CMS CRUD manager for AI Projects, Research, Awards, and Interactive Games.
 */
export function ProjectEditorForm({ initialProjects }: ProjectEditorFormProps) {
  const [projects, setProjects] = useState<ProjectRecord[]>(initialProjects);
  const [draft, setDraft] = useState<ProjectDraft>(() =>
    initialProjects[0] ? projectToDraft(initialProjects[0]) : createEmptyProjectDraft(),
  );
  const [categoryFilter, setCategoryFilter] = useState<'all' | ProjectCategory>('all');
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  const filteredProjects = projects.filter((item) =>
    categoryFilter === 'all' ? true : item.category === categoryFilter,
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (draft.category === 'game' && !draft.demoOrPlayUrl.trim()) {
      setFeedback({
        type: 'error',
        message: 'Game tương tác bắt buộc phải có liên kết chơi/demo (demoOrPlayUrl).',
      });
      return;
    }

    setIsSaving(true);
    try {
      const domainTags = draft.domainTagsText
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean);

      const payload = {
        slug: draft.slug.trim().toLowerCase(),
        category: draft.category,
        title: draft.title.trim(),
        summary: draft.summary.trim(),
        contentMd: draft.contentMd,
        coverImageUrl: draft.coverImageUrl,
        domainTags,
        year: Number(draft.year) || new Date().getFullYear(),
        authorsText: draft.authorsText.trim() || null,
        venueOrCompetition: draft.venueOrCompetition.trim() || null,
        awardRank: draft.awardRank.trim() || null,
        repoUrl: draft.repoUrl.trim() || null,
        demoOrPlayUrl: draft.demoOrPlayUrl.trim() || null,
        paperUrl: draft.paperUrl.trim() || null,
        isFeatured: draft.isFeatured,
        isPublished: draft.isPublished,
      };

      const isEditing = Boolean(draft.id);
      const endpoint = isEditing ? `/api/cms/projects/${draft.id}` : '/api/cms/projects';
      const response = await fetch(endpoint, {
        method: isEditing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const result = (await response.json()) as {
        ok?: boolean;
        project?: ProjectRecord;
        error?: string;
      };

      if (!response.ok || !result.ok || !result.project) {
        setFeedback({
          type: 'error',
          message: result.error ?? 'Không thể lưu dự án. Vui lòng kiểm tra lại.',
        });
        return;
      }

      const saved = result.project;
      setProjects((prev) => {
        const exists = prev.some((item) => item.id === saved.id);
        return exists ? prev.map((item) => (item.id === saved.id ? saved : item)) : [saved, ...prev];
      });
      setDraft(projectToDraft(saved));
      setFeedback({
        type: 'success',
        message: isEditing ? 'Đã cập nhật mục thành công.' : 'Đã tạo mục mới thành công.',
      });
    } catch {
      setFeedback({ type: 'error', message: 'Lỗi kết nối máy chủ khi lưu dự án.' });
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    if (!draft.id || isDeleting) return;
    if (!window.confirm(`Xác nhận xóa "${draft.title || draft.slug}"?`)) {
      return;
    }

    setIsDeleting(true);
    setFeedback(null);
    try {
      const response = await fetch(`/api/cms/projects/${draft.id}`, { method: 'DELETE' });
      const result = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !result.ok) {
        setFeedback({ type: 'error', message: result.error ?? 'Không thể xóa mục này.' });
        return;
      }

      const remaining = projects.filter((item) => item.id !== draft.id);
      setProjects(remaining);
      setDraft(remaining[0] ? projectToDraft(remaining[0]) : createEmptyProjectDraft());
      setFeedback({ type: 'success', message: 'Đã xóa mục thành công.' });
    } catch {
      setFeedback({ type: 'error', message: 'Lỗi kết nối khi xóa dự án.' });
    } finally {
      setIsDeleting(false);
    }
  }

  const showVenue = draft.category === 'research' || draft.category === 'award';
  const showAwardRank = draft.category === 'award';
  const showPaperUrl = draft.category === 'research' || draft.category === 'ai_project';

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Sidebar list */}
      <section className="space-y-4 lg:col-span-4">
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[var(--ink-primary)]">
              Danh mục ({projects.length})
            </h2>
            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setDraft(createEmptyProjectDraft());
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-3.5 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Tạo mới</span>
            </button>
          </div>

          <select
            aria-label="Lọc theo phân loại"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | ProjectCategory)}
            className={`${cmsInputClass} mb-3`}
          >
            <option value="all">Tất cả phân loại</option>
            <option value="ai_project">Dự án AI</option>
            <option value="research">Nghiên cứu khoa học</option>
            <option value="award">Giải thưởng</option>
            <option value="game">Trò chơi tương tác</option>
          </select>

          <div className="max-h-[540px] space-y-2 overflow-y-auto pr-1">
            {filteredProjects.map((project) => {
              const selected = draft.id === project.id;
              return (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => {
                    setFeedback(null);
                    setDraft(projectToDraft(project));
                  }}
                  className={`w-full rounded-xl border p-3 text-left transition-colors ${
                    selected
                      ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)]/50'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] hover:border-[var(--brand-primary)]'
                  }`}
                >
                  <p className="line-clamp-2 text-sm font-semibold text-[var(--ink-primary)]">
                    {project.title}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="rounded-full bg-[var(--bg-surface)] px-2 py-0.5 font-medium text-[var(--brand-primary-ink)] ring-1 ring-[var(--border-hairline)]">
                      {CATEGORY_LABELS[project.category]}
                    </span>
                    <span className="text-[var(--ink-secondary)]">{project.year}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-medium ${
                        project.isPublished
                          ? 'bg-[var(--status-success-soft)] text-[var(--status-success)]'
                          : 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)]'
                      }`}
                    >
                      {project.isPublished ? 'Đã xuất bản' : 'Bản nháp'}
                    </span>
                  </div>
                </button>
              );
            })}
            {filteredProjects.length === 0 ? (
              <p className="py-4 text-center text-sm text-[var(--ink-secondary)]">Chưa có mục nào.</p>
            ) : null}
          </div>
        </div>
      </section>

      {/* Editor Form */}
      <section className="lg:col-span-8">
        <form
          onSubmit={handleSubmit}
          className="space-y-6 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
            <div>
              <h2 className="text-lg font-bold text-[var(--ink-primary)]">
                {draft.id ? 'Chỉnh sửa mục trưng bày' : 'Thêm dự án / thành tích / trò chơi'}
              </h2>
              <p className="text-xs text-[var(--ink-secondary)]">
                Biểu mẫu tự điều chỉnh trường dữ liệu phù hợp theo từng nhóm nội dung.
              </p>
            </div>
            {draft.id ? (
              <button
                type="button"
                onClick={handleDelete}
                disabled={isDeleting}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--status-danger)]/30 bg-[var(--bg-surface)] px-3.5 text-sm font-medium text-[var(--status-danger)] hover:bg-[var(--status-danger-soft)] disabled:opacity-60"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>{isDeleting ? 'Đang xóa...' : 'Xóa'}</span>
              </button>
            ) : null}
          </div>

          {feedback ? (
            <div
              role="alert"
              className={`rounded-xl border px-4 py-3 text-sm font-medium ${
                feedback.type === 'success'
                  ? 'border-[var(--status-success)]/30 bg-[var(--status-success-soft)] text-[var(--status-success)]'
                  : 'border-[var(--status-danger)]/30 bg-[var(--status-danger-soft)] text-[var(--status-danger)]'
              }`}
            >
              {feedback.message}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">
                Phân loại (Category) *
              </label>
              <select
                value={draft.category}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    category: e.target.value as ProjectCategory,
                  }))
                }
                className={cmsInputClass}
              >
                <option value="ai_project">Dự án AI</option>
                <option value="research">Nghiên cứu khoa học</option>
                <option value="award">Giải thưởng</option>
                <option value="game">Trò chơi tương tác</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">
                Năm thực hiện *
              </label>
              <input
                type="number"
                min={2000}
                max={2100}
                required
                value={draft.year}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, year: Number(e.target.value) || 2026 }))
                }
                className={cmsInputClass}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">Tiêu đề *</label>
              <input
                type="text"
                required
                value={draft.title}
                onChange={(e) => {
                  const nextTitle = e.target.value;
                  setDraft((prev) => ({
                    ...prev,
                    title: nextTitle,
                    slug: prev.id || prev.slug ? prev.slug : toSlug(nextTitle),
                  }));
                }}
                placeholder="Tên dự án, bài báo, giải thưởng hoặc trò chơi"
                className={cmsInputClass}
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">Slug URL *</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={draft.slug}
                  onChange={(e) => setDraft((prev) => ({ ...prev, slug: e.target.value }))}
                  placeholder="du-an-uet-ai"
                  className={cmsInputClass}
                />
                <button
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, slug: toSlug(prev.title) }))}
                  className="min-h-[44px] shrink-0 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                >
                  Tạo slug
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">
                Thẻ lĩnh vực (phân tách dấu phẩy)
              </label>
              <input
                type="text"
                value={draft.domainTagsText}
                onChange={(e) => setDraft((prev) => ({ ...prev, domainTagsText: e.target.value }))}
                placeholder="Computer Vision, NLP, RL"
                className={cmsInputClass}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">
                Nhóm tác giả / Thành viên thực hiện
              </label>
              <input
                type="text"
                value={draft.authorsText}
                onChange={(e) => setDraft((prev) => ({ ...prev, authorsText: e.target.value }))}
                placeholder="VD: Nguyễn Văn A, Trần Thị B..."
                className={cmsInputClass}
              />
            </div>

            {showVenue ? (
              <div>
                <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">
                  {draft.category === 'research' ? 'Hội nghị / Tạp chí' : 'Tên cuộc thi / Giải'}
                </label>
                <input
                  type="text"
                  value={draft.venueOrCompetition}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, venueOrCompetition: e.target.value }))
                  }
                  placeholder={
                    draft.category === 'research'
                      ? 'VD: ACL / IEEE Access'
                      : 'VD: UET AI Hackathon 2026'
                  }
                  className={cmsInputClass}
                />
              </div>
            ) : null}

            {showAwardRank ? (
              <div>
                <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">
                  Thứ hạng / Giải thưởng
                </label>
                <input
                  type="text"
                  value={draft.awardRank}
                  onChange={(e) => setDraft((prev) => ({ ...prev, awardRank: e.target.value }))}
                  placeholder="VD: Giải Nhất / Top 3"
                  className={cmsInputClass}
                />
              </div>
            ) : null}

            <div>
              <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">
                {draft.category === 'game'
                  ? 'Liên kết chơi trò chơi / Demo * (Bắt buộc)'
                  : 'Liên kết Demo / Trải nghiệm'}
              </label>
              <input
                type="url"
                required={draft.category === 'game'}
                value={draft.demoOrPlayUrl}
                onChange={(e) => setDraft((prev) => ({ ...prev, demoOrPlayUrl: e.target.value }))}
                placeholder="https://..."
                className={cmsInputClass}
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">
                Liên kết mã nguồn (GitHub)
              </label>
              <input
                type="url"
                value={draft.repoUrl}
                onChange={(e) => setDraft((prev) => ({ ...prev, repoUrl: e.target.value }))}
                placeholder="https://github.com/..."
                className={cmsInputClass}
              />
            </div>

            {showPaperUrl ? (
              <div className="sm:col-span-2">
                <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">
                  Liên kết bài báo (Paper / arXiv)
                </label>
                <input
                  type="url"
                  value={draft.paperUrl}
                  onChange={(e) => setDraft((prev) => ({ ...prev, paperUrl: e.target.value }))}
                  placeholder="https://arxiv.org/abs/..."
                  className={cmsInputClass}
                />
              </div>
            ) : null}

            <div className="flex flex-wrap gap-6 sm:col-span-2">
              <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-medium text-[var(--ink-primary)]">
                <input
                  type="checkbox"
                  checked={draft.isPublished}
                  onChange={(e) => setDraft((prev) => ({ ...prev, isPublished: e.target.checked }))}
                  className="h-4 w-4 rounded border-[var(--border-strong)] text-[var(--brand-teal)]"
                />
                <span>Xuất bản công khai (Published)</span>
              </label>

              <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-medium text-[var(--ink-primary)]">
                <input
                  type="checkbox"
                  checked={draft.isFeatured}
                  onChange={(e) => setDraft((prev) => ({ ...prev, isFeatured: e.target.checked }))}
                  className="h-4 w-4 rounded border-[var(--border-strong)] text-[var(--brand-teal)]"
                />
                <span>Nổi bật trên Trang chủ</span>
              </label>
            </div>
          </div>

          <ImageUploader
            label="Ảnh bìa dự án"
            folder="projects"
            visibility="public"
            value={draft.coverImageUrl}
            onChange={(coverImageUrl) => setDraft((prev) => ({ ...prev, coverImageUrl }))}
          />

          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">Tóm tắt</label>
              <textarea
                rows={2}
                value={draft.summary}
                onChange={(e) => setDraft((prev) => ({ ...prev, summary: e.target.value }))}
                className={cmsTextareaClass}
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">
                Bài viết chi tiết (Markdown & LaTeX)
              </label>
              <textarea
                rows={8}
                value={draft.contentMd}
                onChange={(e) => setDraft((prev) => ({ ...prev, contentMd: e.target.value }))}
                className={`${cmsTextareaClass} font-mono text-xs`}
              />
            </div>
          </div>

          <div className="flex justify-end border-t border-[var(--border-hairline)] pt-4">
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>{isSaving ? 'Đang lưu...' : draft.id ? 'Cập nhật' : 'Tạo mới'}</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
