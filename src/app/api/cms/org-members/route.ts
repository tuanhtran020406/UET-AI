import { createCmsCollectionHandlers } from '@/lib/cms/route-helpers';
import { listAllOrgMembersForCms, upsertOrgMember } from '@/modules/club/repository';
import { clubOrgMemberUpsertSchema } from '@/modules/club/schemas';
import { buildOrgMemberAddedNotification } from '@/modules/notifications/copy';
import { safeEmitNotification } from '@/modules/notifications/service';

export const { GET, POST } = createCmsCollectionHandlers({
  listKey: 'orgMembers',
  itemKey: 'orgMember',
  listAll: () => listAllOrgMembersForCms(),
  createSchema: clubOrgMemberUpsertSchema,
  createItem: (data) => upsertOrgMember(data),
  onCreated: (orgMember) => {
    if (orgMember.isActive) {
      void safeEmitNotification(
        buildOrgMemberAddedNotification({
          id: orgMember.id,
          fullName: orgMember.fullName,
          roleTitle: orgMember.roleTitle,
        }),
      );
    }
  },
  messages: {
    listError: 'Lỗi hệ thống khi tải danh sách cơ cấu tổ chức CMS',
    createInvalid: 'Dữ liệu nhân sự tổ chức không hợp lệ',
    createError: 'Lỗi hệ thống khi thêm nhân sự tổ chức',
  },
});
