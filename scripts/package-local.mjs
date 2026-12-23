import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const vsce = path.join(root, 'node_modules/@vscode/vsce/vsce');
const temporary = await mkdtemp(path.join(tmpdir(), 'markflow-vsix-'));
try {
  const files = execFileSync(process.execPath, [vsce, 'ls', '--no-dependencies'], { cwd: root, encoding: 'utf8' }).trim().split(/\r?\n/);
  for (const file of files) {
    // Copy only the packaging allowlist into staging, never personal profiles.
    const destination = path.join(temporary, file);
    await mkdir(path.dirname(destination), { recursive: true });
    await cp(path.join(root, file), destination);
  }
  await cp(path.join(root, '.vscodeignore'), path.join(temporary, '.vscodeignore'));
  const manifest = JSON.parse(await readFile(path.join(temporary, 'package.json'), 'utf8'));
  manifest.publisher = 'markflow-local-preview';
  manifest.displayName = 'MarkFlow (local preview)';
  // Staging contains already-verified bundles, without development scripts.
  delete manifest.scripts;
  await writeFile(path.join(temporary, 'package.json'), JSON.stringify(manifest, null, 2) + '\n');
  const output = path.join(root, `${manifest.name}-${manifest.version}-local-preview.vsix`);
  execFileSync(process.execPath, [vsce, 'package', '--no-dependencies', '--out', output], { cwd: temporary, stdio: 'inherit' });
  console.log(`LOCAL TEST ONLY: this package uses ${manifest.publisher}.${manifest.name}. Do not upload it to Marketplace.`);
} finally {
  await rm(temporary, { recursive: true, force: true });
}
