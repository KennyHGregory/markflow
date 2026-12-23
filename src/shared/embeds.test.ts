import { embeddedSection } from './embeddedNote';
import { expect, it } from 'vitest';
import { attachmentInsertion, embedKind, embedReferences, rebaseEmbedHref, wikiEmbed } from './embeds';
import { wikiHref } from './noteLinks';
import { renderReading } from '../webview/readingMode';

it('parses Obsidian image sizes, PDF page/height, note headings and escaped filenames', () => {
  expect(wikiEmbed('![[photo.png|300]]')).toMatchObject({ target: 'photo.png', width: 300 });
  expect(wikiEmbed('![[photo.png|300x200]]')).toMatchObject({ width: 300, height: 200 });
  expect(wikiEmbed('![[report.pdf#page=3&height=400]]')).toMatchObject({ page: 3, height: 400 });
  expect(wikiEmbed('![[Note#Section]]')).toMatchObject({ target: 'Note', fragment: 'Section' });
  expect(wikiEmbed('![[a%5Bb%5D%23c.png]]')?.target).toBe('a[b]#c.png');
  expect(wikiEmbed('![[photo.png|99999x-1]]')).toMatchObject({ width: undefined, height: undefined });
});
it('finds real wiki and Markdown image references, excluding properties, escapes and code', () => {
  const text = '---\ntitle: "![[ignore.png]]"\n---\n\n![[photo.png]]\n\n![Alt](assets/my%20photo.png)\n\n`![[ignore.png]]`\n\n```\n![[ignore.png]]\n```\n\n\\![[ignore.png]]';
  expect(embedReferences(text).map(ref => ref.target)).toEqual(['photo.png', 'assets/my photo.png']);
  const root = document.createElement('div'); root.innerHTML = renderReading(text);
  expect([...root.querySelectorAll('[data-mf-embed]')].map(node => node.getAttribute('data-mf-embed'))).toEqual(embedReferences(text).map(ref => ref.key));
  expect(root.querySelector('img,iframe,script')).toBeNull();
});
it('selects note sections without YAML, code headings or following peer sections', () => {
  const text = '---\ntitle: Test\n---\n\n# First\nIntro\n## Details\nBody\n### Child\nMore\n```\n## Fake\n```\n## Next\nOther';
  expect(embeddedSection(text, 'Details')).toContain('### Child');
  expect(embeddedSection(text, 'details')).not.toContain('## Next');
  expect(embeddedSection(text, '')).not.toContain('title:');
  expect(() => embeddedSection(text, 'Fake')).toThrow();
  expect(() => embeddedSection(text, '^block')).toThrow();
  expect(embeddedSection('## **Details**\nFirst\n## Details\nSecond', 'details-1')).toBe('## Details\nSecond');
});
it('uses embed syntax for supported imported files and keeps unsupported files as wiki links', () => {
  for (const name of ['photo.png', 'clip.mp4', 'sound.mp3', 'report.pdf', 'Note.md']) expect(attachmentInsertion(name)).toBe(`![[${name}]]`);
  expect(attachmentInsertion('archive.zip')).toBe('[[archive.zip]]');
  expect(embedKind('x.SVG')).toBe('image'); expect(embedKind('x.pdf')).toBe('pdf');
});
it('rebases links in embedded notes to the embedded note folder and preserves external links', () => {
  expect(rebaseEmbedHref('Other.md', '../notes/Note.md')).toBe('../notes/Other.md');
  expect(rebaseEmbedHref(wikiHref('Other#Heading'), '../notes/Note.md')).toBe(wikiHref('../notes/Other#Heading'));
  expect(rebaseEmbedHref('#Heading', '../notes/Note.md')).toBe('../notes/Note.md#Heading');
  expect(rebaseEmbedHref('https://example.com', '../notes/Note.md')).toBe('https://example.com');
});
