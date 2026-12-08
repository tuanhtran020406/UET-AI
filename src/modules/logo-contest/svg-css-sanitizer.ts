import { LogoContestError } from '@/modules/logo-contest/types';

export const INTERNAL_FRAGMENT_RE = /^#[A-Za-z_][A-Za-z0-9_.:-]*$/;
const MAX_CSS_BLOCK_DEPTH = 16;

export function decodeCssEscapes(css: string): string {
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

export function hasOnlyInternalUrls(text: string): boolean {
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

export function containsDangerousCssPayload(text: string): boolean {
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

export function sanitizeCssText(rawCss: string, mode: 'inline' | 'stylesheet'): string {
  const withoutComments = stripCssComments(rawCss);
  const decoded = decodeCssEscapes(withoutComments).replace(
    /@(?:import|charset|namespace)\b(?:[^;{}'"]|"[^"]*"|'[^']*')*(?:;|$)/gi,
    '',
  );

  const cleaned =
    mode === 'inline' ? sanitizeCssDeclarations(decoded) : sanitizeCssBlocks(decoded);

  if (!cleaned || containsDangerousCssPayload(cleaned)) {
    return '';
  }

  return cleaned;
}
