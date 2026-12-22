import { expect, it } from 'vitest';
import { CompletionContext, type CompletionResult } from '@codemirror/autocomplete';
import { EditorState } from '@codemirror/state';
import { markdown } from '@codemirror/lang-markdown';
import { GFM } from '@lezer/markdown';
import { wikiSyntax } from '../shared/noteLinks';
import { noteCompletion } from './noteCompletion';
const entries = [{ path: 'Note.md', headings: [{ text: 'Heading one', slug: 'heading-one', line: 2 }] }];
const source = noteCompletion(() => entries, () => 'Source.md');
const complete = (doc: string, pos = doc.length) => source(new CompletionContext(EditorState.create({ doc, extensions: [markdown({ extensions: [GFM, wikiSyntax] })] }), pos, false)) as CompletionResult | null;
it('suggests notes and headings inside wiki links', () => {
  expect(complete('[[No')?.options.map(item => item.label)).toEqual(['Note.md']);
  expect(complete('[[Note#He')?.options.map(item => item.label)).toEqual(['Heading one']);
});
it('does not suggest links in code, YAML, embeds, or alias text', () => {
  expect(complete('`[[No]]`', 5)).toBeNull();
  expect(complete('```\n[[No\n```', 8)).toBeNull();
  expect(complete('---\ntitle: [[No\n---', 14)).toBeNull();
  expect(complete('![[No')).toBeNull();
  expect(complete('[[Note|Alias')).toBeNull();
});
