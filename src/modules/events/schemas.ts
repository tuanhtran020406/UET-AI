import { z } from 'zod';
import { INTERNAL_MEDIA_PREFIX, PUBLIC_MEDIA_PREFIX } from '@/modules/media/storage';

const SAFE_LOCAL_ORIGIN = 'https://uet-ai.local';

function hasControlOrBackslash(value: string): boolean {
  return /[\x00-\x1f\x7f\\]/.test(value);
}

/**
 * Validates an event registration URL.
 * Accepts `https://...`, `http://...`, or single-leading-slash `/events/...` paths.
 * Rejects protocol-relative URLs (`//...`), `javascript:`, `data:`, and backslashes.
 */
export function validateRegistrationUrl(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') {
    return null;
  }

  const trimmed = raw.trim();
  if (!trimmed || hasControlOrBackslash(trimmed)) {
    return null;
  }

  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
      return null;
    }

    const pathOnly = trimmed.split(/[?#]/)[0] ?? '';
    try {
      const decoded = decodeURIComponent(pathOnly);
      if (decoded.startsWith('//') || decoded.includes('\\')) {
        return null;
      }
      const parsed = new URL(trimmed, SAFE_LOCAL_ORIGIN);
      if (
        parsed.origin !== SAFE_LOCAL_ORIGIN ||
        parsed.pathname.startsWith('//') ||
        !(parsed.pathname === '/events' || parsed.pathname.startsWith('/events/'))
      ) {
        return null;
      }
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    } catch {
      return null;
    }
  }

  try {
    const parsed = new URL(trimmed);
    if ((parsed.protocol === 'https:' || parsed.protocol === 'http:') && parsed.hostname) {
      return trimmed;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Validates an external `http(s)://` URL (used for attached event resources).
 */
export function validateHttpUrl(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') {
    return null;
  }

  const trimmed = raw.trim();
  if (!trimmed || hasControlOrBackslash(trimmed)) {
    return null;
  }

  try {
    const parsed = new URL(trimmed);
    if ((parsed.protocol === 'https:' || parsed.protocol === 'http:') && parsed.hostname) {
      return trimmed;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Validates a media reference (`public-media:<path>`, `internal-media:<path>`) or `https://` URL.
 */
export function validateMediaRefOrHttpsUrl(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') {
    return null;
  }

  const trimmed = raw.trim();
  if (!trimmed || hasControlOrBackslash(trimmed)) {
    return null;
  }

  if (trimmed.startsWith(PUBLIC_MEDIA_PREFIX) || trimmed.startsWith(INTERNAL_MEDIA_PREFIX)) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' && parsed.hostname) {
      return trimmed;
    }
    return null;
  } catch {
    return null;
  }
}

const optionalNullableString = z
  .string()
  .nullable()
  .optional()
  .transform((val) => {
    if (val === undefined) {
      return undefined;
    }
    if (val === null) {
      return null;
    }
    const trimmed = val.trim();
    return trimmed ? trimmed : null;
  });

const optionalNullableIsoDatetime = z
  .string()
  .nullable()
  .optional()
  .transform((val, ctx) => {
    if (val === undefined) {
      return undefined;
    }
    if (val === null) {
      return null;
    }
    const trimmed = val.trim();
    if (!trimmed) {
      return null;
    }
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Thời gian không hợp lệ',
      });
      return z.NEVER;
    }
    return parsed.toISOString();
  });

const mediaRefField = z
  .string()
  .nullable()
  .optional()
  .transform((val, ctx) => {
    if (val === undefined) {
      return undefined;
    }
    if (val === null) {
      return null;
    }
    const trimmed = val.trim();
    if (!trimmed) {
      return null;
    }
    const validated = validateMediaRefOrHttpsUrl(trimmed);
    if (!validated) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Đường dẫn ảnh không hợp lệ',
      });
      return z.NEVER;
    }
    return validated;
  });

const registrationUrlField = z
  .string()
  .nullable()
  .optional()
  .transform((val, ctx) => {
    if (val === undefined) {
      return undefined;
    }
    if (val === null) {
      return null;
    }
    const trimmed = val.trim();
    if (!trimmed) {
      return null;
    }
    const validated = validateRegistrationUrl(trimmed);
    if (!validated) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Liên kết đăng ký phải là https://, http:// hoặc /events/...',
      });
      return z.NEVER;
    }
    return validated;
  });

export const eventSpeakerSchema = z.object({
  name: z.string().trim().min(1, 'Tên diễn giả không được để trống').max(150),
  role: optionalNullableString,
  organization: optionalNullableString,
  bio: optionalNullableString,
  avatarUrl: mediaRefField,
});

export const eventTimelineItemSchema = z.object({
  time: z.string().trim().min(1, 'Mốc thời gian không được để trống').max(100),
  title: z.string().trim().min(1, 'Tiêu đề lịch trình không được để trống').max(200),
  description: optionalNullableString,
});

export const eventResourceInputSchema = z.object({
  id: z.string().trim().min(1).optional(),
  title: z.string().trim().min(1, 'Tên tài nguyên không được để trống').max(200),
  resourceType: z
    .enum(['slides', 'photos', 'video', 'document', 'dataset', 'other'])
    .default('document'),
  url: z
    .string()
    .trim()
    .min(1, 'Liên kết tài nguyên không được để trống')
    .transform((val, ctx) => {
      const validated = validateHttpUrl(val);
      if (!validated) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Liên kết tài nguyên phải sử dụng giao thức http:// hoặc https://',
        });
        return z.NEVER;
      }
      return validated;
    }),
  visibility: z.enum(['public', 'internal']).default('public'),
  sortOrder: z.number().int().min(0).default(0),
});

const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'Slug sự kiện không được để trống')
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug chỉ được chứa chữ thường, số và dấu gạch nối');

const baseEventObjectSchema = z.object({
  slug: slugSchema,
  title: z.string().trim().min(1, 'Tiêu đề sự kiện không được để trống').max(300),
  summary: z.string().trim().max(1000).default(''),
  contentMd: z.string().default(''),
  coverImageUrl: mediaRefField,
  visibility: z.enum(['public', 'internal']).default('public'),
  lifecycleStatus: z.enum(['draft', 'open', 'ended']).default('draft'),
  eventType: z.string().trim().min(1).max(80).default('workshop'),
  tags: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  startAt: optionalNullableIsoDatetime,
  endAt: optionalNullableIsoDatetime,
  format: z.enum(['online', 'offline', 'hybrid']).default('offline'),
  location: optionalNullableString,
  registrationUrl: registrationUrlField,
  speakers: z.array(eventSpeakerSchema).max(30).default([]),
  timeline: z.array(eventTimelineItemSchema).max(50).default([]),
  recapMd: optionalNullableString,
  recapGallery: z
    .array(
      z.string().transform((val, ctx) => {
        const validated = validateMediaRefOrHttpsUrl(val);
        if (!validated) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Ảnh recap không hợp lệ',
          });
          return z.NEVER;
        }
        return validated;
      }),
    )
    .max(40)
    .default([]),
  isFeatured: z.boolean().default(false),
  resources: z.array(eventResourceInputSchema).max(50).optional(),
});

function validateDateRange(
  data: { startAt?: string | null; endAt?: string | null },
  ctx: z.RefinementCtx,
): void {
  if (data.startAt && data.endAt) {
    if (new Date(data.endAt).getTime() < new Date(data.startAt).getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endAt'],
        message: 'Thời gian kết thúc phải sau thời gian bắt đầu',
      });
    }
  }
}

export const eventUpsertSchema = baseEventObjectSchema.superRefine(validateDateRange);
export const eventPatchSchema = baseEventObjectSchema.partial().superRefine(validateDateRange);

export type EventUpsertInput = z.infer<typeof eventUpsertSchema>;
export type EventPatchInput = z.infer<typeof eventPatchSchema>;
