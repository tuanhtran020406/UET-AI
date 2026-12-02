import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import {
  INTERNAL_MEDIA_PREFIX,
  createSupabaseStorageAdmin,
  parseStorageMediaRef,
  type StorageAdminLike,
} from '@/modules/media/storage';
import { LogoContestError } from '@/modules/logo-contest/types';

export const MAX_CONTEST_IMAGE_BYTES = 10 * 1024 * 1024;
export const MIN_CONTEST_IMAGE_DIMENSION = 1024;
export const MAX_CONTEST_IMAGE_DIMENSION = 1600;
export const MAX_CONTEST_SVG_BYTES = 2 * 1024 * 1024;

const MAX_SVG_XML_DEPTH = 64;
const MAX_CSS_BLOCK_DEPTH = 16;
const CONTEST_SLUG_RE = /^[a-z0-9-]+$/;
const CONTEST_SVG_PATH_RE = /^logo-contest\/[a-z0-9-]+\/svg\/[a-f0-9-]+\.svg$/i;
const INTERNAL_FRAGMENT_RE = /^#[A-Za-z_][A-Za-z0-9_.:-]*$/;
const XML_NCNAME_RE = /^[A-Za-z_][A-Za-z0-9_.-]*$/;
const NUMBER_RE = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
const POSITIVE_LENGTH_RE = /^\s*(\d+(?:\.\d+)?|\.\d+)(?:px|pt|pc|mm|cm|in)?\s*$/i;

const FORBIDDEN_SVG_TAGS = new Set([
  'script',
  'foreignobject',
  'iframe',
  'object',
  'embed',
  'audio',
  'video',
  'image',
  'animate',
  'animatemotion',
  'animatetransform',
  'set',
  'a',
  'handler',
  'listener',
]);

const ALLOWED_SVG_TAGS: Record<string, string> = {
  svg: 'svg',
  g: 'g',
  path: 'path',
  circle: 'circle',
  ellipse: 'ellipse',
  rect: 'rect',
  polygon: 'polygon',
  polyline: 'polyline',
  line: 'line',
  defs: 'defs',
  lineargradient: 'linearGradient',
  radialgradient: 'radialGradient',
  stop: 'stop',
  clippath: 'clipPath',
  mask: 'mask',
  pattern: 'pattern',
  title: 'title',
  desc: 'desc',
  text: 'text',
  tspan: 'tspan',
  use: 'use',
  symbol: 'symbol',
  style: 'style',
  marker: 'marker',
};

const TEXT_CONTENT_TAGS = new Set(['title', 'desc', 'text', 'tspan', 'style']);

const ALLOWED_SVG_ATTRS: Record<string, string> = {
  id: 'id',
  class: 'class',
  viewbox: 'viewBox',
  width: 'width',
  height: 'height',
  xmlns: 'xmlns',
  'xmlns:xlink': 'xmlns:xlink',
  preserveaspectratio: 'preserveAspectRatio',
  d: 'd',
  fill: 'fill',
  'fill-opacity': 'fill-opacity',
  'fill-rule': 'fill-rule',
  stroke: 'stroke',
  'stroke-width': 'stroke-width',
  'stroke-linecap': 'stroke-linecap',
  'stroke-linejoin': 'stroke-linejoin',
  'stroke-miterlimit': 'stroke-miterlimit',
  'stroke-dasharray': 'stroke-dasharray',
  'stroke-dashoffset': 'stroke-dashoffset',
  'stroke-opacity': 'stroke-opacity',
  opacity: 'opacity',
  cx: 'cx',
  cy: 'cy',
  r: 'r',
  rx: 'rx',
  ry: 'ry',
  x: 'x',
  y: 'y',
  x1: 'x1',
  y1: 'y1',
  x2: 'x2',
  y2: 'y2',
  dx: 'dx',
  dy: 'dy',
  points: 'points',
  transform: 'transform',
  gradientunits: 'gradientUnits',
  gradienttransform: 'gradientTransform',
  spreadmethod: 'spreadMethod',
  offset: 'offset',
  'stop-color': 'stop-color',
  'stop-opacity': 'stop-opacity',
  'clip-path': 'clip-path',
  'clip-rule': 'clip-rule',
  mask: 'mask',
  patternunits: 'patternUnits',
  'font-family': 'font-family',
  'font-size': 'font-size',
  'font-weight': 'font-weight',
  'font-style': 'font-style',
  'text-anchor': 'text-anchor',
  'dominant-baseline': 'dominant-baseline',
  'letter-spacing': 'letter-spacing',
  style: 'style',
  href: 'href',
  'xlink:href': 'xlink:href',
  'marker-start': 'marker-start',
  'marker-mid': 'marker-mid',
  'marker-end': 'marker-end',
  refx: 'refX',
  refy: 'refY',
  markerwidth: 'markerWidth',
  markerheight: 'markerHeight',
  orient: 'orient',
  version: 'version',
};

const PREDEFINED_XML_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

type XmlTextNode = {
  type: 'text';
  text: string;
};

type XmlElementNode = {
  type: 'element';
  rawTagName: string;
  prefix: string;
  localName: string;
  attrs: Array<{ name: string; value: string }>;
  children: Array<XmlElementNode | XmlTextNode>;
};

export type ValidatedLogoImage = {
  buffer: Buffer;
  width: number;
  height: number;
  contentType: 'image/webp';
};

export type SanitizedSvgResult = {
  sanitizedSvg: string;
  buffer: Buffer;
};

function looksLikeSvgPayload(input: Buffer): boolean {
  const head = input
    .subarray(0, 512)
    .toString('utf8')
    .replace(/^\uFEFF/, '')
    .trimStart()
    .toLowerCase();
  return (
    head.startsWith('<svg') ||
    head.startsWith('<!doctype svg') ||
    (head.startsWith('<?xml') && head.includes('<svg'))
  );
}

/**
 * Validates a raster logo image (PNG/JPEG, <= 10MB, exact 1:1 >= 1024px post-EXIF)
 * and re-encodes it to EXIF-free WebP clamped to <= 1600x1600px.
 */
export async function validateAndProcessLogoImage(buffer: Buffer): Promise<ValidatedLogoImage> {
  if (!Buffer.isBuffer(buffer) || buffer.byteLength === 0) {
    throw new LogoContestError('Tệp hình ảnh trống hoặc không hợp lệ', 400, 'EMPTY_FILE');
  }

  if (buffer.byteLength > MAX_CONTEST_IMAGE_BYTES) {
    throw new LogoContestError('Kích thước ảnh vượt quá giới hạn 10MB', 400, 'FILE_TOO_LARGE');
  }

  if (looksLikeSvgPayload(buffer)) {
    throw new LogoContestError(
      'Ảnh xem trước phải là PNG hoặc JPEG, không chấp nhận SVG',
      400,
      'SVG_NOT_ALLOWED',
    );
  }

  let metadata: sharp.Metadata;
  try {
    metadata = await sharp(buffer).metadata();
  } catch {
    throw new LogoContestError('Tệp tải lên không phải hình ảnh hợp lệ', 400, 'INVALID_IMAGE');
  }

  if (metadata.format === 'svg') {
    throw new LogoContestError(
      'Ảnh xem trước phải là PNG hoặc JPEG, không chấp nhận SVG',
      400,
      'SVG_NOT_ALLOWED',
    );
  }

  if (metadata.format !== 'png' && metadata.format !== 'jpeg') {
    throw new LogoContestError(
      'Định dạng ảnh không được hỗ trợ (chỉ chấp nhận PNG hoặc JPEG)',
      400,
      'UNSUPPORTED_IMAGE_FORMAT',
    );
  }

  const rawWidth = metadata.width ?? 0;
  const rawHeight = metadata.height ?? 0;
  if (rawWidth <= 0 || rawHeight <= 0) {
    throw new LogoContestError('Không thể xác định kích thước ảnh hợp lệ', 400, 'INVALID_IMAGE');
  }

  const orientation = metadata.orientation;
  const swapsAxes = Boolean(orientation && orientation >= 5 && orientation <= 8);
  const effectiveWidth = swapsAxes ? rawHeight : rawWidth;
  const effectiveHeight = swapsAxes ? rawWidth : rawHeight;

  if (effectiveWidth !== effectiveHeight) {
    throw new LogoContestError(
      'Ảnh logo bắt buộc phải có tỷ lệ vuông 1:1',
      400,
      'IMAGE_NOT_SQUARE',
    );
  }

  if (effectiveWidth < MIN_CONTEST_IMAGE_DIMENSION) {
    throw new LogoContestError(
      `Kích thước ảnh tối thiểu phải là ${MIN_CONTEST_IMAGE_DIMENSION}x${MIN_CONTEST_IMAGE_DIMENSION}px`,
      400,
      'IMAGE_TOO_SMALL',
    );
  }

  let output: { data: Buffer; info: sharp.OutputInfo };
  try {
    output = await sharp(buffer)
      .rotate()
      .resize(MAX_CONTEST_IMAGE_DIMENSION, MAX_CONTEST_IMAGE_DIMENSION, {
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: 90 })
      .toBuffer({ resolveWithObject: true });
  } catch {
    throw new LogoContestError('Tệp hình ảnh bị hỏng hoặc không thể xử lý', 400, 'INVALID_IMAGE');
  }

  if (output.info.width !== output.info.height) {
    throw new LogoContestError(
      'Ảnh logo sau khi xử lý phải giữ tỷ lệ vuông 1:1',
      400,
      'IMAGE_NOT_SQUARE',
    );
  }

  return {
    buffer: output.data,
    width: output.info.width,
    height: output.info.height,
    contentType: 'image/webp',
  };
}

function isValidXmlChar(cp: number): boolean {
  return (
    cp === 0x9 ||
    cp === 0xa ||
    cp === 0xd ||
    (cp >= 0x20 && cp <= 0xd7ff) ||
    (cp >= 0xe000 && cp <= 0xfffd) ||
    (cp >= 0x10000 && cp <= 0x10ffff)
  );
}

function decodeXmlEntities(raw: string): string {
  if (!raw.includes('&')) {
    return raw;
  }

  return raw.replace(/&([^;\s<]+);|&/g, (full, entityBody?: string) => {
    if (!entityBody) {
      throw new LogoContestError('Tệp SVG chứa ký tự & không hợp lệ', 400, 'INVALID_SVG');
    }

    if (entityBody.startsWith('#x') || entityBody.startsWith('#X')) {
      const hex = entityBody.slice(2);
      if (!/^[0-9a-fA-F]+$/.test(hex)) {
        throw new LogoContestError('Thực thể ký tự XML không hợp lệ', 400, 'INVALID_SVG');
      }
      const cp = Number.parseInt(hex, 16);
      if (!Number.isSafeInteger(cp) || !isValidXmlChar(cp)) {
        throw new LogoContestError('Mã ký tự XML không được phép', 400, 'UNSAFE_SVG');
      }
      return String.fromCodePoint(cp);
    }

    if (entityBody.startsWith('#')) {
      const dec = entityBody.slice(1);
      if (!/^\d+$/.test(dec)) {
        throw new LogoContestError('Thực thể ký tự XML không hợp lệ', 400, 'INVALID_SVG');
      }
      const cp = Number.parseInt(dec, 10);
      if (!Number.isSafeInteger(cp) || !isValidXmlChar(cp)) {
        throw new LogoContestError('Mã ký tự XML không được phép', 400, 'UNSAFE_SVG');
      }
      return String.fromCodePoint(cp);
    }

    const predefined = PREDEFINED_XML_ENTITIES[entityBody];
    if (predefined !== undefined) {
      return predefined;
    }

    throw new LogoContestError(
      `Thực thể XML "${full}" không được phép trong SVG`,
      400,
      'UNSAFE_SVG',
    );
  });
}

function splitXmlQName(qname: string): { prefix: string; localName: string } {
  const parts = qname.split(':');
  if (parts.length === 1) {
    if (!XML_NCNAME_RE.test(parts[0])) {
      throw new LogoContestError('Tên thẻ hoặc thuộc tính XML không hợp lệ', 400, 'INVALID_SVG');
    }
    return { prefix: '', localName: parts[0] };
  }
  if (parts.length === 2 && XML_NCNAME_RE.test(parts[0]) && XML_NCNAME_RE.test(parts[1])) {
    return { prefix: parts[0], localName: parts[1] };
  }
  throw new LogoContestError('Tên định danh XML không hợp lệ', 400, 'INVALID_SVG');
}

function isXmlWhitespace(ch: string | undefined): boolean {
  return ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n';
}

function parseSvgXmlDocument(source: string): XmlElementNode {
  let pos = 0;
  const len = source.length;

  const skipWs = (): boolean => {
    const start = pos;
    while (pos < len && isXmlWhitespace(source[pos])) {
      pos++;
    }
    return pos > start;
  };

  const readName = (): string => {
    const start = pos;
    while (pos < len) {
      const ch = source[pos];
      if (isXmlWhitespace(ch) || ch === '>' || ch === '/' || ch === '=' || ch === '<') {
        break;
      }
      pos++;
    }
    const name = source.slice(start, pos);
    splitXmlQName(name);
    return name;
  };

  skipWs();

  // Strip optional single leading XML declaration <?xml ...?>
  if (source.startsWith('<?xml', pos)) {
    const afterPrefix = source[pos + 5];
    if (isXmlWhitespace(afterPrefix) || afterPrefix === '?') {
      const closeIdx = source.indexOf('?>', pos + 5);
      if (closeIdx === -1) {
        throw new LogoContestError('Khai báo XML mở không được đóng đúng cách', 400, 'INVALID_SVG');
      }
      pos = closeIdx + 2;
    }
  }

  let root: XmlElementNode | null = null;
  const stack: XmlElementNode[] = [];

  while (pos < len) {
    if (source[pos] !== '<') {
      const nextTag = source.indexOf('<', pos);
      const rawText = nextTag === -1 ? source.slice(pos) : source.slice(pos, nextTag);
      pos = nextTag === -1 ? len : nextTag;

      if (rawText.includes(']]>')) {
        throw new LogoContestError('Cú pháp ]]> không hợp lệ trong SVG', 400, 'INVALID_SVG');
      }

      if (stack.length === 0) {
        if (rawText.trim().length > 0) {
          throw new LogoContestError(
            'Tệp SVG chứa nội dung thừa ngoài thẻ gốc <svg>',
            400,
            'INVALID_SVG',
          );
        }
        continue;
      }

      const decoded = decodeXmlEntities(rawText);
      stack[stack.length - 1].children.push({ type: 'text', text: decoded });
      continue;
    }

    // Comment <!-- ... -->
    if (source.startsWith('<!--', pos)) {
      const closeIdx = source.indexOf('-->', pos + 4);
      if (closeIdx === -1) {
        throw new LogoContestError('Ghi chú XML không được đóng', 400, 'INVALID_SVG');
      }
      pos = closeIdx + 3;
      continue;
    }

    // Reject any other processing instructions or declarations (<!DOCTYPE, <!ENTITY, <![CDATA[, <?...)
    if (source.startsWith('<?', pos) || source.startsWith('<!', pos)) {
      throw new LogoContestError(
        'Tệp SVG chứa khai báo XML hoặc chỉ thị xử lý không được phép',
        400,
        'UNSAFE_SVG',
      );
    }

    // Closing tag </name>
    if (source.startsWith('</', pos)) {
      pos += 2;
      const closeName = readName();
      skipWs();
      if (source[pos] !== '>') {
        throw new LogoContestError('Thẻ đóng XML không hợp lệ', 400, 'INVALID_SVG');
      }
      pos += 1;

      const openNode = stack.pop();
      if (!openNode || openNode.rawTagName !== closeName) {
        throw new LogoContestError('Thẻ đóng mở XML trong SVG không khớp', 400, 'INVALID_SVG');
      }
      continue;
    }

    // Opening tag <name ...>
    pos += 1;
    const rawTagName = readName();
    const { prefix, localName } = splitXmlQName(rawTagName);
    const attrs: Array<{ name: string; value: string }> = [];
    const seenAttrNames = new Set<string>();

    let selfClosing = false;
    while (true) {
      const hadWs = skipWs();
      if (source.startsWith('/>', pos)) {
        selfClosing = true;
        pos += 2;
        break;
      }
      if (source[pos] === '>') {
        pos += 1;
        break;
      }
      if (pos >= len) {
        throw new LogoContestError('Thẻ mở XML chưa được đóng', 400, 'INVALID_SVG');
      }
      if (!hadWs) {
        throw new LogoContestError('Thuộc tính XML phải cách nhau bởi khoảng trắng', 400, 'INVALID_SVG');
      }

      const attrName = readName();
      if (seenAttrNames.has(attrName)) {
        throw new LogoContestError(`Thuộc tính XML bị trùng lặp: ${attrName}`, 400, 'INVALID_SVG');
      }
      seenAttrNames.add(attrName);

      skipWs();
      if (source[pos] !== '=') {
        throw new LogoContestError('Thuộc tính XML thiếu dấu =', 400, 'INVALID_SVG');
      }
      pos += 1;
      skipWs();

      const quote = source[pos];
      if (quote !== '"' && quote !== "'") {
        throw new LogoContestError('Giá trị thuộc tính XML phải đặt trong dấu ngoặc kép/đơn', 400, 'INVALID_SVG');
      }
      pos += 1;

      const valStart = pos;
      const closeQuote = source.indexOf(quote, valStart);
      if (closeQuote === -1) {
        throw new LogoContestError('Giá trị thuộc tính XML không được đóng ngoặc', 400, 'INVALID_SVG');
      }

      const rawValue = source.slice(valStart, closeQuote);
      if (rawValue.includes('<')) {
        throw new LogoContestError('Giá trị thuộc tính XML không được chứa ký tự <', 400, 'INVALID_SVG');
      }

      pos = closeQuote + 1;
      attrs.push({ name: attrName, value: decodeXmlEntities(rawValue) });
    }

    if (stack.length + 1 > MAX_SVG_XML_DEPTH) {
      throw new LogoContestError(
        `Độ sâu lồng thẻ SVG vượt quá giới hạn ${MAX_SVG_XML_DEPTH} tầng`,
        400,
        'INVALID_SVG',
      );
    }

    if (stack.length === 0 && root !== null) {
      throw new LogoContestError('Tệp SVG chỉ được phép có một thẻ gốc duy nhất', 400, 'INVALID_SVG');
    }

    const node: XmlElementNode = {
      type: 'element',
      rawTagName,
      prefix,
      localName,
      attrs,
      children: [],
    };

    if (stack.length === 0) {
      root = node;
    } else {
      stack[stack.length - 1].children.push(node);
    }

    if (!selfClosing) {
      stack.push(node);
    }
  }

  if (stack.length > 0 || !root) {
    throw new LogoContestError('Cấu trúc thẻ XML trong SVG chưa được đóng hoàn chỉnh', 400, 'INVALID_SVG');
  }

  if ((root.prefix !== '' && root.prefix.toLowerCase() !== 'svg') || root.localName.toLowerCase() !== 'svg') {
    throw new LogoContestError('Thẻ gốc của tệp phải là <svg>', 400, 'INVALID_SVG');
  }

  return root;
}

function isValidViewBox(value: string): boolean {
  const parts = value.trim().split(/[\s,]+/);
  if (parts.length !== 4) {
    return false;
  }
  const nums = parts.map((part) => (NUMBER_RE.test(part) ? Number(part) : Number.NaN));
  if (nums.some((n) => !Number.isFinite(n))) {
    return false;
  }
  return nums[2] > 0 && nums[3] > 0;
}

function isPositiveNumericLength(value: string): boolean {
  const match = POSITIVE_LENGTH_RE.exec(value);
  if (!match) {
    return false;
  }
  const num = Number(match[1]);
  return Number.isFinite(num) && num > 0;
}

function assertValidRootDimensions(root: XmlElementNode): void {
  let viewBox: string | undefined;
  let width: string | undefined;
  let height: string | undefined;

  for (const attr of root.attrs) {
    const key = attr.name.toLowerCase();
    if (key === 'viewbox') viewBox = attr.value;
    if (key === 'width') width = attr.value;
    if (key === 'height') height = attr.value;
  }

  const hasValidViewBox = viewBox !== undefined && isValidViewBox(viewBox);
  const hasPositiveDimensions =
    width !== undefined &&
    height !== undefined &&
    isPositiveNumericLength(width) &&
    isPositiveNumericLength(height);

  if (!hasValidViewBox && !hasPositiveDimensions) {
    throw new LogoContestError(
      'Thẻ <svg> gốc phải có viewBox hợp lệ hoặc width/height dương',
      400,
      'INVALID_SVG',
    );
  }
}

function decodeCssEscapes(css: string): string {
  return css.replace(/\\([0-9a-fA-F]{1,6}[ \t\r\n\f]?|[^\r\n\f])/g, (_m, token: string) => {
    const hexMatch = /^([0-9a-fA-F]{1,6})[ \t\r\n\f]?$/.exec(token);
    if (hexMatch) {
      const cp = Number.parseInt(hexMatch[1], 16);
      if (!Number.isSafeInteger(cp) || cp === 0 || cp > 0x10ffff) {
        return ' ';
      }
      return String.fromCodePoint(cp);
    }
    return token;
  });
}

function stripCssComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, '');
}

function hasOnlyInternalUrls(text: string): boolean {
  const urlCallRe = /url\s*\(/gi;
  let match: RegExpExecArray | null;
  while ((match = urlCallRe.exec(text)) !== null) {
    const argStart = match.index + match[0].length;
    const closeIdx = text.indexOf(')', argStart);
    if (closeIdx === -1) {
      return false;
    }
    let inner = text.slice(argStart, closeIdx).trim();
    if (
      (inner.startsWith('"') && inner.endsWith('"') && inner.length >= 2) ||
      (inner.startsWith("'") && inner.endsWith("'") && inner.length >= 2)
    ) {
      inner = inner.slice(1, -1).trim();
    }
    if (!INTERNAL_FRAGMENT_RE.test(inner)) {
      return false;
    }
    urlCallRe.lastIndex = closeIdx + 1;
  }
  return true;
}

function containsDangerousCssPayload(text: string): boolean {
  const compact = text.replace(/[\u0000-\u001f\u007f]+/g, '');
  if (
    compact.includes('\\') ||
    /@import\b/i.test(compact) ||
    /expression\s*\(/i.test(compact) ||
    /javascript\s*:/i.test(compact) ||
    /vbscript\s*:/i.test(compact) ||
    /-moz-binding\s*:/i.test(compact) ||
    /behavior\s*:/i.test(compact) ||
    /[<>]/.test(compact)
  ) {
    return true;
  }
  return !hasOnlyInternalUrls(compact);
}

function splitCssTopLevel(input: string, delimiter: ';' | ','): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote: '"' | "'" | null = null;
  let start = 0;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quote) {
      if (ch === quote && input[i - 1] !== '\\') {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '(') {
      depth++;
    } else if (ch === ')' && depth > 0) {
      depth--;
    } else if (ch === delimiter && depth === 0) {
      parts.push(input.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(input.slice(start));
  return parts;
}

function sanitizeCssDeclarations(rawDeclarations: string): string {
  const safeDecls: string[] = [];
  for (const part of splitCssTopLevel(rawDeclarations, ';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const colonIdx = trimmed.indexOf(':');
    if (colonIdx <= 0) continue;

    const prop = trimmed.slice(0, colonIdx).trim();
    const val = trimmed.slice(colonIdx + 1).trim();
    if (!prop || !val) continue;

    if (containsDangerousCssPayload(trimmed)) {
      continue;
    }
    safeDecls.push(`${prop}: ${val}`);
  }
  return safeDecls.join('; ');
}

function sanitizeCssBlocks(css: string, blockDepth = 0): string {
  if (blockDepth > MAX_CSS_BLOCK_DEPTH) {
    throw new LogoContestError(
      `Độ sâu lồng khối CSS trong SVG vượt quá giới hạn ${MAX_CSS_BLOCK_DEPTH} tầng`,
      400,
      'INVALID_SVG',
    );
  }

  let i = 0;
  const out: string[] = [];

  while (i < css.length) {
    const openBrace = css.indexOf('{', i);
    if (openBrace === -1) {
      break;
    }

    const header = css.slice(i, openBrace).trim();
    // Find matching closing brace accounting for nested blocks (@media, etc.)
    let depth = 1;
    let quote: '"' | "'" | null = null;
    let j = openBrace + 1;
    while (j < css.length && depth > 0) {
      const ch = css[j];
      if (quote) {
        if (ch === quote && css[j - 1] !== '\\') {
          quote = null;
        }
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === '{') {
        depth++;
      } else if (ch === '}') {
        depth--;
      }
      j++;
    }

    if (depth !== 0) {
      break;
    }

    const body = css.slice(openBrace + 1, j - 1);
    i = j;

    if (!header || containsDangerousCssPayload(header)) {
      continue;
    }

    if (header.startsWith('@')) {
      const lowerHeader = header.toLowerCase();
      if (lowerHeader.startsWith('@media')) {
        const inner = sanitizeCssBlocks(body, blockDepth + 1);
        if (inner) {
          out.push(`${header} { ${inner} }`);
        }
      }
      continue;
    }

    const safeBody = sanitizeCssDeclarations(body);
    if (safeBody) {
      out.push(`${header} { ${safeBody} }`);
    }
  }

  return out.join(' ');
}

function sanitizeCssText(rawCss: string, mode: 'inline' | 'stylesheet'): string {
  const withoutComments = stripCssComments(rawCss);
  const decoded = decodeCssEscapes(withoutComments).replace(
    /@(?:import|charset|namespace)\b(?:[^;{}"]|"[^"]*"|'[^']*')*(?:;|$)/gi,
    '',
  );

  const cleaned =
    mode === 'inline' ? sanitizeCssDeclarations(decoded) : sanitizeCssBlocks(decoded);

  if (!cleaned || containsDangerousCssPayload(cleaned)) {
    return '';
  }

  return cleaned;
}

function sanitizeAttribute(
  rawName: string,
  rawValue: string,
): { name: string; value: string } | null {
  const lower = rawName.toLowerCase();

  if (lower.startsWith('on') || lower === 'src' || lower === 'action' || lower === 'formaction') {
    return null;
  }

  const canonicalName = ALLOWED_SVG_ATTRS[lower];
  if (!canonicalName) {
    return null;
  }

  const trimmedValue = rawValue.trim();

  if (canonicalName === 'xmlns') {
    return trimmedValue === 'http://www.w3.org/2000/svg'
      ? { name: 'xmlns', value: trimmedValue }
      : null;
  }

  if (canonicalName === 'xmlns:xlink') {
    return trimmedValue === 'http://www.w3.org/1999/xlink'
      ? { name: 'xmlns:xlink', value: trimmedValue }
      : null;
  }

  if (canonicalName === 'href' || canonicalName === 'xlink:href') {
    return INTERNAL_FRAGMENT_RE.test(trimmedValue)
      ? { name: canonicalName, value: trimmedValue }
      : null;
  }

  if (canonicalName === 'style') {
    const safeStyle = sanitizeCssText(rawValue, 'inline');
    return safeStyle ? { name: 'style', value: safeStyle } : null;
  }

  const decodedForCheck = decodeCssEscapes(rawValue).replace(/[\u0000-\u001f\u007f]+/g, '');
  if (
    decodedForCheck.includes('\\') ||
    /javascript\s*:/i.test(decodedForCheck) ||
    /vbscript\s*:/i.test(decodedForCheck) ||
    /expression\s*\(/i.test(decodedForCheck) ||
    /-moz-binding\s*:/i.test(decodedForCheck) ||
    /behavior\s*:/i.test(decodedForCheck)
  ) {
    return null;
  }

  if (/url\s*\(/i.test(decodedForCheck) && !hasOnlyInternalUrls(decodedForCheck)) {
    return null;
  }

  return { name: canonicalName, value: rawValue };
}

function xmlEscapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function xmlEscapeText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function xmlEscapeStyleText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function sanitizeAndSerializeElement(node: XmlElementNode): string | null {
  if (node.prefix !== '' && node.prefix.toLowerCase() !== 'svg') {
    return null;
  }

  const lowerLocal = node.localName.toLowerCase();
  if (FORBIDDEN_SVG_TAGS.has(lowerLocal)) {
    return null;
  }

  const canonicalTag = ALLOWED_SVG_TAGS[lowerLocal];
  if (!canonicalTag) {
    return null;
  }

  const safeAttrs: Array<{ name: string; value: string }> = [];
  const seenCanonicalAttrs = new Set<string>();
  for (const attr of node.attrs) {
    const sanitized = sanitizeAttribute(attr.name, attr.value);
    if (!sanitized || seenCanonicalAttrs.has(sanitized.name)) {
      continue;
    }
    seenCanonicalAttrs.add(sanitized.name);
    safeAttrs.push(sanitized);
  }

  const attrPart =
    safeAttrs.length > 0
      ? ' ' + safeAttrs.map((a) => `${a.name}="${xmlEscapeAttr(a.value)}"`).join(' ')
      : '';

  if (canonicalTag === 'style') {
    const rawCss = node.children
      .filter((child): child is XmlTextNode => child.type === 'text')
      .map((child) => child.text)
      .join('');
    const safeCss = sanitizeCssText(rawCss, 'stylesheet');
    if (!safeCss) {
      return null;
    }
    return `<style${attrPart}>${xmlEscapeStyleText(safeCss)}</style>`;
  }

  const serializedChildren: string[] = [];
  const allowText = TEXT_CONTENT_TAGS.has(canonicalTag);

  for (const child of node.children) {
    if (child.type === 'text') {
      if (allowText && child.text.length > 0) {
        serializedChildren.push(xmlEscapeText(child.text));
      }
      continue;
    }
    const serialized = sanitizeAndSerializeElement(child);
    if (serialized !== null) {
      serializedChildren.push(serialized);
    }
  }

  if (serializedChildren.length === 0) {
    return `<${canonicalTag}${attrPart}/>`;
  }

  return `<${canonicalTag}${attrPart}>${serializedChildren.join('')}</${canonicalTag}>`;
}

/**
 * Validates UTF-8 XML structure (blocking XXE/DOCTYPE/ENTITY/CDATA/HTML) and
 * sanitizes an uploaded SVG via strict element, attribute, URL, and CSS allowlists.
 */
export function validateAndSanitizeSvg(buffer: Buffer): SanitizedSvgResult {
  if (!Buffer.isBuffer(buffer) || buffer.byteLength === 0) {
    throw new LogoContestError('Tệp SVG trống hoặc không hợp lệ', 400, 'EMPTY_FILE');
  }

  if (buffer.byteLength > MAX_CONTEST_SVG_BYTES) {
    throw new LogoContestError('Kích thước tệp SVG vượt quá giới hạn 2MB', 400, 'FILE_TOO_LARGE');
  }

  if (buffer.includes(0)) {
    throw new LogoContestError('Tệp SVG chứa byte null không hợp lệ', 400, 'INVALID_SVG');
  }

  let decoded: string;
  try {
    decoded = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    throw new LogoContestError('Tệp SVG không đúng định dạng UTF-8 hợp lệ', 400, 'INVALID_SVG');
  }

  const text = decoded.replace(/^\uFEFF/, '').trim();
  if (!text) {
    throw new LogoContestError('Tệp SVG trống', 400, 'EMPTY_FILE');
  }

  if (/<!\s*(?:doctype|entity|element|attlist|notation)\b/i.test(text)) {
    throw new LogoContestError(
      'Tệp SVG không được chứa khai báo DOCTYPE hoặc ENTITY',
      400,
      'UNSAFE_SVG',
    );
  }

  if (/<!\[cdata\[/i.test(text)) {
    throw new LogoContestError('Tệp SVG không được chứa khối CDATA', 400, 'UNSAFE_SVG');
  }

  if (/<html(?:\s|>|\/|$)/i.test(text)) {
    throw new LogoContestError('Không chấp nhận tài liệu HTML thay cho SVG', 400, 'INVALID_SVG');
  }

  const rootAst = parseSvgXmlDocument(text);
  assertValidRootDimensions(rootAst);

  const sanitizedSvg = sanitizeAndSerializeElement(rootAst);
  if (!sanitizedSvg) {
    throw new LogoContestError('Nội dung SVG không hợp lệ sau khi lọc bảo mật', 400, 'INVALID_SVG');
  }

  return {
    sanitizedSvg,
    buffer: Buffer.from(sanitizedSvg, 'utf8'),
  };
}

function assertValidContestSlug(contestSlug: string): string {
  const trimmed = contestSlug.trim();
  if (!CONTEST_SLUG_RE.test(trimmed)) {
    throw new LogoContestError('Slug cuộc thi không hợp lệ', 400, 'INVALID_CONTEST_SLUG');
  }
  return trimmed;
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

/**
 * Validates/processes a 1:1 >=1024px logo image and uploads EXIF-free WebP
 * to `internal-media` using a random UUID filename for strict anonymity.
 */
export async function uploadLogoContestImage(
  params: { contestSlug: string; fileBuffer: Buffer },
  storage?: StorageAdminLike,
): Promise<{ storedRef: string; width: number; height: number }> {
  const contestSlug = assertValidContestSlug(params.contestSlug);
  const processed = await validateAndProcessLogoImage(params.fileBuffer);
  const path = `logo-contest/${contestSlug}/images/${randomUUID()}.webp`;
  const client = storage ?? createSupabaseStorageAdmin();

  const { error } = await client.from('internal-media').upload(path, processed.buffer, {
    contentType: processed.contentType,
    cacheControl: '3600',
    upsert: false,
  });

  if (error) {
    throw new Error(`Không thể tải ảnh logo lên Supabase Storage: ${error.message}`);
  }

  return {
    storedRef: `${INTERNAL_MEDIA_PREFIX}${path}`,
    width: processed.width,
    height: processed.height,
  };
}

/**
 * Validates/sanitizes an SVG vector file and uploads it to `internal-media`
 * using a random UUID filename for strict anonymity.
 */
export async function uploadLogoContestSvg(
  params: { contestSlug: string; fileBuffer: Buffer },
  storage?: StorageAdminLike,
): Promise<{ storedRef: string }> {
  const contestSlug = assertValidContestSlug(params.contestSlug);
  const sanitized = validateAndSanitizeSvg(params.fileBuffer);
  const path = `logo-contest/${contestSlug}/svg/${randomUUID()}.svg`;
  const client = storage ?? createSupabaseStorageAdmin();

  const { error } = await client.from('internal-media').upload(path, sanitized.buffer, {
    contentType: 'image/svg+xml',
    cacheControl: '3600',
    upsert: false,
  });

  if (error) {
    throw new Error(`Không thể tải tệp SVG lên Supabase Storage: ${error.message}`);
  }

  return {
    storedRef: `${INTERNAL_MEDIA_PREFIX}${path}`,
  };
}

/**
 * Downloads a contest SVG from `internal-media` after verifying the reference
 * points strictly inside `internal-media:logo-contest/...`.
 */
export async function downloadLogoContestSvg(
  storedRef: string,
  storage?: StorageAdminLike,
): Promise<Buffer> {
  const ref = parseStorageMediaRef(storedRef);
  if (!ref || ref.bucket !== 'internal-media' || !CONTEST_SVG_PATH_RE.test(ref.path)) {
    throw new LogoContestError('Tham chiếu tệp SVG không hợp lệ', 400, 'INVALID_SVG_REF');
  }

  const client = storage ?? createSupabaseStorageAdmin();
  const { data, error } = await client.from('internal-media').download(ref.path);

  if (error || !data) {
    throw new LogoContestError(
      'Không tìm thấy tệp SVG trong hệ thống lưu trữ',
      404,
      'SVG_NOT_FOUND',
    );
  }

  return downloadedDataToBuffer(data);
}
