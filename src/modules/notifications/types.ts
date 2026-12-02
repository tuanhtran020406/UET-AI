import { z } from 'zod';

export type NotificationScope = 'public' | 'members' | 'active_members' | 'personal';

export type NotificationCategory =
  | 'event'
  | 'project'
  | 'partner'
  | 'club_intro'
  | 'logo_contest'
  | 'system';

export type EmitNotificationInput = {
  scope: NotificationScope;
  recipientMemberId?: string | null;
  category: NotificationCategory;
  title: string;
  body: string;
  href?: string | null;
  dedupeKey?: string | null;
  metadata?: Record<string, unknown>;
};

export type PortalNotificationRow = {
  id: string;
  scope: NotificationScope;
  recipient_member_id: string | null;
  category: NotificationCategory;
  title: string;
  body: string;
  href: string | null;
  dedupe_key: string | null;
  metadata_json: Record<string, unknown>;
  created_at: string;
  updated_at: string;
};

export type PortalNotificationDTO = {
  id: string;
  scope: NotificationScope;
  category: NotificationCategory;
  title: string;
  body: string;
  href: string | null;
  isRead: boolean;
  createdAt: string;
  updatedAt: string;
};

export type NotificationListResult = {
  viewerType: 'guest' | 'member';
  notifications: PortalNotificationDTO[];
  unreadCount: number;
};

export const markNotificationsReadSchema = z
  .object({
    notificationId: z.string().uuid('Mã thông báo không hợp lệ').optional(),
    all: z.boolean().optional(),
  })
  .refine((data) => Boolean(data.notificationId) || data.all === true, {
    message: 'Cần truyền notificationId hoặc all: true',
  });

export type MarkNotificationsReadInput = z.infer<typeof markNotificationsReadSchema>;
