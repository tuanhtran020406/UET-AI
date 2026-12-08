import sharp from 'sharp';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthError } from '@/modules/auth/guards';

const { requireEditorOrAdminMock, createSupabaseAdminClientMock } = vi.hoisted(() => ({
  requireEditorOrAdminMock: vi.fn(),
  createSupabaseAdminClientMock: vi.fn(),
}));

vi.mock('@/modules/auth/guards', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/modules/auth/guards')>();
  return {
    ...actual,
    requireEditorOrAdmin: requireEditorOrAdminMock,
  };
});

vi.mock('@/lib/supabase/admin', () => ({
  createSupabaseAdminClient: createSupabaseAdminClientMock,
}));

import {
  MediaValidationError,
  compressImageToWebp,
} from '@/modules/media/compress';
import {
  INTERNAL_MEDIA_PREFIX,
  PUBLIC_MEDIA_PREFIX,
  migrateMediaVisibility,
  resolveMediaUrl,
  resolveMediaUrls,
  uploadMediaAsset,
  type StorageAdminLike,
  type StorageBucket,
} from '@/modules/media/storage';
import { POST as uploadMediaRoute } from '@/app/api/cms/media/upload/route';

function createInMemoryStorageMock() {
  const buckets: Record<StorageBucket, Map<string, { data: Buffer; contentType?: string }>> = {
    'public-media': new Map(),
    'internal-media': new Map(),
  };

  const calls = {
    upload: [] as Array<{ bucket: StorageBucket; path: string; contentType?: string }>,
    download: [] as Array<{ bucket: StorageBucket; path: string }>,
    remove: [] as Array<{ bucket: StorageBucket; paths: string[] }>,
    getPublicUrl: [] as Array<{ bucket: StorageBucket; path: string }>,
    createSignedUrl: [] as Array<{ bucket: StorageBucket; path: string; expiresIn: number }>,
  };

  const client: StorageAdminLike = {
    from(bucket: StorageBucket) {
      return {
        async upload(path: string, body: Buffer, options?: { contentType?: string; upsert?: boolean }) {
          calls.upload.push({ bucket, path, contentType: options?.contentType });
          if (!options?.upsert && buckets[bucket].has(path)) {
            return { data: null, error: { message: 'Already exists' } };
          }
          buckets[bucket].set(path, {
            data: Buffer.from(body),
            contentType: options?.contentType,
          });
          return { data: { path }, error: null };
        },
        async download(path: string) {
          calls.download.push({ bucket, path });
          const entry = buckets[bucket].get(path);
          if (!entry) {
            return { data: null, error: { message: 'Object not found' } };
          }
          return {
            data: new Blob([Uint8Array.from(entry.data)], {
              type: entry.contentType ?? 'image/webp',
            }),
            error: null,
          };
        },
        async remove(paths: string[]) {
          calls.remove.push({ bucket, paths });
          for (const p of paths) {
            buckets[bucket].delete(p);
          }
          return { data: paths, error: null };
        },
        getPublicUrl(path: string) {
          calls.getPublicUrl.push({ bucket, path });
          return {
            data: {
              publicUrl: `https://example.supabase.co/storage/v1/object/public/${bucket}/${path}`,
            },
          };
        },
        async createSignedUrl(path: string, expiresIn: number) {
          calls.createSignedUrl.push({ bucket, path, expiresIn });
          return {
            data: {
              signedUrl: `https://example.supabase.co/storage/v1/object/sign/${bucket}/${path}?token=signed-${expiresIn}`,
            },
            error: null,
          };
        },
      };
    },
  };

  return { client, buckets, calls };
}

async function createSamplePng(width: number, height: number): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 2, g: 132, b: 199, alpha: 1 },
    },
  })
    .png()
    .toBuffer();
}

describe('compressImageToWebp', () => {
  it('compresses a 2400x1200 PNG to WebP resized to width <= 1600', async () => {
    const input = await createSamplePng(2400, 1200);
    const result = await compressImageToWebp(input);

    expect(result.contentType).toBe('image/webp');
    expect(result.width).toBe(1600);
    expect(result.height).toBe(800);

    const outputMeta = await sharp(result.buffer).metadata();
    expect(outputMeta.format).toBe('webp');
    expect(outputMeta.width).toBe(1600);
    expect(outputMeta.height).toBe(800);
  });

  it('rejects raw SVG payloads with MediaValidationError (400)', async () => {
    const svgBuffer = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');

    await expect(compressImageToWebp(svgBuffer)).rejects.toSatisfy((err: unknown) => {
      return err instanceof MediaValidationError && err.status === 400;
    });
  });

  it('rejects files larger than 10MB with MediaValidationError (400)', async () => {
    const oversized = Buffer.alloc(10 * 1024 * 1024 + 1, 0);

    await expect(compressImageToWebp(oversized)).rejects.toSatisfy((err: unknown) => {
      return err instanceof MediaValidationError && err.status === 400;
    });
  });

  it('rejects non-image buffers with MediaValidationError (400)', async () => {
    const textBuffer = Buffer.from('not-an-image-just-plain-text');

    await expect(compressImageToWebp(textBuffer)).rejects.toSatisfy((err: unknown) => {
      return err instanceof MediaValidationError && err.status === 400;
    });
  });

  it('rejects corrupt/truncated image payloads during decoding with MediaValidationError (400)', async () => {
    const validPng = await createSamplePng(400, 400);
    // Truncate halfway through IDAT so metadata() parses format='png',
    // while sharp decoding fails during .toBuffer().
    const truncatedPng = validPng.subarray(0, Math.floor(validPng.byteLength / 2));

    await expect(compressImageToWebp(truncatedPng)).rejects.toSatisfy((err: unknown) => {
      return err instanceof MediaValidationError && err.status === 400 && err.code === 'INVALID_IMAGE';
    });
  });
});

describe('dual-bucket storage & visibility migration', () => {
  it('uploads internal media to internal-media with publicUrl: null and internal-media: prefix', async () => {
    const storage = createInMemoryStorageMock();
    const png = await createSamplePng(800, 600);

    const result = await uploadMediaAsset(
      {
        fileBuffer: png,
        folder: 'events',
        visibility: 'internal',
      },
      storage.client,
    );

    expect(result.ref.bucket).toBe('internal-media');
    expect(result.ref.path.startsWith('events/')).toBe(true);
    expect(result.ref.path.endsWith('.webp')).toBe(true);
    expect(result.storedValue).toBe(`${INTERNAL_MEDIA_PREFIX}${result.ref.path}`);
    expect(result.publicUrl).toBeNull();
    expect(storage.buckets['internal-media'].has(result.ref.path)).toBe(true);
    expect(storage.buckets['public-media'].size).toBe(0);
  });

  it('uploads public media to public-media and returns publicUrl and public-media: storedValue', async () => {
    const storage = createInMemoryStorageMock();
    const png = await createSamplePng(800, 600);

    const result = await uploadMediaAsset(
      {
        fileBuffer: png,
        folder: 'projects',
        visibility: 'public',
      },
      storage.client,
    );

    expect(result.ref.bucket).toBe('public-media');
    expect(result.ref.path.startsWith('projects/')).toBe(true);
    expect(result.ref.path.endsWith('.webp')).toBe(true);
    expect(result.storedValue).toBe(`${PUBLIC_MEDIA_PREFIX}${result.ref.path}`);
    expect(result.publicUrl).toBe(
      `https://example.supabase.co/storage/v1/object/public/public-media/${result.ref.path}`,
    );
    expect(storage.buckets['public-media'].has(result.ref.path)).toBe(true);
    expect(storage.buckets['internal-media'].size).toBe(0);
  });

  it('resolveMediaUrl blocks internal-media when allowInternal is false without touching Storage', async () => {
    const storage = createInMemoryStorageMock();

    const url = await resolveMediaUrl(
      'internal-media:events/poster.webp',
      { allowInternal: false },
      storage.client,
    );

    expect(url).toBeNull();
    expect(storage.calls.createSignedUrl).toHaveLength(0);
  });

  it('resolveMediaUrl creates 3600s signed URL for internal-media when allowInternal is true', async () => {
    const storage = createInMemoryStorageMock();

    const url = await resolveMediaUrl(
      'internal-media:events/poster.webp',
      { allowInternal: true },
      storage.client,
    );

    expect(storage.calls.createSignedUrl).toEqual([
      { bucket: 'internal-media', path: 'events/poster.webp', expiresIn: 3600 },
    ]);
    expect(url).toBe(
      'https://example.supabase.co/storage/v1/object/sign/internal-media/events/poster.webp?token=signed-3600',
    );
  });

  it('resolveMediaUrl resolves public-media: refs and blocks traversal/unknown schemes', async () => {
    const storage = createInMemoryStorageMock();

    expect(
      await resolveMediaUrl('public-media:projects/cover.webp', { allowInternal: false }, storage.client),
    ).toBe('https://example.supabase.co/storage/v1/object/public/public-media/projects/cover.webp');

    expect(
      await resolveMediaUrl('internal-media:../secret.webp', { allowInternal: true }, storage.client),
    ).toBeNull();

    expect(
      await resolveMediaUrl('https://cdn.example.com/banner.webp', { allowInternal: false }, storage.client),
    ).toBe('https://cdn.example.com/banner.webp');

    expect(
      await resolveMediaUrl('javascript:alert(1)', { allowInternal: true }, storage.client),
    ).toBeNull();
  });

  it('resolveMediaUrls batch-signs internal-media refs in one createSignedUrls call and strips them when allowInternal is false', async () => {
    const batchSpy = vi.fn(async (paths: string[], expiresIn: number) => ({
      data: paths.map((path) => ({
        path,
        signedUrl: `https://example.supabase.co/storage/v1/object/sign/internal-media/${path}?token=batch-${expiresIn}`,
        error: null,
      })),
      error: null,
    }));

    const base = createInMemoryStorageMock();
    const batchClient = {
      from(bucket: 'public-media' | 'internal-media') {
        const b = base.client.from(bucket);
        return {
          ...b,
          createSignedUrls: batchSpy,
        };
      },
    };

    const guestUrls = await resolveMediaUrls(
      ['internal-media:events/a.webp', 'public-media:events/b.webp'],
      { allowInternal: false },
      batchClient,
    );
    expect(guestUrls).toEqual([
      null,
      'https://example.supabase.co/storage/v1/object/public/public-media/events/b.webp',
    ]);
    expect(batchSpy).not.toHaveBeenCalled();

    const memberUrls = await resolveMediaUrls(
      ['internal-media:events/a.webp', 'internal-media:recaps/c.webp', 'internal-media:events/a.webp'],
      { allowInternal: true },
      batchClient,
    );
    expect(batchSpy).toHaveBeenCalledTimes(1);
    expect(batchSpy).toHaveBeenCalledWith(['events/a.webp', 'recaps/c.webp'], 3600);
    expect(memberUrls).toEqual([
      'https://example.supabase.co/storage/v1/object/sign/internal-media/events/a.webp?token=batch-3600',
      'https://example.supabase.co/storage/v1/object/sign/internal-media/recaps/c.webp?token=batch-3600',
      'https://example.supabase.co/storage/v1/object/sign/internal-media/events/a.webp?token=batch-3600',
    ]);
  });

  it('migrateMediaVisibility moves assets between public-media and internal-media and removes stale copies', async () => {
    const storage = createInMemoryStorageMock();
    const png = await createSamplePng(400, 300);

    const uploaded = await uploadMediaAsset(
      { fileBuffer: png, folder: 'recaps', visibility: 'public' },
      storage.client,
    );

    // Public -> Internal
    const toInternalMap = await migrateMediaVisibility(
      [uploaded.storedValue],
      'public',
      'internal',
      storage.client,
    );

    const expectedInternalRef = `${INTERNAL_MEDIA_PREFIX}${uploaded.ref.path}`;
    expect(toInternalMap).toEqual({
      [uploaded.storedValue]: expectedInternalRef,
    });
    expect(storage.buckets['public-media'].has(uploaded.ref.path)).toBe(false);
    expect(storage.buckets['internal-media'].has(uploaded.ref.path)).toBe(true);

    // Internal -> Public
    const toPublicMap = await migrateMediaVisibility(
      [expectedInternalRef],
      'internal',
      'public',
      storage.client,
    );

    expect(toPublicMap).toEqual({
      [expectedInternalRef]: uploaded.storedValue,
    });
    expect(storage.buckets['internal-media'].has(uploaded.ref.path)).toBe(false);
    expect(storage.buckets['public-media'].has(uploaded.ref.path)).toBe(true);
  });

  it('migrateMediaVisibility preserves all source files and rolls back target uploads on partial failure', async () => {
    const storage = createInMemoryStorageMock();
    const png1 = await createSamplePng(400, 300);
    const png2 = await createSamplePng(500, 300);

    const asset1 = await uploadMediaAsset(
      { fileBuffer: png1, folder: 'events', visibility: 'public' },
      storage.client,
    );
    const asset2 = await uploadMediaAsset(
      { fileBuffer: png2, folder: 'recaps', visibility: 'public' },
      storage.client,
    );

    let internalUploadCount = 0;
    const flakyStorage: StorageAdminLike = {
      from(bucket: StorageBucket) {
        const inner = storage.client.from(bucket);
        if (bucket !== 'internal-media') {
          return inner;
        }
        return {
          ...inner,
          async upload(path, body, options) {
            internalUploadCount += 1;
            if (internalUploadCount === 2) {
              return { data: null, error: { message: 'Simulated target upload failure' } };
            }
            return inner.upload(path, body, options);
          },
        };
      },
    };

    await expect(
      migrateMediaVisibility(
        [asset1.storedValue, asset2.storedValue],
        'public',
        'internal',
        flakyStorage,
      ),
    ).rejects.toThrow();

    // Neither source file should be deleted when a later item fails
    expect(storage.buckets['public-media'].has(asset1.ref.path)).toBe(true);
    expect(storage.buckets['public-media'].has(asset2.ref.path)).toBe(true);
    // Earlier target upload should be rolled back
    expect(storage.buckets['internal-media'].size).toBe(0);
    expect(storage.calls.remove.filter((c) => c.bucket === 'public-media')).toHaveLength(0);
  });

  it('migrateMediaVisibility blocks cross-feature storage migration outside CMS event prefixes', async () => {
    const storage = createInMemoryStorageMock();
    const png = await createSamplePng(400, 400);
    await storage.client.from('internal-media').upload('logo-contest/logo-contest/images/secret.webp', png, {
      contentType: 'image/webp',
    });

    await expect(
      migrateMediaVisibility(
        ['internal-media:logo-contest/logo-contest/images/secret.webp'],
        'internal',
        'public',
        storage.client,
      ),
    ).rejects.toThrow(/ngoài thư mục/i);

    expect(
      storage.buckets['internal-media'].has('logo-contest/logo-contest/images/secret.webp'),
    ).toBe(true);
    expect(storage.buckets['public-media'].size).toBe(0);
  });
});

describe('POST /api/cms/media/upload', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401/403 when requireEditorOrAdmin rejects', async () => {
    requireEditorOrAdminMock.mockRejectedValueOnce(
      new AuthError('Yêu cầu đăng nhập', 401, 'UNAUTHENTICATED'),
    );

    const formData = new FormData();
    const request = new Request('http://localhost/api/cms/media/upload', {
      method: 'POST',
      body: formData,
    });

    const res = await uploadMediaRoute(request);
    expect(res.status).toBe(401);

    requireEditorOrAdminMock.mockRejectedValueOnce(
      new AuthError('Không có quyền', 403, 'EDITOR_REQUIRED'),
    );

    const res403 = await uploadMediaRoute(
      new Request('http://localhost/api/cms/media/upload', {
        method: 'POST',
        body: new FormData(),
      }),
    );
    expect(res403.status).toBe(403);
  });

  it('validates folder whitelist and visibility and rejects SVG with 400', async () => {
    requireEditorOrAdminMock.mockResolvedValue({
      kind: 'admin',
      admin: { adminId: 'a1', username: 'root', isRoot: true },
    });

    const png = await createSamplePng(200, 200);
    const pngBytes = Uint8Array.from(png);

    // Invalid folder
    const badFolderForm = new FormData();
    badFolderForm.set('file', new File([pngBytes], 'poster.png', { type: 'image/png' }));
    badFolderForm.set('folder', '../secrets');
    badFolderForm.set('visibility', 'public');

    const badFolderRes = await uploadMediaRoute(
      new Request('http://localhost/api/cms/media/upload', {
        method: 'POST',
        body: badFolderForm,
      }),
    );
    expect(badFolderRes.status).toBe(400);

    // Invalid visibility
    const badVisForm = new FormData();
    badVisForm.set('file', new File([pngBytes], 'poster.png', { type: 'image/png' }));
    badVisForm.set('folder', 'events');
    badVisForm.set('visibility', 'secret');

    const badVisRes = await uploadMediaRoute(
      new Request('http://localhost/api/cms/media/upload', {
        method: 'POST',
        body: badVisForm,
      }),
    );
    expect(badVisRes.status).toBe(400);

    // SVG upload rejected with 400
    const svgForm = new FormData();
    svgForm.set(
      'file',
      new File(['<svg><script>alert(1)</script></svg>'], 'xss.svg', { type: 'image/svg+xml' }),
    );
    svgForm.set('folder', 'events');
    svgForm.set('visibility', 'public');

    const svgRes = await uploadMediaRoute(
      new Request('http://localhost/api/cms/media/upload', {
        method: 'POST',
        body: svgForm,
      }),
    );
    expect(svgRes.status).toBe(400);

    // Corrupt/truncated PNG payload rejected with 400 (not 500)
    const corruptForm = new FormData();
    corruptForm.set(
      'file',
      new File([Uint8Array.from(png.subarray(0, Math.floor(png.byteLength / 2)))], 'corrupt.png', {
        type: 'image/png',
      }),
    );
    corruptForm.set('folder', 'events');
    corruptForm.set('visibility', 'public');

    const corruptRes = await uploadMediaRoute(
      new Request('http://localhost/api/cms/media/upload', {
        method: 'POST',
        body: corruptForm,
      }),
    );
    expect(corruptRes.status).toBe(400);
  });

  it('uploads valid image and returns storedValue, publicUrl, bucket, path, width, height', async () => {
    requireEditorOrAdminMock.mockResolvedValue({
      kind: 'admin',
      admin: { adminId: 'a1', username: 'root', isRoot: true },
    });

    const storage = createInMemoryStorageMock();
    createSupabaseAdminClientMock.mockReturnValue({
      storage: storage.client,
    });

    const png = await createSamplePng(2000, 1000);
    const form = new FormData();
    form.set('file', new File([Uint8Array.from(png)], 'banner.png', { type: 'image/png' }));
    form.set('folder', 'events');
    form.set('visibility', 'public');

    const res = await uploadMediaRoute(
      new Request('http://localhost/api/cms/media/upload', {
        method: 'POST',
        body: form,
      }),
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.bucket).toBe('public-media');
    expect(json.path).toMatch(/^events\/.*\.webp$/);
    expect(json.storedValue).toBe(`public-media:${json.path}`);
    expect(json.publicUrl).toBe(
      `https://example.supabase.co/storage/v1/object/public/public-media/${json.path}`,
    );
    expect(json.width).toBe(1600);
    expect(json.height).toBe(800);
  });

  it('uploads internal visibility image via route and returns publicUrl: null', async () => {
    requireEditorOrAdminMock.mockResolvedValue({
      kind: 'member',
      member: {
        memberId: 'm1',
        email: 'editor@uet.vnu.edu.vn',
        role: 'editor',
        status: 'active',
        fullName: 'Editor',
      },
    });

    const storage = createInMemoryStorageMock();
    createSupabaseAdminClientMock.mockReturnValue({
      storage: storage.client,
    });

    const png = await createSamplePng(800, 600);
    const form = new FormData();
    form.set('file', new File([Uint8Array.from(png)], 'internal.png', { type: 'image/png' }));
    form.set('folder', 'recaps');
    form.set('visibility', 'internal');

    const res = await uploadMediaRoute(
      new Request('http://localhost/api/cms/media/upload', {
        method: 'POST',
        body: form,
      }),
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.bucket).toBe('internal-media');
    expect(json.path).toMatch(/^recaps\/.*\.webp$/);
    expect(json.storedValue).toBe(`internal-media:${json.path}`);
    expect(json.publicUrl).toBeNull();
    expect(json.width).toBe(800);
    expect(json.height).toBe(600);
  });
});
