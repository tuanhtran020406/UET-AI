'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { cmsInputClass } from '@/components/cms/cms-utils';

type AdminLoginFormProps = {
  gateSegment: string;
};

/**
 * Isolated Hidden Admin Gate login form (username + password + optional TOTP 2FA).
 */
export function AdminLoginForm({ gateSegment }: AdminLoginFormProps) {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [needsTotp, setNeedsTotp] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim(),
          password,
          totpCode: totpCode.trim() || undefined,
        }),
      });

      const result = (await response.json()) as {
        ok?: boolean;
        error?: string;
        code?: string;
      };

      if (!response.ok || !result.ok) {
        if (result.code === 'TOTP_REQUIRED' || result.code === 'INVALID_TOTP') {
          setNeedsTotp(true);
        }
        setError(result.error ?? 'Đăng nhập quản trị thất bại.');
        return;
      }

      router.push(`/${gateSegment}/dashboard`);
      router.refresh();
    } catch {
      setError('Lỗi kết nối máy chủ khi đăng nhập.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm sm:p-8">
      <div className="mb-6 space-y-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E0F2FE] px-3 py-1 text-xs font-semibold text-[#0369A1]">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Cổng quản trị hệ thống</span>
        </span>
        <h1 className="text-2xl font-bold tracking-tight text-[#1E293B]">
          Đăng nhập Hidden Admin Gate
        </h1>
        <p className="text-sm text-[#475569]">
          Phiên quản trị độc lập dành riêng cho Ban Chủ nhiệm quản lý whitelist và phân quyền.
        </p>
      </div>

      {error ? (
        <div
          role="alert"
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="admin-username" className="mb-1 block text-sm font-semibold text-[#1E293B]">
            Tên đăng nhập
          </label>
          <input
            id="admin-username"
            type="text"
            required
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className={cmsInputClass}
          />
        </div>

        <div>
          <label htmlFor="admin-password" className="mb-1 block text-sm font-semibold text-[#1E293B]">
            Mật khẩu
          </label>
          <input
            id="admin-password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={cmsInputClass}
          />
        </div>

        <div>
          <label htmlFor="admin-totp" className="mb-1 block text-sm font-semibold text-[#1E293B]">
            Mã xác thực 2FA (TOTP){needsTotp ? ' *' : ' (nếu đã bật)'}
          </label>
          <input
            id="admin-totp"
            type="text"
            inputMode="numeric"
            maxLength={8}
            required={needsTotp}
            value={totpCode}
            onChange={(e) => setTotpCode(e.target.value)}
            placeholder="6 chữ số từ ứng dụng Authenticator"
            className={cmsInputClass}
          />
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#0284C7] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0369A1] disabled:opacity-60"
        >
          <Lock className="h-4 w-4" aria-hidden="true" />
          <span>{isSubmitting ? 'Đang xác thực...' : 'Đăng nhập quản trị'}</span>
        </button>
      </form>

      <div className="mt-6 border-t border-[#E2E8F0] pt-4 text-center">
        <Link
          href={`/${gateSegment}/recovery`}
          className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-[#0284C7] hover:text-[#0369A1]"
        >
          <KeyRound className="h-4 w-4" aria-hidden="true" />
          <span>Khôi phục mật khẩu Root Admin</span>
        </Link>
      </div>
    </div>
  );
}
