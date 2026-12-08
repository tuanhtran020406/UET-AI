import { randomUUID } from 'node:crypto';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { MediaValidationError, compressImageToWebp } from '@/modules/media/compress';

export type StorageBucket = 'public-media' | 'internal-media';
export type MediaVisibility = 'public' | 'internal';

export type StorageMediaRef = {
  bucket: StorageBucket;
  path: string;
};

export const INTERNAL_MEDIA_PREFIX = 'internal-media:';
export const PUBLIC_MEDIA_PREFIX = 'public-media:';
export const INTERNAL_SIGNED_URL_TTL_SECONDS = 3600;

export const ALLOWED_MEDIA_FOLDERS = [
  'events',
  'projects',
  'org',
  'partners',
  'recaps',
] as const;

export type AllowedMediaFolder = (typeof ALLOWED_MEDIA_FOLDERS)[number];

export type StorageErrorLike = { message: string } | null;

export interface StorageBucketLike {
  upload(
    path: string,
    fileBody: Buffer | Uint8Array,
    fileOptions?: { contentType?: string; upsert?: boolean; cacheControl?: string },
  ): Promise<{ data: { path: string } | null; error: StorageErrorLike }>;
  download(
    path: string,
  ): Promise<{ data: Blob | Buffer | Uint8Array | ArrayBuffer | null; error: StorageErrorLike }>;
  remove(paths: string[]): Promise<{ data: unknown[] | null; error: StorageErrorLike }>;
  getPublicUrl(path: string): { data: { publicUrl: string } };
  createSignedUrl(
    path: string,
    expiresIn: number,
  ): Promise<{ data: { signedUrl: string } | null; error: StorageErrorLike }>;
  createSignedUrls?(
    paths: string[],
    expiresIn: number,
  ): Promise<{
    data: Array<{ path: string | null; signedUrl: string | null; error: string | null }> | null;
    error: StorageErrorLike;
  }>;
}

export interface StorageAdminLike {
  from(bucket: StorageBucket): StorageBucketLike;
}

/**
 * Wraps the Supabase admin storage client in the `StorageAdminLike` interface.
 */
export function createSupabaseStorageAdmin(): StorageAdminLike {
  const supabase = createSupabaseAdminClient();
  return {
    from(bucket: StorageBucket) {
      return supabase.storage.from(bucket);
    },
  };
}

/**
 * Validates that an upload target folder is one of the allowed safe prefixes.
 */
export function validateMediaFolder(folder: string): AllowedMediaFolder {
  if ((ALLOWED_MEDIA_FOLDERS as readonly string[]).includes(folder)) {
    return folder as AllowedMediaFolder;
  }
  throw new MediaValidationError('Thư mục lưu trữ không hợp lệ', 'INVALID_FOLDER');
}

/**
 * Validates visibility mode (`public` or `internal`).
 */
export function validateMediaVisibility(visibility: string): MediaVisibility {
  if (visibility === 'public' || visibility === 'internal') {
    return visibility;
  }
  throw new MediaValidationError('Chế độ hiển thị không hợp lệ', 'INVALID_VISIBILITY');
}

function sanitizeRelativeStoragePath(rawPath: string): string | null {
  const normalized = rawPath.trim().replace(/^\/+/, '');
  if (!normalized || normalized.includes('\\')) {
    return null;
  }
  const segments = normalized.split('/');
  if (segments.some((seg) => !seg || seg === '.' || seg === '..')) {
    return null;
  }
  return normalized;
}

/**
 * Parses a canonical stored media reference (`public-media:<path>` or `internal-media:<path>`)
 * or a legacy Supabase `public-media` URL into a bucket/path pair.
 */
export function parseStorageMediaRef(storedValue: string): StorageMediaRef | null {
  const trimmed = storedValue.trim();
  if (!trimmed) {
    return null;
  }

  if (trimmed.startsWith(INTERNAL_MEDIA_PREFIX)) {
    const path = sanitizeRelativeStoragePath(trimmed.slice(INTERNAL_MEDIA_PREFIX.length));
    return path ? { bucket: 'internal-media', path } : null;
  }

  if (trimmed.startsWith(PUBLIC_MEDIA_PREFIX)) {
    const path = sanitizeRelativeStoragePath(trimmed.slice(PUBLIC_MEDIA_PREFIX.length));
    return path ? { bucket: 'public-media', path } : null;
  }

  try {
    const parsedUrl = new URL(trimmed);
    const publicMarker = '/storage/v1/object/public/public-media/';
    if (parsedUrl.protocol === 'https:' && parsedUrl.pathname.includes(publicMarker)) {
      const idx = parsedUrl.pathname.indexOf(publicMarker);
      const path = sanitizeRelativeStoragePath(
        decodeURIComponent(parsedUrl.pathname.slice(idx + publicMarker.length)),
      );
      return path ? { bucket: 'public-media', path } : null;
    }
  } catch {
    return null;
  }

  return null;
}

function formatStoredMediaValue(bucket: StorageBucket, path: string): string {
  return bucket === 'internal-media'
    ? `${INTERNAL_MEDIA_PREFIX}${path}`
    : `${PUBLIC_MEDIA_PREFIX}${path}`;
}

async function downloadedDataToBuffer(
  data: Blob | Buffer | Uint8Array | ArrayBuffer,
): Promise<Buffer> {
  if (Buffer.isBuffer(data)) {
    return data;
  }
  if (data instanceof Uint8Array) {
    return Buffer.from(data);
  }
  if (data instanceof ArrayBuffer) {
    return Buffer.from(data);
  }
  return Buffer.from(await data.arrayBuffer());
}

export type UploadMediaAssetParams = {
  fileBuffer: Buffer;
  folder: string;
  visibility: MediaVisibility;
  maxWidth?: number;
  quality?: number;
};

export type UploadMediaAssetResult = {
  ref: StorageMediaRef;
  storedValue: string;
  publicUrl: string | null;
  width: number;
  height: number;
};

/**
 * Compresses an uploaded image to WebP and routes it to `public-media` or `internal-media`.
 */
export async function uploadMediaAsset(
  params: UploadMediaAssetParams,
  storageClient?: StorageAdminLike,
): Promise<UploadMediaAssetResult> {
  const folder = validateMediaFolder(params.folder);
  const visibility = validateMediaVisibility(params.visibility);

  const compressed = await compressImageToWebp(params.fileBuffer, {
    maxWidth: params.maxWidth,
    quality: params.quality,
  });

  const bucket: StorageBucket = visibility === 'internal' ? 'internal-media' : 'public-media';
  const path = `${folder}/${Date.now()}-${randomUUID()}.webp`;
  const client = storageClient ?? createSupabaseStorageAdmin();

  const { error } = await client.from(bucket).upload(path, compressed.buffer, {
    contentType: compressed.contentType,
    upsert: false,
    cacheControl: visibility === 'public' ? '31536000' : '3600',
  });

  if (error) {
    throw new Error(`Không thể tải ảnh lên Supabase Storage (${bucket}): ${error.message}`);
  }

  const storedValue = formatStoredMediaValue(bucket, path);
  const publicUrl =
    bucket === 'public-media' ? client.from('public-media').getPublicUrl(path).data.publicUrl : null;

  return {
    ref: { bucket, path },
    storedValue,
    publicUrl,
    width: compressed.width,
    height: compressed.height,
  };
}

/**
 * Resolves a stored media reference or legacy HTTPS URL into a renderable URL.
 * Never exposes `internal-media:` references or generates signed URLs when `allowInternal` is false.
 */
export async function resolveMediaUrl(
  refOrUrl: string | null | undefined,
  opts: { allowInternal: boolean },
  storageClient?: StorageAdminLike,
): Promise<string | null> {
  const trimmed = refOrUrl?.trim();
  if (!trimmed) {
    return null;
  }

  if (trimmed.startsWith(INTERNAL_MEDIA_PREFIX)) {
    if (!opts.allowInternal) {
      return null;
    }

    const ref = parseStorageMediaRef(trimmed);
    if (!ref || ref.bucket !== 'internal-media') {
      return null;
    }

    const client = storageClient ?? createSupabaseStorageAdmin();
    const { data, error } = await client
      .from('internal-media')
      .createSignedUrl(ref.path, INTERNAL_SIGNED_URL_TTL_SECONDS);

    if (error || !data?.signedUrl) {
      return null;
    }

    return data.signedUrl;
  }

  if (trimmed.startsWith(PUBLIC_MEDIA_PREFIX)) {
    const ref = parseStorageMediaRef(trimmed);
    if (!ref || ref.bucket !== 'public-media') {
      return null;
    }

    const client = storageClient ?? createSupabaseStorageAdmin();
    const { data } = client.from('public-media').getPublicUrl(ref.path);
    return data.publicUrl || null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return trimmed;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Batch-resolves an array of stored media references into renderable URLs.
 * Uses Supabase Storage `createSignedUrls` to sign all unique `internal-media:`
 * paths in a single HTTP round-trip when supported by the storage client.
 */
export async function resolveMediaUrls(
  refsOrUrls: ReadonlyArray<string | null | undefined>,
  opts: { allowInternal: boolean },
  storageClient?: StorageAdminLike,
): Promise<Array<string | null>> {
  if (refsOrUrls.length === 0) {
    return [];
  }

  const uniqueInternalPaths = new Set<string>();
  if (opts.allowInternal) {
    for (const raw of refsOrUrls) {
      const trimmed = raw?.trim();
      if (!trimmed || !trimmed.startsWith(INTERNAL_MEDIA_PREFIX)) continue;
      const ref = parseStorageMediaRef(trimmed);
      if (ref && ref.bucket === 'internal-media') {
        uniqueInternalPaths.add(ref.path);
      }
    }
  }

  const signedByPath = new Map<string, string | null>();
  let client: StorageAdminLike | undefined = storageClient;

  if (opts.allowInternal && uniqueInternalPaths.size > 0) {
    client = client ?? createSupabaseStorageAdmin();
    const internalBucket = client.from('internal-media');
    const paths = Array.from(uniqueInternalPaths);

    if (typeof internalBucket.createSignedUrls === 'function') {
      const { data, error } = await internalBucket.createSignedUrls(
        paths,
        INTERNAL_SIGNED_URL_TTL_SECONDS,
      );
      if (!error && Array.isArray(data)) {
        for (let i = 0; i < data.length; i++) {
          const item = data[i];
          const key = item?.path ?? paths[i];
          if (key) {
            signedByPath.set(key, item?.signedUrl && !item.error ? item.signedUrl : null);
          }
        }
      }
    } else {
      await Promise.all(
        paths.map(async (path) => {
          const { data, error } = await internalBucket.createSignedUrl(
            path,
            INTERNAL_SIGNED_URL_TTL_SECONDS,
          );
          signedByPath.set(path, !error && data?.signedUrl ? data.signedUrl : null);
        }),
      );
    }
  }

  return Promise.all(
    refsOrUrls.map(async (raw) => {
      const trimmed = raw?.trim();
      if (!trimmed) return null;

      if (trimmed.startsWith(INTERNAL_MEDIA_PREFIX)) {
        if (!opts.allowInternal) return null;
        const ref = parseStorageMediaRef(trimmed);
        if (!ref || ref.bucket !== 'internal-media') return null;
        return signedByPath.get(ref.path) ?? null;
      }

      return resolveMediaUrl(trimmed, opts, client);
    }),
  );
}

const DEFAULT_MIGRATABLE_PREFIXES = ['events/', 'recaps/'] as const;

/**
 * Migrates media files between `public-media` and `internal-media` when visibility changes,
 * deleting stale copies from the source bucket and returning an updated reference map.
 * Rejects storage references outside allowed CMS prefixes to prevent cross-feature asset tampering.
 */
export async function migrateMediaVisibility(
  storedValues: string[],
  from: MediaVisibility,
  to: MediaVisibility,
  storageClient?: StorageAdminLike,
  options?: { allowedPrefixes?: readonly string[] },
): Promise<Record<string, string>> {
  const sourceVisibility = validateMediaVisibility(from);
  const targetVisibility = validateMediaVisibility(to);
  const allowedPrefixes = options?.allowedPrefixes ?? DEFAULT_MIGRATABLE_PREFIXES;

  const uniqueValues = Array.from(
    new Set(storedValues.map((value) => value.trim()).filter(Boolean)),
  );

  const mapping: Record<string, string> = {};
  if (uniqueValues.length === 0) {
    return mapping;
  }

  if (sourceVisibility === targetVisibility) {
    for (const value of uniqueValues) {
      mapping[value] = value;
    }
    return mapping;
  }

  const fromBucket: StorageBucket =
    sourceVisibility === 'internal' ? 'internal-media' : 'public-media';
  const toBucket: StorageBucket =
    targetVisibility === 'internal' ? 'internal-media' : 'public-media';

  const client = storageClient ?? createSupabaseStorageAdmin();
  const uploadedPaths: string[] = [];
  const sourcePathsToRemove: string[] = [];
  const migratedPaths = new Set<string>();

  try {
    for (const value of uniqueValues) {
      const ref = parseStorageMediaRef(value);
      if (!ref || ref.bucket !== fromBucket) {
        mapping[value] = value;
        continue;
      }

      if (
        allowedPrefixes.length > 0 &&
        !allowedPrefixes.some((prefix) => ref.path.startsWith(prefix))
      ) {
        throw new Error(
          `Không được phép di chuyển tệp media ngoài thư mục sự kiện CMS (${ref.path})`,
        );
      }

      if (!migratedPaths.has(ref.path)) {
        const { data, error: downloadError } = await client.from(fromBucket).download(ref.path);
        if (downloadError || !data) {
          throw new Error(
            `Không thể tải tệp nguồn khi chuyển quyền hiển thị (${fromBucket}/${ref.path}): ${downloadError?.message ?? 'missing data'}`,
          );
        }

        const fileBuffer = await downloadedDataToBuffer(data);

        const { error: uploadError } = await client.from(toBucket).upload(ref.path, fileBuffer, {
          contentType: 'image/webp',
          upsert: true,
          cacheControl: targetVisibility === 'public' ? '31536000' : '3600',
        });

        if (uploadError) {
          throw new Error(
            `Không thể ghi tệp đích khi chuyển quyền hiển thị (${toBucket}/${ref.path}): ${uploadError.message}`,
          );
        }

        uploadedPaths.push(ref.path);
        sourcePathsToRemove.push(ref.path);
        migratedPaths.add(ref.path);
      }

      mapping[value] = formatStoredMediaValue(toBucket, ref.path);
    }
  } catch (error) {
    if (uploadedPaths.length > 0) {
      try {
        await client.from(toBucket).remove(uploadedPaths);
      } catch {
        // Best-effort rollback of newly uploaded target objects
      }
    }
    throw error;
  }

  if (sourcePathsToRemove.length > 0) {
    const { error: removeError } = await client.from(fromBucket).remove(sourcePathsToRemove);
    if (removeError) {
      if (uploadedPaths.length > 0) {
        try {
          await client.from(toBucket).remove(uploadedPaths);
        } catch {
          // Best-effort rollback of newly uploaded target objects
        }
      }
      throw new Error(
        `Không thể xóa bản sao cũ sau khi di chuyển (${fromBucket}): ${removeError.message}`,
      );
    }
  }

  return mapping;
}
