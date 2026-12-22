import { chromium } from 'playwright-core';
import { build } from 'esbuild';
import { spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const root = path.resolve(import.meta.dirname, '..');
const executable = process.env.MARKFLOW_VSCODE_EXECUTABLE; const cspell = process.env.MARKFLOW_CSPELL_PATH;
if (!executable || !cspell) throw new Error('Set MARKFLOW_VSCODE_EXECUTABLE and MARKFLOW_CSPELL_PATH.');
const temporary = await mkdtemp(path.join(process.platform === 'darwin' ? '/tmp' : tmpdir(), 'mf-spui-'));
const fixture = path.join(temporary, 'Spell check.md');
await writeFile(fixture, '# Spelling\n\nA mispeling word.\n\n==mispeling==\n\n`mispeling`\n');
const extensions = path.join(root, '.vscode-test/spell-extensions'); await mkdir(extensions, { recursive: true });
await cp(cspell, path.join(extensions, path.basename(cspell)), { recursive: true });
const harness = path.join(root, 'dist/test/spelling-ui.cjs');
await build({ stdin: { contents: `import * as vscode from 'vscode'; export async function run() { await vscode.commands.executeCommand('vscode.openWith', vscode.Uri.file(${JSON.stringify(fixture)}), 'markflow.markdownEditor'); await new Promise(() => {}); }`, resolveDir: root }, outfile: harness, bundle: true, platform: 'node', format: 'cjs', external: ['vscode'] });
const port = 9340;
const host = spawn(executable, [temporary, `--remote-debugging-port=${port}`, `--extensionDevelopmentPath=${root}`, `--extensionTestsPath=${harness}`, `--extensions-dir=${extensions}`, `--user-data-dir=${path.join(temporary, 'profile')}`, '--disable-workspace-trust', '--skip-welcome', '--skip-release-notes'], { env: { ...process.env, ELECTRON_RUN_AS_NODE: undefined }, stdio: 'ignore' });
let browser;
try {
  for (let attempt = 0; attempt < 60; attempt++) {
    try { browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`); break; }
    catch { await new Promise(resolve => setTimeout(resolve, 200)); }
  }
  assert(browser, 'VS Code debug endpoint starts');
  const page = browser.contexts().flatMap(context => context.pages()).find(page => page.url().includes('workbench'));
  let frame;
  for (let attempt = 0; attempt < 100 && !frame; attempt++) {
    for (const candidate of page.frames()) if (await candidate.locator('.cm-editor').count()) { frame = candidate; break; }
    if (!frame) await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert(frame, 'The spelling document opens in MarkFlow');
  await frame.waitForFunction(() => document.querySelectorAll('.spelling-error').length === 2);
  for (const mode of ['Source', 'Live Preview']) {
    await frame.getByRole('button', { name: mode, exact: true }).click();
    assert.equal(await frame.locator('.spelling-error').count(), 2);
    assert((await frame.locator('.spelling-error').first().getAttribute('title')).includes('mispeling'));
    await frame.getByRole('button', { name: 'Reading', exact: true }).click();
    assert.equal(await frame.locator('.spelling-error').count(), 0, 'Reading Mode contains no spelling underlines');
    assert.equal(await frame.locator('#reading').getAttribute('spellcheck'), 'false');
  }
  await frame.getByRole('button', { name: 'Live Preview', exact: true }).click();
  await frame.locator('mark .spelling-error').click({ button: 'right' });
  await frame.getByRole('menuitem', { name: 'misspelling', exact: true }).click();
  await frame.waitForFunction(() => document.querySelector('mark')?.textContent === 'misspelling');
  await frame.waitForFunction(() => document.querySelectorAll('.spelling-error').length === 1);
  await mkdir(path.join(root, 'test-results'), { recursive: true });
  await page.screenshot({ path: path.join(root, 'test-results/vscode-spelling.png') });
  await frame.locator('.spelling-error').click({ button: 'right' });
  await frame.getByRole('menuitem', { name: /Add:.*workspace settings/i }).click();
  await frame.waitForFunction(() => document.querySelectorAll('.spelling-error').length === 0);
  await frame.getByRole('button', { name: 'Reading', exact: true }).click();
  await page.screenshot({ path: path.join(root, 'test-results/vscode-spelling-reading.png') });
  console.log('Real VS Code spelling UI passed: both editing modes, clear Reading Mode, formatted-word correction and workspace dictionary action.');
} finally { await browser?.close(); host.kill(); await rm(temporary, { recursive: true, force: true }); }
