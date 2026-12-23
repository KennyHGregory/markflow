import { expect, it } from 'vitest';
import { CompletionContext, type CompletionResult } from '@codemirror/autocomplete';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { markdown } from '@codemirror/lang-markdown';
import { GFM } from '@lezer/markdown';
import { wikiSyntax } from '../shared/noteLinks';
import { noteCompletion } from './noteCompletion';
const entries = [{ path: 'Note.md', headings: [{ text: 'Heading one', slug: 'heading-one', line: 2 }] }];
const source = noteCompletion(() => entries, () => 'Source.md');
const state = (doc: string) => EditorState.create({ doc, extensions: [markdown({ extensions: [GFM, wikiSyntax] })] });
const complete = (doc: string, pos = doc.length) => source(new CompletionContext(state(doc), pos, false)) as CompletionResult | null;
it('suggests other notes without the current file, and keeps note headings', () => {
  expect(complete('[[No')?.options.map(item => item.label)).toEqual(['Note.md']);
  expect(complete('[[Source')?.options.some(item => item.label === 'Source.md')).toBe(false);
  expect(complete('[[Note#He')?.options.map(item => item.label)).toEqual(['Heading one']);
});
it('does not suggest links in code, YAML, or alias text', () => {
  expect(complete('`[[No]]`', 5)).toBeNull();
  expect(complete('```\n[[No\n```', 8)).toBeNull();
  expect(complete('---\ntitle: [[No\n---', 14)).toBeNull();
  expect(complete('![[No')?.options.map(item => item.label)).toEqual(['Note.md']);
  expect(complete('[[Note|Alias')).toBeNull();
});
it('includes other file types and excludes the current file from both index sources', () => {
  const files = ['Note.md', 'nested/Source.md', 'other/Source.md', 'assets/photo.png', 'reports/report.pdf', '.hidden/LICENSE', 'scripts/tool.xyz', 'generated/Other.md'];
  const provide = noteCompletion(() => [...entries, { path: 'nested/Source.md', headings: [] }], () => 'nested/Source.md', () => files);
  const result = provide(new CompletionContext(state('[['), 2, false)) as CompletionResult;
  expect(result.options.map(item => item.label).sort()).toEqual(files.filter(path => path !== 'nested/Source.md').sort());
  expect(result.options.some(item => item.label === 'nested/Source.md')).toBe(false);
  expect(result.options.some(item => item.label === 'other/Source.md')).toBe(true);
  const pdf = result.options.find(item => item.label === 'reports/report.pdf')!;
  expect(pdf.detail).toBe('PDF'); expect(pdf.displayLabel).toBe('report.pdf');
  expect(result.getMatch?.(pdf, [0, 7, 8, 14])).toEqual([0, 6]);
  expect(result.getMatch?.(pdf, [0, 7])).toEqual([]);
});
it('inserts basename-only attachments, disambiguates duplicates with paths and retains closing brackets', () => {
  const provide = noteCompletion(() => entries, () => 'nested/Source.md', () => ['assets/report.pdf', 'a/shared.png', 'b/SHARED.png', 'assets/a[b]#50%.xyz', 'LICENSE']);
  for (const [label, expected] of [
    ['Note.md', '[[../Note.md]]'],
    ['assets/report.pdf', '[[report.pdf]]'],
    ['a/shared.png', '[[../a/shared.png]]'],
    ['assets/a[b]#50%.xyz', '[[a%5Bb%5D%2350%25.xyz]]'],
    ['LICENSE', '[[LICENSE]]']
  ]) {
    const view = new EditorView({ parent: document.body, state: state('[[]]') });
    try {
      const result = provide(new CompletionContext(view.state, 2, false)) as CompletionResult;
      const option = result.options.find(item => item.label === label)!;
      expect(typeof option.apply).toBe('function');
      if (typeof option.apply === 'function') option.apply(view, option, result.from, 2);
      expect(view.state.doc.toString()).toBe(expected);
    } finally { view.destroy(); }
  }
});
it('offers current-document headings from unsaved editor text, including same-note targets', () => {
  for (const link of ['[[#', '[[Source.md#']) {
    const doc = '# Local heading\n\n' + link;
    expect(complete(doc)?.options.map(item => item.label)).toEqual(['Local heading']);
  }
  expect(complete('[[report.pdf#')?.options).toEqual([]);
});
it('filters by folder paths, nested partial paths and paths relative to the current note', () => {
  const files = ['projects/design/report.pdf', 'projects/design/photo.png', 'projects/archive/report.pdf', 'other/report.pdf'];
  const provide = noteCompletion(() => [], () => 'projects/Source.md', () => files);
  for (const [query, expected] of [
    ['projects/design/', files.slice(0, 2)],
    ['design/rep', [files[0]]],
    ['PROJECTS/DESIGN/PH', [files[1]]],
    ['./design/', files.slice(0, 2)],
    ['./', files.slice(0, 3)],
    ['../', files],
    ['../projects/design/', files.slice(0, 2)],
    ['../../outside/', []],
    ['../other/rep', [files[3]]],
    ['/projects/archive/', [files[2]]],
    ['design\\ph', [files[1]]],
    ['missing/', []]
  ] as [string, string[]][]) {
    const doc = '[[' + query;
    const result = provide(new CompletionContext(state(doc), doc.length, false)) as CompletionResult;
    expect(result.options.map(item => item.label).sort()).toEqual([...expected].sort());
    expect(result.filter).toBe(false);
  }
  const plain = provide(new CompletionContext(state('[[rep'), 5, false)) as CompletionResult;
  expect(plain.validFor).toBeInstanceOf(RegExp);
  expect((plain.validFor as RegExp).test('design/')).toBe(false);
});
