import { ClubConfigManager } from '@/components/cms/ClubConfigManager';
import {
  getClubSettings,
  listAllFaqsForCms,
  listAllOrgMembersForCms,
  listAllPartnersForCms,
} from '@/modules/club/repository';

export const dynamic = 'force-dynamic';

export default async function QuanTriCauHinhPage() {
  const [settings, orgMembers, faqs, partners] = await Promise.all([
    getClubSettings(),
    listAllOrgMembersForCms().catch(() => []),
    listAllFaqsForCms().catch(() => []),
    listAllPartnersForCms().catch(() => []),
  ]);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
        <h1 className="text-xl font-bold text-[#1E293B]">
          Cấu hình CLB, Cơ cấu tổ chức, FAQ & Đối tác
        </h1>
        <p className="mt-1 text-sm text-[#475569]">
          Cập nhật thông tin hiển thị tại Trang chủ, trang Giới thiệu và trang Đối tác.
        </p>
      </div>
      <ClubConfigManager
        initialSettings={settings}
        initialOrgMembers={orgMembers}
        initialFaqs={faqs}
        initialPartners={partners}
      />
    </div>
  );
}
