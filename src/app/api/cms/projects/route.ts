import { createCmsCollectionHandlers } from '@/lib/cms/route-helpers';
import { listAllProjectsForCms, upsertProject } from '@/modules/projects/repository';
import { projectUpsertSchema } from '@/modules/projects/schemas';

export const { GET, POST } = createCmsCollectionHandlers({
  listKey: 'projects',
  itemKey: 'project',
  listAll: () => listAllProjectsForCms(),
  createSchema: projectUpsertSchema,
  createItem: (data) => upsertProject(data),
  messages: {
    listError: 'Lỗi hệ thống khi tải danh sách dự án CMS',
    createInvalid: 'Dữ liệu dự án không hợp lệ',
    createError: 'Lỗi hệ thống khi tạo dự án',
  },
});
