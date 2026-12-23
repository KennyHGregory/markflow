// @vitest-environment node
/* eslint-disable security/detect-non-literal-fs-filename -- Test-owned temporary files only. */
import { expect, it } from 'vitest';
import { mkdtemp, writeFile, readFile, stat, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PreviewCache, MAX_PREVIEW_BYTES } from './previewCache';
it('serves copied bytes from a dedicated directory, reuses unchanged files and cleans up', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'markflow-cache-test-')), cache = new PreviewCache();
  let root: string | undefined;
  try {
    const source = path.join(directory, 'Screenshot with spaces.png'); await writeFile(source, 'first');
    const first = await cache.resource(source, '1'); root = first.root;
    expect(first.file.startsWith(root + path.sep)).toBe(true); expect(root.startsWith(directory + path.sep)).toBe(false);
    expect(path.extname(first.file)).toBe('.png'); expect(await readFile(first.file, 'utf8')).toBe('first');
    expect(await cache.resource(source, '1')).toEqual(first);
    await writeFile(source, 'updated');
    const next = await cache.resource(source, '2'); expect(next.file).toBe(first.file);
    expect(await readFile(next.file, 'utf8')).toBe('updated'); expect(await readFile(source, 'utf8')).toBe('updated');
  } finally { await cache.dispose(); await rm(directory, { recursive: true, force: true }); }
  await expect(stat(root!)).rejects.toThrow(); await expect(cache.resource('missing', '3')).rejects.toThrow(/closed/);
});
it('rejects oversize files and symlinks before copying', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'markflow-cache-limits-')), cache = new PreviewCache();
  try {
    const large = path.join(directory, 'large.png'); await writeFile(large, new Uint8Array(MAX_PREVIEW_BYTES + 1));
    await expect(cache.resource(large, '1')).rejects.toThrow(/20 MiB/);
    const alias = path.join(directory, 'alias.png'); await symlink(large, alias);
    await expect(cache.resource(alias, '2')).rejects.toThrow();
  } finally { await cache.dispose(); await rm(directory, { recursive: true, force: true }); }
});
