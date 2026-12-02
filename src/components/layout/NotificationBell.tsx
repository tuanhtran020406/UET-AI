'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Bell,
  Calendar,
  CheckCheck,
  Handshake,
  Info,
  Rocket,
  Trophy,
} from 'lucide-react';
import type {
  NotificationCategory,
  PortalNotificationDTO,
} from '@/modules/notifications/types';

type NotificationBellProps = {
  isMember: boolean;
};

const GUEST_SEEN_AT_KEY = 'uet_ai_public_notif_seen_at';
const GUEST_READ_IDS_KEY = 'uet_ai_public_notif_read_ids';
const FOCUS_REFRESH_INTERVAL_MS = 30_000;

function readGuestSeenAt(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(GUEST_SEEN_AT_KEY);
    if (!raw) return 0;
    const ms = new Date(raw).getTime();
    return Number.isFinite(ms) ? ms : 0;
  } catch {
    return 0;
  }
}

function readGuestReadIds(): Set<string> {
  if (typeof window === 'undefined') return new Set<string>();
  try {
    const raw = window.localStorage.getItem(GUEST_READ_IDS_KEY);
    if (!raw) return new Set<string>();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((item): item is string => typeof item === 'string'))
      : new Set<string>();
  } catch {
    return new Set<string>();
  }
}

function writeGuestReadIds(ids: Set<string>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GUEST_READ_IDS_KEY, JSON.stringify(Array.from(ids).slice(-100)));
  } catch {
    // Ignore storage quota errors
  }
}

function writeGuestSeenAt(iso: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GUEST_SEEN_AT_KEY, iso);
  } catch {
    // Ignore storage quota errors
  }
}

function applyGuestReadState(items: PortalNotificationDTO[]): PortalNotificationDTO[] {
  const seenAtMs = readGuestSeenAt();
  const readIds = readGuestReadIds();
  return items.map((item) => {
    const updatedMs = new Date(item.updatedAt).getTime();
    const isSeenByTimestamp = seenAtMs > 0 && Number.isFinite(updatedMs) && updatedMs <= seenAtMs;
    return {
      ...item,
      isRead: item.isRead || isSeenByTimestamp || readIds.has(item.id),
    };
  });
}

function formatRelativeTimeVi(iso: string): string {
  const ms = new Date(iso).getTime();
  if (!Number.isFinite(ms)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Vừa xong';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} giờ trước`;
  const date = new Date(ms);
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}`;
}

function CategoryBadge({ category }: { category: NotificationCategory }) {
  switch (category) {
    case 'event':
      return (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-[#0284C7]">
          <Calendar className="h-4 w-4" aria-hidden="true" />
        </span>
      );
    case 'project':
      return (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
          <Rocket className="h-4 w-4" aria-hidden="true" />
        </span>
      );
    case 'partner':
      return (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
          <Handshake className="h-4 w-4" aria-hidden="true" />
        </span>
      );
    case 'logo_contest':
      return (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
          <Trophy className="h-4 w-4" aria-hidden="true" />
        </span>
      );
    case 'club_intro':
    case 'system':
    default:
      return (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-[#475569]">
          <Info className="h-4 w-4" aria-hidden="true" />
        </span>
      );
  }
}

/**
 * Header notification bell popover supporting both logged-in member persistence
 * and guest `localStorage` tracking for public club updates.
 */
export function NotificationBell({ isMember }: NotificationBellProps) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const lastFetchedAtRef = useRef<number>(0);

  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<PortalNotificationDTO[]>([]);
  const [serverIsMember, setServerIsMember] = useState(isMember);

  useEffect(() => {
    setServerIsMember(isMember);
  }, [isMember]);

  const fetchNotifications = useCallback(async () => {
    lastFetchedAtRef.current = Date.now();
    setLoading(true);
    try {
      const response = await fetch('/api/notifications', {
        method: 'GET',
        cache: 'no-store',
      });
      if (!response.ok) return;
      const data = (await response.json()) as {
        ok?: boolean;
        viewerType?: 'guest' | 'member';
        notifications?: PortalNotificationDTO[];
      };
      if (!data.ok || !Array.isArray(data.notifications)) return;

      const isMemberSession = data.viewerType === 'member';
      setServerIsMember(isMemberSession);
      setItems(isMemberSession ? data.notifications : applyGuestReadState(data.notifications));
    } catch {
      // Silent best-effort failure
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchNotifications();
  }, [fetchNotifications, isMember]);

  useEffect(() => {
    function handleFocus() {
      if (Date.now() - lastFetchedAtRef.current >= FOCUS_REFRESH_INTERVAL_MS) {
        void fetchNotifications();
      }
    }
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [fetchNotifications]);

  useEffect(() => {
    if (!open) return;

    function handleMouseDown(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const unreadCount = items.reduce((sum, item) => sum + (item.isRead ? 0 : 1), 0);

  function handleToggleOpen() {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) {
      void fetchNotifications();
    }
  }

  async function handleMarkAllRead() {
    if (unreadCount === 0) return;

    if (serverIsMember) {
      setItems((prev) => prev.map((item) => ({ ...item, isRead: true })));
      try {
        await fetch('/api/notifications/read', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ all: true }),
        });
      } catch {
        // Optimistic update kept
      }
      return;
    }

    const latestMs = items.reduce((max, item) => {
      const ms = new Date(item.updatedAt).getTime();
      return Number.isFinite(ms) && ms > max ? ms : max;
    }, Date.now());
    writeGuestSeenAt(new Date(latestMs).toISOString());
    const readIds = readGuestReadIds();
    for (const item of items) {
      readIds.add(item.id);
    }
    writeGuestReadIds(readIds);
    setItems((prev) => prev.map((item) => ({ ...item, isRead: true })));
  }

  async function handleSelectItem(item: PortalNotificationDTO) {
    if (!item.isRead) {
      if (serverIsMember) {
        setItems((prev) =>
          prev.map((entry) => (entry.id === item.id ? { ...entry, isRead: true } : entry)),
        );
        void fetch('/api/notifications/read', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ notificationId: item.id }),
        }).catch(() => undefined);
      } else {
        const readIds = readGuestReadIds();
        readIds.add(item.id);
        writeGuestReadIds(readIds);
        setItems((prev) =>
          prev.map((entry) => (entry.id === item.id ? { ...entry, isRead: true } : entry)),
        );
      }
    }

    setOpen(false);
    if (item.href && item.href.startsWith('/')) {
      router.push(item.href);
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggleOpen}
        aria-label="Thông báo"
        aria-expanded={open}
        aria-haspopup="dialog"
        className="relative inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] text-[#475569] transition-colors hover:border-[#0284C7] hover:bg-[#F8FAFC] hover:text-[#0284C7]"
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 inline-flex min-h-[20px] min-w-[20px] items-center justify-center rounded-full bg-rose-600 px-1 text-[11px] font-bold leading-none text-white shadow-sm">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Danh sách thông báo"
          className="absolute right-0 top-[calc(100%+8px)] z-50 w-[calc(100vw-2rem)] max-w-[380px] overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] shadow-lg"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] px-4 py-3">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-[#1E293B]">Thông báo</h2>
              {unreadCount > 0 && (
                <span className="rounded-full bg-[#E0F2FE] px-2 py-0.5 text-xs font-semibold text-[#0369A1]">
                  {unreadCount} mới
                </span>
              )}
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 text-xs font-semibold text-[#0284C7] transition-colors hover:bg-[#E0F2FE]"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Đánh dấu tất cả đã đọc</span>
              </button>
            )}
          </div>

          <div className="max-h-[420px] divide-y divide-[#E2E8F0] overflow-y-auto">
            {loading && items.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-[#475569]">
                Đang tải thông báo...
              </div>
            ) : items.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-sm font-medium text-[#1E293B]">Chưa có thông báo mới nào</p>
                <p className="mt-1 text-xs text-[#475569]">
                  Các cập nhật về sự kiện, dự án, đối tác và cuộc thi sẽ hiện tại đây.
                </p>
              </div>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void handleSelectItem(item)}
                  className={`flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[#F8FAFC] ${
                    item.isRead ? 'bg-[#FFFFFF]' : 'bg-[#F0F9FF]/60'
                  }`}
                >
                  <CategoryBadge category={item.category} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p
                        className={`text-sm leading-snug ${
                          item.isRead
                            ? 'font-medium text-[#1E293B]'
                            : 'font-bold text-[#0F172A]'
                        }`}
                      >
                        {item.title}
                      </p>
                      {!item.isRead && (
                        <span
                          aria-label="Chưa đọc"
                          className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#0284C7]"
                        />
                      )}
                    </div>
                    <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-[#475569]">
                      {item.body}
                    </p>
                    <p className="mt-1.5 text-[11px] font-medium text-[#64748B]">
                      {formatRelativeTimeVi(item.updatedAt)}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
