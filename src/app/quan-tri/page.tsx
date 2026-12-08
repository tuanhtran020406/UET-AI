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
      <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
          Bảng điều khiển Biên tập (Editor CMS)
        </h1>
        <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">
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
              className="group flex flex-col justify-between rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-card-hover)]"
            >
              <div>
                <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-[6px] bg-[var(--brand-primary-soft)] text-[var(--brand-primary-ink)]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="text-base font-bold text-[var(--ink-primary)]">{card.title}</h2>
                <p className="mt-1 font-mono text-xs font-semibold tabular-nums text-[var(--brand-teal)]">
                  {card.count}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
                  {card.description}
                </p>
              </div>
              <div className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[var(--brand-teal)] group-hover:text-[var(--brand-teal-hover)]">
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
