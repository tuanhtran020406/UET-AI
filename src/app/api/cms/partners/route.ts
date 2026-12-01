import { createCmsCollectionHandlers } from '@/lib/cms/route-helpers';
import { listAllPartnersForCms, upsertPartner } from '@/modules/club/repository';
import { partnerUpsertSchema } from '@/modules/club/schemas';

export const { GET, POST } = createCmsCollectionHandlers({
  listKey: 'partners',
  itemKey: 'partner',
  listAll: () => listAllPartnersForCms(),
  createSchema: partnerUpsertSchema,
  createItem: (data) => upsertPartner(data),
  messages: {
    listError: 'Lỗi hệ thống khi tải danh sách đối tác CMS',
    createInvalid: 'Dữ liệu đối tác không hợp lệ',
    createError: 'Lỗi hệ thống khi thêm đối tác',
  },
});
