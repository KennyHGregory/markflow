// @vitest-environment node
/* eslint-disable security/detect-non-literal-fs-filename -- Temporary test-owned files only. */
import { afterEach, expect, it } from 'vitest';
import { mkdtemp, mkdir, writeFile, rm, symlink } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { resolveEmbedPath } from './embedStorage';
import { attachmentCompletionFiles } from './attachmentStorage';
import { wikiEmbed } from '../shared/embeds';
const folders: string[] = [];
afterEach(async () => { await Promise.all(folders.splice(0).map(folder => rm(folder, { recursive: true, force: true }))); });
it('resolves basename embeds, explicit relative paths and notes, rejecting ambiguity and escapes', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'markflow-embeds-')); folders.push(root);
  for (const dir of ['notes', 'assets', 'other']) await mkdir(path.join(root, dir));
  for (const file of ['notes/Source.md', 'assets/photo.png', 'notes/Other.md', 'assets/repeat.pdf', 'other/repeat.pdf']) await writeFile(path.join(root, file), 'test');
  await symlink('/private/tmp', path.join(root, 'escape'));
  const files = await attachmentCompletionFiles(root), source = path.join(root, 'notes', 'Source.md');
  const resolve = (raw: string) => resolveEmbedPath(wikiEmbed(raw)!, source, root, files);
  expect(await resolve('![[photo.png]]')).toBe(path.join(root, 'assets', 'photo.png'));
  expect(await resolve('![[../assets/photo.png]]')).toBe(path.join(root, 'assets', 'photo.png'));
  expect(await resolve('![[Other]]')).toBe(path.join(root, 'notes', 'Other.md'));
  await expect(resolve('![[repeat.pdf]]')).rejects.toThrow(/Multiple/);
  await expect(resolve('![[missing.png]]')).rejects.toThrow(/not found/);
  for (const target of ['../../outside.png', 'file:///tmp/a.png', 'https://example.com/a.png', '../escape/a.png']) await expect(resolve(`![[${target}]]`)).rejects.toThrow();
});
