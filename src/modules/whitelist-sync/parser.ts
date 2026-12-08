import type { MemberRole, MemberStatus } from '@/modules/auth/types';
import { normalizeMemberDepartment } from '@/modules/club/org-structure';

export type WhitelistSheetStatus = Extract<MemberStatus, 'active' | 'alumni'>;

export type ParsedWhitelistMember = {
  email: string;
  fullName: string;
  role: MemberRole;
  positionLabel: string | null;
  isBcn: boolean;
  department: string | null;
  cohortClassMajor: string | null;
  school: string | null;
  generation: string | null;
  status: WhitelistSheetStatus;
};

type HeaderColumnMap = {
  email: number;
  fullName: number;
  positionLabel: number;
  department: number;
  cohortClassMajor: number;
  school: number;
  generation: number;
  status: number;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeHeader(value: string | undefined): string {
  return (value ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ');
}

function emptyToNull(value: string | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed ? trimmed : null;
}

function resolveHeaderColumns(headerRow: string[]): HeaderColumnMap | null {
  const map: HeaderColumnMap = {
    email: -1,
    fullName: -1,
    positionLabel: -1,
    department: -1,
    cohortClassMajor: -1,
    school: -1,
    generation: -1,
    status: -1,
  };

  headerRow.forEach((cell, index) => {
    const normalized = normalizeHeader(cell);
    if (!normalized || normalized === 'stt') {
      return;
    }

    if (map.email === -1 && (normalized === 'email' || normalized === 'e-mail')) {
      map.email = index;
      return;
    }
    if (
      map.fullName === -1 &&
      (normalized === 'ho ten' ||
        normalized === 'ho va ten' ||
        normalized === 'full name' ||
        normalized === 'fullname' ||
        normalized === 'ten')
    ) {
      map.fullName = index;
      return;
    }
    if (
      map.positionLabel === -1 &&
      (normalized === 'chuc vu' ||
        normalized === 'chuc danh' ||
        normalized === 'position')
    ) {
      map.positionLabel = index;
      return;
    }
    if (
      map.department === -1 &&
      (normalized === 'ban' || normalized === 'ban/tieu ban' || normalized === 'department')
    ) {
      map.department = index;
      return;
    }
    if (
      map.cohortClassMajor === -1 &&
      (normalized === 'lop' ||
        normalized === 'class' ||
        normalized === 'khoa/lop' ||
        normalized === 'khoa lop' ||
        normalized === 'khoa, lop, nganh' ||
        normalized === 'lop/nganh')
    ) {
      map.cohortClassMajor = index;
      return;
    }
    if (
      map.school === -1 &&
      (normalized === 'truong' || normalized === 'school' || normalized === 'don vi')
    ) {
      map.school = index;
      return;
    }
    if (
      map.generation === -1 &&
      (normalized === 'khoa/gen' ||
        normalized === 'khoa' ||
        normalized === 'gen' ||
        normalized === 'generation')
    ) {
      map.generation = index;
      return;
    }
    if (map.status === -1 && (normalized === 'trang thai' || normalized === 'status')) {
      map.status = index;
    }
  });

  return map.email >= 0 ? map : null;
}

/**
 * Infers BCN operational flag (`is_bcn`) from Google Sheets `CHỨC VỤ` / `BAN` values.
 * Any non-empty position other than regular member/CTV/advisor (`Thành viên`, `Member`, `CTV`, `Cố vấn`)
 * defaults to `is_bcn = true`; Admin can still adjust `is_bcn` manually if needed.
 */
export function inferIsBcnFromPosition(
  positionLabel: string | null,
  rawDepartment?: string | null,
): boolean {
  const normalizedDepartment = normalizeHeader(rawDepartment ?? undefined);
  if (normalizedDepartment === 'bcn' || normalizedDepartment === 'ban chu nhiem') {
    return true;
  }

  const normalizedPosition = normalizeHeader(positionLabel ?? undefined);
  if (!normalizedPosition) {
    return false;
  }

  if (
    normalizedPosition === 'thanh vien' ||
    normalizedPosition.startsWith('thanh vien ') ||
    normalizedPosition === 'member' ||
    normalizedPosition === 'ctv' ||
    normalizedPosition === 'cong tac vien' ||
    normalizedPosition.includes('co van') ||
    normalizedPosition.includes('advisor')
  ) {
    return false;
  }

  return true;
}

function parseSheetStatus(rawStatus: string | undefined): WhitelistSheetStatus {
  const normalized = normalizeHeader(rawStatus);
  if (
    normalized === 'cuu thanh vien' ||
    normalized === 'da roi' ||
    normalized === 'alumni'
  ) {
    return 'alumni';
  }

  return 'active';
}

/**
 * Parses raw 2D Google Sheets rows into normalized, deduplicated member records.
 * Supports the canonical 7-column layout (`STT | EMAIL | HỌ VÀ TÊN | CHỨC VỤ | BAN | LỚP | TRƯỜNG`).
 * All synced rows default to `role = 'member'`; duplicate emails resolve with last-row-wins semantics.
 */
export function parseWhitelistRows(values: string[][]): ParsedWhitelistMember[] {
  if (!Array.isArray(values) || values.length < 2) {
    return [];
  }

  const headerRow = values[0];
  if (!Array.isArray(headerRow)) {
    return [];
  }

  const columns = resolveHeaderColumns(headerRow);
  if (!columns) {
    return [];
  }

  const deduped = new Map<string, ParsedWhitelistMember>();

  for (let i = 1; i < values.length; i += 1) {
    const row = values[i];
    if (!Array.isArray(row)) {
      continue;
    }

    const email = (row[columns.email] ?? '').trim().toLowerCase();
    if (!email || !EMAIL_PATTERN.test(email)) {
      continue;
    }

    const fullName = columns.fullName >= 0 ? (row[columns.fullName] ?? '').trim() : '';
    const positionLabel =
      columns.positionLabel >= 0 ? emptyToNull(row[columns.positionLabel]) : null;
    const rawDepartment = columns.department >= 0 ? emptyToNull(row[columns.department]) : null;
    const department = normalizeMemberDepartment(rawDepartment);
    const isBcn = inferIsBcnFromPosition(positionLabel, rawDepartment);
    const cohortClassMajor =
      columns.cohortClassMajor >= 0 ? emptyToNull(row[columns.cohortClassMajor]) : null;
    const school = columns.school >= 0 ? emptyToNull(row[columns.school]) : null;
    const generation = columns.generation >= 0 ? emptyToNull(row[columns.generation]) : null;
    const status = columns.status >= 0 ? parseSheetStatus(row[columns.status]) : 'active';

    deduped.set(email, {
      email,
      fullName,
      // Google Sheets rows always default to `member`; `editor` is granted explicitly by Admin.
      role: 'member',
      positionLabel,
      isBcn,
      department,
      cohortClassMajor,
      school,
      generation,
      status,
    });
  }

  return Array.from(deduped.values());
}
