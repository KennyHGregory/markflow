import { expect, it } from 'vitest';
import { renamedFile } from './filename';
it('retains the Markdown extension without duplicating it', () => {
  expect(renamedFile('old.md', 'New note')).toBe('New note.md');
  expect(renamedFile('old.MD', 'New note.md')).toBe('New note.MD');
});
it.each(['', '..', '../outside', 'folder/name', 'folder\\name', 'bad:name', 'CON', 'nul.md', '.md', 'bad\nname', 'x'.repeat(256)])('rejects invalid filename %j', value => {
  expect(() => renamedFile('old.md', value)).toThrow();
});
