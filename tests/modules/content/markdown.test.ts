import { describe, expect, it } from 'vitest';
import { renderAcademicMarkdown, type TocHeading } from '@/modules/content/markdown';

describe('renderAcademicMarkdown', () => {
  it('renders inline and display LaTeX math into KaTeX markup', async () => {
    const md = [
      'Năng lượng được tính theo công thức $E = mc^2$.',
      '',
      '$$',
      '\\sum_{i=1}^n x_i',
      '$$',
    ].join('\n');

    const { html } = await renderAcademicMarkdown(md);

    expect(html).toContain('class="katex"');
    expect(html).toContain('class="katex-display"');
    expect(html).toContain('katex-mathml');
  });

  it('extracts h2 and h3 Vietnamese headings into TOC with matching URL-safe ids', async () => {
    const md = [
      '# Tiêu đề chính (bỏ qua khỏi TOC)',
      '',
      '## Giới thiệu mô hình',
      '',
      'Nội dung phần 1.',
      '',
      '### Bước 1',
      '',
      'Chi tiết bước 1.',
      '',
      '### Bước 1',
      '',
      'Trùng tiêu đề phải sinh id duy nhất.',
      '',
      '#### Mục con cấp 4 (bỏ qua khỏi TOC)',
    ].join('\n');

    const { html, headings } = await renderAcademicMarkdown(md);

    expect(headings).toHaveLength(3);
    expect(headings[0]).toEqual<TocHeading>({
      id: 'gioi-thieu-mo-hinh',
      text: 'Giới thiệu mô hình',
      level: 2,
    });
    expect(headings[1]).toEqual<TocHeading>({
      id: 'buoc-1',
      text: 'Bước 1',
      level: 3,
    });
    expect(headings[2].level).toBe(3);
    expect(headings[2].text).toBe('Bước 1');
    expect(headings[2].id).not.toBe(headings[1].id);

    for (const heading of headings) {
      expect(heading.id).toMatch(/^[a-z0-9-]+$/);
      expect(html).toContain(`<h${heading.level} id="${heading.id}">`);
    }
  });

  it('highlights fenced python code blocks cleanly with Shiki', async () => {
    const md = [
      '```python',
      'def greet(name: str) -> str:',
      '    return f"Xin chào {name}"',
      '```',
    ].join('\n');

    const { html } = await renderAcademicMarkdown(md);

    expect(html).toContain('<pre');
    expect(html).toContain('shiki');
    expect(html).toContain('greet');
    expect(html).toContain('<span style="color:');
  });

  it('strips XSS payloads including script tags, event handlers, and javascript: links', async () => {
    const md = [
      'Đoạn văn bình thường.',
      '',
      '<script>alert(1)</script>',
      '',
      '<img src=x onerror=alert(1)>',
      '',
      '[click](javascript:alert(1))',
      '',
      '[safe](https://uet.vnu.edu.vn)',
    ].join('\n');

    const { html } = await renderAcademicMarkdown(md);

    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/onerror/i);
    expect(html).not.toMatch(/javascript:/i);
    expect(html).toContain('href="https://uet.vnu.edu.vn"');
  });

  it('renders GFM tables cleanly and falls back safely on unknown code languages', async () => {
    const md = [
      '| Mô hình | Độ chính xác |',
      '| --- | --- |',
      '| ViT-B/16 | 94.2% |',
      '',
      '```unknownlang',
      'hello world',
      '```',
    ].join('\n');

    const { html, headings } = await renderAcademicMarkdown(md);

    expect(headings).toEqual([]);
    expect(html).toContain('<table>');
    expect(html).toContain('ViT-B/16');
    expect(html).toContain('hello world');
  });
});
