import { createCmsItemHandlers } from '@/lib/cms/route-helpers';
import { deleteFaq, getFaqForCms, upsertFaq } from '@/modules/club/repository';
import { clubFaqPatchSchema } from '@/modules/club/schemas';

export const { GET, PATCH, DELETE } = createCmsItemHandlers({
  itemKey: 'faq',
  getById: (id) => getFaqForCms(id),
  patchSchema: clubFaqPatchSchema,
  updateItem: (data) => upsertFaq(data),
  deleteById: (id) => deleteFaq(id),
  messages: {
    notFound: 'Không tìm thấy câu hỏi thường gặp',
    getError: 'Lỗi hệ thống khi tải chi tiết FAQ',
    patchInvalid: 'Dữ liệu cập nhật FAQ không hợp lệ',
    patchError: 'Lỗi hệ thống khi cập nhật FAQ',
    deleteError: 'Lỗi hệ thống khi xóa FAQ',
  },
});
