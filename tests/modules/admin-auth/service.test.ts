import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { authenticator } from 'otplib';
import {
  encryptTotpSecret,
  generateRecoveryCodes,
  hashSecret,
  normalizeSecurityAnswer,
  verifySecret,
} from '@/modules/admin-auth/crypto';
import { createInMemoryRateLimiter } from '@/modules/admin-auth/rate-limit';
import {
  AdminAuthError,
  createAdminAuthService,
  getDefaultAdminRateLimiter,
  type AdminAccountRecord,
  type AdminAccountRepo,
  type AdminRecoveryCodeRecord,
  type SecurityQuestionRecord,
} from '@/modules/admin-auth/service';
import { computeAdminSessionFingerprint } from '@/modules/admin-auth/session';
import { generateTotpSecret } from '@/modules/admin-auth/totp';

function createFakeAdminRepo(initial?: {
  accounts?: AdminAccountRecord[];
  recoveryCodes?: AdminRecoveryCodeRecord[];
}): AdminAccountRepo & {
  accounts: AdminAccountRecord[];
  recoveryCodes: AdminRecoveryCodeRecord[];
} {
  const accounts: AdminAccountRecord[] = [...(initial?.accounts ?? [])];
  const recoveryCodes: AdminRecoveryCodeRecord[] = [...(initial?.recoveryCodes ?? [])];
  let seq = 1;

  return {
    accounts,
    recoveryCodes,
    async findByUsername(username) {
      return accounts.find((a) => a.username === username) ?? null;
    },
    async findById(id) {
      return accounts.find((a) => a.id === id) ?? null;
    },
    async findRootAdmin() {
      return accounts.find((a) => a.isRoot) ?? null;
    },
    async listAdmins() {
      return [...accounts];
    },
    async createAdmin(input) {
      const now = new Date().toISOString();
      const record: AdminAccountRecord = {
        id: `admin-${seq++}`,
        username: input.username,
        passwordHash: input.passwordHash,
        isRoot: input.isRoot ?? false,
        isActive: input.isActive ?? true,
        totpSecretEncrypted: null,
        totpEnabled: false,
        securityQuestions: input.securityQuestions ?? null,
        createdAt: now,
        updatedAt: now,
      };
      accounts.push(record);
      return record;
    },
    async updateAdmin(id, patch) {
      const idx = accounts.findIndex((a) => a.id === id);
      if (idx === -1) {
        throw new Error('Admin not found');
      }
      const updated: AdminAccountRecord = {
        ...accounts[idx],
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      accounts[idx] = updated;
      return updated;
    },
    async deleteAdmin(id) {
      const idx = accounts.findIndex((a) => a.id === id);
      if (idx !== -1) {
        accounts.splice(idx, 1);
      }
    },
    async listUnusedRecoveryCodes(adminId) {
      return recoveryCodes.filter((c) => c.adminId === adminId && c.usedAt === null);
    },
    async markRecoveryCodeUsed(codeId, usedAt) {
      const code = recoveryCodes.find((c) => c.id === codeId && c.usedAt === null);
      if (!code) {
        return false;
      }
      code.usedAt = usedAt;
      return true;
    },
    async replaceRecoveryCodes(adminId, codeHashes) {
      for (let i = recoveryCodes.length - 1; i >= 0; i -= 1) {
        if (recoveryCodes[i].adminId === adminId) {
          recoveryCodes.splice(i, 1);
        }
      }
      const now = new Date().toISOString();
      codeHashes.forEach((codeHash, index) => {
        recoveryCodes.push({
          id: `rc-${seq++}-${index}`,
          adminId,
          codeHash,
          usedAt: null,
          createdAt: now,
        });
      });
    },
  };
}

describe('AdminAuthService', () => {
  const TOTP_KEY = 'totp-encryption-key-at-least-32-chars-456';
  let rootPasswordHash: string;
  let subPasswordHash: string;
  let totpSecret: string;
  let recoveryPlainCodes: string[];
  let recoveryHashes: string[];
  let securityQuestions: SecurityQuestionRecord[];

  beforeAll(() => {
    process.env.NEXT_PUBLIC_APP_URL = 'https://uetai.vn';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://demo.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';
    process.env.ADMIN_GATE_PATH = '/system-gate-admin';
    process.env.ADMIN_SESSION_SECRET = 'session-secret-at-least-32-chars-long-123';
    process.env.ADMIN_TOTP_ENCRYPTION_KEY = TOTP_KEY;
    process.env.CRON_SECRET = 'cron-secret-at-least-16';
  });

  beforeEach(async () => {
    rootPasswordHash = await hashSecret('RootPass!2026');
    subPasswordHash = await hashSecret('SubPass!2026');
    totpSecret = generateTotpSecret();
    const generated = await generateRecoveryCodes(8);
    recoveryPlainCodes = generated.plainCodes;
    recoveryHashes = generated.hashes;
    securityQuestions = [
      {
        question: 'Ten truong thanh lap CLB?',
        answerHash: await hashSecret(normalizeSecurityAnswer('Dai hoc Cong nghe')),
      },
      {
        question: 'Nam thanh lap CLB?',
        answerHash: await hashSecret(normalizeSecurityAnswer('2024')),
      },
      {
        question: 'Ten viet tat CLB?',
        answerHash: await hashSecret(normalizeSecurityAnswer('UET AI')),
      },
    ];
  });

  it('authenticates valid password + TOTP, rejects wrong TOTP, and rate-limits after 5 failed attempts', async () => {
    const repo = createFakeAdminRepo({
      accounts: [
        {
          id: 'root-1',
          username: 'rootadmin',
          passwordHash: rootPasswordHash,
          isRoot: true,
          isActive: true,
          totpEnabled: true,
          totpSecretEncrypted: encryptTotpSecret(totpSecret, TOTP_KEY),
          securityQuestions,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
    });
    const service = createAdminAuthService(repo, createInMemoryRateLimiter({ maxAttempts: 5 }));

    const validCode = authenticator.generate(totpSecret);
    const session = await service.authenticateAdmin({
      username: 'rootadmin',
      password: 'RootPass!2026',
      totpCode: validCode,
    });
    expect(session).toEqual({
      adminId: 'root-1',
      username: 'rootadmin',
      isRoot: true,
    });

    await expect(
      service.authenticateAdmin({
        username: 'rootadmin',
        password: 'RootPass!2026',
        totpCode: '000000',
      }),
    ).rejects.toMatchObject({ status: 401 });

    // 4 more wrong password attempts -> total 5 failed attempts
    for (let i = 0; i < 4; i += 1) {
      await expect(
        service.authenticateAdmin({
          username: 'rootadmin',
          password: 'WrongPassword',
        }),
      ).rejects.toMatchObject({ status: 401 });
    }

    // 6th attempt must be rate-limited even with valid credentials
    await expect(
      service.authenticateAdmin({
        username: 'rootadmin',
        password: 'RootPass!2026',
        totpCode: authenticator.generate(totpSecret),
      }),
    ).rejects.toMatchObject({ status: 429 });
  });

  it('recovers Root Admin when all 3 normalized security questions and 1 unused recovery code match, resets TOTP, and blocks code reuse', async () => {
    const now = new Date().toISOString();
    const repo = createFakeAdminRepo({
      accounts: [
        {
          id: 'root-1',
          username: 'rootadmin',
          passwordHash: rootPasswordHash,
          isRoot: true,
          isActive: true,
          totpEnabled: true,
          totpSecretEncrypted: encryptTotpSecret(totpSecret, TOTP_KEY),
          securityQuestions,
          createdAt: now,
          updatedAt: now,
        },
      ],
      recoveryCodes: recoveryHashes.map((codeHash, i) => ({
        id: `code-${i}`,
        adminId: 'root-1',
        codeHash,
        usedAt: null,
        createdAt: now,
      })),
    });
    const service = createAdminAuthService(repo, createInMemoryRateLimiter());

    // Rejects when only 2 of 3 security questions match
    await expect(
      service.recoverRootAdminPassword({
        securityAnswers: ['dai hoc cong nghe', '2024', 'wrong answer'],
        recoveryCode: recoveryPlainCodes[0],
        newPassword: 'NewRootPass!2027',
      }),
    ).rejects.toMatchObject({ status: 401 });

    // Rejects when recovery code is invalid
    await expect(
      service.recoverRootAdminPassword({
        securityAnswers: ['dai hoc cong nghe', '2024', 'uet ai'],
        recoveryCode: 'XXXX-YYYY-ZZZZ',
        newPassword: 'NewRootPass!2027',
      }),
    ).rejects.toMatchObject({ status: 401 });

    // Succeeds with normalized case/whitespace and 1 unused recovery code
    const result = await service.recoverRootAdminPassword({
      securityAnswers: ['  DAI   HOC CONG   NGHE ', ' 2024 ', 'uet   ai'],
      recoveryCode: recoveryPlainCodes[0],
      newPassword: 'NewRootPass!2027',
    });
    expect(result).toEqual({ recovered: true, adminId: 'root-1' });

    const updatedRoot = await repo.findById('root-1');
    expect(updatedRoot).not.toBeNull();
    expect(await verifySecret('NewRootPass!2027', updatedRoot!.passwordHash)).toBe(true);
    expect(updatedRoot!.totpEnabled).toBe(false);
    expect(updatedRoot!.totpSecretEncrypted).toBeNull();
    expect(repo.recoveryCodes[0].usedAt).not.toBeNull();

    // Can now log in without TOTP using the new password
    const loggedIn = await service.authenticateAdmin({
      username: 'rootadmin',
      password: 'NewRootPass!2027',
    });
    expect(loggedIn.isRoot).toBe(true);

    // Reusing the same recovery code fails
    await expect(
      service.recoverRootAdminPassword({
        securityAnswers: ['dai hoc cong nghe', '2024', 'uet ai'],
        recoveryCode: recoveryPlainCodes[0],
        newPassword: 'AnotherRootPass!2028',
      }),
    ).rejects.toMatchObject({ status: 401 });
  });

  it('enforces Root-only 403 guards and prevents mutating/deleting Root Admin', async () => {
    const now = new Date().toISOString();
    const repo = createFakeAdminRepo({
      accounts: [
        {
          id: 'root-1',
          username: 'rootadmin',
          passwordHash: rootPasswordHash,
          isRoot: true,
          isActive: true,
          totpEnabled: false,
          totpSecretEncrypted: null,
          securityQuestions,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: 'sub-1',
          username: 'subadmin1',
          passwordHash: subPasswordHash,
          isRoot: false,
          isActive: true,
          totpEnabled: true,
          totpSecretEncrypted: encryptTotpSecret(totpSecret, TOTP_KEY),
          securityQuestions: null,
          createdAt: now,
          updatedAt: now,
        },
      ],
    });
    const service = createAdminAuthService(repo, createInMemoryRateLimiter());

    const subActor = { adminId: 'sub-1', username: 'subadmin1', isRoot: false };
    const rootActor = { adminId: 'root-1', username: 'rootadmin', isRoot: true };

    await expect(
      service.createSubAdmin(subActor, { username: 'sub2', password: 'SubPass2!2026' }),
    ).rejects.toThrowError(AdminAuthError);
    await expect(
      service.createSubAdmin(subActor, { username: 'sub2', password: 'SubPass2!2026' }),
    ).rejects.toMatchObject({ status: 403 });

    await expect(
      service.deleteSubAdmin(subActor, { targetAdminId: 'sub-1' }),
    ).rejects.toMatchObject({ status: 403 });

    await expect(
      service.resetSubAdminTotp(subActor, { targetAdminId: 'sub-1' }),
    ).rejects.toMatchObject({ status: 403 });

    await expect(
      service.updateRootRecoveryConfig(subActor, {
        securityQuestions: [
          { question: 'Q1', answer: 'A1' },
          { question: 'Q2', answer: 'A2' },
          { question: 'Q3', answer: 'A3' },
        ],
      }),
    ).rejects.toMatchObject({ status: 403 });

    // Even Root Admin cannot delete or deactivate Root Admin
    await expect(
      service.deleteSubAdmin(rootActor, { targetAdminId: 'root-1' }),
    ).rejects.toMatchObject({ status: 403 });

    await expect(
      service.toggleSubAdminActive(rootActor, { targetAdminId: 'root-1', isActive: false }),
    ).rejects.toMatchObject({ status: 403 });

    // Root Admin CAN create, toggle, reset TOTP, and delete sub-admin
    const created = await service.createSubAdmin(rootActor, {
      username: 'subadmin2',
      password: 'SubPass2!2026',
    });
    expect(created.isRoot).toBe(false);
    expect(created.username).toBe('subadmin2');

    const toggled = await service.toggleSubAdminActive(rootActor, {
      targetAdminId: 'sub-1',
      isActive: false,
    });
    expect(toggled.isActive).toBe(false);

    const resetTotp = await service.resetSubAdminTotp(rootActor, {
      targetAdminId: 'sub-1',
    });
    expect(resetTotp.totpEnabled).toBe(false);

    await service.deleteSubAdmin(rootActor, { targetAdminId: created.id });
    expect(await repo.findById(created.id)).toBeNull();
  });

  it('supports self-service password change, TOTP enable/disable, and Root recovery config updates', async () => {
    const now = new Date().toISOString();
    const repo = createFakeAdminRepo({
      accounts: [
        {
          id: 'root-1',
          username: 'rootadmin',
          passwordHash: rootPasswordHash,
          isRoot: true,
          isActive: true,
          totpEnabled: false,
          totpSecretEncrypted: null,
          securityQuestions: null,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: 'sub-1',
          username: 'subadmin1',
          passwordHash: subPasswordHash,
          isRoot: false,
          isActive: true,
          totpEnabled: false,
          totpSecretEncrypted: null,
          securityQuestions: null,
          createdAt: now,
          updatedAt: now,
        },
      ],
    });
    const service = createAdminAuthService(repo, createInMemoryRateLimiter());
    const rootActor = { adminId: 'root-1', username: 'rootadmin', isRoot: true };

    // Configure recovery questions + regenerate 8 codes
    const configResult = await service.updateRootRecoveryConfig(rootActor, {
      securityQuestions: [
        { question: 'Q1', answer: 'Answer One' },
        { question: 'Q2', answer: 'Answer Two' },
        { question: 'Q3', answer: 'Answer Three' },
      ],
      regenerateRecoveryCodes: true,
    });
    expect(configResult.recoveryCodes).toHaveLength(8);

    // Enable TOTP for Root Admin
    const newSecret = generateTotpSecret();
    await expect(
      service.enableOwnTotp(rootActor, { secret: newSecret, totpCode: '000000' }),
    ).rejects.toMatchObject({ status: 400 });

    const totpEnabledAdmin = await service.enableOwnTotp(rootActor, {
      secret: newSecret,
      totpCode: authenticator.generate(newSecret),
    });
    expect(totpEnabledAdmin.totpEnabled).toBe(true);

    // Simulate losing authenticator during handover -> recover with 3 answers + 1 code
    await service.recoverRootAdminPassword({
      securityAnswers: ['answer one', 'ANSWER TWO', 'answer   three'],
      recoveryCode: configResult.recoveryCodes![0],
      newPassword: 'HandoverPass!2027',
    });

    const accounts = await service.listAdminAccounts(rootActor);
    expect(accounts).toHaveLength(2);
    expect(accounts[0].totpEnabled).toBe(false);
    expect(accounts[0].hasRecoveryQuestions).toBe(true);

    // Change own password & test disableOwnTotp
    await service.changeOwnPassword(rootActor, {
      currentPassword: 'HandoverPass!2027',
      newPassword: 'FinalPass!2028',
    });
    await service.enableOwnTotp(rootActor, {
      secret: newSecret,
      totpCode: authenticator.generate(newSecret),
    });
    const disabled = await service.disableOwnTotp(rootActor, {
      currentPassword: 'FinalPass!2028',
    });
    expect(disabled.totpEnabled).toBe(false);
  });

  it('rate-limits recoverRootAdminPassword after 5 failed attempts', async () => {
    const now = new Date().toISOString();
    const repo = createFakeAdminRepo({
      accounts: [
        {
          id: 'root-1',
          username: 'rootadmin',
          passwordHash: rootPasswordHash,
          isRoot: true,
          isActive: true,
          totpEnabled: false,
          totpSecretEncrypted: null,
          securityQuestions,
          createdAt: now,
          updatedAt: now,
        },
      ],
      recoveryCodes: recoveryHashes.map((codeHash, i) => ({
        id: `code-${i}`,
        adminId: 'root-1',
        codeHash,
        usedAt: null,
        createdAt: now,
      })),
    });
    const service = createAdminAuthService(repo, createInMemoryRateLimiter({ maxAttempts: 5 }));

    for (let i = 0; i < 5; i += 1) {
      await expect(
        service.recoverRootAdminPassword({
          securityAnswers: ['wrong', '2024', 'uet ai'],
          recoveryCode: recoveryPlainCodes[0],
          newPassword: 'NewRootPass!2027',
        }),
      ).rejects.toMatchObject({ status: 401 });
    }

    // 6th attempt is blocked with 429 even with valid answers and recovery code
    await expect(
      service.recoverRootAdminPassword({
        securityAnswers: ['dai hoc cong nghe', '2024', 'uet ai'],
        recoveryCode: recoveryPlainCodes[0],
        newPassword: 'NewRootPass!2027',
      }),
    ).rejects.toMatchObject({ status: 429 });
  });

  it('resets login lockout after successful Root recovery so admin can log in immediately', async () => {
    const now = new Date().toISOString();
    const repo = createFakeAdminRepo({
      accounts: [
        {
          id: 'root-1',
          username: 'rootadmin',
          passwordHash: rootPasswordHash,
          isRoot: true,
          isActive: true,
          totpEnabled: true,
          totpSecretEncrypted: encryptTotpSecret(totpSecret, TOTP_KEY),
          securityQuestions,
          createdAt: now,
          updatedAt: now,
        },
      ],
      recoveryCodes: recoveryHashes.map((codeHash, i) => ({
        id: `code-${i}`,
        adminId: 'root-1',
        codeHash,
        usedAt: null,
        createdAt: now,
      })),
    });
    const service = createAdminAuthService(repo, createInMemoryRateLimiter({ maxAttempts: 5 }));

    // Trigger 5 failed login attempts -> locked out (429)
    for (let i = 0; i < 5; i += 1) {
      await expect(
        service.authenticateAdmin({
          username: 'rootadmin',
          password: 'WrongPassword',
        }),
      ).rejects.toMatchObject({ status: 401 });
    }
    await expect(
      service.authenticateAdmin({
        username: 'rootadmin',
        password: 'RootPass!2026',
        totpCode: authenticator.generate(totpSecret),
      }),
    ).rejects.toMatchObject({ status: 429 });

    // Recover Root Admin password -> resets login lockout and disables TOTP
    await service.recoverRootAdminPassword({
      securityAnswers: ['dai hoc cong nghe', '2024', 'uet ai'],
      recoveryCode: recoveryPlainCodes[0],
      newPassword: 'RecoveredPass!2027',
    });

    // Immediate login with new password must succeed without 429
    const session = await service.authenticateAdmin({
      username: 'rootadmin',
      password: 'RecoveredPass!2027',
    });
    expect(session).toEqual({
      adminId: 'root-1',
      username: 'rootadmin',
      isRoot: true,
    });
  });

  it('resets IP-scoped login lockout after Root recovery when optional username is omitted and clientIp is provided', async () => {
    const now = new Date().toISOString();
    const repo = createFakeAdminRepo({
      accounts: [
        {
          id: 'root-1',
          username: 'rootadmin',
          passwordHash: rootPasswordHash,
          isRoot: true,
          isActive: true,
          totpEnabled: true,
          totpSecretEncrypted: encryptTotpSecret(totpSecret, TOTP_KEY),
          securityQuestions,
          createdAt: now,
          updatedAt: now,
        },
      ],
      recoveryCodes: recoveryHashes.map((codeHash, i) => ({
        id: `code-${i}`,
        adminId: 'root-1',
        codeHash,
        usedAt: null,
        createdAt: now,
      })),
    });
    const service = createAdminAuthService(repo, createInMemoryRateLimiter({ maxAttempts: 5 }));
    const loginRateLimitKey = 'login:203.0.113.55:rootadmin';

    for (let i = 0; i < 5; i += 1) {
      await expect(
        service.authenticateAdmin({
          username: 'rootadmin',
          password: 'WrongPassword',
          rateLimitKey: loginRateLimitKey,
        }),
      ).rejects.toMatchObject({ status: 401 });
    }
    await expect(
      service.authenticateAdmin({
        username: 'rootadmin',
        password: 'RootPass!2026',
        totpCode: authenticator.generate(totpSecret),
        rateLimitKey: loginRateLimitKey,
      }),
    ).rejects.toMatchObject({ status: 429 });

    await service.recoverRootAdminPassword({
      username: undefined,
      securityAnswers: ['dai hoc cong nghe', '2024', 'uet ai'],
      recoveryCode: recoveryPlainCodes[0],
      newPassword: 'RecoveredPass!2027',
      clientIp: '203.0.113.55',
    });

    const session = await service.authenticateAdmin({
      username: 'rootadmin',
      password: 'RecoveredPass!2027',
      rateLimitKey: loginRateLimitKey,
    });
    expect(session).toEqual({
      adminId: 'root-1',
      username: 'rootadmin',
      isRoot: true,
    });
  });

  it('shares the default rate limiter across createAdminAuthService(repo) calls', async () => {
    const now = new Date().toISOString();
    const uniqueUsername = 'shared-limiter-root';
    getDefaultAdminRateLimiter().reset(uniqueUsername);

    const repo = createFakeAdminRepo({
      accounts: [
        {
          id: 'root-shared',
          username: uniqueUsername,
          passwordHash: rootPasswordHash,
          isRoot: true,
          isActive: true,
          totpEnabled: false,
          totpSecretEncrypted: null,
          securityQuestions,
          createdAt: now,
          updatedAt: now,
        },
      ],
    });

    try {
      for (let i = 0; i < 5; i += 1) {
        const perRequestService = createAdminAuthService(repo);
        await expect(
          perRequestService.authenticateAdmin({
            username: uniqueUsername,
            password: 'WrongPassword',
          }),
        ).rejects.toMatchObject({ status: 401 });
      }

      const sixthRequestService = createAdminAuthService(repo);
      await expect(
        sixthRequestService.authenticateAdmin({
          username: uniqueUsername,
          password: 'RootPass!2026',
        }),
      ).rejects.toMatchObject({ status: 429 });
    } finally {
      getDefaultAdminRateLimiter().reset(uniqueUsername);
      getDefaultAdminRateLimiter().reset(`login:acct:${uniqueUsername}`);
    }
  });

  it('blocks spoofed rotating IP rateLimitKeys via account-level lockout and bounds rate-limiter memory', async () => {
    const now = new Date().toISOString();
    const repo = createFakeAdminRepo({
      accounts: [
        {
          id: 'root-1',
          username: 'rootadmin',
          passwordHash: rootPasswordHash,
          isRoot: true,
          isActive: true,
          totpEnabled: false,
          totpSecretEncrypted: null,
          securityQuestions,
          createdAt: now,
          updatedAt: now,
        },
      ],
    });
    const limiter = createInMemoryRateLimiter({ maxAttempts: 5, maxEntries: 15 });
    const service = createAdminAuthService(repo, limiter);

    for (let i = 0; i < 5; i += 1) {
      await expect(
        service.authenticateAdmin({
          username: 'rootadmin',
          password: 'WrongPassword',
          rateLimitKey: `login:198.51.100.${i}:rootadmin`,
        }),
      ).rejects.toMatchObject({ status: 401 });
    }

    await expect(
      service.authenticateAdmin({
        username: 'rootadmin',
        password: 'RootPass!2026',
        rateLimitKey: 'login:198.51.100.99:rootadmin',
      }),
    ).rejects.toMatchObject({ status: 429 });

    // Memory bound check: pushing 30 distinct keys never leaves unbounded growth
    for (let i = 0; i < 30; i += 1) {
      limiter.recordFailure(`flood-ip-${i}`);
    }
    expect(limiter.check('flood-ip-29').remaining).toBe(4);
    expect(limiter.check('flood-ip-0').remaining).toBe(5);

    // Fingerprint rotates when passwordHash changes
    const oldFp = computeAdminSessionFingerprint(rootPasswordHash);
    const newFp = computeAdminSessionFingerprint(await hashSecret('NewSecretPass!2026'));
    expect(oldFp).not.toBe(newFp);
  });
});
