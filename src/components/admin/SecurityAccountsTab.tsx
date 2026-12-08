'use client';

import { useState, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, KeyRound, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { cmsInputClass } from '@/components/cms/cms-utils';
import type { PublicAdminAccount } from '@/modules/admin-auth/service';
import type { CoreAdminSession } from '@/modules/auth/types';
import type { AdminFeedbackState } from './admin-types';

type Props = {
  admin: CoreAdminSession;
  totpEnabled: boolean;
  setTotpEnabled: Dispatch<SetStateAction<boolean>>;
  hasRecoveryQuestions: boolean;
  setHasRecoveryQuestions: Dispatch<SetStateAction<boolean>>;
  adminAccounts: PublicAdminAccount[] | null;
  setAdminAccounts: Dispatch<SetStateAction<PublicAdminAccount[] | null>>;
  setFeedback: Dispatch<SetStateAction<AdminFeedbackState | null>>;
};

export function SecurityAccountsTab({
  admin,
  totpEnabled,
  setTotpEnabled,
  hasRecoveryQuestions,
  setHasRecoveryQuestions,
  adminAccounts,
  setAdminAccounts,
  setFeedback,
}: Props) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [totpSetup, setTotpSetup] = useState<{
    secret: string;
    otpauthUrl: string;
    qrDataUrl: string | null;
  } | null>(null);
  const [totpVerifyCode, setTotpVerifyCode] = useState('');
  const [disableTotpPassword, setDisableTotpPassword] = useState('');

  const [newSubUsername, setNewSubUsername] = useState('');
  const [newSubPassword, setNewSubPassword] = useState('');
  const [securityQuestions, setSecurityQuestions] = useState<
    Array<{ question: string; answer: string }>
  >([
    { question: '', answer: '' },
    { question: '', answer: '' },
    { question: '', answer: '' },
  ]);
  const [regenerateCodes, setRegenerateCodes] = useState(true);
  const [generatedRecoveryCodes, setGeneratedRecoveryCodes] = useState<string[] | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setIsBusy(true);
    setFeedback(null);
    try {
      const response = await fetch('/api/admin/auth/security', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'change_password',
          currentPassword,
          newPassword,
        }),
      });
      const result = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !result.ok) {
        setFeedback({ type: 'error', message: result.error ?? 'Không thể đổi mật khẩu.' });
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setFeedback({ type: 'success', message: 'Đã đổi mật khẩu quản trị thành công.' });
    } catch {
      setFeedback({ type: 'error', message: 'Lỗi kết nối khi đổi mật khẩu.' });
    } finally {
      setIsBusy(false);
    }
  }

  async function handleGenerateTotp() {
    setIsBusy(true);
    setFeedback(null);
    try {
      const response = await fetch('/api/admin/auth/security', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'generate_totp_setup' }),
      });
      const result = (await response.json()) as {
        ok?: boolean;
        secret?: string;
        otpauthUrl?: string;
        error?: string;
      };
      if (!response.ok || !result.ok || !result.secret || !result.otpauthUrl) {
        setFeedback({ type: 'error', message: result.error ?? 'Không thể khởi tạo TOTP.' });
        return;
      }

      let qrDataUrl: string | null = null;
      try {
        qrDataUrl = await QRCode.toDataURL(result.otpauthUrl, { width: 180, margin: 1 });
      } catch {
        qrDataUrl = null;
      }

      setTotpSetup({ secret: result.secret, otpauthUrl: result.otpauthUrl, qrDataUrl });
    } catch {
      setFeedback({ type: 'error', message: 'Lỗi kết nối khi khởi tạo TOTP.' });
    } finally {
      setIsBusy(false);
    }
  }

  async function handleEnableTotp(e: FormEvent) {
    e.preventDefault();
    if (!totpSetup) return;
    setIsBusy(true);
    setFeedback(null);
    try {
      const response = await fetch('/api/admin/auth/security', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'enable_totp',
          secret: totpSetup.secret,
          totpCode: totpVerifyCode.trim(),
        }),
      });
      const result = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !result.ok) {
        setFeedback({ type: 'error', message: result.error ?? 'Mã TOTP không hợp lệ.' });
        return;
      }
      setTotpEnabled(true);
      setTotpSetup(null);
      setTotpVerifyCode('');
      setFeedback({ type: 'success', message: 'Đã kích hoạt xác thực 2 bước (TOTP 2FA).' });
    } catch {
      setFeedback({ type: 'error', message: 'Lỗi kết nối khi bật 2FA.' });
    } finally {
      setIsBusy(false);
    }
  }

  async function handleDisableTotp(e: FormEvent) {
    e.preventDefault();
    setIsBusy(true);
    setFeedback(null);
    try {
      const response = await fetch('/api/admin/auth/security', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'disable_totp',
          currentPassword: disableTotpPassword,
        }),
      });
      const result = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !result.ok) {
        setFeedback({ type: 'error', message: result.error ?? 'Không thể tắt 2FA.' });
        return;
      }
      setTotpEnabled(false);
      setDisableTotpPassword('');
      setFeedback({ type: 'success', message: 'Đã tắt xác thực 2 bước (TOTP 2FA).' });
    } catch {
      setFeedback({ type: 'error', message: 'Lỗi kết nối khi tắt 2FA.' });
    } finally {
      setIsBusy(false);
    }
  }

  async function handleSaveRootRecovery(e: FormEvent) {
    e.preventDefault();
    setIsBusy(true);
    setFeedback(null);
    try {
      const response = await fetch('/api/admin/auth/security', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_root_recovery',
          securityQuestions,
          regenerateRecoveryCodes: regenerateCodes,
        }),
      });
      const result = (await response.json()) as {
        ok?: boolean;
        recoveryCodes?: string[] | null;
        error?: string;
      };
      if (!response.ok || !result.ok) {
        setFeedback({
          type: 'error',
          message: result.error ?? 'Không thể lưu cấu hình khôi phục Root Admin.',
        });
        return;
      }

      setHasRecoveryQuestions(true);
      if (result.recoveryCodes && result.recoveryCodes.length > 0) {
        setGeneratedRecoveryCodes(result.recoveryCodes);
      }
      setFeedback({
        type: 'success',
        message: 'Đã cập nhật bộ câu hỏi bảo mật Root Admin.',
      });
    } catch {
      setFeedback({ type: 'error', message: 'Lỗi kết nối khi lưu cấu hình khôi phục.' });
    } finally {
      setIsBusy(false);
    }
  }

  async function handleCreateSubAdmin(e: FormEvent) {
    e.preventDefault();
    setIsBusy(true);
    setFeedback(null);
    try {
      const response = await fetch('/api/admin/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: newSubUsername.trim(),
          password: newSubPassword,
        }),
      });
      const result = (await response.json()) as {
        ok?: boolean;
        account?: PublicAdminAccount;
        error?: string;
      };
      if (!response.ok || !result.ok || !result.account) {
        setFeedback({ type: 'error', message: result.error ?? 'Không thể tạo Sub-admin.' });
        return;
      }
      const created = result.account;
      setAdminAccounts((prev) => (prev ? [...prev, created] : [created]));
      setNewSubUsername('');
      setNewSubPassword('');
      setFeedback({
        type: 'success',
        message: `Đã tạo tài khoản Sub-admin "${created.username}".`,
      });
    } catch {
      setFeedback({ type: 'error', message: 'Lỗi kết nối khi tạo Sub-admin.' });
    } finally {
      setIsBusy(false);
    }
  }

  async function handlePatchSubAdmin(
    accountId: string,
    body: { isActive?: boolean; resetTotp?: boolean },
    successMessage: string,
  ) {
    setIsBusy(true);
    setFeedback(null);
    try {
      const response = await fetch(`/api/admin/accounts/${accountId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const result = (await response.json()) as {
        ok?: boolean;
        account?: PublicAdminAccount;
        error?: string;
      };
      if (!response.ok || !result.ok || !result.account) {
        setFeedback({ type: 'error', message: result.error ?? 'Không thể cập nhật Sub-admin.' });
        return;
      }
      const updated = result.account;
      setAdminAccounts((prev) =>
        prev ? prev.map((acc) => (acc.id === updated.id ? updated : acc)) : null,
      );
      setFeedback({ type: 'success', message: successMessage });
    } catch {
      setFeedback({ type: 'error', message: 'Lỗi kết nối khi cập nhật Sub-admin.' });
    } finally {
      setIsBusy(false);
    }
  }

  async function handleDeleteSubAdmin(account: PublicAdminAccount) {
    if (!window.confirm(`Xác nhận xóa vĩnh viễn Sub-admin "${account.username}"?`)) return;
    setIsBusy(true);
    setFeedback(null);
    try {
      const response = await fetch(`/api/admin/accounts/${account.id}`, { method: 'DELETE' });
      const result = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !result.ok) {
        setFeedback({ type: 'error', message: result.error ?? 'Không thể xóa Sub-admin.' });
        return;
      }
      setAdminAccounts((prev) => (prev ? prev.filter((acc) => acc.id !== account.id) : null));
      setFeedback({ type: 'success', message: `Đã xóa Sub-admin "${account.username}".` });
    } catch {
      setFeedback({ type: 'error', message: 'Lỗi kết nối khi xóa Sub-admin.' });
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Own password change */}
        <form
          onSubmit={handleChangePassword}
          className="space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
        >
          <h2 className="text-base font-bold text-[var(--ink-primary)]">Đổi mật khẩu cá nhân</h2>
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Mật khẩu hiện tại *"
            className={cmsInputClass}
          />
          <input
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Mật khẩu mới (>= 8 ký tự) *"
            className={cmsInputClass}
          />
          <button
            type="submit"
            disabled={isBusy}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 text-sm font-semibold text-[var(--brand-on-primary)] hover:bg-[var(--brand-primary-hover)]"
          >
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            <span>Cập nhật mật khẩu</span>
          </button>
        </form>

        {/* Own TOTP 2FA */}
        <div className="space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[var(--ink-primary)]">
              Xác thực 2 bước (TOTP 2FA)
            </h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                totpEnabled
                  ? 'bg-[var(--status-success-soft)] text-[var(--status-success)]'
                  : 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)]'
              }`}
            >
              {totpEnabled ? 'Đang bật' : 'Chưa bật'}
            </span>
          </div>

          {!totpEnabled ? (
            totpSetup ? (
              <form onSubmit={handleEnableTotp} className="space-y-3">
                {totpSetup.qrDataUrl ? (
                  <div className="flex justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={totpSetup.qrDataUrl}
                      alt="Mã QR thiết lập TOTP"
                      className="h-40 w-40"
                    />
                  </div>
                ) : null}
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3 text-xs">
                  <p className="font-semibold text-[var(--ink-primary)]">Khóa thủ công (Base32):</p>
                  <p className="mt-1 break-all font-mono text-[var(--brand-primary-ink)]">
                    {totpSetup.secret}
                  </p>
                </div>
                <input
                  type="text"
                  required
                  inputMode="numeric"
                  value={totpVerifyCode}
                  onChange={(e) => setTotpVerifyCode(e.target.value)}
                  placeholder="Nhập mã 6 chữ số để xác nhận bật 2FA"
                  className={cmsInputClass}
                />
                <button
                  type="submit"
                  disabled={isBusy}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 text-sm font-semibold text-[var(--brand-on-primary)] hover:bg-[var(--brand-primary-hover)]"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>Xác nhận &amp; Bật 2FA</span>
                </button>
              </form>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-[var(--ink-secondary)]">
                  Bảo vệ tài khoản quản trị bằng ứng dụng Google Authenticator hoặc Authy.
                </p>
                <button
                  type="button"
                  onClick={handleGenerateTotp}
                  disabled={isBusy}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 text-sm font-semibold text-[var(--brand-on-primary)] hover:bg-[var(--brand-primary-hover)]"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Thiết lập TOTP 2FA</span>
                </button>
              </div>
            )
          ) : (
            <form onSubmit={handleDisableTotp} className="space-y-3">
              <p className="text-sm text-[var(--ink-secondary)]">
                Nhập mật khẩu hiện tại nếu muốn tắt TOTP 2FA cho tài khoản này.
              </p>
              <input
                type="password"
                required
                value={disableTotpPassword}
                onChange={(e) => setDisableTotpPassword(e.target.value)}
                placeholder="Mật khẩu hiện tại *"
                className={cmsInputClass}
              />
              <button
                type="submit"
                disabled={isBusy}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--status-danger)]/30 bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--status-danger)] hover:bg-[var(--status-danger-soft)]"
              >
                <span>Tắt TOTP 2FA</span>
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Strictly Root-Only sections */}
      {admin.isRoot && adminAccounts !== null ? (
        <div className="space-y-6">
          {/* Root 3 Security Questions & 8 Recovery Codes */}
          <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[var(--ink-primary)]">
                  Cấu hình khôi phục Root Admin (Bàn giao nhiệm kỳ)
                </h2>
                <p className="text-xs text-[var(--ink-secondary)]">
                  Trạng thái hiện tại:{' '}
                  <strong>
                    {hasRecoveryQuestions ? 'Đã cấu hình 3 câu hỏi' : 'Chưa cấu hình'}
                  </strong>
                </p>
              </div>
            </div>

            {generatedRecoveryCodes ? (
              <div className="mb-5 rounded-2xl border border-[var(--status-warning)]/40 bg-[var(--status-warning-soft)] p-4 text-sm text-[var(--ink-primary)]">
                <p className="font-bold text-[var(--status-warning)]">
                  8 mã khôi phục một lần (CHỈ HIỂN THỊ DUY NHẤT LẦN NÀY — hãy sao chép hoặc in
                  lưu trữ an toàn):
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {generatedRecoveryCodes.map((code) => (
                    <code
                      key={code}
                      className="rounded-lg border border-[var(--status-warning)]/30 bg-[var(--bg-surface)] px-2.5 py-1.5 text-center font-mono text-xs font-bold"
                    >
                      {code}
                    </code>
                  ))}
                </div>
              </div>
            ) : null}

            <form onSubmit={handleSaveRootRecovery} className="space-y-4">
              {[0, 1, 2].map((idx) => (
                <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    value={securityQuestions[idx]?.question ?? ''}
                    onChange={(e) =>
                      setSecurityQuestions((prev) =>
                        prev.map((q, i) =>
                          i === idx ? { ...q, question: e.target.value } : q,
                        ),
                      )
                    }
                    placeholder={`Câu hỏi bảo mật #${idx + 1} *`}
                    className={cmsInputClass}
                  />
                  <input
                    type="text"
                    required
                    value={securityQuestions[idx]?.answer ?? ''}
                    onChange={(e) =>
                      setSecurityQuestions((prev) =>
                        prev.map((q, i) =>
                          i === idx ? { ...q, answer: e.target.value } : q,
                        ),
                      )
                    }
                    placeholder={`Câu trả lời #${idx + 1} *`}
                    className={cmsInputClass}
                  />
                </div>
              ))}

              <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-sm font-medium text-[var(--ink-primary)]">
                <input
                  type="checkbox"
                  checked={regenerateCodes}
                  onChange={(e) => setRegenerateCodes(e.target.checked)}
                  className="h-4 w-4"
                />
                <span>Tạo mới 8 mã khôi phục một lần (thay thế bộ mã cũ)</span>
              </label>

              <div>
                <button
                  type="submit"
                  disabled={isBusy}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 text-sm font-semibold text-[var(--brand-on-primary)] hover:bg-[var(--brand-primary-hover)]"
                >
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                  <span>Lưu cấu hình khôi phục Root</span>
                </button>
              </div>
            </form>
          </section>

          {/* Sub-admin management */}
          <section className="space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
            <h2 className="text-base font-bold text-[var(--ink-primary)]">
              Quản lý tài khoản Sub-admin (Chỉ Root Admin)
            </h2>

            <form
              onSubmit={handleCreateSubAdmin}
              className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4 sm:grid-cols-3"
            >
              <input
                type="text"
                required
                minLength={3}
                value={newSubUsername}
                onChange={(e) => setNewSubUsername(e.target.value)}
                placeholder="Tên đăng nhập Sub-admin *"
                className={cmsInputClass}
              />
              <input
                type="password"
                required
                minLength={8}
                value={newSubPassword}
                onChange={(e) => setNewSubPassword(e.target.value)}
                placeholder="Mật khẩu (>= 8 ký tự) *"
                className={cmsInputClass}
              />
              <button
                type="submit"
                disabled={isBusy}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 text-sm font-semibold text-[var(--brand-on-primary)] hover:bg-[var(--brand-primary-hover)]"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>Tạo Sub-admin</span>
              </button>
            </form>

            <div className="divide-y divide-[var(--border-hairline)] rounded-xl border border-[var(--border-hairline)]">
              {adminAccounts.map((acc) => (
                <div
                  key={acc.id}
                  className="flex flex-wrap items-center justify-between gap-3 p-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[var(--ink-primary)]">{acc.username}</span>
                      {acc.isRoot ? (
                        <span className="rounded-full bg-[var(--brand-primary-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--brand-primary-ink)]">
                          Root Admin (Bất biến)
                        </span>
                      ) : (
                        <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 text-xs font-medium text-[var(--ink-primary)]">
                          Sub-admin
                        </span>
                      )}
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                          acc.isActive
                            ? 'bg-[var(--status-success-soft)] text-[var(--status-success)]'
                            : 'bg-[var(--status-danger-soft)] text-[var(--status-danger)]'
                        }`}
                      >
                        {acc.isActive ? 'Hoạt động' : 'Đã khóa'}
                      </span>
                      {acc.totpEnabled ? (
                        <span className="rounded-full bg-[var(--brand-primary-soft)] px-2 py-0.5 text-xs text-[var(--brand-primary-ink)]">
                          2FA Bật
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {!acc.isRoot ? (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handlePatchSubAdmin(
                            acc.id,
                            { isActive: !acc.isActive },
                            `Đã ${acc.isActive ? 'khóa' : 'kích hoạt'} ${acc.username}.`,
                          )
                        }
                        className="min-h-[44px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--brand-primary)]"
                      >
                        {acc.isActive ? 'Khóa tài khoản' : 'Mở khóa'}
                      </button>
                      {acc.totpEnabled ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handlePatchSubAdmin(
                              acc.id,
                              { resetTotp: true },
                              `Đã đặt lại 2FA cho ${acc.username}.`,
                            )
                          }
                          className="min-h-[44px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--ink-secondary)] hover:border-[var(--brand-primary)]"
                        >
                          Đặt lại 2FA
                        </button>
                      ) : null}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDeleteSubAdmin(acc)}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[var(--status-danger)]/30 bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--status-danger)] hover:bg-[var(--status-danger-soft)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Xóa</span>
                      </button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
