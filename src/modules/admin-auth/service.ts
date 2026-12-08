import { getServerEnv } from '@/lib/env';
import { invalidateInternalCache } from '@/lib/cache/public-cache';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import {
  decryptTotpSecret,
  encryptTotpSecret,
  generateRecoveryCodes,
  hashSecret,
  normalizeRecoveryCode,
  normalizeSecurityAnswer,
  verifySecret,
} from '@/modules/admin-auth/crypto';
import { createInMemoryRateLimiter, type LoginRateLimiter } from '@/modules/admin-auth/rate-limit';
import type { CoreAdminSession } from '@/modules/admin-auth/session';
import { verifyTotpCode } from '@/modules/admin-auth/totp';

export type SecurityQuestionRecord = {
  question: string;
  answerHash: string;
};

export type AdminAccountRecord = {
  id: string;
  username: string;
  passwordHash: string;
  isRoot: boolean;
  isActive: boolean;
  totpSecretEncrypted: string | null;
  totpEnabled: boolean;
  securityQuestions: SecurityQuestionRecord[] | null;
  createdAt: string;
  updatedAt: string;
};

export type AdminRecoveryCodeRecord = {
  id: string;
  adminId: string;
  codeHash: string;
  usedAt: string | null;
  createdAt: string;
};

export type PublicAdminAccount = {
  id: string;
  username: string;
  isRoot: boolean;
  isActive: boolean;
  totpEnabled: boolean;
  hasRecoveryQuestions: boolean;
  createdAt: string;
  updatedAt: string;
};

export interface AdminAccountRepo {
  findByUsername(username: string): Promise<AdminAccountRecord | null>;
  findById(id: string): Promise<AdminAccountRecord | null>;
  findRootAdmin(): Promise<AdminAccountRecord | null>;
  listAdmins(): Promise<AdminAccountRecord[]>;
  createAdmin(input: {
    username: string;
    passwordHash: string;
    isRoot?: boolean;
    isActive?: boolean;
    securityQuestions?: SecurityQuestionRecord[] | null;
  }): Promise<AdminAccountRecord>;
  updateAdmin(
    id: string,
    patch: Partial<
      Pick<
        AdminAccountRecord,
        'passwordHash' | 'isActive' | 'totpSecretEncrypted' | 'totpEnabled' | 'securityQuestions'
      >
    >,
  ): Promise<AdminAccountRecord>;
  deleteAdmin(id: string): Promise<void>;
  listUnusedRecoveryCodes(adminId: string): Promise<AdminRecoveryCodeRecord[]>;
  markRecoveryCodeUsed(codeId: string, usedAt: string): Promise<boolean>;
  replaceRecoveryCodes(adminId: string, codeHashes: string[]): Promise<void>;
}

/**
 * Error thrown by admin authentication and privilege guard operations with HTTP status metadata.
 */
export class AdminAuthError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'AdminAuthError';
    this.status = status;
    this.code = code;
  }
}

type DbAdminAccountRow = {
  id: string;
  username: string;
  password_hash: string;
  is_root: boolean;
  is_active: boolean;
  totp_secret_encrypted: string | null;
  totp_enabled: boolean;
  security_questions_json: SecurityQuestionRecord[] | null;
  created_at: string;
  updated_at: string;
};

type DbRecoveryCodeRow = {
  id: string;
  admin_id: string;
  code_hash: string;
  used_at: string | null;
  created_at: string;
};

function mapAdminRow(row: DbAdminAccountRow): AdminAccountRecord {
  return {
    id: row.id,
    username: row.username,
    passwordHash: row.password_hash,
    isRoot: row.is_root,
    isActive: row.is_active,
    totpSecretEncrypted: row.totp_secret_encrypted,
    totpEnabled: row.totp_enabled,
    securityQuestions: Array.isArray(row.security_questions_json)
      ? row.security_questions_json
      : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapRecoveryRow(row: DbRecoveryCodeRow): AdminRecoveryCodeRecord {
  return {
    id: row.id,
    adminId: row.admin_id,
    codeHash: row.code_hash,
    usedAt: row.used_at,
    createdAt: row.created_at,
  };
}

function toPublicAdminAccount(account: AdminAccountRecord): PublicAdminAccount {
  return {
    id: account.id,
    username: account.username,
    isRoot: account.isRoot,
    isActive: account.isActive,
    totpEnabled: account.totpEnabled,
    hasRecoveryQuestions:
      Array.isArray(account.securityQuestions) && account.securityQuestions.length === 3,
    createdAt: account.createdAt,
    updatedAt: account.updatedAt,
  };
}

/**
 * Creates a Supabase service-role implementation of `AdminAccountRepo`.
 */
export function createSupabaseAdminAccountRepo(): AdminAccountRepo {
  const supabase = createSupabaseAdminClient();

  return {
    async findByUsername(username) {
      const { data, error } = await supabase
        .from('admin_accounts')
        .select('*')
        .eq('username', username)
        .maybeSingle();

      if (error) {
        throw new Error(`Failed to fetch admin account by username: ${error.message}`);
      }
      return data ? mapAdminRow(data as DbAdminAccountRow) : null;
    },

    async findById(id) {
      const { data, error } = await supabase
        .from('admin_accounts')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (error) {
        throw new Error(`Failed to fetch admin account by id: ${error.message}`);
      }
      return data ? mapAdminRow(data as DbAdminAccountRow) : null;
    },

    async findRootAdmin() {
      const { data, error } = await supabase
        .from('admin_accounts')
        .select('*')
        .eq('is_root', true)
        .maybeSingle();

      if (error) {
        throw new Error(`Failed to fetch root admin account: ${error.message}`);
      }
      return data ? mapAdminRow(data as DbAdminAccountRow) : null;
    },

    async listAdmins() {
      const { data, error } = await supabase
        .from('admin_accounts')
        .select('*')
        .order('is_root', { ascending: false })
        .order('created_at', { ascending: true });

      if (error) {
        throw new Error(`Failed to list admin accounts: ${error.message}`);
      }
      return ((data ?? []) as DbAdminAccountRow[]).map(mapAdminRow);
    },

    async createAdmin(input) {
      const { data, error } = await supabase
        .from('admin_accounts')
        .insert({
          username: input.username,
          password_hash: input.passwordHash,
          is_root: input.isRoot ?? false,
          is_active: input.isActive ?? true,
          security_questions_json: input.securityQuestions ?? null,
        })
        .select('*')
        .single();

      if (error) {
        throw new Error(`Failed to create admin account: ${error.message}`);
      }
      invalidateInternalCache('admin-auth');
      return mapAdminRow(data as DbAdminAccountRow);
    },

    async updateAdmin(id, patch) {
      const dbPatch: Record<string, unknown> = {};
      if (patch.passwordHash !== undefined) dbPatch.password_hash = patch.passwordHash;
      if (patch.isActive !== undefined) dbPatch.is_active = patch.isActive;
      if (patch.totpSecretEncrypted !== undefined) {
        dbPatch.totp_secret_encrypted = patch.totpSecretEncrypted;
      }
      if (patch.totpEnabled !== undefined) dbPatch.totp_enabled = patch.totpEnabled;
      if (patch.securityQuestions !== undefined) {
        dbPatch.security_questions_json = patch.securityQuestions;
      }

      const { data, error } = await supabase
        .from('admin_accounts')
        .update(dbPatch)
        .eq('id', id)
        .select('*')
        .single();

      if (error) {
        throw new Error(`Failed to update admin account: ${error.message}`);
      }
      invalidateInternalCache('admin-auth');
      return mapAdminRow(data as DbAdminAccountRow);
    },

    async deleteAdmin(id) {
      const { error } = await supabase.from('admin_accounts').delete().eq('id', id);
      if (error) {
        throw new Error(`Failed to delete admin account: ${error.message}`);
      }
      invalidateInternalCache('admin-auth');
    },

    async listUnusedRecoveryCodes(adminId) {
      const { data, error } = await supabase
        .from('admin_recovery_codes')
        .select('*')
        .eq('admin_id', adminId)
        .is('used_at', null)
        .order('created_at', { ascending: true });

      if (error) {
        throw new Error(`Failed to fetch recovery codes: ${error.message}`);
      }
      return ((data ?? []) as DbRecoveryCodeRow[]).map(mapRecoveryRow);
    },

    async markRecoveryCodeUsed(codeId, usedAt) {
      // Conditional update ensures single-use enforcement even under concurrent requests.
      const { data, error } = await supabase
        .from('admin_recovery_codes')
        .update({ used_at: usedAt })
        .eq('id', codeId)
        .is('used_at', null)
        .select('id');

      if (error) {
        throw new Error(`Failed to mark recovery code used: ${error.message}`);
      }
      return Array.isArray(data) && data.length === 1;
    },

    async replaceRecoveryCodes(adminId, codeHashes) {
      let insertedIds: string[] = [];
      if (codeHashes.length > 0) {
        const rows = codeHashes.map((codeHash) => ({
          admin_id: adminId,
          code_hash: codeHash,
        }));
        const { data: insertedRows, error: insertError } = await supabase
          .from('admin_recovery_codes')
          .insert(rows)
          .select('id');
        if (insertError) {
          throw new Error(`Failed to insert recovery codes: ${insertError.message}`);
        }
        insertedIds = ((insertedRows ?? []) as Array<{ id: string }>).map((row) => row.id);
      }

      let deleteQuery = supabase.from('admin_recovery_codes').delete().eq('admin_id', adminId);
      if (insertedIds.length > 0) {
        const quotedIds = insertedIds.map((id) => `"${id}"`).join(',');
        deleteQuery = deleteQuery.not('id', 'in', `(${quotedIds})`);
      }

      const { error: deleteError } = await deleteQuery;
      if (deleteError) {
        throw new Error(`Failed to clear old recovery codes: ${deleteError.message}`);
      }
    },
  };
}

function assertRootActor(actor: CoreAdminSession): void {
  if (!actor.isRoot) {
    throw new AdminAuthError('Root admin privileges are required', 403, 'FORBIDDEN_ROOT_ONLY');
  }
}

function assertValidPassword(password: string): void {
  if (password.length < 8) {
    throw new AdminAuthError(
      'Password must be at least 8 characters long',
      400,
      'WEAK_PASSWORD',
    );
  }
}

function assertValidUsername(username: string): string {
  const trimmed = username.trim();
  if (!/^[a-zA-Z0-9._-]{3,40}$/.test(trimmed)) {
    throw new AdminAuthError(
      'Username must be 3-40 characters using letters, numbers, ., _, or -',
      400,
      'INVALID_USERNAME',
    );
  }
  return trimmed;
}

const defaultAdminRateLimiter = createInMemoryRateLimiter();

/**
 * Returns the shared module-level default login/recovery rate limiter.
 */
export function getDefaultAdminRateLimiter(): LoginRateLimiter {
  return defaultAdminRateLimiter;
}

/**
 * Creates the Hidden Admin Gate authentication, recovery, and privilege-guarded service.
 */
export function createAdminAuthService(
  repo: AdminAccountRepo,
  rateLimiter: LoginRateLimiter = defaultAdminRateLimiter,
) {
  async function requireActiveActor(actor: CoreAdminSession): Promise<AdminAccountRecord> {
    const account = await repo.findById(actor.adminId);
    if (!account || !account.isActive) {
      throw new AdminAuthError('Admin account is inactive or not found', 401, 'INACTIVE_ADMIN');
    }
    return account;
  }

  return {
    async authenticateAdmin(input: {
      username: string;
      password: string;
      totpCode?: string;
      rateLimitKey?: string;
    }): Promise<CoreAdminSession> {
      const normalizedUsername = input.username.trim();
      const lowerUsername = normalizedUsername.toLowerCase();
      const limitKey = input.rateLimitKey ?? lowerUsername;
      const acctLimitKey = `login:acct:${lowerUsername}`;
      const limitKeys = limitKey === acctLimitKey ? [limitKey] : [limitKey, acctLimitKey];

      const recordFailures = () => {
        for (const key of limitKeys) {
          rateLimiter.recordFailure(key);
        }
      };

      for (const key of limitKeys) {
        const rateStatus = rateLimiter.check(key);
        if (!rateStatus.allowed) {
          throw new AdminAuthError(
            `Too many failed login attempts. Try again in ${rateStatus.retryAfterSeconds}s`,
            429,
            'RATE_LIMITED',
          );
        }
      }

      const account = await repo.findByUsername(normalizedUsername);
      if (!account || !account.isActive) {
        recordFailures();
        throw new AdminAuthError('Invalid admin credentials', 401, 'INVALID_CREDENTIALS');
      }

      const passwordValid = await verifySecret(input.password, account.passwordHash);
      if (!passwordValid) {
        recordFailures();
        throw new AdminAuthError('Invalid admin credentials', 401, 'INVALID_CREDENTIALS');
      }

      if (account.totpEnabled) {
        if (!account.totpSecretEncrypted) {
          throw new AdminAuthError(
            'TOTP configuration is missing for this account',
            500,
            'TOTP_MISCONFIGURED',
          );
        }

        const providedCode = input.totpCode?.trim();
        if (!providedCode) {
          throw new AdminAuthError('TOTP verification code is required', 401, 'TOTP_REQUIRED');
        }

        const encryptionKey = getServerEnv().ADMIN_TOTP_ENCRYPTION_KEY;
        const secret = decryptTotpSecret(account.totpSecretEncrypted, encryptionKey);
        if (!verifyTotpCode(secret, providedCode)) {
          recordFailures();
          throw new AdminAuthError('Invalid TOTP verification code', 401, 'INVALID_TOTP');
        }
      }

      for (const key of limitKeys) {
        rateLimiter.reset(key);
      }
      return {
        adminId: account.id,
        username: account.username,
        isRoot: account.isRoot,
      };
    },

    async recoverRootAdminPassword(input: {
      username?: string;
      securityAnswers: string[];
      recoveryCode: string;
      newPassword: string;
      rateLimitKey?: string;
      loginRateLimitKey?: string;
      clientIp?: string;
    }): Promise<{ recovered: true; adminId: string }> {
      const root = await repo.findRootAdmin();
      const normalizedIp = input.clientIp?.trim();
      const recoveryUsernameKey = (root?.username ?? input.username ?? 'root').trim().toLowerCase();
      const recoveryLimitKey =
        input.rateLimitKey ??
        (normalizedIp
          ? `recovery:${normalizedIp}:${recoveryUsernameKey}`
          : `recovery:${recoveryUsernameKey}`);
      const recoveryAcctKey = `recovery:acct:${recoveryUsernameKey}`;
      const recoveryKeys =
        recoveryLimitKey === recoveryAcctKey
          ? [recoveryLimitKey]
          : [recoveryLimitKey, recoveryAcctKey];

      const recordRecoveryFailures = () => {
        for (const key of recoveryKeys) {
          rateLimiter.recordFailure(key);
        }
      };

      for (const key of recoveryKeys) {
        const rateStatus = rateLimiter.check(key);
        if (!rateStatus.allowed) {
          throw new AdminAuthError(
            `Too many failed recovery attempts. Try again in ${rateStatus.retryAfterSeconds}s`,
            429,
            'RATE_LIMITED',
          );
        }
      }

      assertValidPassword(input.newPassword);

      if (!root) {
        throw new AdminAuthError('Root admin account is not initialized', 404, 'ROOT_NOT_FOUND');
      }

      if (input.username && input.username.trim() !== root.username) {
        recordRecoveryFailures();
        throw new AdminAuthError('Root recovery verification failed', 401, 'RECOVERY_FAILED');
      }

      if (!root.securityQuestions || root.securityQuestions.length !== 3) {
        throw new AdminAuthError(
          'Root security questions are not configured',
          400,
          'RECOVERY_NOT_CONFIGURED',
        );
      }

      if (input.securityAnswers.length !== 3) {
        throw new AdminAuthError(
          'All 3 security question answers are required',
          400,
          'INVALID_RECOVERY_INPUT',
        );
      }

      const answerChecks = await Promise.all(
        root.securityQuestions.map((item, idx) =>
          verifySecret(normalizeSecurityAnswer(input.securityAnswers[idx] ?? ''), item.answerHash),
        ),
      );
      if (answerChecks.some((matched) => !matched)) {
        recordRecoveryFailures();
        throw new AdminAuthError('Root recovery verification failed', 401, 'RECOVERY_FAILED');
      }

      const normalizedCode = normalizeRecoveryCode(input.recoveryCode);
      const unusedCodes = await repo.listUnusedRecoveryCodes(root.id);
      let matchedCode: AdminRecoveryCodeRecord | null = null;

      for (const candidate of unusedCodes) {
        if (await verifySecret(normalizedCode, candidate.codeHash)) {
          matchedCode = candidate;
          break;
        }
      }

      if (!matchedCode) {
        recordRecoveryFailures();
        throw new AdminAuthError(
          'Invalid or already used recovery code',
          401,
          'INVALID_RECOVERY_CODE',
        );
      }

      const consumed = await repo.markRecoveryCodeUsed(matchedCode.id, new Date().toISOString());
      if (!consumed) {
        recordRecoveryFailures();
        throw new AdminAuthError(
          'Invalid or already used recovery code',
          401,
          'INVALID_RECOVERY_CODE',
        );
      }

      const newPasswordHash = await hashSecret(input.newPassword);
      // Resetting TOTP alongside password ensures clean handover recovery if the authenticator is lost.
      await repo.updateAdmin(root.id, {
        passwordHash: newPasswordHash,
        totpEnabled: false,
        totpSecretEncrypted: null,
      });
      invalidateInternalCache('admin-auth');

      for (const key of recoveryKeys) {
        rateLimiter.reset(key);
      }
      const rootLower = root.username.toLowerCase();
      const resolvedLoginKey =
        input.loginRateLimitKey ??
        (normalizedIp ? `login:${normalizedIp}:${rootLower}` : rootLower);
      rateLimiter.reset(resolvedLoginKey);
      rateLimiter.reset(`login:acct:${rootLower}`);

      return { recovered: true, adminId: root.id };
    },

    async createSubAdmin(
      actor: CoreAdminSession,
      input: { username: string; password: string },
    ): Promise<PublicAdminAccount> {
      assertRootActor(actor);
      await requireActiveActor(actor);

      const username = assertValidUsername(input.username);
      assertValidPassword(input.password);

      const existing = await repo.findByUsername(username);
      if (existing) {
        throw new AdminAuthError('Admin username already exists', 409, 'USERNAME_EXISTS');
      }

      const passwordHash = await hashSecret(input.password);
      const created = await repo.createAdmin({
        username,
        passwordHash,
        isRoot: false,
        isActive: true,
      });

      return toPublicAdminAccount(created);
    },

    async toggleSubAdminActive(
      actor: CoreAdminSession,
      input: { targetAdminId: string; isActive: boolean },
    ): Promise<PublicAdminAccount> {
      assertRootActor(actor);
      await requireActiveActor(actor);

      const target = await repo.findById(input.targetAdminId);
      if (!target) {
        throw new AdminAuthError('Admin account not found', 404, 'ADMIN_NOT_FOUND');
      }

      if (target.isRoot) {
        throw new AdminAuthError(
          'Root admin active status cannot be modified',
          403,
          'IMMUTABLE_ROOT_ADMIN',
        );
      }

      const updated = await repo.updateAdmin(target.id, { isActive: input.isActive });
      invalidateInternalCache('admin-auth');
      return toPublicAdminAccount(updated);
    },

    async deleteSubAdmin(
      actor: CoreAdminSession,
      input: { targetAdminId: string },
    ): Promise<{ deletedId: string }> {
      assertRootActor(actor);
      await requireActiveActor(actor);

      const target = await repo.findById(input.targetAdminId);
      if (!target) {
        throw new AdminAuthError('Admin account not found', 404, 'ADMIN_NOT_FOUND');
      }

      if (target.isRoot) {
        throw new AdminAuthError('Root admin account cannot be deleted', 403, 'IMMUTABLE_ROOT_ADMIN');
      }

      await repo.deleteAdmin(target.id);
      invalidateInternalCache('admin-auth');
      return { deletedId: target.id };
    },

    async resetSubAdminTotp(
      actor: CoreAdminSession,
      input: { targetAdminId: string },
    ): Promise<PublicAdminAccount> {
      assertRootActor(actor);
      await requireActiveActor(actor);

      const target = await repo.findById(input.targetAdminId);
      if (!target) {
        throw new AdminAuthError('Admin account not found', 404, 'ADMIN_NOT_FOUND');
      }

      if (target.isRoot) {
        throw new AdminAuthError(
          'Root admin TOTP cannot be reset via sub-admin management',
          403,
          'IMMUTABLE_ROOT_ADMIN',
        );
      }

      const updated = await repo.updateAdmin(target.id, {
        totpEnabled: false,
        totpSecretEncrypted: null,
      });
      return toPublicAdminAccount(updated);
    },

    async updateRootRecoveryConfig(
      actor: CoreAdminSession,
      input: {
        securityQuestions: Array<{ question: string; answer: string }>;
        regenerateRecoveryCodes?: boolean;
      },
    ): Promise<{ recoveryCodes: string[] | null }> {
      assertRootActor(actor);
      const root = await requireActiveActor(actor);

      if (input.securityQuestions.length !== 3) {
        throw new AdminAuthError(
          'Exactly 3 security questions are required',
          400,
          'INVALID_RECOVERY_CONFIG',
        );
      }

      const hashedQuestions: SecurityQuestionRecord[] = [];
      for (const item of input.securityQuestions) {
        const question = item.question.trim();
        const normalizedAnswer = normalizeSecurityAnswer(item.answer);
        if (!question || !normalizedAnswer) {
          throw new AdminAuthError(
            'Each security question and answer must be non-empty',
            400,
            'INVALID_RECOVERY_CONFIG',
          );
        }
        hashedQuestions.push({
          question,
          answerHash: await hashSecret(normalizedAnswer),
        });
      }

      await repo.updateAdmin(root.id, { securityQuestions: hashedQuestions });

      if (input.regenerateRecoveryCodes) {
        const { plainCodes, hashes } = await generateRecoveryCodes(8);
        await repo.replaceRecoveryCodes(root.id, hashes);
        return { recoveryCodes: plainCodes };
      }

      return { recoveryCodes: null };
    },

    async changeOwnPassword(
      actor: CoreAdminSession,
      input: { currentPassword: string; newPassword: string },
    ): Promise<void> {
      const account = await requireActiveActor(actor);
      assertValidPassword(input.newPassword);

      const matches = await verifySecret(input.currentPassword, account.passwordHash);
      if (!matches) {
        throw new AdminAuthError('Current password is incorrect', 401, 'INVALID_CREDENTIALS');
      }

      const newPasswordHash = await hashSecret(input.newPassword);
      await repo.updateAdmin(account.id, { passwordHash: newPasswordHash });
      invalidateInternalCache('admin-auth');
    },

    async enableOwnTotp(
      actor: CoreAdminSession,
      input: { secret: string; totpCode: string },
    ): Promise<PublicAdminAccount> {
      const account = await requireActiveActor(actor);
      const secret = input.secret.trim();
      if (!secret || !verifyTotpCode(secret, input.totpCode)) {
        throw new AdminAuthError('Invalid TOTP verification code', 400, 'INVALID_TOTP');
      }

      const encryptionKey = getServerEnv().ADMIN_TOTP_ENCRYPTION_KEY;
      const encrypted = encryptTotpSecret(secret, encryptionKey);
      const updated = await repo.updateAdmin(account.id, {
        totpSecretEncrypted: encrypted,
        totpEnabled: true,
      });
      return toPublicAdminAccount(updated);
    },

    async disableOwnTotp(
      actor: CoreAdminSession,
      input: { currentPassword: string },
    ): Promise<PublicAdminAccount> {
      const account = await requireActiveActor(actor);
      const matches = await verifySecret(input.currentPassword, account.passwordHash);
      if (!matches) {
        throw new AdminAuthError('Current password is incorrect', 401, 'INVALID_CREDENTIALS');
      }

      const updated = await repo.updateAdmin(account.id, {
        totpEnabled: false,
        totpSecretEncrypted: null,
      });
      return toPublicAdminAccount(updated);
    },

    async listAdminAccounts(actor: CoreAdminSession): Promise<PublicAdminAccount[]> {
      assertRootActor(actor);
      await requireActiveActor(actor);
      const accounts = await repo.listAdmins();
      return accounts.map(toPublicAdminAccount);
    },
  };
}
