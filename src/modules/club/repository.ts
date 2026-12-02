import {
  cachedPublicRead,
  invalidateInternalCache,
  invalidatePublicCache,
} from '@/lib/cache/public-cache';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { resolveMediaUrl, type StorageAdminLike } from '@/modules/media/storage';
import {
  clubFaqUpsertSchema,
  clubOrgMemberUpsertSchema,
  partnerUpsertSchema,
  type ClubFaqPatchInput,
  type ClubFaqRecord,
  type ClubFaqUpsertInput,
  type ClubOrgGroupType,
  type ClubOrgMemberPatchInput,
  type ClubOrgMemberRecord,
  type ClubOrgMemberUpsertInput,
  type ClubPillar,
  type ClubSettingsRecord,
  type ClubSettingsUpdateInput,
  type ClubStat,
  type PartnerPatchInput,
  type PartnerRecord,
  type PartnerUpsertInput,
  type PartnershipModel,
} from '@/modules/club/schemas';

export class ClubNotFoundError extends Error {
  readonly status = 404 as const;

  constructor(message = 'Không tìm thấy dữ liệu CLB') {
    super(message);
    this.name = 'ClubNotFoundError';
  }
}

export class ClubValidationError extends Error {
  readonly status = 400 as const;

  constructor(message = 'Dữ liệu không hợp lệ') {
    super(message);
    this.name = 'ClubValidationError';
  }
}

export const DEFAULT_CLUB_SETTINGS: ClubSettingsRecord = {
  id: 1,
  heroTagline: 'UET AI — Nơi kết nối tư duy học thuật và năng lực thực chiến.',
  missionText:
    'Câu lạc bộ Trí tuệ Nhân tạo Trường Đại học Công nghệ (ĐHQGHN) là môi trường để sinh viên nghiên cứu khoa học bài bản, xây dựng sản phẩm AI thực tế và lan tỏa tri thức công nghệ tới cộng đồng.',
  pillars: [
    {
      title: 'Nghiên cứu',
      subtitle: 'Academic Research',
      description:
        'Đọc hiểu bài báo khoa học, thực hiện đề tài nghiên cứu AI/ML cùng giảng viên và công bố tại các hội nghị uy tín.',
    },
    {
      title: 'Thực chiến',
      subtitle: 'Applied Engineering',
      description:
        'Xây dựng ứng dụng AI hoàn chỉnh, phát triển trò chơi tương tác và chinh phục các cuộc thi Hackathon, AI Challenge.',
    },
    {
      title: 'Chia sẻ',
      subtitle: 'Community & Mentoring',
      description:
        'Tổ chức Workshop, Seminar chuyên môn và đồng hành định hướng lộ trình học tập cho thế hệ tân sinh viên UET.',
    },
  ],
  stats: [
    {
      label: 'Trụ cột hoạt động',
      value: '3',
      description: 'Nghiên cứu · Thực chiến · Chia sẻ',
    },
    {
      label: 'Đơn vị trực thuộc',
      value: 'UET - VNU',
      description: 'Trường Đại học Công nghệ, ĐHQGHN',
    },
    {
      label: 'Định hướng cốt lõi',
      value: 'AI Core',
      description: 'Học thuật vững chắc · Sản phẩm thực tế',
    },
  ],
  recruitmentEnabled: false,
  recruitmentTitle: 'Tuyển thành viên UET AI',
  recruitmentUrl: null,
  contactEmail: 'uetai@vnu.edu.vn',
  facebookUrl: null,
  githubUrl: null,
  linkedinUrl: null,
  youtubeUrl: null,
  addressText: 'Nhà E3, 144 Xuân Thủy, Cầu Giấy, Hà Nội',
  governingUnitText: 'Trường Đại học Công nghệ — Đại học Quốc gia Hà Nội (UET - VNU)',
  partnershipModels: [
    {
      title: 'Đồng hành Workshop & Tech Talk',
      description:
        'Phối hợp tổ chức tọa đàm chuyên môn, chia sẻ kinh nghiệm thực tế từ kỹ sư và chuyên gia AI.',
    },
    {
      title: 'Tài trợ Cuộc thi & Hackathon',
      description:
        'Đặt bài toán thực tế, bảo trợ chuyên môn và trao học bổng/giải thưởng cho các đội thi sinh viên.',
    },
    {
      title: 'Kết nối Nghiên cứu & Thực tập',
      description:
        'Giới thiệu dự án nghiên cứu ứng dụng và cơ hội thực tập kỹ sư AI/ML cho thành viên CLB.',
    },
  ],
  updatedAt: '2026-01-01T00:00:00.000Z',
};

export type OrgMemberPersistenceCreateData = Omit<ClubOrgMemberRecord, 'id'>;
export type OrgMemberPersistenceUpdateData = Partial<OrgMemberPersistenceCreateData>;

export type FaqPersistenceCreateData = Omit<ClubFaqRecord, 'id'>;
export type FaqPersistenceUpdateData = Partial<FaqPersistenceCreateData>;

export type PartnerPersistenceCreateData = Omit<PartnerRecord, 'id'>;
export type PartnerPersistenceUpdateData = Partial<PartnerPersistenceCreateData>;

export interface ClubRepo {
  getSettings(): Promise<ClubSettingsRecord | null>;
  updateSettings(input: ClubSettingsUpdateInput): Promise<ClubSettingsRecord>;
  listOrgMembers(): Promise<ClubOrgMemberRecord[]>;
  findOrgMemberById(id: string): Promise<ClubOrgMemberRecord | null>;
  createOrgMember(data: OrgMemberPersistenceCreateData): Promise<ClubOrgMemberRecord>;
  updateOrgMember(
    id: string,
    data: OrgMemberPersistenceUpdateData,
  ): Promise<ClubOrgMemberRecord | null>;
  deleteOrgMember(id: string): Promise<boolean>;
  listFaqs(): Promise<ClubFaqRecord[]>;
  findFaqById(id: string): Promise<ClubFaqRecord | null>;
  createFaq(data: FaqPersistenceCreateData): Promise<ClubFaqRecord>;
  updateFaq(id: string, data: FaqPersistenceUpdateData): Promise<ClubFaqRecord | null>;
  deleteFaq(id: string): Promise<boolean>;
  listPartners(): Promise<PartnerRecord[]>;
  findPartnerById(id: string): Promise<PartnerRecord | null>;
  createPartner(data: PartnerPersistenceCreateData): Promise<PartnerRecord>;
  updatePartner(id: string, data: PartnerPersistenceUpdateData): Promise<PartnerRecord | null>;
  deletePartner(id: string): Promise<boolean>;
}

export type ClubServiceDeps = {
  repo?: ClubRepo;
  storageClient?: StorageAdminLike;
};

type DbClubSettingsRow = {
  id: number;
  hero_tagline: string;
  mission_text: string;
  pillars_json: unknown;
  stats_json: unknown;
  recruitment_enabled: boolean;
  recruitment_title: string | null;
  recruitment_url: string | null;
  contact_email: string | null;
  facebook_url: string | null;
  github_url: string | null;
  linkedin_url: string | null;
  youtube_url: string | null;
  address_text: string | null;
  governing_unit_text: string | null;
  partnership_models_json: unknown;
  updated_at: string;
};

type DbOrgMemberRow = {
  id: string;
  full_name: string;
  role_title: string;
  group_type: ClubOrgGroupType;
  department_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  sort_order: number;
  is_active: boolean;
};

type DbFaqRow = {
  id: string;
  question: string;
  answer_md: string;
  sort_order: number;
  is_published: boolean;
};

type DbPartnerRow = {
  id: string;
  name: string;
  partner_type: string;
  logo_url: string | null;
  website_url: string | null;
  description: string | null;
  sort_order: number;
  is_active: boolean;
};

const CLUB_SETTINGS_COLUMNS = [
  'id',
  'hero_tagline',
  'mission_text',
  'pillars_json',
  'stats_json',
  'recruitment_enabled',
  'recruitment_title',
  'recruitment_url',
  'contact_email',
  'facebook_url',
  'github_url',
  'linkedin_url',
  'youtube_url',
  'address_text',
  'governing_unit_text',
  'partnership_models_json',
  'updated_at',
].join(', ');

const ORG_MEMBER_COLUMNS = [
  'id',
  'full_name',
  'role_title',
  'group_type',
  'department_name',
  'avatar_url',
  'bio',
  'sort_order',
  'is_active',
].join(', ');

const FAQ_COLUMNS = ['id', 'question', 'answer_md', 'sort_order', 'is_published'].join(', ');

const PARTNER_COLUMNS = [
  'id',
  'name',
  'partner_type',
  'logo_url',
  'website_url',
  'description',
  'sort_order',
  'is_active',
].join(', ');

function asObjectArray<T>(raw: unknown): T[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.filter((item): item is T => item !== null && typeof item === 'object');
}

function mapDbClubSettingsRow(row: DbClubSettingsRow): ClubSettingsRecord {
  const pillars = asObjectArray<ClubPillar>(row.pillars_json);
  const stats = asObjectArray<ClubStat>(row.stats_json);
  const partnershipModels = asObjectArray<PartnershipModel>(row.partnership_models_json);

  return {
    id: 1,
    heroTagline: row.hero_tagline || DEFAULT_CLUB_SETTINGS.heroTagline,
    missionText: row.mission_text || DEFAULT_CLUB_SETTINGS.missionText,
    pillars: pillars.length > 0 ? pillars : DEFAULT_CLUB_SETTINGS.pillars,
    stats,
    recruitmentEnabled: Boolean(row.recruitment_enabled),
    recruitmentTitle: row.recruitment_title,
    recruitmentUrl: row.recruitment_url,
    contactEmail: row.contact_email,
    facebookUrl: row.facebook_url,
    githubUrl: row.github_url,
    linkedinUrl: row.linkedin_url,
    youtubeUrl: row.youtube_url,
    addressText: row.address_text,
    governingUnitText: row.governing_unit_text,
    partnershipModels,
    updatedAt: row.updated_at,
  };
}

function mapDbOrgMemberRow(row: DbOrgMemberRow): ClubOrgMemberRecord {
  return {
    id: row.id,
    fullName: row.full_name,
    roleTitle: row.role_title,
    groupType: row.group_type,
    departmentName: row.department_name,
    avatarUrl: row.avatar_url,
    bio: row.bio,
    sortOrder: row.sort_order ?? 0,
    isActive: Boolean(row.is_active),
  };
}

function mapDbFaqRow(row: DbFaqRow): ClubFaqRecord {
  return {
    id: row.id,
    question: row.question,
    answerMd: row.answer_md,
    sortOrder: row.sort_order ?? 0,
    isPublished: Boolean(row.is_published),
  };
}

function mapDbPartnerRow(row: DbPartnerRow): PartnerRecord {
  return {
    id: row.id,
    name: row.name,
    partnerType: row.partner_type,
    logoUrl: row.logo_url,
    websiteUrl: row.website_url,
    description: row.description,
    sortOrder: row.sort_order ?? 0,
    isActive: Boolean(row.is_active),
  };
}

function isInvalidUuidError(error: { code?: string } | null): boolean {
  return error?.code === '22P02';
}

function isClubRepoInstance(value: unknown): value is ClubRepo {
  return (
    value !== null &&
    typeof value === 'object' &&
    'getSettings' in value &&
    typeof (value as ClubRepo).getSettings === 'function'
  );
}

function resolveClubDeps(repoOrDeps?: ClubRepo | ClubServiceDeps): {
  repo: ClubRepo;
  storageClient?: StorageAdminLike;
} {
  if (!repoOrDeps) {
    return { repo: createSupabaseClubRepo() };
  }
  if (isClubRepoInstance(repoOrDeps)) {
    return { repo: repoOrDeps };
  }
  return {
    repo: repoOrDeps.repo ?? createSupabaseClubRepo(),
    storageClient: repoOrDeps.storageClient,
  };
}

function tryResolvePublicClubDeps(repoOrDeps?: ClubRepo | ClubServiceDeps): {
  repo: ClubRepo | null;
  storageClient?: StorageAdminLike;
} {
  if (repoOrDeps) {
    if (isClubRepoInstance(repoOrDeps)) {
      return { repo: repoOrDeps };
    }
    if (repoOrDeps.repo) {
      return { repo: repoOrDeps.repo, storageClient: repoOrDeps.storageClient };
    }
  }

  try {
    return {
      repo: createSupabaseClubRepo(),
      storageClient: isClubRepoInstance(repoOrDeps) ? undefined : repoOrDeps?.storageClient,
    };
  } catch {
    return { repo: null };
  }
}

async function safeResolvePublicMediaUrl(
  refOrUrl: string | null,
  storageClient?: StorageAdminLike,
): Promise<string | null> {
  if (!refOrUrl) {
    return null;
  }
  try {
    return await resolveMediaUrl(refOrUrl, { allowInternal: false }, storageClient);
  } catch {
    return null;
  }
}

function mapClubSettingsPatchToDb(input: ClubSettingsUpdateInput): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  if (input.heroTagline !== undefined) payload.hero_tagline = input.heroTagline;
  if (input.missionText !== undefined) payload.mission_text = input.missionText;
  if (input.pillars !== undefined) payload.pillars_json = input.pillars;
  if (input.stats !== undefined) payload.stats_json = input.stats;
  if (input.recruitmentEnabled !== undefined) payload.recruitment_enabled = input.recruitmentEnabled;
  if (input.recruitmentTitle !== undefined) payload.recruitment_title = input.recruitmentTitle;
  if (input.recruitmentUrl !== undefined) payload.recruitment_url = input.recruitmentUrl;
  if (input.contactEmail !== undefined) payload.contact_email = input.contactEmail;
  if (input.facebookUrl !== undefined) payload.facebook_url = input.facebookUrl;
  if (input.githubUrl !== undefined) payload.github_url = input.githubUrl;
  if (input.linkedinUrl !== undefined) payload.linkedin_url = input.linkedinUrl;
  if (input.youtubeUrl !== undefined) payload.youtube_url = input.youtubeUrl;
  if (input.addressText !== undefined) payload.address_text = input.addressText;
  if (input.governingUnitText !== undefined) payload.governing_unit_text = input.governingUnitText;
  if (input.partnershipModels !== undefined) {
    payload.partnership_models_json = input.partnershipModels;
  }
  return payload;
}

/**
 * Creates a Supabase service-role repository for `club_settings`, `club_org_members`, `club_faqs`, and `partners`.
 */
export function createSupabaseClubRepo(): ClubRepo {
  const supabase = createSupabaseAdminClient();

  return {
    async getSettings(): Promise<ClubSettingsRecord | null> {
      const { data, error } = await supabase
        .from('club_settings')
        .select(CLUB_SETTINGS_COLUMNS)
        .eq('id', 1)
        .maybeSingle<DbClubSettingsRow>();

      if (error) {
        throw new Error(`Không thể tải cấu hình CLB: ${error.message}`);
      }

      return data ? mapDbClubSettingsRow(data) : null;
    },

    async updateSettings(input: ClubSettingsUpdateInput): Promise<ClubSettingsRecord> {
      const existing = await this.getSettings();
      const patchPayload = mapClubSettingsPatchToDb(input);

      if (!existing) {
        const defaultDbRow: Record<string, unknown> = {
          id: 1,
          hero_tagline: DEFAULT_CLUB_SETTINGS.heroTagline,
          mission_text: DEFAULT_CLUB_SETTINGS.missionText,
          pillars_json: DEFAULT_CLUB_SETTINGS.pillars,
          stats_json: DEFAULT_CLUB_SETTINGS.stats,
          recruitment_enabled: DEFAULT_CLUB_SETTINGS.recruitmentEnabled,
          recruitment_title: DEFAULT_CLUB_SETTINGS.recruitmentTitle,
          recruitment_url: DEFAULT_CLUB_SETTINGS.recruitmentUrl,
          contact_email: DEFAULT_CLUB_SETTINGS.contactEmail,
          facebook_url: DEFAULT_CLUB_SETTINGS.facebookUrl,
          github_url: DEFAULT_CLUB_SETTINGS.githubUrl,
          linkedin_url: DEFAULT_CLUB_SETTINGS.linkedinUrl,
          youtube_url: DEFAULT_CLUB_SETTINGS.youtubeUrl,
          address_text: DEFAULT_CLUB_SETTINGS.addressText,
          governing_unit_text: DEFAULT_CLUB_SETTINGS.governingUnitText,
          partnership_models_json: DEFAULT_CLUB_SETTINGS.partnershipModels,
          ...patchPayload,
        };

        const { data, error } = await supabase
          .from('club_settings')
          .upsert(defaultDbRow, { onConflict: 'id' })
          .select(CLUB_SETTINGS_COLUMNS)
          .single<DbClubSettingsRow>();

        if (error) {
          throw new Error(`Không thể lưu cấu hình CLB: ${error.message}`);
        }
        return mapDbClubSettingsRow(data);
      }

      if (Object.keys(patchPayload).length === 0) {
        return existing;
      }

      const { data, error } = await supabase
        .from('club_settings')
        .update(patchPayload)
        .eq('id', 1)
        .select(CLUB_SETTINGS_COLUMNS)
        .single<DbClubSettingsRow>();

      if (error) {
        throw new Error(`Không thể cập nhật cấu hình CLB: ${error.message}`);
      }

      return mapDbClubSettingsRow(data);
    },

    async listOrgMembers(): Promise<ClubOrgMemberRecord[]> {
      const { data, error } = await supabase
        .from('club_org_members')
        .select(ORG_MEMBER_COLUMNS)
        .order('sort_order', { ascending: true });

      if (error) {
        throw new Error(`Không thể tải danh sách cơ cấu tổ chức: ${error.message}`);
      }

      const rows = (data as unknown as DbOrgMemberRow[] | null) ?? [];
      return rows.map(mapDbOrgMemberRow);
    },

    async findOrgMemberById(id: string): Promise<ClubOrgMemberRecord | null> {
      const { data, error } = await supabase
        .from('club_org_members')
        .select(ORG_MEMBER_COLUMNS)
        .eq('id', id)
        .maybeSingle<DbOrgMemberRow>();

      if (error) {
        if (isInvalidUuidError(error)) {
          return null;
        }
        throw new Error(`Không thể tải thành viên tổ chức: ${error.message}`);
      }

      return data ? mapDbOrgMemberRow(data) : null;
    },

    async createOrgMember(input: OrgMemberPersistenceCreateData): Promise<ClubOrgMemberRecord> {
      const { data, error } = await supabase
        .from('club_org_members')
        .insert({
          full_name: input.fullName,
          role_title: input.roleTitle,
          group_type: input.groupType,
          department_name: input.departmentName,
          avatar_url: input.avatarUrl,
          bio: input.bio,
          sort_order: input.sortOrder,
          is_active: input.isActive,
        })
        .select(ORG_MEMBER_COLUMNS)
        .single<DbOrgMemberRow>();

      if (error) {
        throw new Error(`Không thể thêm nhân sự tổ chức: ${error.message}`);
      }

      return mapDbOrgMemberRow(data);
    },

    async updateOrgMember(
      id: string,
      input: OrgMemberPersistenceUpdateData,
    ): Promise<ClubOrgMemberRecord | null> {
      const patchPayload: Record<string, unknown> = {};
      if (input.fullName !== undefined) patchPayload.full_name = input.fullName;
      if (input.roleTitle !== undefined) patchPayload.role_title = input.roleTitle;
      if (input.groupType !== undefined) patchPayload.group_type = input.groupType;
      if (input.departmentName !== undefined) patchPayload.department_name = input.departmentName;
      if (input.avatarUrl !== undefined) patchPayload.avatar_url = input.avatarUrl;
      if (input.bio !== undefined) patchPayload.bio = input.bio;
      if (input.sortOrder !== undefined) patchPayload.sort_order = input.sortOrder;
      if (input.isActive !== undefined) patchPayload.is_active = input.isActive;

      if (Object.keys(patchPayload).length === 0) {
        return this.findOrgMemberById(id);
      }

      const { data, error } = await supabase
        .from('club_org_members')
        .update(patchPayload)
        .eq('id', id)
        .select(ORG_MEMBER_COLUMNS)
        .maybeSingle<DbOrgMemberRow>();

      if (error) {
        if (isInvalidUuidError(error)) {
          return null;
        }
        throw new Error(`Không thể cập nhật nhân sự tổ chức: ${error.message}`);
      }

      return data ? mapDbOrgMemberRow(data) : null;
    },

    async deleteOrgMember(id: string): Promise<boolean> {
      const { data, error } = await supabase
        .from('club_org_members')
        .delete()
        .eq('id', id)
        .select('id')
        .maybeSingle<{ id: string }>();

      if (error) {
        if (isInvalidUuidError(error)) {
          return false;
        }
        throw new Error(`Không thể xóa nhân sự tổ chức: ${error.message}`);
      }

      return Boolean(data);
    },

    async listFaqs(): Promise<ClubFaqRecord[]> {
      const { data, error } = await supabase
        .from('club_faqs')
        .select(FAQ_COLUMNS)
        .order('sort_order', { ascending: true });

      if (error) {
        throw new Error(`Không thể tải danh sách FAQ: ${error.message}`);
      }

      const rows = (data as unknown as DbFaqRow[] | null) ?? [];
      return rows.map(mapDbFaqRow);
    },

    async findFaqById(id: string): Promise<ClubFaqRecord | null> {
      const { data, error } = await supabase
        .from('club_faqs')
        .select(FAQ_COLUMNS)
        .eq('id', id)
        .maybeSingle<DbFaqRow>();

      if (error) {
        if (isInvalidUuidError(error)) {
          return null;
        }
        throw new Error(`Không thể tải chi tiết FAQ: ${error.message}`);
      }

      return data ? mapDbFaqRow(data) : null;
    },

    async createFaq(input: FaqPersistenceCreateData): Promise<ClubFaqRecord> {
      const { data, error } = await supabase
        .from('club_faqs')
        .insert({
          question: input.question,
          answer_md: input.answerMd,
          sort_order: input.sortOrder,
          is_published: input.isPublished,
        })
        .select(FAQ_COLUMNS)
        .single<DbFaqRow>();

      if (error) {
        throw new Error(`Không thể thêm FAQ: ${error.message}`);
      }

      return mapDbFaqRow(data);
    },

    async updateFaq(id: string, input: FaqPersistenceUpdateData): Promise<ClubFaqRecord | null> {
      const patchPayload: Record<string, unknown> = {};
      if (input.question !== undefined) patchPayload.question = input.question;
      if (input.answerMd !== undefined) patchPayload.answer_md = input.answerMd;
      if (input.sortOrder !== undefined) patchPayload.sort_order = input.sortOrder;
      if (input.isPublished !== undefined) patchPayload.is_published = input.isPublished;

      if (Object.keys(patchPayload).length === 0) {
        return this.findFaqById(id);
      }

      const { data, error } = await supabase
        .from('club_faqs')
        .update(patchPayload)
        .eq('id', id)
        .select(FAQ_COLUMNS)
        .maybeSingle<DbFaqRow>();

      if (error) {
        if (isInvalidUuidError(error)) {
          return null;
        }
        throw new Error(`Không thể cập nhật FAQ: ${error.message}`);
      }

      return data ? mapDbFaqRow(data) : null;
    },

    async deleteFaq(id: string): Promise<boolean> {
      const { data, error } = await supabase
        .from('club_faqs')
        .delete()
        .eq('id', id)
        .select('id')
        .maybeSingle<{ id: string }>();

      if (error) {
        if (isInvalidUuidError(error)) {
          return false;
        }
        throw new Error(`Không thể xóa FAQ: ${error.message}`);
      }

      return Boolean(data);
    },

    async listPartners(): Promise<PartnerRecord[]> {
      const { data, error } = await supabase
        .from('partners')
        .select(PARTNER_COLUMNS)
        .order('sort_order', { ascending: true });

      if (error) {
        throw new Error(`Không thể tải danh sách đối tác: ${error.message}`);
      }

      const rows = (data as unknown as DbPartnerRow[] | null) ?? [];
      return rows.map(mapDbPartnerRow);
    },

    async findPartnerById(id: string): Promise<PartnerRecord | null> {
      const { data, error } = await supabase
        .from('partners')
        .select(PARTNER_COLUMNS)
        .eq('id', id)
        .maybeSingle<DbPartnerRow>();

      if (error) {
        if (isInvalidUuidError(error)) {
          return null;
        }
        throw new Error(`Không thể tải chi tiết đối tác: ${error.message}`);
      }

      return data ? mapDbPartnerRow(data) : null;
    },

    async createPartner(input: PartnerPersistenceCreateData): Promise<PartnerRecord> {
      const { data, error } = await supabase
        .from('partners')
        .insert({
          name: input.name,
          partner_type: input.partnerType,
          logo_url: input.logoUrl,
          website_url: input.websiteUrl,
          description: input.description,
          sort_order: input.sortOrder,
          is_active: input.isActive,
        })
        .select(PARTNER_COLUMNS)
        .single<DbPartnerRow>();

      if (error) {
        throw new Error(`Không thể thêm đối tác: ${error.message}`);
      }

      return mapDbPartnerRow(data);
    },

    async updatePartner(
      id: string,
      input: PartnerPersistenceUpdateData,
    ): Promise<PartnerRecord | null> {
      const patchPayload: Record<string, unknown> = {};
      if (input.name !== undefined) patchPayload.name = input.name;
      if (input.partnerType !== undefined) patchPayload.partner_type = input.partnerType;
      if (input.logoUrl !== undefined) patchPayload.logo_url = input.logoUrl;
      if (input.websiteUrl !== undefined) patchPayload.website_url = input.websiteUrl;
      if (input.description !== undefined) patchPayload.description = input.description;
      if (input.sortOrder !== undefined) patchPayload.sort_order = input.sortOrder;
      if (input.isActive !== undefined) patchPayload.is_active = input.isActive;

      if (Object.keys(patchPayload).length === 0) {
        return this.findPartnerById(id);
      }

      const { data, error } = await supabase
        .from('partners')
        .update(patchPayload)
        .eq('id', id)
        .select(PARTNER_COLUMNS)
        .maybeSingle<DbPartnerRow>();

      if (error) {
        if (isInvalidUuidError(error)) {
          return null;
        }
        throw new Error(`Không thể cập nhật đối tác: ${error.message}`);
      }

      return data ? mapDbPartnerRow(data) : null;
    },

    async deletePartner(id: string): Promise<boolean> {
      const { data, error } = await supabase
        .from('partners')
        .delete()
        .eq('id', id)
        .select('id')
        .maybeSingle<{ id: string }>();

      if (error) {
        if (isInvalidUuidError(error)) {
          return false;
        }
        throw new Error(`Không thể xóa đối tác: ${error.message}`);
      }

      return Boolean(data);
    },
  };
}

/**
 * Fetches singleton `club_settings`, falling back to `DEFAULT_CLUB_SETTINGS` when the DB row
 * or Supabase environment variables are absent.
 */
export async function getClubSettings(
  repoOrDeps?: ClubRepo | ClubServiceDeps,
): Promise<ClubSettingsRecord> {
  const load = async (): Promise<ClubSettingsRecord> => {
    const { repo } = tryResolvePublicClubDeps(repoOrDeps);
    if (!repo) {
      return { ...DEFAULT_CLUB_SETTINGS };
    }

    try {
      const row = await repo.getSettings();
      return row ?? { ...DEFAULT_CLUB_SETTINGS };
    } catch {
      return { ...DEFAULT_CLUB_SETTINGS };
    }
  };

  if (repoOrDeps) {
    return load();
  }

  return cachedPublicRead(['public', 'club-settings'], 'club-settings', load);
}

/**
 * Updates singleton `club_settings` (`id = 1`) in the CMS.
 */
export async function updateClubSettings(
  input: ClubSettingsUpdateInput,
  repoOrDeps?: ClubRepo | ClubServiceDeps,
): Promise<ClubSettingsRecord> {
  const { repo } = resolveClubDeps(repoOrDeps);
  const updated = await repo.updateSettings(input);
  invalidatePublicCache('club-settings');
  return updated;
}

/**
 * Lists active org chart members sorted by `sortOrder` ascending, resolving public avatars.
 */
export async function listActiveOrgMembers(
  repoOrDeps?: ClubRepo | ClubServiceDeps,
): Promise<ClubOrgMemberRecord[]> {
  const load = async (): Promise<ClubOrgMemberRecord[]> => {
    const { repo, storageClient } = tryResolvePublicClubDeps(repoOrDeps);
    if (!repo) {
      return [];
    }

    let all: ClubOrgMemberRecord[];
    try {
      all = await repo.listOrgMembers();
    } catch {
      return [];
    }

    const active = all.filter((m) => m.isActive).sort((a, b) => a.sortOrder - b.sortOrder);
    return Promise.all(
      active.map(async (member) => ({
        ...member,
        avatarUrl: await safeResolvePublicMediaUrl(member.avatarUrl, storageClient),
      })),
    );
  };

  if (repoOrDeps) {
    return load();
  }

  return cachedPublicRead(['public', 'org-members'], 'org-members', load);
}

export async function listAllOrgMembersForCms(
  repoOrDeps?: ClubRepo | ClubServiceDeps,
): Promise<ClubOrgMemberRecord[]> {
  const { repo } = resolveClubDeps(repoOrDeps);
  const all = await repo.listOrgMembers();
  return [...all].sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function getOrgMemberForCms(
  id: string,
  repoOrDeps?: ClubRepo | ClubServiceDeps,
): Promise<ClubOrgMemberRecord | null> {
  const { repo } = resolveClubDeps(repoOrDeps);
  return repo.findOrgMemberById(id);
}

export async function upsertOrgMember(
  input: (ClubOrgMemberUpsertInput & { id?: string }) | (ClubOrgMemberPatchInput & { id: string }),
  repoOrDeps?: ClubRepo | ClubServiceDeps,
): Promise<ClubOrgMemberRecord> {
  const { repo } = resolveClubDeps(repoOrDeps);

  if (input.id) {
    const existing = await repo.findOrgMemberById(input.id);
    if (!existing) {
      throw new ClubNotFoundError('Không tìm thấy nhân sự tổ chức');
    }
    const updated = await repo.updateOrgMember(existing.id, {
      fullName: input.fullName,
      roleTitle: input.roleTitle,
      groupType: input.groupType,
      departmentName: input.departmentName,
      avatarUrl: input.avatarUrl,
      bio: input.bio,
      sortOrder: input.sortOrder,
      isActive: input.isActive,
    });
    if (!updated) {
      throw new ClubNotFoundError('Không tìm thấy nhân sự tổ chức');
    }
    invalidatePublicCache('org-members');
    invalidateInternalCache('internal-directory');
    return updated;
  }

  const parsed = clubOrgMemberUpsertSchema.parse(input);
  const created = await repo.createOrgMember({
    fullName: parsed.fullName,
    roleTitle: parsed.roleTitle,
    groupType: parsed.groupType,
    departmentName: parsed.departmentName ?? null,
    avatarUrl: parsed.avatarUrl ?? null,
    bio: parsed.bio ?? null,
    sortOrder: parsed.sortOrder,
    isActive: parsed.isActive,
  });
  invalidatePublicCache('org-members');
  invalidateInternalCache('internal-directory');
  return created;
}

export async function deleteOrgMember(
  id: string,
  repoOrDeps?: ClubRepo | ClubServiceDeps,
): Promise<boolean> {
  const { repo } = resolveClubDeps(repoOrDeps);
  const deleted = await repo.deleteOrgMember(id);
  if (deleted) {
    invalidatePublicCache('org-members');
    invalidateInternalCache('internal-directory');
  }
  return deleted;
}

/**
 * Lists published FAQs sorted by `sortOrder` ascending.
 */
export async function listPublishedFaqs(
  repoOrDeps?: ClubRepo | ClubServiceDeps,
): Promise<ClubFaqRecord[]> {
  const load = async (): Promise<ClubFaqRecord[]> => {
    const { repo } = tryResolvePublicClubDeps(repoOrDeps);
    if (!repo) {
      return [];
    }

    try {
      const all = await repo.listFaqs();
      return all.filter((faq) => faq.isPublished).sort((a, b) => a.sortOrder - b.sortOrder);
    } catch {
      return [];
    }
  };

  if (repoOrDeps) {
    return load();
  }

  return cachedPublicRead(['public', 'faqs'], 'faqs', load);
}

export async function listAllFaqsForCms(
  repoOrDeps?: ClubRepo | ClubServiceDeps,
): Promise<ClubFaqRecord[]> {
  const { repo } = resolveClubDeps(repoOrDeps);
  const all = await repo.listFaqs();
  return [...all].sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function getFaqForCms(
  id: string,
  repoOrDeps?: ClubRepo | ClubServiceDeps,
): Promise<ClubFaqRecord | null> {
  const { repo } = resolveClubDeps(repoOrDeps);
  return repo.findFaqById(id);
}

export async function upsertFaq(
  input: (ClubFaqUpsertInput & { id?: string }) | (ClubFaqPatchInput & { id: string }),
  repoOrDeps?: ClubRepo | ClubServiceDeps,
): Promise<ClubFaqRecord> {
  const { repo } = resolveClubDeps(repoOrDeps);

  if (input.id) {
    const existing = await repo.findFaqById(input.id);
    if (!existing) {
      throw new ClubNotFoundError('Không tìm thấy câu hỏi thường gặp');
    }
    const updated = await repo.updateFaq(existing.id, {
      question: input.question,
      answerMd: input.answerMd,
      sortOrder: input.sortOrder,
      isPublished: input.isPublished,
    });
    if (!updated) {
      throw new ClubNotFoundError('Không tìm thấy câu hỏi thường gặp');
    }
    invalidatePublicCache('faqs');
    return updated;
  }

  const parsed = clubFaqUpsertSchema.parse(input);
  const created = await repo.createFaq({
    question: parsed.question,
    answerMd: parsed.answerMd,
    sortOrder: parsed.sortOrder,
    isPublished: parsed.isPublished,
  });
  invalidatePublicCache('faqs');
  return created;
}

export async function deleteFaq(
  id: string,
  repoOrDeps?: ClubRepo | ClubServiceDeps,
): Promise<boolean> {
  const { repo } = resolveClubDeps(repoOrDeps);
  const deleted = await repo.deleteFaq(id);
  if (deleted) {
    invalidatePublicCache('faqs');
  }
  return deleted;
}

/**
 * Lists active partners sorted by `sortOrder` ascending, resolving public logos.
 */
export async function listActivePartners(
  repoOrDeps?: ClubRepo | ClubServiceDeps,
): Promise<PartnerRecord[]> {
  const load = async (): Promise<PartnerRecord[]> => {
    const { repo, storageClient } = tryResolvePublicClubDeps(repoOrDeps);
    if (!repo) {
      return [];
    }

    let all: PartnerRecord[];
    try {
      all = await repo.listPartners();
    } catch {
      return [];
    }

    const active = all.filter((p) => p.isActive).sort((a, b) => a.sortOrder - b.sortOrder);
    return Promise.all(
      active.map(async (partner) => ({
        ...partner,
        logoUrl: await safeResolvePublicMediaUrl(partner.logoUrl, storageClient),
      })),
    );
  };

  if (repoOrDeps) {
    return load();
  }

  return cachedPublicRead(['public', 'partners'], 'partners', load);
}

export async function listAllPartnersForCms(
  repoOrDeps?: ClubRepo | ClubServiceDeps,
): Promise<PartnerRecord[]> {
  const { repo } = resolveClubDeps(repoOrDeps);
  const all = await repo.listPartners();
  return [...all].sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function getPartnerForCms(
  id: string,
  repoOrDeps?: ClubRepo | ClubServiceDeps,
): Promise<PartnerRecord | null> {
  const { repo } = resolveClubDeps(repoOrDeps);
  return repo.findPartnerById(id);
}

export async function upsertPartner(
  input: (PartnerUpsertInput & { id?: string }) | (PartnerPatchInput & { id: string }),
  repoOrDeps?: ClubRepo | ClubServiceDeps,
): Promise<PartnerRecord> {
  const { repo } = resolveClubDeps(repoOrDeps);

  if (input.id) {
    const existing = await repo.findPartnerById(input.id);
    if (!existing) {
      throw new ClubNotFoundError('Không tìm thấy đối tác');
    }
    const updated = await repo.updatePartner(existing.id, {
      name: input.name,
      partnerType: input.partnerType,
      logoUrl: input.logoUrl,
      websiteUrl: input.websiteUrl,
      description: input.description,
      sortOrder: input.sortOrder,
      isActive: input.isActive,
    });
    if (!updated) {
      throw new ClubNotFoundError('Không tìm thấy đối tác');
    }
    invalidatePublicCache('partners');
    return updated;
  }

  const parsed = partnerUpsertSchema.parse(input);
  const created = await repo.createPartner({
    name: parsed.name,
    partnerType: parsed.partnerType,
    logoUrl: parsed.logoUrl ?? null,
    websiteUrl: parsed.websiteUrl ?? null,
    description: parsed.description ?? null,
    sortOrder: parsed.sortOrder,
    isActive: parsed.isActive,
  });
  invalidatePublicCache('partners');
  return created;
}

export async function deletePartner(
  id: string,
  repoOrDeps?: ClubRepo | ClubServiceDeps,
): Promise<boolean> {
  const { repo } = resolveClubDeps(repoOrDeps);
  const deleted = await repo.deletePartner(id);
  if (deleted) {
    invalidatePublicCache('partners');
  }
  return deleted;
}
