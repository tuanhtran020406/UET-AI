import { createCmsItemHandlers } from '@/lib/cms/route-helpers';
import { deletePartner, getPartnerForCms, upsertPartner } from '@/modules/club/repository';
import { partnerPatchSchema } from '@/modules/club/schemas';

export const { GET, PATCH, DELETE } = createCmsItemHandlers({
  itemKey: 'partner',
  getById: (id) => getPartnerForCms(id),
  patchSchema: partnerPatchSchema,
  updateItem: (data) => upsertPartner(data),
  deleteById: (id) => deletePartner(id),
  messages: {
    notFound: 'Không tìm thấy đối tác',
    getError: 'Lỗi hệ thống khi tải chi tiết đối tác',
    patchInvalid: 'Dữ liệu cập nhật đối tác không hợp lệ',
    patchError: 'Lỗi hệ thống khi cập nhật đối tác',
    deleteError: 'Lỗi hệ thống khi xóa đối tác',
  },
});
