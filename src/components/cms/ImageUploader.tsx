'use client';

import { useId, useState } from 'react';
import { ImagePlus, Lock, Trash2, Upload } from 'lucide-react';
import type { AllowedMediaFolder, MediaVisibility } from '@/modules/media/storage';

type ImageUploaderProps = {
  label: string;
  folder: AllowedMediaFolder;
  visibility: MediaVisibility;
  value: string | null;
  onChange: (storedValue: string | null) => void;
  hint?: string;
};

function resolvePreviewUrl(value: string | null, lastPublicUrl: string | null): string | null {
  if (!value) {
    return null;
  }

  if (value.startsWith('internal-media:')) {
    return null;
  }

  if (lastPublicUrl) {
    return lastPublicUrl;
  }

  if (value.startsWith('https://')) {
    return value;
  }

  if (value.startsWith('public-media:')) {
    const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, '');
    const path = value.slice('public-media:'.length).replace(/^\/+/, '');
    if (baseUrl && path) {
      return `${baseUrl}/storage/v1/object/public/public-media/${path}`;
    }
  }

  return null;
}

/**
 * Uploads an image via `POST /api/cms/media/upload`, converts to WebP on the server,
 * and stores either a `public-media:...` or `internal-media:...` reference.
 */
export function ImageUploader({
  label,
  folder,
  visibility,
  value,
  onChange,
  hint,
}: ImageUploaderProps) {
  const inputId = useId();
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastPublicUrl, setLastPublicUrl] = useState<string | null>(null);

  const isInternalRef = Boolean(value?.startsWith('internal-media:'));
  const previewUrl = resolvePreviewUrl(value, lastPublicUrl);

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }

    setError(null);
    setIsUploading(true);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('folder', folder);
      formData.append('visibility', visibility);

      const response = await fetch('/api/cms/media/upload', {
        method: 'POST',
        body: formData,
      });

      const payload = (await response.json()) as {
        ok?: boolean;
        storedValue?: string;
        publicUrl?: string | null;
        error?: string;
      };

      if (!response.ok || !payload.ok || !payload.storedValue) {
        setError(payload.error ?? 'Không thể tải ảnh lên hệ thống');
        return;
      }

      setLastPublicUrl(payload.publicUrl ?? null);
      onChange(payload.storedValue);
    } catch {
      setError('Lỗi kết nối khi tải ảnh lên. Vui lòng thử lại.');
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={inputId} className="text-sm font-semibold text-[var(--ink-primary)]">
          {label}
        </label>
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 text-xs font-medium text-[var(--ink-secondary)] ring-1 ring-[var(--border-hairline)]">
          {visibility === 'internal' ? (
            <>
              <Lock className="h-3 w-3 text-[var(--brand-teal)]" aria-hidden="true" />
              <span>Kho nội bộ (Signed URL)</span>
            </>
          ) : (
            <span>Kho công khai (WebP)</span>
          )}
        </span>
      </div>

      {hint ? <p className="text-xs text-[var(--ink-secondary)]">{hint}</p> : null}

      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3">
        {value ? (
          <div className="space-y-3">
            {previewUrl ? (
              <div className="overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewUrl}
                  alt={label}
                  className="max-h-48 w-full object-cover"
                />
              </div>
            ) : isInternalRef ? (
              <div className="flex items-start gap-2.5 rounded-lg border border-[var(--border-strong)] bg-[var(--brand-primary-soft)] px-3 py-2.5 text-xs text-[var(--brand-primary-ink)]">
                <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Đã lưu vào kho nội bộ (internal-media)</p>
                  <p className="mt-0.5 break-all font-mono text-xs">{value}</p>
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--ink-secondary)]">
                <span className="font-medium text-[var(--ink-primary)]">Tham chiếu đã lưu: </span>
                <span className="break-all font-mono">{value}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor={inputId}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-sm font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--brand-primary)] hover:text-[var(--brand-teal)]"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>{isUploading ? 'Đang nén & tải lên...' : 'Thay ảnh khác'}</span>
              </label>

              <button
                type="button"
                onClick={() => {
                  setLastPublicUrl(null);
                  setError(null);
                  onChange(null);
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--status-danger)]/30 bg-[var(--bg-surface)] px-3.5 text-sm font-medium text-[var(--status-danger)] transition-colors hover:bg-[var(--status-danger-soft)]"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Xóa ảnh</span>
              </button>
            </div>
          </div>
        ) : (
          <label
            htmlFor={inputId}
            className="flex min-h-[88px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-4 text-center transition-colors hover:border-[var(--brand-primary)] hover:bg-[var(--brand-primary-soft)]/30"
          >
            <ImagePlus className="h-5 w-5 text-[var(--brand-teal)]" aria-hidden="true" />
            <span className="text-sm font-medium text-[var(--ink-primary)]">
              {isUploading ? 'Đang chuyển đổi WebP & tải lên...' : 'Chọn ảnh PNG, JPG hoặc WebP'}
            </span>
            <span className="text-xs text-[var(--ink-secondary)]">Tối đa 10MB · Tự động tối ưu WebP</span>
          </label>
        )}

        <input
          id={inputId}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={handleFileChange}
          disabled={isUploading}
          className="sr-only"
        />
      </div>

      {error ? (
        <p role="alert" className="text-xs font-medium text-[var(--status-danger)]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
