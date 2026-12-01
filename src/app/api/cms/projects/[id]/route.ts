import { createCmsItemHandlers } from '@/lib/cms/route-helpers';
import { deleteProject, getProjectForCms, upsertProject } from '@/modules/projects/repository';
import { projectPatchSchema } from '@/modules/projects/schemas';

export const { GET, PATCH, DELETE } = createCmsItemHandlers({
  itemKey: 'project',
  getById: (id) => getProjectForCms(id),
  patchSchema: projectPatchSchema,
  updateItem: (data) => upsertProject(data),
  deleteById: (id) => deleteProject(id),
  messages: {
    notFound: 'Không tìm thấy dự án',
    getError: 'Lỗi hệ thống khi tải chi tiết dự án CMS',
    patchInvalid: 'Dữ liệu cập nhật dự án không hợp lệ',
    patchError: 'Lỗi hệ thống khi cập nhật dự án',
    deleteError: 'Lỗi hệ thống khi xóa dự án',
  },
});
