'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowLeft, CheckCircle2, KeyRound } from 'lucide-react';
import { cmsInputClass } from '@/components/cms/cms-utils';

type AdminRecoveryFormProps = {
  gateSegment: string;
  securityQuestionPrompts?: string[];
};

/**
 * Root Admin handover/emergency recovery form requiring 3 security answers
 * plus 1 single-use recovery code, resetting TOTP 2FA upon success.
 */
export function AdminRecoveryForm({
  gateSegment,
  securityQuestionPrompts = [],
}: AdminRecoveryFormProps) {
  const [username, setUsername] = useState('');
  const [answers, setAnswers] = useState<[string, string, string]>(['', '', '']);
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recovered, setRecovered] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (newPassword !== confirmPassword) {
      setError('Mật khẩu mới và xác nhận mật khẩu không khớp.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch('/api/admin/auth/recovery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim() || undefined,
          securityAnswers: answers,
          recoveryCode: recoveryCode.trim(),
          newPassword,
        }),
      });

      const result = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !result.ok) {
        setError(result.error ?? 'Không thể khôi phục tài khoản Root Admin.');
        return;
      }

      setRecovered(true);
    } catch {
      setError('Lỗi kết nối máy chủ khi khôi phục tài khoản.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="w-full max-w-lg rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-sm sm:p-8">
      <div className="mb-6 space-y-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--brand-primary-soft)] px-3 py-1 text-xs font-semibold text-[var(--brand-primary-ink)]">
          <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Khôi phục tài khoản Root Admin</span>
        </span>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
          Đặt lại mật khẩu Root Admin
        </h1>
        <p className="text-sm text-[var(--ink-secondary)]">
          Nhập đúng 3 câu trả lời bảo mật và 1 mã khôi phục một lần. Khi khôi phục thành công, TOTP
          2FA sẽ được đặt lại để nhiệm kỳ mới cấu hình lại sạch sẽ.
        </p>
      </div>

      {recovered ? (
        <div className="space-y-4 rounded-2xl border border-[var(--status-success)]/30 bg-[var(--status-success-soft)] p-5 text-sm text-[var(--status-success)]">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--status-success)]" aria-hidden="true" />
            <div className="space-y-1.5">
              <p className="font-bold">Khôi phục mật khẩu Root Admin thành công!</p>
              <p>
                Xác thực 2 bước (TOTP 2FA) đã được tự động tắt và đặt lại để bạn có thể đăng nhập
                ngay bằng mật khẩu mới và thiết lập lại Authenticator.
              </p>
            </div>
          </div>
          <Link
            href={`/${gateSegment}`}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Quay lại trang đăng nhập</span>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-[var(--status-danger)]/30 bg-[var(--status-danger-soft)] px-4 py-3 text-sm text-[var(--status-danger)]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : null}

          <div>
            <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">
              Tên đăng nhập Root Admin (tùy chọn)
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="rootadmin"
              className={cmsInputClass}
            />
          </div>

          {[0, 1, 2].map((index) => (
            <div key={index}>
              <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">
                {securityQuestionPrompts[index]
                  ? `Câu hỏi ${index + 1}: ${securityQuestionPrompts[index]}`
                  : `Câu trả lời bảo mật #${index + 1} *`}
              </label>
              <input
                type="text"
                required
                value={answers[index]}
                onChange={(e) => {
                  const next = [...answers] as [string, string, string];
                  next[index] = e.target.value;
                  setAnswers(next);
                }}
                placeholder="Nhập câu trả lời"
                className={cmsInputClass}
              />
            </div>
          ))}

          <div>
            <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">
              Mã khôi phục một lần (Recovery Code) *
            </label>
            <input
              type="text"
              required
              value={recoveryCode}
              onChange={(e) => setRecoveryCode(e.target.value)}
              placeholder="VD: ABCD-1234"
              className={`${cmsInputClass} font-mono`}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">
                Mật khẩu mới (tối thiểu 8 ký tự) *
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className={cmsInputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">
                Xác nhận mật khẩu mới *
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className={cmsInputClass}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
          >
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            <span>{isSubmitting ? 'Đang khôi phục...' : 'Xác nhận khôi phục mật khẩu'}</span>
          </button>

          <div className="pt-2 text-center">
            <Link
              href={`/${gateSegment}`}
              className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-[var(--ink-secondary)] hover:text-[var(--brand-teal)]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Quay lại đăng nhập</span>
            </Link>
          </div>
        </form>
      )}
    </div>
  );
}
