import { checkPdfViewer } from './pdf-viewer-checks.mjs';
import { createServer } from 'node:net';
import { pdfFixture } from './embed-fixtures.mjs';
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, writeFile, cp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { build } from 'esbuild';
import assert from 'node:assert/strict';
const root = path.resolve(import.meta.dirname, '..');
const executable = process.env.MARKFLOW_VSCODE_EXECUTABLE;
if (!executable) throw new Error('Set MARKFLOW_VSCODE_EXECUTABLE to the VS Code executable.');
const reservation = createServer();
await new Promise(resolve => reservation.listen(0, '127.0.0.1', resolve));
const port = reservation.address().port;
await new Promise(resolve => reservation.close(resolve));
const temporary = await mkdtemp(path.join(tmpdir(), 'markflow-embed-ui-'));
const workspace = path.join(temporary, 'workspace'), assets = path.join(workspace, 'attachments');
await mkdir(assets, { recursive: true });
const name = 'Screenshot 2026-01-26 at 11.03.32 AM.png';
await cp(path.join(root, 'media/icon.png'), path.join(assets, name));
await cp(path.join(root, 'media/icon.png'), path.join(assets, 'plain.png'));
await writeFile(path.join(assets, 'Google.pdf'), pdfFixture());
const fixture = path.join(workspace, 'Source.md');
await writeFile(fixture, `- [ ] clothes\n\n![[${name}]]\n![[Google.pdf]]\n![[plain.png|120]]\n\n![Standard](attachments/plain.png)\n`);
const harness = path.join(root, 'dist/test/embed-ui.cjs');
await build({ stdin: { contents: `import * as vscode from 'vscode'; export async function run() {
  await vscode.commands.executeCommand('vscode.openWith', vscode.Uri.file(${JSON.stringify(fixture)}), 'markflow.markdownEditor');
  await new Promise(() => {}); }`, resolveDir: root }, outfile: harness, bundle: true, platform: 'node', format: 'cjs', external: ['vscode'] });
const host = spawn(executable, [`--remote-debugging-port=${port}`, `--extensionDevelopmentPath=${root}`, `--user-data-dir=${path.join(temporary, 'profile')}`, `--extensions-dir=${path.join(temporary, 'extensions')}`, `--extensionTestsPath=${harness}`, '--disable-extensions', '--disable-workspace-trust', '--skip-welcome', '--skip-release-notes', workspace], { env: { ...process.env, ELECTRON_RUN_AS_NODE: undefined }, stdio: ['ignore', 'pipe', 'pipe'] });
let launchLog = '';
for (const stream of [host.stdout, host.stderr]) stream.on('data', chunk => { launchLog = (launchLog + chunk.toString()).slice(-64000); });
let browser, page, frame;
const failures = [];
try {
  for (let attempt = 0; attempt < 80; attempt++) {
    try { browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`); break; }
    catch { await new Promise(resolve => setTimeout(resolve, 250)); }
  }
  if (!browser) throw new Error('VS Code debugging endpoint did not start.');
  for (let attempt = 0; attempt < 80; attempt++) {
    page = browser.contexts().flatMap(context => context.pages()).find(page => page.url().includes('workbench'));
    if (page) break;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  if (!page) throw new Error('No workbench page.');
  page.on('console', message => { if (message.type() === 'error' || /worker|pdf/i.test(message.text())) failures.push({ console: message.text() }); });
  page.on('requestfailed', request => failures.push({ url: request.url(), error: request.failure()?.errorText }));
  page.on('response', response => { if (response.status() >= 400) failures.push({ url: response.url(), status: response.status() }); });
  for (let attempt = 0; attempt < 100; attempt++) {
    for (const candidate of page.frames()) { try { if (await candidate.locator('.cm-editor').count()) { frame = candidate; break; } } catch { /* The permission update can replace this frame. */ } }
    if (frame) break;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  if (!frame) throw new Error('MarkFlow webview was not found.');
  for (const mode of ['Live Preview', 'Reading']) {
    const selector = mode === 'Reading' ? '#reading' : '#editor';
    let loaded = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      try {
        frame = undefined;
        for (const candidate of page.frames()) { try { if (await candidate.locator('.cm-editor').count()) { frame = candidate; break; } } catch { /* The permission update can replace this frame. */ } }
        if (frame) {
          const modeButton = frame.getByRole('button', { name: mode, exact: true });
          if (await modeButton.getAttribute('aria-pressed') !== 'true') await modeButton.click();
          const images = frame.locator(selector + ' img.mf-embed-media');
          if (await images.count() === 3) {
            for (let index = 0; index < 3; index++) await images.nth(index).scrollIntoViewIfNeeded();
            if (await images.evaluateAll(images => images.every(image => image.complete && image.naturalWidth === 256))) { loaded = true; break; }
          }
        }
      } catch { /* Resource option changes can replace the webview frame. */ }
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert(loaded, `PNG resources failed to load in ${mode}`);
    await frame.locator(selector + ' canvas[aria-label="Google.pdf, page 1 of 2"]').waitFor({ timeout: 15000 });
    await frame.locator(selector + ' .mf-pdf-status').getByText('1 / 2', { exact: true }).waitFor({ timeout: 15000 });
    await frame.locator(selector + ' .mf-pdf-controls').getByRole('button', { name: 'Next page' }).click();
    await frame.locator(selector + ' .mf-pdf-status').getByText('2 / 2', { exact: true }).waitFor();
    await frame.locator(selector + ' .mf-pdf-controls').getByRole('button', { name: 'Previous page' }).click();
    await frame.locator(selector + ' .mf-pdf-status').getByText('1 / 2', { exact: true }).waitFor();
    await checkPdfViewer(frame.locator(selector));
    assert.equal(await frame.locator(selector + ' .mf-embed-status').count(), 0);
    assert.equal(await frame.locator(selector + ' .mf-embed-header, ' + selector + ' .mf-embed-card').count(), 0);
    assert.equal(await frame.locator(selector + ' .mf-embed').first().evaluate(element => getComputedStyle(element).borderTopWidth), '0px');
    await page.screenshot({ path: path.join(root, `test-results/vscode-png-${mode === 'Reading' ? 'reading' : 'live-preview'}.png`) });
  }
  await frame.locator('#reading').getByRole('button', { name: 'Edit embed source', exact: true }).click();
  await frame.locator('#editor .cm-line').filter({ hasText: '![[Google.pdf]]' }).waitFor();
  assert.equal(await frame.getByRole('button', { name: 'Live Preview', exact: true }).getAttribute('aria-pressed'), 'true');
  await frame.locator('#editor .cm-line').filter({ hasText: /^$/ }).first().click();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowDown');
  const pngSource = frame.locator('#editor .cm-line').filter({ hasText: `![[${name}]]` });
  await pngSource.waitFor();
  assert.equal(await frame.locator('#editor .cm-line').filter({ hasText: '![[Google.pdf]]' }).count(), 0, 'Down enters PNG source before the following PDF');
  // A long filename can wrap; each following Down remains on its visual row
  // until reaching the next logical source line.
  for (let attempt = 0; attempt < 6; attempt++) {
    await page.keyboard.press('ArrowDown');
    if (await frame.locator('#editor .cm-line').filter({ hasText: '![[Google.pdf]]' }).count()) break;
  }
  await frame.locator('#editor .cm-line').filter({ hasText: '![[Google.pdf]]' }).waitFor();
  await page.keyboard.press('ArrowUp'); await pngSource.waitFor();
  await frame.locator('#editor .cm-line').filter({ hasText: /^$/ }).first().click();
  await page.keyboard.press('Home'); await page.keyboard.press('Shift+ArrowDown'); await pngSource.waitFor();
  assert.equal(await frame.locator('#editor .cm-line').filter({ hasText: '![[Google.pdf]]' }).count(), 0, 'Shift+Down also stops on PNG syntax');
  console.log('VS Code embed checks passed: PNG loading, PDF canvas rendering, proportional fit-page, fixed-size zoom, page entry/list/navigation, rotation and source controls, both rendered modes and arrow-key source navigation.');
} catch (error) {
  console.log('Embed check failed:', String(error));
  for (const candidate of page?.frames() ?? []) { try { if (await candidate.locator('.cm-editor').count()) { frame = candidate; break; } } catch {} }
  if (frame && !frame.isDetached()) {
    const diagnostic = await frame.evaluate(() => ({
      images: [...document.querySelectorAll('img.mf-embed-media')].map(image => ({ src: image.src, currentSrc: image.currentSrc, complete: image.complete, naturalWidth: image.naturalWidth })),
      pdf: [...document.querySelectorAll('.mf-pdf-controls')].map(node => node.textContent),
      policy: document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content,
      notices: [...document.querySelectorAll('.mf-embed-status')].map(node => node.textContent)
    }));
    console.log('Embed diagnostic:', JSON.stringify(diagnostic, null, 2));
  }
  console.log('Resource failures:', JSON.stringify(failures, null, 2));
  await writeFile(path.join(root, 'test-results/embed-ui-launch.log'), launchLog);
  if (page && !page.isClosed()) await page.screenshot({ path: path.join(root, 'test-results/vscode-png-failure.png') });
  throw error;
} finally {
  if (browser) await browser.close();
  host.kill('SIGTERM');
  await new Promise(resolve => { if (host.exitCode !== null) resolve(); else { host.once('exit', resolve); setTimeout(resolve, 5000); } });
  await rm(temporary, { recursive: true, force: true });
}
