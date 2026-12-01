import type { MemberRole, MemberStatus } from '@/modules/auth/types';

export type WhitelistSheetStatus = Extract<MemberStatus, 'active' | 'alumni'>;

export type ParsedWhitelistMember = {
  email: string;
  fullName: string;
  role: MemberRole;
  department: string | null;
  generation: string | null;
  status: WhitelistSheetStatus;
};

type HeaderColumnMap = {
  email: number;
  fullName: number;
  role: number;
  department: number;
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
    role: -1,
    department: -1,
    generation: -1,
    status: -1,
  };

  headerRow.forEach((cell, index) => {
    const normalized = normalizeHeader(cell);
    if (!normalized) {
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
    if (map.role === -1 && (normalized === 'vai tro' || normalized === 'role')) {
      map.role = index;
      return;
    }
    if (map.department === -1 && (normalized === 'ban' || normalized === 'department')) {
      map.department = index;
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

function parseSheetRole(rawRole: string | undefined): MemberRole {
  const normalized = normalizeHeader(rawRole);
  if (
    normalized === 'editor' ||
    normalized === 'bien tap' ||
    normalized === 'bien tap vien'
  ) {
    return 'editor';
  }

  // Admin privileges can never be granted via Google Sheets.
  return 'member';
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
 * Duplicate emails are resolved with last-row-wins semantics.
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
    const role = columns.role >= 0 ? parseSheetRole(row[columns.role]) : 'member';
    const department = columns.department >= 0 ? emptyToNull(row[columns.department]) : null;
    const generation = columns.generation >= 0 ? emptyToNull(row[columns.generation]) : null;
    const status = columns.status >= 0 ? parseSheetStatus(row[columns.status]) : 'active';

    deduped.set(email, {
      email,
      fullName,
      role,
      department,
      generation,
      status,
    });
  }

  return Array.from(deduped.values());
}
