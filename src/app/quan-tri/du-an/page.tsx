import { ProjectEditorForm } from '@/components/cms/ProjectEditorForm';
import { listAllProjectsForCms } from '@/modules/projects/repository';

export const dynamic = 'force-dynamic';

export default async function QuanTriDuAnPage() {
  const initialProjects = await listAllProjectsForCms().catch(() => []);

  return (
    <div className="space-y-4">
      <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
        <h1 className="text-xl font-bold text-[var(--ink-primary)]">
          Quản lý Dự án, Nghiên cứu, Giải thưởng & Trò chơi
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
          Các mục được đánh dấu Xuất bản sẽ hiển thị trên trang công khai `/du-an`.
        </p>
      </div>
      <ProjectEditorForm initialProjects={initialProjects} />
    </div>
  );
}
