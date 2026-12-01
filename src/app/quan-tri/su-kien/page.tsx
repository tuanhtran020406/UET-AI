import { EventEditorForm } from '@/components/cms/EventEditorForm';
import { getEventForCms, listEventsForCms } from '@/modules/events/repository';

export const dynamic = 'force-dynamic';

export default async function QuanTriSuKienPage() {
  const events = await listEventsForCms().catch(() => []);
  const firstFull = events[0] ? await getEventForCms(events[0].id).catch(() => null) : null;
  const initialEvents = firstFull ? [firstFull, ...events.slice(1)] : events;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
        <h1 className="text-xl font-bold text-[#1E293B]">Quản lý Sự kiện & Dynamic QR</h1>
        <p className="mt-1 text-sm text-[#475569]">
          Phân tách quyền Công khai / Nội bộ, tải ảnh WebP tự động và xuất mã QR theo dõi lượt đăng
          ký.
        </p>
      </div>
      <EventEditorForm
        initialEvents={initialEvents}
        initialHydratedEventId={firstFull ? firstFull.id : null}
      />
    </div>
  );
}
