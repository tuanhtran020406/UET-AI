import { createCmsCollectionHandlers } from '@/lib/cms/route-helpers';
import { listAllOrgMembersForCms, upsertOrgMember } from '@/modules/club/repository';
import { clubOrgMemberUpsertSchema } from '@/modules/club/schemas';

export const { GET, POST } = createCmsCollectionHandlers({
  listKey: 'orgMembers',
  itemKey: 'orgMember',
  listAll: () => listAllOrgMembersForCms(),
  createSchema: clubOrgMemberUpsertSchema,
  createItem: (data) => upsertOrgMember(data),
  messages: {
    listError: 'Lỗi hệ thống khi tải danh sách cơ cấu tổ chức CMS',
    createInvalid: 'Dữ liệu nhân sự tổ chức không hợp lệ',
    createError: 'Lỗi hệ thống khi thêm nhân sự tổ chức',
  },
});
