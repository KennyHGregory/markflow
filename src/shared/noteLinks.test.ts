import { describe, expect, it } from 'vitest';
import { indexedNote, noteHref, noteReferences, wikiHref, wikiLink, relativeNotePath } from './noteLinks';
import { noteHeadings } from './markdown';
import { renderReading } from '../webview/readingMode';

describe('note links', () => {
  it('renders names without extensions, aliases, heading labels and safe text', () => {
    const root = document.createElement('div');
    root.innerHTML = renderReading('[[Note.md]] [[folder/Note#Heading|My alias]] [[<script>]]');
    expect([...root.querySelectorAll('a')].map(anchor => anchor.textContent)).toEqual(['Note', 'My alias', '<script>']);
    expect(root.querySelector('script')).toBeNull();
    expect(noteHref(root.querySelectorAll('a')[1].getAttribute('href')!)).toEqual({ path: 'folder/Note', heading: 'Heading', wiki: true });
    expect(wikiLink('[[Note.md|Alias]]')?.label).toBe('Alias');
  });
  it('does not link inline code, fenced code, escaped brackets, or note embeds', () => {
    const root = document.createElement('div');
    root.innerHTML = renderReading('`[[Literal]]`\n\n```\n[[Fenced]]\n```\n\n\\[[Escaped]]\n\n![[Not yet embedded.md]]');
    expect(root.querySelector('a')).toBeNull();
  });
  it('scans only real reference targets and preserves alias/fragment ranges and frontmatter offsets', () => {
    const text = '---\nname: "[[Ignore]]"\n---\n\n[[Old note.md#Heading|Keep label]]\n\n![[Old note#Heading]]\n\n[label](Old%20note.md#heading)\n\n`[[Ignore]]`\n\n```\n[[Ignore]]\n```\n\n\\[[Ignore]]';
    const refs = noteReferences(text);
    expect(refs.map(ref => text.slice(ref.from, ref.to))).toEqual(['Old note.md', 'Old note', 'Old%20note.md']);
    expect(refs.map(ref => ref.heading)).toEqual(['Heading', 'Heading', 'heading']);
  });
  it('resolves local notes before root paths, disambiguates suffixes and rejects escaping paths', () => {
    const entries = ['Note.md', 'folder/Note.md', 'other/Only.md', 'one/Repeat.md', 'two/Repeat.md'].map(path => ({ path, headings: [] }));
    expect(indexedNote(entries, 'folder/Source.md', wikiHref('Note'))?.path).toBe('folder/Note.md');
    expect(indexedNote(entries, 'Source.md', wikiHref('Only'))?.path).toBe('other/Only.md');
    expect(indexedNote(entries, 'Source.md', wikiHref('Repeat'))).toBeUndefined();
    expect(indexedNote(entries, 'Source.md', '../Note.md')).toBeUndefined();
    expect(indexedNote(entries, 'Source.md', 'Only.md')).toBeUndefined();
    expect(relativeNotePath('folder/Source.md', 'Note.md')).toBe('../Note.md');
    expect(indexedNote(entries, 'folder/Source.md', wikiHref(relativeNotePath('folder/Source.md', 'Note.md')))?.path).toBe('Note.md');
    expect(noteHref(wikiHref('Version 1.2'))?.path).toBe('Version 1.2');
  });
  it('decodes normal paths, accepts same-note headings, and excludes commands and attachments', () => {
    expect(noteHref('My%20Note.md#heading%20one')).toEqual({ path: 'My Note.md', heading: 'heading one', wiki: false });
    expect(noteHref('#Heading')).toEqual({ path: '', heading: 'Heading', wiki: false });
    for (const href of ['command:evil', 'file:///tmp/a.md', 'javascript:alert(1)', '/absolute.md', '//host/a.md', 'https://example.com', 'image.png', '%2Foutside.md', '%00bad.md']) expect(noteHref(href)).toBeUndefined();
  });
  it('indexes real headings with duplicate slugs, Unicode, setext headings and dirty-source line maps', () => {
    expect(noteHeadings('---\ntitle: Ignore\n---\n\n# **Hello** world\n\n## Hello world\n\nCafé\n----\n\n```\n# Ignore\n```')).toEqual([
      { text: 'Hello world', slug: 'hello-world', line: 4 },
      { text: 'Hello world', slug: 'hello-world-1', line: 6 },
      { text: 'Café', slug: 'café', line: 8 }
    ]);
  });
});
