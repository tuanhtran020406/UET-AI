import QRCode from 'qrcode';

/**
 * Builds the canonical Dynamic QR redirect URL for an event slug.
 */
export function buildDynamicQrUrl(appUrl: string, slug: string): string {
  const normalizedBase = appUrl.trim().replace(/\/+$/, '');
  const normalizedSlug = slug.trim().replace(/^\/+|\/+$/g, '');
  if (!normalizedBase || !normalizedSlug) {
    throw new Error('App URL và slug không hợp lệ khi tạo Dynamic QR');
  }
  return `${normalizedBase}/dang-ky/${encodeURIComponent(normalizedSlug)}`;
}

/**
 * Generates a vector SVG string for a Dynamic QR code URL.
 */
export async function generateQrSvg(url: string): Promise<string> {
  return QRCode.toString(url, {
    type: 'svg',
    margin: 2,
    width: 512,
    errorCorrectionLevel: 'M',
  });
}

/**
 * Generates a PNG Buffer for a Dynamic QR code URL.
 */
export async function generateQrPngBuffer(url: string): Promise<Buffer> {
  return QRCode.toBuffer(url, {
    type: 'png',
    margin: 2,
    width: 512,
    errorCorrectionLevel: 'M',
  });
}
