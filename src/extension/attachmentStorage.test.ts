// @vitest-environment node
/* eslint-disable security/detect-non-literal-fs-filename -- Test-owned temporary directories only. */
import { afterEach, expect, it } from 'vitest';
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { attachmentDestination, attachmentMatches, attachmentFiles, attachmentCompletionFiles, safeAttachmentPath, saveAttachment } from './attachmentStorage';
import { MAX_ATTACHMENT_BYTES } from '../shared/attachments';
const temporary: string[] = [];
afterEach(async () => { await Promise.all(temporary.splice(0).map(folder => rm(folder, { recursive: true, force: true }))); });
it('defaults beneath the note and supports all four locations', () => {
  const root = path.resolve('/workspace'), note = path.join(root, 'notes', 'note.md');
  expect(attachmentDestination(note, root, 'subfolder', 'attachments', 'assets')).toBe(path.join(root, 'notes', 'attachments'));
  expect(attachmentDestination(note, root, 'workspace', 'attachments', 'assets')).toBe(root);
  expect(attachmentDestination(note, root, 'currentFolder', 'attachments', 'assets')).toBe(path.join(root, 'notes'));
  expect(attachmentDestination(note, root, 'folder', 'attachments', 'assets/images')).toBe(path.join(root, 'assets', 'images'));
});
it('creates directories and keeps both simultaneous colliding imports without overwriting', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'markflow-attachments-')); temporary.push(root);
  const directory = path.join(root, 'notes', 'attachments');
  const targets = await Promise.all([saveAttachment(root, directory, 'image.png', Buffer.from('first')), saveAttachment(root, directory, 'image.png', Buffer.from('second'))]);
  expect(new Set(targets).size).toBe(2);
  expect(targets.map(file => path.basename(file)).sort()).toEqual(['image-1.png', 'image.png']);
  expect(await Promise.all(targets.map(file => readFile(file, 'utf8')))).toEqual(['first', 'second']);
  await expect(saveAttachment(root, directory, '../outside', Buffer.from('bad'))).rejects.toThrow();
  await expect(saveAttachment(root, directory, 'huge.bin', new Uint8Array(MAX_ATTACHMENT_BYTES + 1))).rejects.toThrow();
});
it('rejects lexical escapes, symlink escapes and dangling symlinks before writes', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'markflow-contained-')), outside = await mkdtemp(path.join(tmpdir(), 'markflow-outside-')); temporary.push(root, outside);
  await mkdir(path.join(root, 'notes'));
  await symlink(outside, path.join(root, 'escape'));
  await symlink(path.join(outside, 'missing'), path.join(root, 'dangling'));
  await expect(safeAttachmentPath(root, path.join(root, '..', 'escape'))).rejects.toThrow();
  await expect(saveAttachment(root, path.join(root, 'escape'), 'file.txt', Buffer.from('bad'))).rejects.toThrow(/symbolic/);
  await expect(saveAttachment(root, path.join(root, 'dangling'), 'file.txt', Buffer.from('bad'))).rejects.toThrow(/symbolic/);
  await expect(safeAttachmentPath(root, path.join(root, 'notes', 'new', 'file.txt'))).resolves.toBeUndefined();
});
it('checks names throughout the tree case-insensitively and serializes imports into different folders', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'markflow-global-')); temporary.push(root);
  await saveAttachment(root, path.join(root, 'elsewhere', 'nested'), 'REPORT.pdf', Buffer.from('old'));
  const saved = await Promise.all([
    saveAttachment(root, path.join(root, 'one', 'attachments'), 'report.pdf', Buffer.from('one')),
    saveAttachment(root, path.join(root, 'two', 'attachments'), 'report.pdf', Buffer.from('two'))
  ]);
  expect(saved.map(file => path.basename(file)).sort()).toEqual(['report-1.pdf', 'report-2.pdf']);
  expect(await readFile(path.join(root, 'elsewhere', 'nested', 'REPORT.pdf'), 'utf8')).toBe('old');
});

it('finds bare names throughout the tree, returns legacy duplicates, and does not traverse symlink directories', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'markflow-resolve-')), outside = await mkdtemp(path.join(tmpdir(), 'markflow-external-')); temporary.push(root, outside);
  for (const folder of ['one', 'two', '.hidden']) await mkdir(path.join(root, folder));
  await writeFile(path.join(root, 'one', 'photo.png'), 'one');
  await writeFile(path.join(root, 'two', 'PHOTO.png'), 'two');
  await writeFile(path.join(root, '.hidden', 'LICENSE'), 'license');
  await writeFile(path.join(outside, 'secret.pdf'), 'outside');
  await symlink(outside, path.join(root, 'external'));
  await symlink(root, path.join(root, 'loop'));
  expect(await attachmentMatches(root, 'photo.png')).toEqual([path.join(root, 'one', 'photo.png'), path.join(root, 'two', 'PHOTO.png')]);
  expect(await attachmentMatches(root, 'LICENSE')).toEqual([path.join(root, '.hidden', 'LICENSE')]);
  expect(await attachmentMatches(root, 'secret.pdf')).toEqual([]);
  expect((await attachmentFiles(root)).some(file => file.endsWith('secret.pdf'))).toBe(false);
});

it('lists all regular file types for completion but omits symlinks and directories', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'markflow-completion-')), outside = await mkdtemp(path.join(tmpdir(), 'markflow-external-completion-')); temporary.push(root, outside);
  await mkdir(path.join(root, 'nested'));
  const names = ['Note.md', 'report.pdf', 'image.png', 'LICENSE', 'custom.xyz'];
  for (const name of names) await writeFile(path.join(root, 'nested', name), 'file');
  await writeFile(path.join(outside, 'secret.txt'), 'outside');
  await symlink(path.join(outside, 'secret.txt'), path.join(root, 'escape.txt'));
  await symlink(path.join(root, 'nested', 'Note.md'), path.join(root, 'alias.md'));
  const files = await attachmentCompletionFiles(root);
  expect(files.map(file => path.relative(root, file)).sort()).toEqual(names.map(name => path.join('nested', name)).sort());
});
