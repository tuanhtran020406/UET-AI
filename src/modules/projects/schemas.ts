import { z } from 'zod';
import {
  optionalHttpUrlField,
  optionalMediaRefField,
  optionalNullableString,
} from '@/lib/validation/fields';

export const PROJECT_CATEGORIES = ['ai_project', 'research', 'award', 'game'] as const;

export type ProjectCategory = (typeof PROJECT_CATEGORIES)[number];

export type ProjectRecord = {
  id: string;
  slug: string;
  category: ProjectCategory;
  title: string;
  summary: string;
  contentMd: string;
  coverImageUrl: string | null;
  domainTags: string[];
  year: number;
  authorsText: string | null;
  venueOrCompetition: string | null;
  awardRank: string | null;
  repoUrl: string | null;
  demoOrPlayUrl: string | null;
  paperUrl: string | null;
  isFeatured: boolean;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
};

const projectSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'Slug dự án không được để trống')
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug chỉ được chứa chữ thường, số và dấu gạch nối');

const baseProjectObjectSchema = z.object({
  slug: projectSlugSchema,
  category: z.enum(PROJECT_CATEGORIES),
  title: z.string().trim().min(1, 'Tiêu đề dự án không được để trống').max(300),
  summary: z.string().trim().max(1000).default(''),
  contentMd: z.string().default(''),
  coverImageUrl: optionalMediaRefField('Ảnh bìa dự án không hợp lệ'),
  domainTags: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  year: z.coerce
    .number()
    .int('Năm thực hiện phải là số nguyên')
    .min(2000, 'Năm thực hiện không hợp lệ')
    .max(2100, 'Năm thực hiện không hợp lệ'),
  authorsText: optionalNullableString(500),
  venueOrCompetition: optionalNullableString(300),
  awardRank: optionalNullableString(200),
  repoUrl: optionalHttpUrlField('Liên kết mã nguồn phải sử dụng http:// hoặc https://'),
  demoOrPlayUrl: optionalHttpUrlField('Liên kết demo/trò chơi phải sử dụng http:// hoặc https://'),
  paperUrl: optionalHttpUrlField('Liên kết bài báo phải sử dụng http:// hoặc https://'),
  isFeatured: z.boolean().default(false),
  isPublished: z.boolean().default(false),
});

export const projectUpsertSchema = baseProjectObjectSchema.superRefine((data, ctx) => {
  if (data.category === 'game' && !data.demoOrPlayUrl) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['demoOrPlayUrl'],
      message: 'Game tương tác phải có liên kết chơi/demo (demoOrPlayUrl)',
    });
  }
});

export const projectPatchSchema = baseProjectObjectSchema
  .partial()
  .superRefine((data, ctx) => {
    if (data.category === 'game' && data.demoOrPlayUrl === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['demoOrPlayUrl'],
        message: 'Game tương tác phải có liên kết chơi/demo (demoOrPlayUrl)',
      });
    }
  });

export type ProjectUpsertInput = z.infer<typeof projectUpsertSchema>;
export type ProjectPatchInput = z.infer<typeof projectPatchSchema>;
