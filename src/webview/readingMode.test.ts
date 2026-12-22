import { describe, expect, it, vi } from 'vitest';
import { decorateReading, renderReading } from './readingMode';

describe('Reading Mode', () => {
  it('renders URL labels as clickable anchors and blocks script URLs', () => {
    const root = document.createElement('article');
    root.innerHTML = renderReading('[https://www.google.com](https://www.google.com)\n\n[bad](javascript:alert(1))');
    expect(root.querySelector('a')?.href).toBe('https://www.google.com/');
    expect(root.querySelectorAll('a')).toHaveLength(1);
  });
  it('strips unsafe HTML and never retains event handlers', () => {
    const root = document.createElement('article');
    root.innerHTML = renderReading('<script>alert(1)</script>\n<img src=x onerror=alert(1)>\n<iframe src="https://example.com"></iframe>');
    expect(root.querySelector('script,img,iframe')).toBeNull();
  });
  it('renders nested and colored highlights alongside safe underline and styled HTML', () => {
    const root = document.createElement('article');
    root.innerHTML = renderReading('==**Bold highlighted**==\n\n==🔴Red==\n\n<u>Underlined</u>\n\n<span style="color: red; font-size: 24px; position: fixed; background-image: url(https://evil.example/x)" onclick="alert(1)">Styled</span>');
    expect(root.querySelector('mark strong')?.textContent).toBe('Bold highlighted');
    expect(root.querySelector('mark.highlight-red')?.textContent).toBe('Red');
    expect(root.querySelector('u')?.textContent).toBe('Underlined');
    const span = root.querySelector('span')!;
    expect(span.style.color).toBe('red'); expect(span.style.fontSize).toBe('24px');
    expect(span.style.position).toBe(''); expect(span.style.backgroundImage).toBe('');
    expect(span.hasAttribute('onclick')).toBe(false);
  });
  it('renders Properties while retaining source line numbers for following tasks', () => {
    const text = '---\ntitle: Sample\ntags: [one, two]\ncompleted: false\n---\n\n- [ ] Real task';
    const root = document.createElement('article'); root.innerHTML = renderReading(text);
    expect(root.querySelector('.properties')?.textContent).toContain('Sample');
    expect(root.querySelectorAll('.properties .tag')).toHaveLength(2);
    expect(root.querySelector('li')?.dataset.line).toBe('6');
    expect(root.textContent).not.toContain('---');
  });
  it('folds nested mixed lists without hiding the parent or peer', () => {
    const text = '- Parent\n  1. child\n     - grandchild\n- Peer';
    const root = document.createElement('article'); root.innerHTML = renderReading(text);
    decorateReading(root, text, new Set([0]), vi.fn(), vi.fn());
    expect(root.querySelector<HTMLElement>('li[data-line="0"]')?.hidden).toBe(false);
    expect(root.querySelector<HTMLElement>('li[data-line="0"] > ol')?.hidden).toBe(true);
    expect(root.querySelector<HTMLElement>('li[data-line="3"]')?.hidden).toBe(false);
  });
  it('folds heading sections and keeps following peer headings visible', () => {
    const text = '# Parent\nBody\n## Nested\nContent\n# Peer';
    const root = document.createElement('article'); root.innerHTML = renderReading(text);
    decorateReading(root, text, new Set([0]), vi.fn(), vi.fn());
    expect(root.querySelector<HTMLElement>('h2')?.hidden).toBe(true);
    expect(root.querySelector<HTMLElement>('h1[data-line="4"]')?.hidden).toBe(false);
  });
  it('maps checkbox clicks to the original task line without changing the source', () => {
    const text = '- [ ] Parent\n  - [x] Child';
    const root = document.createElement('article'); root.innerHTML = renderReading(text);
    const toggle = vi.fn(); decorateReading(root, text, new Set(), vi.fn(), toggle);
    document.body.append(root);
    const checkboxes = root.querySelectorAll<HTMLInputElement>('input');
    expect(checkboxes).toHaveLength(2); expect(checkboxes[1].checked).toBe(true);
    checkboxes[1].click(); expect(toggle).toHaveBeenCalledWith(1);
    expect(text).toBe('- [ ] Parent\n  - [x] Child');
    root.remove();
  });
});
