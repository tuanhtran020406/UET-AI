import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import type {
  EmitNotificationInput,
  NotificationScope,
  PortalNotificationRow,
} from './types';

export interface NotificationRepository {
  upsertNotification(input: EmitNotificationInput): Promise<PortalNotificationRow | null>;
  listForViewer(params: {
    scopes: NotificationScope[];
    memberId: string | null;
    limit: number;
  }): Promise<PortalNotificationRow[]>;
  listReadIds(memberId: string, notificationIds: string[]): Promise<Set<string>>;
  markAsRead(memberId: string, notificationIds: string[]): Promise<void>;
}

function isMissingNotificationsSchemaError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  if (error.code === '42P01' || error.code === 'PGRST205') {
    return true;
  }
  const msg = error.message ?? '';
  return (
    /(does not exist|could not find the table)/i.test(msg) &&
    /(portal_notifications|portal_notification_reads)/i.test(msg)
  );
}

const NOTIFICATION_COLUMNS =
  'id, scope, recipient_member_id, category, title, body, href, dedupe_key, metadata_json, created_at, updated_at';

/**
 * Supabase service-role repository for portal notifications and per-member read receipts.
 * Gracefully degrades to no-op/empty if `0003_notifications.sql` has not been applied yet.
 */
export function createSupabaseNotificationRepository(): NotificationRepository {
  return {
    async upsertNotification(input) {
      const supabase = createSupabaseAdminClient();
      const nowIso = new Date().toISOString();
      const payload = {
        scope: input.scope,
        recipient_member_id: input.scope === 'personal' ? (input.recipientMemberId ?? null) : null,
        category: input.category,
        title: input.title,
        body: input.body,
        href: input.href ?? null,
        dedupe_key: input.dedupeKey ?? null,
        metadata_json: input.metadata ?? {},
        updated_at: nowIso,
      };

      const query = input.dedupeKey
        ? supabase
            .from('portal_notifications')
            .upsert(payload, { onConflict: 'dedupe_key' })
            .select(NOTIFICATION_COLUMNS)
            .single()
        : supabase
            .from('portal_notifications')
            .insert(payload)
            .select(NOTIFICATION_COLUMNS)
            .single();

      const { data, error } = await query;
      if (error) {
        if (isMissingNotificationsSchemaError(error)) {
          return null;
        }
        throw new Error(`Không thể lưu thông báo: ${error.message}`);
      }

      const row = data as PortalNotificationRow;

      // Reset read markers when a deduped notification updates (e.g., new vote count)
      if (input.dedupeKey) {
        let resetQuery = supabase
          .from('portal_notification_reads')
          .delete()
          .eq('notification_id', row.id);
        if (row.recipient_member_id) {
          resetQuery = resetQuery.eq('member_id', row.recipient_member_id);
        }
        const { error: resetError } = await resetQuery;
        if (resetError && !isMissingNotificationsSchemaError(resetError)) {
          throw new Error(`Không thể làm mới trạng thái đã đọc: ${resetError.message}`);
        }
      }

      return row;
    },

    async listForViewer({ scopes, memberId, limit }) {
      const supabase = createSupabaseAdminClient();
      const nonPersonalScopes = scopes.filter((scope) => scope !== 'personal');
      const includePersonal = scopes.includes('personal') && Boolean(memberId);

      const orParts: string[] = [];
      if (nonPersonalScopes.length > 0) {
        orParts.push(`scope.in.(${nonPersonalScopes.join(',')})`);
      }
      if (includePersonal && memberId) {
        orParts.push(`and(scope.eq.personal,recipient_member_id.eq.${memberId})`);
      }
      if (orParts.length === 0) {
        return [];
      }

      const { data, error } = await supabase
        .from('portal_notifications')
        .select(NOTIFICATION_COLUMNS)
        .or(orParts.join(','))
        .order('updated_at', { ascending: false })
        .limit(limit);

      if (error) {
        if (isMissingNotificationsSchemaError(error)) {
          return [];
        }
        throw new Error(`Không thể tải thông báo: ${error.message}`);
      }

      return (data ?? []) as PortalNotificationRow[];
    },

    async listReadIds(memberId, notificationIds) {
      if (notificationIds.length === 0) {
        return new Set<string>();
      }

      const supabase = createSupabaseAdminClient();
      const { data, error } = await supabase
        .from('portal_notification_reads')
        .select('notification_id')
        .eq('member_id', memberId)
        .in('notification_id', notificationIds);

      if (error) {
        if (isMissingNotificationsSchemaError(error)) {
          return new Set<string>();
        }
        throw new Error(`Không thể kiểm tra trạng thái đọc thông báo: ${error.message}`);
      }

      return new Set(
        ((data ?? []) as Array<{ notification_id: string }>).map((row) => row.notification_id),
      );
    },

    async markAsRead(memberId, notificationIds) {
      if (notificationIds.length === 0) {
        return;
      }

      const supabase = createSupabaseAdminClient();
      const nowIso = new Date().toISOString();
      const rows = notificationIds.map((notificationId) => ({
        notification_id: notificationId,
        member_id: memberId,
        read_at: nowIso,
      }));

      const { error } = await supabase
        .from('portal_notification_reads')
        .upsert(rows, { onConflict: 'notification_id,member_id' });

      if (error && !isMissingNotificationsSchemaError(error)) {
        throw new Error(`Không thể đánh dấu đã đọc: ${error.message}`);
      }
    },
  };
}
