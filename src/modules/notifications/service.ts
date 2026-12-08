import type { CoreMemberSession } from '@/modules/auth/types';
import { createSupabaseNotificationRepository, type NotificationRepository } from './repository';
import {
  markNotificationsReadSchema,
  type EmitNotificationInput,
  type NotificationListResult,
  type NotificationScope,
  type PortalNotificationDTO,
  type PortalNotificationRow,
} from './types';

const DEFAULT_NOTIFICATION_LIMIT = 25;

/**
 * Resolves the notification visibility scopes allowed for the current viewer.
 */
export function getAllowedScopesForMember(member: CoreMemberSession | null): NotificationScope[] {
  if (!member || member.status === 'locked') {
    return [];
  }
  if (member.status === 'alumni') {
    return ['public', 'members', 'personal'];
  }
  return ['public', 'members', 'active_members', 'personal'];
}

function toNotificationDTO(row: PortalNotificationRow, isRead: boolean): PortalNotificationDTO {
  return {
    id: row.id,
    scope: row.scope,
    category: row.category,
    title: row.title,
    body: row.body,
    href: row.href,
    isRead,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export type NotificationServiceDeps = {
  getRepo?: () => NotificationRepository;
};

/**
 * Creates the Portal Notification domain service.
 */
export function createNotificationService(deps: NotificationServiceDeps = {}) {
  const getRepo = deps.getRepo ?? createSupabaseNotificationRepository;

  async function emit(input: EmitNotificationInput): Promise<PortalNotificationRow | null> {
    if (input.scope === 'personal' && !input.recipientMemberId) {
      throw new Error('Thông báo cá nhân bắt buộc phải có recipientMemberId');
    }

    return getRepo().upsertNotification({
      ...input,
      recipientMemberId: input.scope === 'personal' ? input.recipientMemberId : null,
    });
  }

  async function listForViewer(
    member: CoreMemberSession | null,
    limit: number = DEFAULT_NOTIFICATION_LIMIT,
    options?: { isAdmin?: boolean },
  ): Promise<NotificationListResult> {
    const isAdmin = Boolean(options?.isAdmin);
    const isActiveOrAlumniMember = member !== null && member.status !== 'locked';
    if (!isAdmin && !isActiveOrAlumniMember) {
      return {
        viewerType: 'guest',
        notifications: [],
        unreadCount: 0,
      };
    }

    const repo = getRepo();
    const viewerMemberId = isActiveOrAlumniMember ? member.userId : null;
    const scopes: NotificationScope[] = isActiveOrAlumniMember
      ? getAllowedScopesForMember(member)
      : ['public', 'members', 'active_members'];

    const rows = await repo.listForViewer({
      scopes,
      memberId: viewerMemberId,
      limit,
    });

    const visibleRows = rows.filter((row) => {
      if (!scopes.includes(row.scope)) return false;
      if (row.scope === 'personal') {
        return viewerMemberId !== null && row.recipient_member_id === viewerMemberId;
      }
      return true;
    });

    if (!viewerMemberId) {
      return {
        viewerType: 'member',
        notifications: visibleRows.map((row) => toNotificationDTO(row, false)),
        unreadCount: visibleRows.length,
      };
    }

    const readIds = await repo.listReadIds(
      viewerMemberId,
      visibleRows.map((row) => row.id),
    );
    const notifications = visibleRows.map((row) => toNotificationDTO(row, readIds.has(row.id)));
    const unreadCount = notifications.reduce((count, item) => count + (item.isRead ? 0 : 1), 0);

    return {
      viewerType: 'member',
      notifications,
      unreadCount,
    };
  }

  async function markRead(
    member: CoreMemberSession | null,
    rawInput: unknown,
  ): Promise<{ unreadCount: number }> {
    if (!member || member.status === 'locked') {
      return { unreadCount: 0 };
    }

    const parsed = markNotificationsReadSchema.parse(rawInput);
    const repo = getRepo();
    const current = await listForViewer(member, DEFAULT_NOTIFICATION_LIMIT);
    const visibleIds = new Set(current.notifications.map((n) => n.id));

    if (parsed.all) {
      const unreadIds = current.notifications.filter((n) => !n.isRead).map((n) => n.id);
      await repo.markAsRead(member.userId, unreadIds);
      return { unreadCount: 0 };
    }

    if (parsed.notificationId && visibleIds.has(parsed.notificationId)) {
      await repo.markAsRead(member.userId, [parsed.notificationId]);
      const remainingUnread = current.notifications.filter(
        (n) => !n.isRead && n.id !== parsed.notificationId,
      ).length;
      return { unreadCount: remainingUnread };
    }

    return { unreadCount: current.unreadCount };
  }

  return {
    emit,
    listForViewer,
    markRead,
  };
}

export const notificationService = createNotificationService();

/**
 * Best-effort notification emitter for CMS and Logo Contest side-effects.
 * Never throws or blocks primary request paths; skipped automatically under Vitest.
 */
export async function safeEmitNotification(input: EmitNotificationInput | null): Promise<void> {
  if (!input || process.env.VITEST) {
    return;
  }

  try {
    await notificationService.emit(input);
  } catch {
    // Non-blocking best-effort side-effect
  }
}
