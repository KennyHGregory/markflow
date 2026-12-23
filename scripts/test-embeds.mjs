import { build } from 'esbuild';
import { runTests } from '@vscode/test-electron';
import path from 'node:path';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
const root = path.resolve(import.meta.dirname, '..');
await build({ entryPoints: [path.join(root, 'test/extension/embeds.ts')], outfile: path.join(root, 'dist/test/embeds.cjs'), bundle: true, platform: 'node', format: 'cjs', external: ['vscode'] });
const temporary = await mkdtemp(path.join(tmpdir(), 'markflow-embed-tests-'));
try {
  await runTests({
    extensionDevelopmentPath: root, extensionTestsPath: path.join(root, 'dist/test/embeds.cjs'),
    vscodeExecutablePath: process.env.MARKFLOW_VSCODE_EXECUTABLE || undefined,
    extensionTestsEnv: { ELECTRON_RUN_AS_NODE: undefined },
    launchArgs: [temporary, '--disable-extensions', '--disable-workspace-trust', '--skip-welcome', '--skip-release-notes', '--user-data-dir=' + path.join(temporary, '.profile')]
  });
} finally { await rm(temporary, { recursive: true, force: true }); }
