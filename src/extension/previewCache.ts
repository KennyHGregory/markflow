import { constants } from 'node:fs';
import { mkdtemp, open, writeFile, rename, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

export const MAX_PREVIEW_BYTES = 20 * 1024 * 1024;
// Sources are canonical, contained files validated by Embeds; destinations are
// generated inside this panel's private temporary directory, never note paths.
/* eslint-disable security/detect-non-literal-fs-filename */
export class PreviewCache {
  private directory?: Promise<string>;
  private readonly entries = new Map<string, { file: string; stamp: string }>();
  private sequence = 0;
  private disposed = false;
  async resource(source: string, stamp: string): Promise<{ root: string; file: string }> {
    if (this.disposed) throw new Error('The preview cache is closed.');
    const root = await (this.directory ??= mkdtemp(path.join(tmpdir(), 'markflow-preview-')));
    const previous = this.entries.get(source);
    if (previous?.stamp === stamp) return { root, file: previous.file };
    const handle = await open(source, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    let bytes: Buffer;
    try {
      const info = await handle.stat();
      if (!info.isFile() || info.size > MAX_PREVIEW_BYTES) throw new Error('Embed previews require regular files of 20 MiB or smaller.');
      const buffer = Buffer.alloc(MAX_PREVIEW_BYTES + 1);
      let size = 0;
      while (size < buffer.length) {
        const read = await handle.read(buffer, size, buffer.length - size, null);
        if (!read.bytesRead) break;
        size += read.bytesRead;
      }
      if (size > MAX_PREVIEW_BYTES) throw new Error('Embed previews are limited to files of 20 MiB or smaller.');
      bytes = buffer.subarray(0, size);
    } finally { await handle.close(); }
    if (this.disposed) throw new Error('The preview cache is closed.');
    const extension = path.extname(source);
    const file = previous?.file ?? path.join(root, `media-${++this.sequence}${extension}`);
    const staging = path.join(root, `pending-${++this.sequence}`);
    await writeFile(staging, bytes, { flag: 'wx' });
    await rename(staging, file);
    this.entries.set(source, { file, stamp });
    return { root, file };
  }
  async dispose(): Promise<void> {
    this.disposed = true; this.entries.clear();
    if (this.directory) await rm(await this.directory, { recursive: true, force: true });
  }
}
