import path from 'node:path';
import { lstat, mkdir, open, realpath, readdir } from 'node:fs/promises';
import { attachmentFolder, attachmentName, MAX_ATTACHMENT_BYTES, type AttachmentLocation } from '../shared/attachments';

const contains = (root: string, file: string) => { const relative = path.relative(root, file); return relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative); };
// All filesystem paths in this module are derived from the bound local note or the host file picker.
/* eslint-disable security/detect-non-literal-fs-filename */
export async function safeAttachmentPath(root: string, target: string): Promise<void> {
  if (!contains(root, target)) throw new Error('Attachments must stay inside the current workspace folder.');
  const actualRoot = await realpath(root);
  let candidate = target;
  for (;;) {
    try {
      if (!contains(actualRoot, await realpath(candidate))) throw new Error('Attachment paths cannot leave the workspace through symbolic links.');
      return;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      try { if ((await lstat(candidate)).isSymbolicLink()) throw new Error('Attachment paths cannot use dangling symbolic links.', { cause: error }); }
      catch (statError) { if ((statError as NodeJS.ErrnoException).code !== 'ENOENT') throw statError; }
      const parent = path.dirname(candidate);
      if (parent === candidate) throw error;
      candidate = parent;
    }
  }
}
export function attachmentDestination(source: string, root: string, location: AttachmentLocation, subfolder: string, folder: string) {
  switch (location) {
    case 'workspace': return root;
    case 'currentFolder': return path.dirname(source);
    case 'subfolder': return path.join(path.dirname(source), attachmentFolder(subfolder));
    case 'folder': return path.join(root, attachmentFolder(folder));
    default: throw new Error('Unknown attachment location.');
  }
}
export async function attachmentFiles(root: string): Promise<string[]> {
  const files: string[] = [];
  const visit = async (directory: string) => {
    await safeAttachmentPath(root, directory);
    let entries;
    try { entries = await readdir(directory, { withFileTypes: true }); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return; throw error; }
    for (const entry of entries) {
      const target = path.join(directory, entry.name);
      // Never traverse directory symlinks, including links outside the workspace.
      if (entry.isDirectory()) await visit(target);
      else files.push(target);
    }
  };
  await visit(root);
  return files;
}
export async function attachmentCompletionFiles(root: string): Promise<string[]> {
  const result: string[] = [];
  for (const file of await attachmentFiles(root)) {
    try {
      await safeAttachmentPath(root, file);
      if ((await lstat(file)).isFile()) result.push(file);
    } catch { /* Deleted, unreadable or linked files are not completion targets. */ }
  }
  return result;
}
export async function attachmentMatches(root: string, name: string): Promise<string[]> {
  const normalized = name.normalize('NFC').toLowerCase();
  return (await attachmentFiles(root)).filter(file => path.basename(file).normalize('NFC').toLowerCase() === normalized).sort();
}
const imports = new Map<string, Promise<void>>();
export async function saveAttachment(root: string, directory: string, name: string, bytes: Uint8Array): Promise<string> {
  const key = await realpath(root);
  const previous = imports.get(key) ?? Promise.resolve();
  let release!: () => void;
  const done = new Promise<void>(resolve => { release = resolve; });
  imports.set(key, done);
  await previous;
  try { return await saveUniqueAttachment(root, directory, name, bytes); }
  finally { release(); if (imports.get(key) === done) imports.delete(key); }
}
async function saveUniqueAttachment(root: string, directory: string, name: string, bytes: Uint8Array): Promise<string> {
  attachmentName(name);
  if (bytes.byteLength > MAX_ATTACHMENT_BYTES) throw new Error('Each attachment must be 10 MiB or smaller.');
  await safeAttachmentPath(root, directory);
  await mkdir(directory, { recursive: true });
  await safeAttachmentPath(root, directory);
  const existing = new Set((await attachmentFiles(root)).map(file => path.basename(file).normalize('NFC').toLowerCase()));
  const extension = path.extname(name), base = name.slice(0, name.length - extension.length);
  for (let suffix = 0; suffix < 10000; suffix++) {
    const filename = suffix ? `${base}-${suffix}${extension}` : name;
    if (existing.has(filename.normalize('NFC').toLowerCase())) continue;
    const target = path.join(directory, filename);
    await safeAttachmentPath(root, target);
    let handle;
    try { handle = await open(target, 'wx'); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'EEXIST') continue; throw error; }
    try { await handle.writeFile(bytes); } finally { await handle.close(); }
    return target;
  }
  throw new Error('No unique attachment filename is available.');
}
