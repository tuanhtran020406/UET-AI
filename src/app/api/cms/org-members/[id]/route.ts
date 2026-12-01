import { createCmsItemHandlers } from '@/lib/cms/route-helpers';
import { deleteOrgMember, getOrgMemberForCms, upsertOrgMember } from '@/modules/club/repository';
import { clubOrgMemberPatchSchema } from '@/modules/club/schemas';

export const { GET, PATCH, DELETE } = createCmsItemHandlers({
  itemKey: 'orgMember',
  getById: (id) => getOrgMemberForCms(id),
  patchSchema: clubOrgMemberPatchSchema,
  updateItem: (data) => upsertOrgMember(data),
  deleteById: (id) => deleteOrgMember(id),
  messages: {
    notFound: 'Không tìm thấy nhân sự tổ chức',
    getError: 'Lỗi hệ thống khi tải chi tiết nhân sự tổ chức',
    patchInvalid: 'Dữ liệu cập nhật nhân sự tổ chức không hợp lệ',
    patchError: 'Lỗi hệ thống khi cập nhật nhân sự tổ chức',
    deleteError: 'Lỗi hệ thống khi xóa nhân sự tổ chức',
  },
});
