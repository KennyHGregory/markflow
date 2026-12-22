import { build } from 'esbuild';
import { runTests } from '@vscode/test-electron';
import { mkdtemp, mkdir, cp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const cspell = process.env.MARKFLOW_CSPELL_PATH;
if (!cspell) throw new Error('Set MARKFLOW_CSPELL_PATH to an installed Code Spell Checker extension directory.');
const extensions = path.join(root, '.vscode-test/spell-extensions');
await mkdir(extensions, { recursive: true });
await cp(cspell, path.join(extensions, path.basename(cspell)), { recursive: true });
await build({ entryPoints: [path.join(root, 'test/extension/spelling.ts')], outfile: path.join(root, 'dist/test/spelling.cjs'), bundle: true, platform: 'node', format: 'cjs', external: ['vscode'] });
const workspace = await mkdtemp(path.join(tmpdir(), 'markflow-spelling-'));
const profile = await mkdtemp(path.join(process.platform === 'darwin' ? '/tmp' : tmpdir(), 'mf-sp-'));
try { await runTests({
  extensionDevelopmentPath: root,
  extensionTestsPath: path.join(root, 'dist/test/spelling.cjs'),
  vscodeExecutablePath: process.env.MARKFLOW_VSCODE_EXECUTABLE || undefined,
  extensionTestsEnv: { ELECTRON_RUN_AS_NODE: undefined },
  launchArgs: [workspace, '--extensions-dir=' + extensions, '--disable-workspace-trust', '--skip-welcome', '--skip-release-notes', '--user-data-dir=' + profile]
}); } finally { await rm(workspace, { recursive: true, force: true }); await rm(profile, { recursive: true, force: true }); }
