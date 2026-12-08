'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Bell,
  Calendar,
  CheckCheck,
  Handshake,
  Info,
  RefreshCw,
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
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] bg-[var(--brand-teal-soft)] text-[var(--brand-teal)]">
          <Calendar className="h-4 w-4" aria-hidden="true" />
        </span>
      );
    case 'project':
      return (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] bg-[var(--brand-primary-soft)] text-[var(--brand-primary-ink)]">
          <Rocket className="h-4 w-4" aria-hidden="true" />
        </span>
      );
    case 'partner':
      return (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] bg-[var(--status-success-soft)] text-[var(--status-success)]">
          <Handshake className="h-4 w-4" aria-hidden="true" />
        </span>
      );
    case 'logo_contest':
      return (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] bg-[var(--accent-gold-soft)] text-[var(--accent-gold-ink)]">
          <Trophy className="h-4 w-4" aria-hidden="true" />
        </span>
      );
    case 'club_intro':
    case 'system':
    default:
      return (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]">
          <Info className="h-4 w-4" aria-hidden="true" />
        </span>
      );
  }
}

/**
 * Header notification bell popover supporting both logged-in member persistence
 * and guest `localStorage` tracking for public club updates, with explicit error/retry UI
 * and viewport-anchored mobile positioning.
 */
export function NotificationBell({ isMember }: NotificationBellProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const bellButtonRef = useRef<HTMLButtonElement | null>(null);
  const lastFetchedAtRef = useRef<number>(0);

  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [items, setItems] = useState<PortalNotificationDTO[]>([]);
  const [serverIsMember, setServerIsMember] = useState(isMember);

  useEffect(() => {
    setServerIsMember(isMember);
  }, [isMember]);

  const fetchNotifications = useCallback(async () => {
    lastFetchedAtRef.current = Date.now();
    setLoading(true);
    setFetchError(null);
    try {
      const response = await fetch('/api/notifications', {
        method: 'GET',
        cache: 'no-store',
      });
      if (!response.ok) {
        setFetchError('Không thể tải thông báo. Vui lòng thử lại.');
        return;
      }
      const data = (await response.json()) as {
        ok?: boolean;
        viewerType?: 'guest' | 'member';
        notifications?: PortalNotificationDTO[];
      };
      if (!data.ok || !Array.isArray(data.notifications)) {
        setFetchError('Dữ liệu thông báo không hợp lệ. Vui lòng thử lại.');
        return;
      }

      const isMemberSession = data.viewerType === 'member';
      setServerIsMember(isMemberSession);
      setItems(isMemberSession ? data.notifications : applyGuestReadState(data.notifications));
    } catch {
      setFetchError('Không thể kết nối máy chủ thông báo.');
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
        bellButtonRef.current?.focus();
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
      const previousItems = items;
      setFetchError(null);
      setItems((prev) => prev.map((item) => ({ ...item, isRead: true })));
      try {
        const response = await fetch('/api/notifications/read', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ all: true }),
        });
        if (!response.ok) {
          throw new Error(`Mark all read failed: ${response.status}`);
        }
      } catch {
        setItems(previousItems);
        setFetchError('Không thể đánh dấu tất cả đã đọc. Vui lòng thử lại.');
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

  function markItemRead(item: PortalNotificationDTO) {
    if (!item.isRead) {
      if (serverIsMember) {
        setFetchError(null);
        setItems((prev) =>
          prev.map((entry) => (entry.id === item.id ? { ...entry, isRead: true } : entry)),
        );
        void fetch('/api/notifications/read', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ notificationId: item.id }),
        })
          .then((response) => {
            if (!response.ok) {
              throw new Error(`Mark read failed: ${response.status}`);
            }
          })
          .catch(() => {
            setItems((prev) =>
              prev.map((entry) => (entry.id === item.id ? { ...entry, isRead: false } : entry)),
            );
            setFetchError('Không thể lưu trạng thái đã đọc. Vui lòng thử lại.');
          });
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
  }

  const bellLabel = unreadCount > 0 ? `Thông báo (${unreadCount} chưa đọc)` : 'Thông báo';

  return (
    <div ref={containerRef} className="md:relative">
      <button
        ref={bellButtonRef}
        type="button"
        onClick={handleToggleOpen}
        title={bellLabel}
        aria-label={bellLabel}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="relative inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 inline-flex min-h-[20px] min-w-[20px] items-center justify-center rounded-full bg-[var(--status-danger-badge-bg)] px-1 font-mono text-xs font-bold leading-none text-[var(--status-danger-badge-ink)]">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Danh sách thông báo"
          className="absolute inset-x-4 top-[calc(100%+8px)] z-50 w-auto max-w-none overflow-hidden rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-popover)] md:inset-x-auto md:right-0 md:top-[calc(100%+8px)] md:w-[380px]"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-4 py-3">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-[var(--ink-primary)]">Thông báo</h2>
              {unreadCount > 0 && (
                <span className="rounded-full bg-[var(--brand-primary-soft)] px-2 py-0.5 font-mono text-xs font-semibold text-[var(--brand-primary-ink)]">
                  {unreadCount} mới
                </span>
              )}
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-[6px] px-2.5 text-xs font-semibold text-[var(--brand-teal)] transition-colors hover:bg-[var(--brand-teal-soft)]"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Đánh dấu tất cả đã đọc</span>
              </button>
            )}
          </div>

          {fetchError && items.length > 0 ? (
            <div
              role="alert"
              className="flex items-center justify-between gap-2 border-b border-[var(--status-danger)]/30 bg-[var(--status-danger-soft)] px-4 py-2 text-xs text-[var(--status-danger)]"
            >
              <span>{fetchError}</span>
              <button
                type="button"
                onClick={() => void fetchNotifications()}
                className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1 rounded px-2 font-semibold underline"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                <span>Thử lại</span>
              </button>
            </div>
          ) : null}

          <div className="max-h-[calc(100dvh-10rem)] divide-y divide-[var(--border-hairline)] overflow-y-auto md:max-h-[420px]">
            {loading && items.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-[var(--ink-secondary)]">
                Đang tải thông báo...
              </div>
            ) : fetchError && items.length === 0 ? (
              <div role="alert" className="px-4 py-8 text-center">
                <AlertCircle
                  className="mx-auto mb-2 h-5 w-5 text-[var(--status-danger)]"
                  aria-hidden="true"
                />
                <p className="text-sm font-medium text-[var(--ink-primary)]">{fetchError}</p>
                <button
                  type="button"
                  onClick={() => void fetchNotifications()}
                  className="mt-3 inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--brand-primary)]"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Thử lại</span>
                </button>
              </div>
            ) : items.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-sm font-medium text-[var(--ink-primary)]">Chưa có thông báo mới nào</p>
                <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                  Các cập nhật về sự kiện, dự án, đối tác và cuộc thi sẽ hiện tại đây.
                </p>
              </div>
            ) : (
              items.map((item) => {
                const rowClass = `flex w-full cursor-pointer items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[var(--bg-subtle)] ${
                  item.isRead ? 'bg-[var(--bg-surface)]' : 'bg-[var(--brand-primary-soft)]/50'
                }`;
                const inner = (
                  <>
                    <CategoryBadge category={item.category} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={`text-sm leading-snug ${
                            item.isRead
                              ? 'font-medium text-[var(--ink-primary)]'
                              : 'font-bold text-[var(--ink-primary)]'
                          }`}
                        >
                          {item.title}
                        </p>
                        {!item.isRead && (
                          <span className="mt-1.5 inline-flex shrink-0 items-center">
                            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[var(--brand-teal)]" />
                            <span className="sr-only">Chưa đọc</span>
                          </span>
                        )}
                      </div>
                      <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-[var(--ink-secondary)]">
                        {item.body}
                      </p>
                      <p className="mt-1.5 font-mono text-xs font-medium text-[var(--ink-tertiary)]">
                        {formatRelativeTimeVi(item.updatedAt)}
                      </p>
                    </div>
                  </>
                );

                if (item.href && item.href.startsWith('/')) {
                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      onClick={() => markItemRead(item)}
                      className={rowClass}
                    >
                      {inner}
                    </Link>
                  );
                }

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => markItemRead(item)}
                    className={rowClass}
                  >
                    {inner}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
