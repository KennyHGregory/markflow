import { describe, expect, it } from 'vitest';
import { analyze } from './markdown';
import { normalize, replacement } from './text';
import { frontmatter } from './frontmatter';

describe('Markdown structure', () => {
  it('excludes YAML fields and arrays from heading and task parsing', () => {
    const text = '---\ntags:\n  - [ ]\ntitle: Example\n---\n\n# Heading\nBody';
    expect(analyze(text).tasks).toEqual([]);
    expect(analyze(text).folds).toEqual([{ line: 6, end: 8, kind: 'heading' }]);
    expect(frontmatter('---\ninvalid: [\n---')?.error).toBeTruthy();
    expect(frontmatter('---\nnot closed')).toBeUndefined();
    expect(frontmatter('---\na: &a [test]\nb: *a\n---')?.error).toBeTruthy();
  });
  it('folds headings until a peer or higher heading, including nested sections', () => {
    expect(analyze('# Parent\nText\n## Child\nMore\n# Next\nEnd').folds).toEqual([
      { line: 0, end: 4, kind: 'heading' }, { line: 2, end: 4, kind: 'heading' }, { line: 4, end: 6, kind: 'heading' }
    ]);
  });
  it('folds mixed lists independently and stops before siblings', () => {
    const model = analyze('1. Parent\n   - [ ] Child\n     - [x] Grandchild\n2. Sibling\n');
    expect(model.folds).toEqual([{ line: 0, end: 3, kind: 'list' }, { line: 1, end: 3, kind: 'list' }]);
    expect(model.tasks).toEqual([{ line: 1, from: 5, checked: false }, { line: 2, from: 7, checked: true }]);
  });
  it('ignores heading and checklist lookalikes in fenced code', () => {
    expect(analyze('```md\n# Heading\n- [ ] task\n  - child\n```')).toEqual({ folds: [], tasks: [], lists: [] });
  });
  it('handles tabs, blank lines, and ordered checklist parents', () => {
    const model = analyze('- [X] Parent\n\n\t- child\n\n- peer');
    expect(model.folds).toEqual([{ line: 0, end: 3, kind: 'list' }]);
    expect(model.tasks[0].checked).toBe(true);
    expect(analyze('1. [ ] Parent\n   1. child\n2. peer').folds[0]).toEqual({ line: 0, end: 2, kind: 'list' });
  });
});
describe('document edits', () => {
  it.each([['abc', 'axc'], ['a😀z', 'a😎z'], ['', 'hello'], ['hello', ''], ['x\ny', 'x\nzy']])('round trips %j to %j', (before, after) => {
    const change = replacement(before, after);
    expect(before.slice(0, change.from) + change.insert + before.slice(change.to)).toBe(after);
  });
  it('normalizes Windows newlines', () => expect(normalize('a\r\nb\r\n')).toBe('a\nb\n'));
});
