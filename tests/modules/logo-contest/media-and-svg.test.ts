import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import {
  INTERNAL_MEDIA_PREFIX,
  type StorageAdminLike,
  type StorageBucket,
} from '@/modules/media/storage';
import { LogoContestError } from '@/modules/logo-contest/types';
import {
  MAX_CONTEST_IMAGE_BYTES,
  MAX_CONTEST_IMAGE_DIMENSION,
  MAX_CONTEST_SVG_BYTES,
  MIN_CONTEST_IMAGE_DIMENSION,
  downloadLogoContestSvg,
  uploadLogoContestImage,
  uploadLogoContestSvg,
  validateAndProcessLogoImage,
  validateAndSanitizeSvg,
} from '@/modules/logo-contest/media';

function createInMemoryStorageMock() {
  const buckets: Record<StorageBucket, Map<string, { data: Buffer; contentType?: string }>> = {
    'public-media': new Map(),
    'internal-media': new Map(),
  };

  const calls = {
    upload: [] as Array<{
      bucket: StorageBucket;
      path: string;
      contentType?: string;
      cacheControl?: string;
      upsert?: boolean;
    }>,
    download: [] as Array<{ bucket: StorageBucket; path: string }>,
  };

  const client: StorageAdminLike = {
    from(bucket: StorageBucket) {
      return {
        async upload(
          path: string,
          body: Buffer | Uint8Array,
          options?: { contentType?: string; upsert?: boolean; cacheControl?: string },
        ) {
          calls.upload.push({
            bucket,
            path,
            contentType: options?.contentType,
            cacheControl: options?.cacheControl,
            upsert: options?.upsert,
          });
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
              type: entry.contentType ?? 'application/octet-stream',
            }),
            error: null,
          };
        },
        async remove(paths: string[]) {
          for (const p of paths) {
            buckets[bucket].delete(p);
          }
          return { data: paths, error: null };
        },
        getPublicUrl(path: string) {
          return {
            data: {
              publicUrl: `https://example.supabase.co/storage/v1/object/public/${bucket}/${path}`,
            },
          };
        },
        async createSignedUrl(path: string, expiresIn: number) {
          return {
            data: {
              signedUrl: `https://example.supabase.co/storage/v1/object/sign/${bucket}/${path}?exp=${expiresIn}`,
            },
            error: null,
          };
        },
      };
    },
  };

  return { client, buckets, calls };
}

async function createPng(width: number, height: number): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 15, g: 118, b: 110, alpha: 1 },
    },
  })
    .png()
    .toBuffer();
}

async function createJpeg(width: number, height: number): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 30, g: 64, b: 175 },
    },
  })
    .jpeg({ quality: 90 })
    .toBuffer();
}

async function expectContestError(
  promiseOrFn: Promise<unknown> | (() => unknown),
  status: 400 | 401 | 403 | 404 | 409,
  code?: string,
) {
  let caught: unknown;
  try {
    if (typeof promiseOrFn === 'function') {
      await promiseOrFn();
    } else {
      await promiseOrFn;
    }
  } catch (err) {
    caught = err;
  }
  expect(caught).toBeInstanceOf(LogoContestError);
  const err = caught as LogoContestError;
  expect(err.status).toBe(status);
  if (code) {
    expect(err.code).toBe(code);
  }
}

describe('Logo Contest constants', () => {
  it('exposes expected media limits', () => {
    expect(MAX_CONTEST_IMAGE_BYTES).toBe(10 * 1024 * 1024);
    expect(MIN_CONTEST_IMAGE_DIMENSION).toBe(1024);
    expect(MAX_CONTEST_IMAGE_DIMENSION).toBe(1600);
    expect(MAX_CONTEST_SVG_BYTES).toBe(2 * 1024 * 1024);
  });
});

describe('validateAndProcessLogoImage', () => {
  it('accepts a 1024x1024 PNG and converts to 1024x1024 WebP', async () => {
    const input = await createPng(1024, 1024);
    const result = await validateAndProcessLogoImage(input);

    expect(result.contentType).toBe('image/webp');
    expect(result.width).toBe(1024);
    expect(result.height).toBe(1024);

    const meta = await sharp(result.buffer).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.width).toBe(1024);
    expect(meta.height).toBe(1024);
  });

  it('clamps a 2048x2048 JPEG down to 1600x1600 WebP', async () => {
    const input = await createJpeg(2048, 2048);
    const result = await validateAndProcessLogoImage(input);

    expect(result.contentType).toBe('image/webp');
    expect(result.width).toBe(1600);
    expect(result.height).toBe(1600);

    const meta = await sharp(result.buffer).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.width).toBe(1600);
    expect(meta.height).toBe(1600);
  });

  it('strips EXIF Artist and Copyright metadata completely', async () => {
    const inputWithExif = await sharp({
      create: {
        width: 1200,
        height: 1200,
        channels: 3,
        background: { r: 220, g: 38, b: 38 },
      },
    })
      .jpeg({ quality: 90 })
      .withMetadata({
        exif: {
          IFD0: {
            Artist: 'Secret Author Name',
            Copyright: 'Copyright Secret Author 2026',
          },
        },
      })
      .toBuffer();

    const inputMeta = await sharp(inputWithExif).metadata();
    expect(inputMeta.exif).toBeDefined();
    expect(inputWithExif.includes(Buffer.from('Secret Author Name'))).toBe(true);

    const result = await validateAndProcessLogoImage(inputWithExif);
    const outputMeta = await sharp(result.buffer).metadata();
    expect(outputMeta.exif).toBeUndefined();
    expect(outputMeta.iptc).toBeUndefined();
    expect(outputMeta.xmp).toBeUndefined();
    expect(result.buffer.includes(Buffer.from('Secret Author Name'))).toBe(false);
    expect(result.buffer.includes(Buffer.from('Copyright Secret Author 2026'))).toBe(false);
  });

  it('respects EXIF orientation 6 (swaps axes before resize) and accepts non-square proportions', async () => {
    const rotatedRect = await sharp({
      create: {
        width: 1024,
        height: 600,
        channels: 3,
        background: { r: 10, g: 20, b: 30 },
      },
    })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();

    const result = await validateAndProcessLogoImage(rotatedRect);
    expect(result.contentType).toBe('image/webp');
    expect(result.width).toBe(600);
    expect(result.height).toBe(1024);
  });

  it('accepts non-square 1024x600 and smaller 447x447 PNGs without aspect or resolution locks', async () => {
    const rectInput = await createPng(1024, 600);
    const rectOut = await validateAndProcessLogoImage(rectInput);
    expect(rectOut.width).toBe(1024);
    expect(rectOut.height).toBe(600);

    const smallInput = await createPng(447, 447);
    const smallOut = await validateAndProcessLogoImage(smallInput);
    expect(smallOut.width).toBe(447);
    expect(smallOut.height).toBe(447);
  });

  it('rejects WebP input format (only PNG/JPEG allowed) with 400', async () => {
    const webpInput = await sharp({
      create: {
        width: 1024,
        height: 1024,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 1 },
      },
    })
      .webp()
      .toBuffer();

    await expectContestError(validateAndProcessLogoImage(webpInput), 400);
  });

  it('rejects SVG payload with SVG_NOT_ALLOWED (400)', async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"></svg>');
    await expectContestError(validateAndProcessLogoImage(svg), 400, 'SVG_NOT_ALLOWED');
  });

  it('rejects empty buffer (EMPTY_FILE) and >10MB buffer (FILE_TOO_LARGE)', async () => {
    await expectContestError(validateAndProcessLogoImage(Buffer.alloc(0)), 400, 'EMPTY_FILE');
    await expectContestError(
      validateAndProcessLogoImage(Buffer.alloc(MAX_CONTEST_IMAGE_BYTES + 1, 0)),
      400,
      'FILE_TOO_LARGE',
    );
  });

  it('neutralizes CSS @import ReDoS inputs quickly without backtracking hang', () => {
    const hostileQuotes = "'".repeat(45);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><style>@import ${hostileQuotes}{</style><rect width="10" height="10"/></svg>`;
    const started = Date.now();
    const res = validateAndSanitizeSvg(Buffer.from(svg, 'utf8'));
    expect(Date.now() - started).toBeLessThan(200);
    expect(res.sanitizedSvg).not.toContain('@import');
  });
});

describe('validateAndSanitizeSvg', () => {
  it('preserves valid gradients, paths, text, and internal <use href="#shape1"/> while stripping XML prolog/comments', () => {
    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Exported from vector tool -->
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1024 1024">
  <title>UET AI Logo</title>
  <defs>
    <linearGradient id="grad1" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0284c7" stop-opacity="1"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
    <clipPath id="clip1">
      <circle cx="512" cy="512" r="400"/>
    </clipPath>
    <path id="shape1" d="M100 100 L900 100 L512 900 Z"/>
  </defs>
  <style>
    .accent { fill: url(#grad1); stroke: #fff; stroke-width: 4; }
  </style>
  <g clip-path="url(#clip1)">
    <rect x="0" y="0" width="1024" height="1024" fill="url(#grad1)"/>
    <use href="#shape1" class="accent"/>
    <use xlink:href="#shape1" opacity="0.5"/>
    <text x="512" y="512" text-anchor="middle"><tspan>UET AI</tspan></text>
  </g>
</svg>`;

    const result = validateAndSanitizeSvg(Buffer.from(svg, 'utf8'));

    expect(result.sanitizedSvg).not.toContain('<?xml');
    expect(result.sanitizedSvg).not.toContain('Exported from vector tool');
    expect(result.sanitizedSvg).toContain('<linearGradient id="grad1"');
    expect(result.sanitizedSvg).toContain('<clipPath id="clip1"');
    expect(result.sanitizedSvg).toContain('fill="url(#grad1)"');
    expect(result.sanitizedSvg).toContain('clip-path="url(#clip1)"');
    expect(result.sanitizedSvg).toContain('<use href="#shape1"');
    expect(result.sanitizedSvg).toContain('<use xlink:href="#shape1"');
    expect(result.sanitizedSvg).toContain('UET AI');
    expect(result.buffer.toString('utf8')).toBe(result.sanitizedSvg);
  });

  it('accepts root <svg> with positive numeric width & height even without viewBox', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect width="1024" height="1024"/></svg>';
    const result = validateAndSanitizeSvg(Buffer.from(svg, 'utf8'));
    expect(result.sanitizedSvg).toContain('<rect');
  });

  it('rejects PNG file renamed to .svg (invalid UTF-8 / non-SVG binary)', async () => {
    const png = await createPng(100, 100);
    await expectContestError(() => validateAndSanitizeSvg(png), 400);
  });

  it('rejects empty, > 2MB, null-byte, and HTML payloads', async () => {
    await expectContestError(() => validateAndSanitizeSvg(Buffer.alloc(0)), 400);
    await expectContestError(
      () => validateAndSanitizeSvg(Buffer.alloc(MAX_CONTEST_SVG_BYTES + 1, 0x20)),
      400,
    );
    await expectContestError(
      () => validateAndSanitizeSvg(Buffer.from('<svg viewBox="0 0 10 10">\0</svg>')),
      400,
    );
    await expectContestError(
      () => validateAndSanitizeSvg(Buffer.from('<!DOCTYPE html><html><body>hi</body></html>')),
      400,
    );
    await expectContestError(
      () => validateAndSanitizeSvg(Buffer.from('<html><body><svg viewBox="0 0 10 10"></svg></body></html>')),
      400,
    );
  });

  it('rejects <!DOCTYPE> and <!ENTITY> declarations (XXE / Billion Laughs)', async () => {
    const xxe = `<!DOCTYPE svg [
      <!ENTITY xxe SYSTEM "file:///etc/passwd">
    ]><svg viewBox="0 0 100 100"><text>&xxe;</text></svg>`;
    await expectContestError(() => validateAndSanitizeSvg(Buffer.from(xxe)), 400);

    const billionLaughs = `<!DOCTYPE lolz [
      <!ENTITY lol "lol">
      <!ENTITY lol2 "&lol;&lol;">
    ]><svg viewBox="0 0 100 100"><text>&lol2;</text></svg>`;
    await expectContestError(() => validateAndSanitizeSvg(Buffer.from(billionLaughs)), 400);
  });

  it('rejects CDATA, secondary processing instructions, unclosed tags, trailing tokens, and depth > 64', async () => {
    await expectContestError(
      () =>
        validateAndSanitizeSvg(
          Buffer.from('<svg viewBox="0 0 10 10"><style><![CDATA[body{}]]></style></svg>'),
        ),
      400,
    );
    await expectContestError(
      () =>
        validateAndSanitizeSvg(
          Buffer.from('<?xml-stylesheet type="text/xsl" href="https://evil.com"?><svg viewBox="0 0 10 10"/>'),
        ),
      400,
    );
    await expectContestError(
      () => validateAndSanitizeSvg(Buffer.from('<svg viewBox="0 0 10 10"><g></svg>')),
      400,
    );
    await expectContestError(
      () => validateAndSanitizeSvg(Buffer.from('<svg viewBox="0 0 10 10"></svg><script>alert(1)</script>')),
      400,
    );
    await expectContestError(
      () => validateAndSanitizeSvg(Buffer.from('<svg><rect width="10" height="10"/></svg>')),
      400,
    );

    const deepOpen = '<g>'.repeat(65);
    const deepClose = '</g>'.repeat(65);
    await expectContestError(
      () => validateAndSanitizeSvg(Buffer.from(`<svg viewBox="0 0 10 10">${deepOpen}${deepClose}</svg>`)),
      400,
    );
  });

  it('strips <script>, <foreignObject>, <iframe>, <image href="https://...">, <a>, animations, and event handlers', () => {
    const dirty = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" onload="alert(1)">
      <script>alert("xss")</script>
      <foreignObject width="100" height="100"><div xmlns="http://www.w3.org/1999/xhtml"><script>alert(2)</script></div></foreignObject>
      <iframe src="https://evil.com"></iframe>
      <image href="https://evil.com/leak.png" width="10" height="10"/>
      <a href="javascript:alert(3)"><circle cx="50" cy="50" r="20"/></a>
      <animate attributeName="x" from="0" to="100" dur="1s"/>
      <rect width="100" height="100" onclick="alert(4)" onmouseover="steal()" src="https://evil.com" fill="red"/>
      <use href="javascript:alert(5)"/>
      <use xlink:href="https://evil.com/evil.svg#x"/>
      <use href="&#106;&#97;&#118;&#97;&#115;&#99;&#114;&#105;&#112;&#116;:alert(6)"/>
    </svg>`;

    const { sanitizedSvg } = validateAndSanitizeSvg(Buffer.from(dirty, 'utf8'));

    expect(sanitizedSvg).not.toMatch(/<script/i);
    expect(sanitizedSvg).not.toContain('alert(');
    expect(sanitizedSvg).not.toMatch(/foreignObject/i);
    expect(sanitizedSvg).not.toMatch(/iframe/i);
    expect(sanitizedSvg).not.toMatch(/<image/i);
    expect(sanitizedSvg).not.toMatch(/<animate/i);
    expect(sanitizedSvg).not.toMatch(/<a\b/i);
    expect(sanitizedSvg).not.toMatch(/\bonload\b/i);
    expect(sanitizedSvg).not.toMatch(/\bonclick\b/i);
    expect(sanitizedSvg).not.toMatch(/\bonmouseover\b/i);
    expect(sanitizedSvg).not.toMatch(/\bsrc=/i);
    expect(sanitizedSvg).not.toMatch(/javascript:/i);
    expect(sanitizedSvg).not.toContain('https://evil.com');
    expect(sanitizedSvg).toContain('<rect width="100" height="100" fill="red"/>');
  });

  it('strips external url(https://...), @import, expression(), and CSS escapes in <style> and style=""', () => {
    const dirtyStyle = `<svg xmlns="https://evil.com/ns" viewBox="0 0 100 100">
      <defs>
        <linearGradient id="safeGrad"><stop offset="0%" stop-color="#000"/></linearGradient>
      </defs>
      <style>
        /* sneaky comment */
        @import url("https://evil.com/x.css");
        @import "https://evil.com/a;b.css";
        .bad { background: url(https://evil.com/track.png); fill: #123456; }
        .sneaky { background: \\75rl(https://evil.com/escaped.png); stroke: #abcdef; }
        .expr { width: expression(alert(1)); }
        .good { fill: url(#safeGrad); }
      </style>
      <rect width="50" height="50" style="fill: url(https://evil.com/a.svg#x); stroke: #000; behavior: url(evil.htc)" fill="url(https://evil.com/b.svg#y)"/>
    </svg>`;

    const { sanitizedSvg } = validateAndSanitizeSvg(Buffer.from(dirtyStyle, 'utf8'));

    expect(sanitizedSvg).not.toContain('@import');
    expect(sanitizedSvg).not.toContain('https://evil.com');
    expect(sanitizedSvg).not.toContain('expression(');
    expect(sanitizedSvg).not.toContain('behavior:');
    expect(sanitizedSvg).toContain('url(#safeGrad)');
    expect(sanitizedSvg).toContain('fill: #123456');
    expect(sanitizedSvg).toContain('stroke: #000');
  });

  it('blocks double-escaped CSS payloads (\\\\5c\\\\5c 75rl, \\\\5c\\\\5c 65xpression, \\\\5c\\\\5c 6aavascript) in <style> and style=""', () => {
    const doubleEscapedSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <style>
        .leak { background: \\5c\\5c 75rl("https://evil.com/leak.png"); fill: #0284c7; }
        .expr { width: \\5c\\5c 65xpression(alert(1)); }
        .js { mask: \\5c\\5c 6aavascript:alert(2); }
      </style>
      <rect width="50" height="50" style="background: \\5c\\5c 75rl(&quot;https://evil.com/inline.png&quot;); stroke: #111;" fill="\\5c\\5c 75rl('https://evil.com/attr.png')"/>
    </svg>`;

    const { sanitizedSvg } = validateAndSanitizeSvg(Buffer.from(doubleEscapedSvg, 'utf8'));

    expect(sanitizedSvg).not.toContain('https://evil.com');
    expect(sanitizedSvg).not.toMatch(/75rl/i);
    expect(sanitizedSvg).not.toMatch(/65xpression/i);
    expect(sanitizedSvg).not.toMatch(/6aavascript/i);
    expect(sanitizedSvg).not.toContain('\\');
    expect(sanitizedSvg).toContain('fill: #0284c7');
    expect(sanitizedSvg).toContain('stroke: #111');
  });

  it('rejects deeply nested @media blocks in <style> without throwing RangeError stack overflow', async () => {
    const nesting = 15000;
    const deeplyNestedCss = `${'@media screen { '.repeat(nesting)}.a { fill: red; }${' }'.repeat(nesting)}`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><style>${deeplyNestedCss}</style><rect width="10" height="10"/></svg>`;

    await expectContestError(() => validateAndSanitizeSvg(Buffer.from(svg, 'utf8')), 400, 'INVALID_SVG');
  });
});

describe('Logo Contest storage helpers', () => {
  it('uploads processed WebP image to internal-media with random UUID path', async () => {
    const storage = createInMemoryStorageMock();
    const png = await createPng(1024, 1024);

    const res1 = await uploadLogoContestImage(
      { contestSlug: 'logo-contest-2026', fileBuffer: png },
      storage.client,
    );
    const res2 = await uploadLogoContestImage(
      { contestSlug: 'logo-contest-2026', fileBuffer: png },
      storage.client,
    );

    expect(res1.width).toBe(1024);
    expect(res1.height).toBe(1024);
    expect(res1.storedRef).toMatch(
      /^internal-media:logo-contest\/logo-contest-2026\/images\/[0-9a-f-]{36}\.webp$/,
    );
    expect(res2.storedRef).not.toBe(res1.storedRef);
    expect(storage.calls.upload[0]).toMatchObject({
      bucket: 'internal-media',
      contentType: 'image/webp',
      cacheControl: '3600',
      upsert: false,
    });
  });

  it('uploads sanitized SVG to internal-media with random UUID path and downloads it cleanly', async () => {
    const storage = createInMemoryStorageMock();
    const dirtySvg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><script>alert(1)</script><circle cx="50" cy="50" r="40"/></svg>',
      'utf8',
    );

    const uploaded = await uploadLogoContestSvg(
      { contestSlug: 'logo-contest-2026', fileBuffer: dirtySvg },
      storage.client,
    );

    expect(uploaded.storedRef).toMatch(
      /^internal-media:logo-contest\/logo-contest-2026\/svg\/[0-9a-f-]{36}\.svg$/,
    );
    expect(storage.calls.upload[0]).toMatchObject({
      bucket: 'internal-media',
      contentType: 'image/svg+xml',
      cacheControl: '3600',
      upsert: false,
    });

    const downloaded = await downloadLogoContestSvg(uploaded.storedRef, storage.client);
    const text = downloaded.toString('utf8');
    expect(text).not.toContain('<script');
    expect(text).toContain('<circle cx="50" cy="50" r="40"/>');
  });

  it('rejects invalid contestSlug, invalid storedRef, and returns 404 when SVG missing', async () => {
    const storage = createInMemoryStorageMock();
    const png = await createPng(1024, 1024);
    const svg = Buffer.from('<svg viewBox="0 0 10 10"><rect width="10" height="10"/></svg>');

    await expectContestError(
      uploadLogoContestImage({ contestSlug: '../evil', fileBuffer: png }, storage.client),
      400,
    );
    await expectContestError(
      uploadLogoContestSvg({ contestSlug: 'UPPER_BAD', fileBuffer: svg }, storage.client),
      400,
    );
    await expectContestError(
      downloadLogoContestSvg('public-media:logo-contest/a/svg/x.svg', storage.client),
      400,
    );
    await expectContestError(
      downloadLogoContestSvg(`${INTERNAL_MEDIA_PREFIX}events/other.svg`, storage.client),
      400,
    );
    await expectContestError(
      downloadLogoContestSvg(`${INTERNAL_MEDIA_PREFIX}logo-contest/c/svg/missing.svg`, storage.client),
      400,
      'INVALID_SVG_REF',
    );
    await expectContestError(
      downloadLogoContestSvg(
        `${INTERNAL_MEDIA_PREFIX}logo-contest/c/images/00000000-0000-4000-8000-000000000000.svg`,
        storage.client,
      ),
      400,
      'INVALID_SVG_REF',
    );
    await expectContestError(
      downloadLogoContestSvg(
        `${INTERNAL_MEDIA_PREFIX}logo-contest/c/svg/00000000-0000-4000-8000-000000000000.svg`,
        storage.client,
      ),
      404,
      'SVG_NOT_FOUND',
    );
  });
});
