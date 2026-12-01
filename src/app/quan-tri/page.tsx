import Link from 'next/link';
import { ArrowRight, Calendar, FolderGit2, Settings } from 'lucide-react';
import {
  listAllFaqsForCms,
  listAllOrgMembersForCms,
  listAllPartnersForCms,
} from '@/modules/club/repository';
import { listEventsForCms } from '@/modules/events/repository';
import { listAllProjectsForCms } from '@/modules/projects/repository';

export const dynamic = 'force-dynamic';

export default async function QuanTriOverviewPage() {
  const [events, projects, orgMembers, faqs, partners] = await Promise.all([
    listEventsForCms().catch(() => []),
    listAllProjectsForCms().catch(() => []),
    listAllOrgMembersForCms().catch(() => []),
    listAllFaqsForCms().catch(() => []),
    listAllPartnersForCms().catch(() => []),
  ]);

  const cards = [
    {
      title: 'Quản lý Sự kiện',
      count: `${events.length} sự kiện`,
      description: 'Tạo & cập nhật sự kiện công khai/nội bộ, lịch trình, Dynamic QR và thư viện Recap.',
      href: '/quan-tri/su-kien',
      icon: Calendar,
    },
    {
      title: 'Dự án & Trò chơi',
      count: `${projects.length} mục`,
      description: 'Quản lý Dự án AI, Nghiên cứu khoa học, Giải thưởng và Trò chơi tương tác.',
      href: '/quan-tri/du-an',
      icon: FolderGit2,
    },
    {
      title: 'Cấu hình CLB',
      count: `${orgMembers.length} nhân sự · ${faqs.length} FAQ · ${partners.length} đối tác`,
      description: 'Chỉnh sửa thông điệp trang chủ, banner tuyển thành viên, cơ cấu tổ chức và đối tác.',
      href: '/quan-tri/cau-hinh',
      icon: Settings,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6">
        <h1 className="text-2xl font-bold tracking-tight text-[#1E293B]">
          Bảng điều khiển Biên tập (Editor CMS)
        </h1>
        <p className="mt-1.5 text-sm text-[#475569]">
          Quản lý tập trung nội dung công khai và tài liệu sự kiện nội bộ của Câu lạc bộ UET AI.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.href}
              href={card.href}
              className="group flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5 transition-all hover:-translate-y-0.5 hover:border-sky-200 hover:shadow-sm"
            >
              <div>
                <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#E0F2FE] text-[#0284C7]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="text-base font-bold text-[#1E293B]">{card.title}</h2>
                <p className="mt-1 text-xs font-semibold text-[#0284C7]">{card.count}</p>
                <p className="mt-2 text-sm leading-relaxed text-[#475569]">{card.description}</p>
              </div>
              <div className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[#0284C7] group-hover:text-[#0369A1]">
                <span>Mở trình quản lý</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
