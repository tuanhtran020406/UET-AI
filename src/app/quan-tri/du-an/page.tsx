import { ProjectEditorForm } from '@/components/cms/ProjectEditorForm';
import { listAllProjectsForCms } from '@/modules/projects/repository';

export const dynamic = 'force-dynamic';

export default async function QuanTriDuAnPage() {
  const initialProjects = await listAllProjectsForCms().catch(() => []);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
        <h1 className="text-xl font-bold text-[#1E293B]">
          Quản lý Dự án, Nghiên cứu, Giải thưởng & Trò chơi
        </h1>
        <p className="mt-1 text-sm text-[#475569]">
          Các mục được đánh dấu Xuất bản sẽ hiển thị trên trang công khai `/du-an`.
        </p>
      </div>
      <ProjectEditorForm initialProjects={initialProjects} />
    </div>
  );
}
