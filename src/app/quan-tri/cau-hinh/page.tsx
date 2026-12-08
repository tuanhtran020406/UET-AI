import { ClubConfigManager } from '@/components/cms/ClubConfigManager';
import {
  getClubSettings,
  listAllFaqsForCms,
  listAllOrgMembersForCms,
  listAllPartnersForCms,
} from '@/modules/club/repository';
import { safeListActiveClubMemberSummaries } from '@/modules/pages/data';

export const dynamic = 'force-dynamic';

export default async function QuanTriCauHinhPage() {
  const [settings, orgMembers, clubMembers, faqs, partners] = await Promise.all([
    getClubSettings(),
    listAllOrgMembersForCms().catch(() => []),
    safeListActiveClubMemberSummaries(),
    listAllFaqsForCms().catch(() => []),
    listAllPartnersForCms().catch(() => []),
  ]);

  return (
    <div className="space-y-4">
      <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
        <h1 className="text-xl font-bold text-[var(--ink-primary)]">
          Cấu hình CLB, Cơ cấu tổ chức, FAQ &amp; Đối tác
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
          Cập nhật thông tin hiển thị tại Trang chủ, trang Giới thiệu và trang Đối tác.
        </p>
      </div>
      <ClubConfigManager
        initialSettings={settings}
        initialOrgMembers={orgMembers}
        clubMembers={clubMembers}
        initialFaqs={faqs}
        initialPartners={partners}
      />
    </div>
  );
}
