import { z } from 'zod';
import {
  optionalHttpUrlField,
  optionalMediaRefField,
  optionalNullableString,
  optionalRelativeOrHttpUrlField,
} from '@/lib/validation/fields';

export type ClubPillar = {
  title: string;
  subtitle?: string | null;
  description: string;
  imageUrl?: string | null;
};

export type ClubStat = {
  label: string;
  value: string;
  description?: string | null;
};

export type PartnershipModel = {
  title: string;
  description: string;
};

export type ClubSettingsRecord = {
  id: 1;
  heroTagline: string;
  missionText: string;
  pillars: ClubPillar[];
  stats: ClubStat[];
  recruitmentEnabled: boolean;
  recruitmentTitle: string | null;
  recruitmentUrl: string | null;
  contactEmail: string | null;
  facebookUrl: string | null;
  githubUrl: string | null;
  linkedinUrl: string | null;
  youtubeUrl: string | null;
  addressText: string | null;
  governingUnitText: string | null;
  partnershipModels: PartnershipModel[];
  updatedAt: string;
};

export const CLUB_ORG_GROUP_TYPES = ['bcn', 'department', 'advisor'] as const;
export type ClubOrgGroupType = (typeof CLUB_ORG_GROUP_TYPES)[number];

export type ClubOrgMemberRecord = {
  id: string;
  fullName: string;
  roleTitle: string;
  groupType: ClubOrgGroupType;
  departmentName: string | null;
  avatarUrl: string | null;
  bio: string | null;
  sortOrder: number;
  isActive: boolean;
};

export type ClubFaqRecord = {
  id: string;
  question: string;
  answerMd: string;
  sortOrder: number;
  isPublished: boolean;
};

export type PartnerRecord = {
  id: string;
  name: string;
  partnerType: string;
  logoUrl: string | null;
  websiteUrl: string | null;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
};

export const clubPillarSchema = z.object({
  title: z.string().trim().min(1, 'Tên trụ cột không được để trống').max(120),
  subtitle: optionalNullableString(120),
  description: z.string().trim().min(1, 'Mô tả trụ cột không được để trống').max(500),
  imageUrl: optionalRelativeOrHttpUrlField(
    'Ảnh minh họa trụ cột phải là https://, http:// hoặc đường dẫn /...',
  ),
});

export const clubStatSchema = z.object({
  label: z.string().trim().min(1, 'Nhãn thống kê không được để trống').max(120),
  value: z.string().trim().min(1, 'Giá trị thống kê không được để trống').max(80),
  description: optionalNullableString(300),
});

export const partnershipModelSchema = z.object({
  title: z.string().trim().min(1, 'Tiêu đề mô hình hợp tác không được để trống').max(200),
  description: z.string().trim().min(1, 'Mô tả mô hình hợp tác không được để trống').max(600),
});

const optionalNullableEmail = z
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
    if (!z.string().email().safeParse(trimmed).success) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Email liên hệ không hợp lệ',
      });
      return z.NEVER;
    }
    return trimmed;
  });

export const clubSettingsSchema = z.object({
  heroTagline: z.string().trim().min(1, 'Tagline không được để trống').max(400),
  missionText: z.string().trim().min(1, 'Sứ mệnh không được để trống').max(2000),
  pillars: z.array(clubPillarSchema).max(10).default([]),
  stats: z.array(clubStatSchema).max(12).default([]),
  recruitmentEnabled: z.boolean().default(false),
  recruitmentTitle: optionalNullableString(200),
  recruitmentUrl: optionalRelativeOrHttpUrlField(
    'Liên kết tuyển thành viên phải là https://, http:// hoặc đường dẫn /...',
  ),
  contactEmail: optionalNullableEmail,
  facebookUrl: optionalHttpUrlField('Liên kết Facebook phải sử dụng http:// hoặc https://'),
  githubUrl: optionalHttpUrlField('Liên kết GitHub phải sử dụng http:// hoặc https://'),
  linkedinUrl: optionalHttpUrlField('Liên kết LinkedIn phải sử dụng http:// hoặc https://'),
  youtubeUrl: optionalHttpUrlField('Liên kết YouTube phải sử dụng http:// hoặc https://'),
  addressText: optionalNullableString(400),
  governingUnitText: optionalNullableString(400),
  partnershipModels: z.array(partnershipModelSchema).max(12).default([]),
});

export const clubSettingsUpdateSchema = clubSettingsSchema.partial();

export type ClubSettingsUpdateInput = z.infer<typeof clubSettingsUpdateSchema>;

export const clubOrgMemberUpsertSchema = z.object({
  fullName: z.string().trim().min(1, 'Họ tên không được để trống').max(150),
  roleTitle: z
    .string()
    .max(150, 'Chức danh không được vượt quá 150 ký tự')
    .nullable()
    .optional()
    .transform((value) => {
      const trimmed = value?.trim() ?? '';
      return trimmed.length > 0 ? trimmed : 'Thành viên';
    }),
  groupType: z.enum(CLUB_ORG_GROUP_TYPES),
  departmentName: optionalNullableString(150),
  avatarUrl: optionalMediaRefField('Ảnh đại diện không hợp lệ'),
  bio: optionalNullableString(2000),
  sortOrder: z.coerce.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
});

export const clubOrgMemberPatchSchema = clubOrgMemberUpsertSchema.partial();

export type ClubOrgMemberUpsertInput = z.infer<typeof clubOrgMemberUpsertSchema>;
export type ClubOrgMemberPatchInput = z.infer<typeof clubOrgMemberPatchSchema>;

export const clubFaqUpsertSchema = z.object({
  question: z.string().trim().min(1, 'Câu hỏi không được để trống').max(500),
  answerMd: z.string().trim().min(1, 'Nội dung trả lời không được để trống').max(10000),
  sortOrder: z.coerce.number().int().min(0).default(0),
  isPublished: z.boolean().default(true),
});

export const clubFaqPatchSchema = clubFaqUpsertSchema.partial();

export type ClubFaqUpsertInput = z.infer<typeof clubFaqUpsertSchema>;
export type ClubFaqPatchInput = z.infer<typeof clubFaqPatchSchema>;

export const partnerUpsertSchema = z.object({
  name: z.string().trim().min(1, 'Tên đối tác không được để trống').max(200),
  partnerType: z.string().trim().min(1).max(80).default('enterprise'),
  logoUrl: optionalMediaRefField('Logo đối tác không hợp lệ'),
  websiteUrl: optionalHttpUrlField('Website đối tác phải sử dụng http:// hoặc https://'),
  description: optionalNullableString(2000),
  sortOrder: z.coerce.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
});

export const partnerPatchSchema = partnerUpsertSchema.partial();

export type PartnerUpsertInput = z.infer<typeof partnerUpsertSchema>;
export type PartnerPatchInput = z.infer<typeof partnerPatchSchema>;
