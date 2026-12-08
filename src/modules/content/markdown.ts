import type { Element, ElementContent, Root, RootContent } from 'hast';
import rehypeKatex from 'rehype-katex';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';

type SanitizeSchema = NonNullable<Parameters<typeof rehypeSanitize>[0]>;
import rehypeStringify from 'rehype-stringify';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { codeToHast } from 'shiki';
import { unified } from 'unified';

export type TocHeading = {
  id: string;
  text: string;
  level: 2 | 3;
};

export type RenderedMarkdown = {
  html: string;
  headings: TocHeading[];
};

const SHIKI_THEMES = {
  light: 'github-light',
  dark: 'github-dark-dimmed',
} as const;

const KATEX_MATHML_TAGS = [
  'math',
  'semantics',
  'mrow',
  'mi',
  'mo',
  'mn',
  'msup',
  'msub',
  'msubsup',
  'mfrac',
  'msqrt',
  'mroot',
  'mtable',
  'mtr',
  'mtd',
  'mtext',
  'mspace',
  'annotation',
  'menclose',
  'mpadded',
  'mphantom',
  'mstyle',
  'mover',
  'munder',
  'munderover',
] as const;

const KATEX_SVG_TAGS = ['svg', 'path', 'line', 'rect', 'g', 'use', 'defs', 'clipPath'] as const;

const KATEX_MATHML_ATTRS = [
  'className',
  'style',
  'mathvariant',
  'stretchy',
  'fence',
  'separator',
  'lspace',
  'rspace',
  'accent',
  'columnalign',
  'rowspacing',
  'columnspacing',
  'displaystyle',
  'scriptlevel',
  'width',
  'height',
  'depth',
  'voffset',
];

/**
 * Pre-sanitize schema applied to user-authored HAST before KaTeX/Shiki expansion.
 * Preserves only safe Markdown structure and math/code language class hints.
 */
const preSanitizeSchema: SanitizeSchema = {
  ...defaultSchema,
  strip: ['script', 'style', 'iframe', 'object', 'embed'],
  clobber: ['ariaDescribedBy', 'ariaLabelledBy', 'name'],
  attributes: {
    ...defaultSchema.attributes,
    code: [['className', /^language-./, 'math-inline', 'math-display']],
    div: [...(defaultSchema.attributes?.div ?? []), ['className', 'math-display']],
    span: [['className', 'math-inline', 'math-display']],
  },
};

/**
 * Post-sanitize schema applied after KaTeX and Shiki transformations.
 * Preserves KaTeX MathML/SVG/span classes & inline styles and Shiki syntax highlighting
 * while strictly blocking scripts, event handlers, and unsafe URI schemes.
 */
const academicSanitizeSchema: SanitizeSchema = {
  ...defaultSchema,
  strip: ['script', 'style', 'iframe', 'object', 'embed'],
  clobber: ['ariaDescribedBy', 'ariaLabelledBy', 'name'],
  tagNames: [
    ...(defaultSchema.tagNames ?? []),
    ...KATEX_MATHML_TAGS,
    ...KATEX_SVG_TAGS,
  ],
  attributes: {
    ...defaultSchema.attributes,
    span: ['className', 'style', 'ariaHidden'],
    div: [...(defaultSchema.attributes?.div ?? []), 'className', 'style'],
    pre: ['className', 'style', 'tabIndex'],
    code: ['className', 'style'],
    math: ['xmlns', 'display', 'className', 'style'],
    annotation: ['encoding'],
    svg: [
      'xmlns',
      'width',
      'height',
      'viewBox',
      'preserveAspectRatio',
      'className',
      'style',
      'ariaHidden',
      'focusable',
    ],
    path: ['d', 'fill', 'stroke', 'strokeWidth'],
    line: ['x1', 'y1', 'x2', 'y2', 'stroke', 'strokeWidth'],
    rect: ['x', 'y', 'width', 'height', 'fill', 'rx', 'ry'],
    g: ['fill', 'stroke', 'transform'],
    use: ['href'],
    clipPath: ['id'],
    ...Object.fromEntries(
      KATEX_MATHML_TAGS.filter((tag) => tag !== 'math' && tag !== 'annotation').map((tag) => [
        tag,
        KATEX_MATHML_ATTRS,
      ]),
    ),
  },
};

function isElement(node: RootContent | ElementContent): node is Element {
  return node.type === 'element';
}

function extractPlainText(node: Element | ElementContent): string {
  if (node.type === 'text') {
    return node.value;
  }
  if (node.type === 'element') {
    // Skip KaTeX visual duplicate spans (aria-hidden="true") when extracting heading text
    if (node.properties?.ariaHidden === 'true') {
      return '';
    }
    return node.children.map(extractPlainText).join('');
  }
  return '';
}

/**
 * Converts a Vietnamese heading string into a deterministic, ASCII URL-safe slug.
 */
function slugifyVietnameseHeading(text: string): string {
  const normalized = text
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/[\s-]+/g, '-');

  return normalized || 'section';
}

function getClassList(element: Element): string[] {
  const raw: unknown = element.properties?.className;
  if (Array.isArray(raw)) {
    return raw.map(String);
  }
  if (typeof raw === 'string') {
    return raw.split(/\s+/).filter(Boolean);
  }
  return [];
}

function extractLanguageFromCode(codeElement: Element): string {
  const classes = getClassList(codeElement);
  for (const cls of classes) {
    if (cls.startsWith('language-')) {
      return cls.slice('language-'.length).toLowerCase();
    }
  }
  return 'text';
}

async function highlightCodeBlock(code: string, lang: string): Promise<Element | null> {
  try {
    const hast = await codeToHast(code, {
      lang,
      themes: SHIKI_THEMES,
      defaultColor: 'light',
    });
    const firstChild = hast.children[0];
    return firstChild && isElement(firstChild) ? firstChild : null;
  } catch {
    if (lang === 'text') {
      return null;
    }
    try {
      const fallbackHast = await codeToHast(code, {
        lang: 'text',
        themes: SHIKI_THEMES,
        defaultColor: 'light',
      });
      const firstChild = fallbackHast.children[0];
      return firstChild && isElement(firstChild) ? firstChild : null;
    } catch {
      return null;
    }
  }
}

/**
 * Rehype plugin that highlights fenced `<pre><code>` blocks with Shiki.
 */
function rehypeShikiHighlight() {
  return async function transform(tree: Root): Promise<void> {
    const replacements: Array<{
      parentChildren: Array<RootContent | ElementContent>;
      index: number;
      code: string;
      lang: string;
    }> = [];

    function walk(children: Array<RootContent | ElementContent>): void {
      for (let i = 0; i < children.length; i++) {
        const node = children[i];
        if (!isElement(node)) {
          continue;
        }

        if (node.tagName === 'pre') {
          const codeChild = node.children.find(
            (child): child is Element => isElement(child) && child.tagName === 'code',
          );
          if (codeChild) {
            const lang = extractLanguageFromCode(codeChild);
            if (lang !== 'math') {
              replacements.push({
                parentChildren: children,
                index: i,
                code: extractPlainText(codeChild).replace(/\n$/, ''),
                lang,
              });
              continue;
            }
          }
        }

        walk(node.children);
      }
    }

    walk(tree.children);

    for (const item of replacements) {
      const highlighted = await highlightCodeBlock(item.code, item.lang);
      if (highlighted) {
        item.parentChildren[item.index] = highlighted;
      }
    }
  };
}

/**
 * Rehype plugin that assigns unique ASCII URL-safe IDs to headings and collects h2/h3 entries.
 */
function rehypeVietnameseToc(headingsOut: TocHeading[]) {
  return function transform(tree: Root): void {
    const seenSlugs = new Map<string, number>();

    function walk(children: Array<RootContent | ElementContent>): void {
      for (const node of children) {
        if (!isElement(node)) {
          continue;
        }

        if (/^h[1-6]$/.test(node.tagName)) {
          const text = extractPlainText(node).trim();
          const baseSlug = slugifyVietnameseHeading(text);
          const count = seenSlugs.get(baseSlug) ?? 0;
          seenSlugs.set(baseSlug, count + 1);
          const id = count === 0 ? baseSlug : `${baseSlug}-${count}`;

          node.properties = {
            ...node.properties,
            id,
          };

          if (node.tagName === 'h2' || node.tagName === 'h3') {
            headingsOut.push({
              id,
              text,
              level: node.tagName === 'h2' ? 2 : 3,
            });
          }
        }

        walk(node.children);
      }
    }

    walk(tree.children);
  };
}

/**
 * Renders academic Markdown with GFM, KaTeX math, Shiki syntax highlighting,
 * strict XSS sanitization, and extracted Vietnamese h2/h3 TOC headings.
 */
export async function renderAcademicMarkdown(markdown: string): Promise<RenderedMarkdown> {
  const headings: TocHeading[] = [];

  const file = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkMath)
    .use(remarkRehype)
    .use(rehypeSanitize, preSanitizeSchema)
    .use(rehypeKatex)
    .use(rehypeShikiHighlight)
    .use(rehypeSanitize, academicSanitizeSchema)
    .use(rehypeVietnameseToc, headings)
    .use(rehypeStringify)
    .process(markdown);

  return {
    html: String(file),
    headings,
  };
}
