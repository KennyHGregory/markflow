import { chromium } from 'playwright-core';
import { build } from 'esbuild';
import { spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = path.resolve(import.meta.dirname, '..');
const executable = process.env.MARKFLOW_VSCODE_EXECUTABLE;
if (!executable) throw new Error('Set MARKFLOW_VSCODE_EXECUTABLE to a desktop VS Code executable.');
const temporary = await mkdtemp(path.join(tmpdir(), 'markflow-screenshots-'));
const fixture = path.join(temporary, 'Project notebook.md');
const source = `---
tags: [notes, project]
status: In progress
---

## A little more flow

Write **Markdown**, connect your notes, and keep your ideas together.

==Keep the important parts in view.==

## Today’s checklist

- [x] Gather ideas
- [ ] Plan the next step
  - Review the outline
  - Capture open questions
- [ ] Share the draft

## Connected notes

Continue in [[Design notes|Design notes]] or visit the [VS Code docs](https://code.visualstudio.com/docs).
`;
let host;
let browser;
try {
  await writeFile(fixture, source);
  await writeFile(path.join(temporary, 'Design notes.md'), '# Design notes\n\nA place for the next idea.\n');
  const profile = path.join(temporary, 'profile');
  await mkdir(path.join(profile, 'User'), { recursive: true });
  await writeFile(path.join(profile, 'User/settings.json'), JSON.stringify({
    'workbench.colorTheme': 'Default Dark Modern',
    'workbench.startupEditor': 'none',
    'workbench.secondarySideBar.defaultVisibility': 'hidden',
    'editor.fontSize': 16,
    'window.zoomLevel': 0,
    'telemetry.telemetryLevel': 'off'
  }));
  const extensions = path.join(temporary, 'extensions');
  await mkdir(extensions);
  if (process.env.MARKFLOW_CSPELL_PATH) {
    await cp(process.env.MARKFLOW_CSPELL_PATH, path.join(extensions, path.basename(process.env.MARKFLOW_CSPELL_PATH)), { recursive: true });
  }
  const harness = path.join(root, 'dist/test/screenshots.cjs');
  await build({
    stdin: { contents: `import * as vscode from 'vscode'; export async function run() {
      await vscode.commands.executeCommand('workbench.action.closeSidebar');
      await vscode.commands.executeCommand('workbench.action.closeAuxiliaryBar');
      await vscode.commands.executeCommand('workbench.action.closePanel');
      await vscode.commands.executeCommand('vscode.openWith', vscode.Uri.file(${JSON.stringify(fixture)}), 'markflow.markdownEditor');
      await new Promise(() => {});
    }`, resolveDir: root },
    outfile: harness, bundle: true, platform: 'node', format: 'cjs', external: ['vscode']
  });
  // Use an isolated profile and workspace; never capture personal files or settings.
  const port = 9342;
  host = spawn(executable, [temporary, `--remote-debugging-port=${port}`, `--extensionDevelopmentPath=${root}`,
    `--extensionTestsPath=${harness}`, `--user-data-dir=${profile}`, `--extensions-dir=${extensions}`,
    '--disable-workspace-trust', '--skip-welcome', '--skip-release-notes'],
  { env: { ...process.env, ELECTRON_RUN_AS_NODE: undefined }, stdio: 'ignore' });
  for (let attempt = 0; attempt < 60; attempt++) {
    try { browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`); break; }
    catch { await new Promise(resolve => setTimeout(resolve, 250)); }
  }
  assert(browser, 'VS Code debug endpoint starts');
  const page = browser.contexts().flatMap(context => context.pages()).find(page => page.url().includes('workbench'));
  assert(page, 'VS Code workbench opens');
  await page.setViewportSize({ width: 1200, height: 1160 });
  let frame;
  for (let attempt = 0; attempt < 80 && !frame; attempt++) {
    for (const candidate of page.frames()) if (await candidate.locator('.cm-editor').count()) { frame = candidate; break; }
    if (!frame) await new Promise(resolve => setTimeout(resolve, 250));
  }
  assert(frame, 'MarkFlow editor opens');
  await frame.getByRole('textbox', { name: 'Filename title', exact: true }).waitFor();
  await frame.getByRole('link', { name: 'Design notes', exact: true }).waitFor();
  if (process.env.MARKFLOW_CSPELL_PATH) {
    await frame.getByRole('button', { name: 'Install spell checker', exact: true }).waitFor({ state: 'hidden' });
  }
  const output = path.join(root, 'media');
  await mkdir(output, { recursive: true });
  for (const [mode, filename] of [['Live Preview', 'live-preview.png'], ['Source', 'source.png'], ['Reading', 'reading.png']]) {
    await frame.getByRole('button', { name: mode, exact: true }).click();
    await frame.evaluate(async () => {
      window.scrollTo(0, 0);
      await document.fonts.ready;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    await page.mouse.move(0, 0);
    // Capture the real webview surface, excluding desktop chrome and temporary paths.
    await frame.locator('body').screenshot({ path: path.join(output, filename) });
  }
  console.log('Captured real desktop MarkFlow screenshots in media/.');
} finally {
  await browser?.close();
  host?.kill();
  await rm(temporary, { recursive: true, force: true });
}
