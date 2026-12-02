import { createCmsCollectionHandlers } from '@/lib/cms/route-helpers';
import { listAllPartnersForCms, upsertPartner } from '@/modules/club/repository';
import { partnerUpsertSchema } from '@/modules/club/schemas';
import { buildPartnerCreatedNotification } from '@/modules/notifications/copy';
import { safeEmitNotification } from '@/modules/notifications/service';

export const { GET, POST } = createCmsCollectionHandlers({
  listKey: 'partners',
  itemKey: 'partner',
  listAll: () => listAllPartnersForCms(),
  createSchema: partnerUpsertSchema,
  createItem: (data) => upsertPartner(data),
  onCreated: (partner) => {
    if (partner.isActive) {
      void safeEmitNotification(
        buildPartnerCreatedNotification({
          id: partner.id,
          name: partner.name,
        }),
      );
    }
  },
  messages: {
    listError: 'Lỗi hệ thống khi tải danh sách đối tác CMS',
    createInvalid: 'Dữ liệu đối tác không hợp lệ',
    createError: 'Lỗi hệ thống khi thêm đối tác',
  },
});
