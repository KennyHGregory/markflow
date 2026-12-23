import { expect, it } from 'vitest';
import { attachmentFolder, attachmentHref, attachmentMarkdown, attachmentName, wikiFileCandidate, isAttachmentData, MAX_ATTACHMENT_BYTES } from './attachments';
import { wikiHref, noteHref, noteReferences, wikiLink } from './noteLinks';
import { renderReading, decorateNoteAnchors } from '../webview/readingMode';
import { isClientMessage } from './protocol';
it('validates filenames, relative folders and attachment navigation', () => {
  for (const name of ['../escape', 'a/b', 'a\\b', 'CON.png', 'bad\nname', 'bad.', '', 'é'.repeat(111)]) expect(() => attachmentName(name)).toThrow();
  expect(attachmentName('my image.png')).toBe('my image.png');
  for (const folder of ['/tmp', '../outside', 'a/../b', 'a//b', 'C:\\temp', './attachments']) expect(() => attachmentFolder(folder)).toThrow();
  expect(attachmentFolder('assets/images')).toBe('assets/images');
  for (const href of ['command:evil', 'file:///etc/passwd', '//host/share', '%2Fetc/passwd', 'note.md', 'note.MD', '#heading', '%00bad', '%5csecret', 'bad%']) expect(attachmentHref(href)).toBeUndefined();
  expect(attachmentHref('../assets/a%20b.pdf')).toBe('../assets/a b.pdf');
  expect(attachmentMarkdown('a[b](x).pdf')).toBe('[[a%5Bb%5D(x).pdf]]');
});
it('bounds binary messages and rejects untrusted file paths and malformed payloads', () => {
  expect(isClientMessage({ type: 'attachments', request: 1 })).toBe(true);
  expect(isAttachmentData([{ name: 'image.png', data: 'AA==' }])).toBe(true);
  for (const files of [[], [{ name: '../bad', data: '' }], [{ name: 'a', data: '!===' }], [{ name: 'a', data: 'abc' }], [{ name: 'a', data: 'A'.repeat(Math.ceil(MAX_ATTACHMENT_BYTES / 3) * 4 + 4) }], Array.from({ length: 11 }, () => ({ name: 'a', data: '' }))]) expect(isClientMessage({ type: 'attachments', request: 1, files })).toBe(false);
  expect(isClientMessage({ type: 'attachments', request: -1 })).toBe(false);
});

it('inserts wiki attachments and routes them as files rather than missing notes', () => {
  for (const [name, expected] of [
    ['report.pdf', '[[report.pdf]]'],
    ['my photo.png', '[[my photo.png]]'],
    ['LICENSE', '[[LICENSE]]'],
    ['custom.xyz', '[[custom.xyz]]'],
    ['a[b]#50%.pdf', '[[a%5Bb%5D%2350%25.pdf]]']
  ]) {
    const syntax = attachmentMarkdown(name);
    expect(syntax).toBe(expected);
    const link = wikiLink(syntax)!;
    expect(link.label).toBe(name);
    expect(wikiFileCandidate(wikiHref(link.target))).toBe(name);
    if (/\.(pdf|png)$/.test(name)) {
      expect(attachmentHref(wikiHref(link.target))).toBe(name);
      expect(noteHref(wikiHref(link.target))).toBeUndefined();
      expect(noteReferences(syntax)).toEqual([]);
    }
    const root = document.createElement('div'); root.innerHTML = renderReading(syntax);
    decorateNoteAnchors(root, () => true);
    expect(root.querySelector('a')?.textContent).toBe(name);
    expect(root.querySelector('.note-link-missing')).toBeNull();
  }
  expect(attachmentMarkdown('Note.md')).toBe('[[Note.md]]');
  expect(noteHref(wikiHref('Note.md'))?.path).toBe('Note.md');
  const specialNote = wikiLink(attachmentMarkdown('a[b]#50%.md'))!;
  expect(noteHref(wikiHref(specialNote.target))?.path).toBe('a[b]#50%.md');
  expect(noteHref(wikiHref('Version 1.2'))?.path).toBe('Version 1.2');
  expect(noteHref(wikiHref('attachments/missing.pdf#page'))).toBeUndefined();
  for (const path of ['file:///tmp/a.pdf', '/outside.pdf', 'command:evil.pdf', '%2Foutside.pdf', './%00bad']) expect(attachmentHref(wikiHref(path))).toBeUndefined();
});
