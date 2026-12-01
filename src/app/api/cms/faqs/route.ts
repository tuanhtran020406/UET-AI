import { createCmsCollectionHandlers } from '@/lib/cms/route-helpers';
import { listAllFaqsForCms, upsertFaq } from '@/modules/club/repository';
import { clubFaqUpsertSchema } from '@/modules/club/schemas';

export const { GET, POST } = createCmsCollectionHandlers({
  listKey: 'faqs',
  itemKey: 'faq',
  listAll: () => listAllFaqsForCms(),
  createSchema: clubFaqUpsertSchema,
  createItem: (data) => upsertFaq(data),
  messages: {
    listError: 'Lỗi hệ thống khi tải danh sách FAQ CMS',
    createInvalid: 'Dữ liệu FAQ không hợp lệ',
    createError: 'Lỗi hệ thống khi thêm FAQ',
  },
});
