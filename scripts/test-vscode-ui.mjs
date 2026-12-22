import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { build } from 'esbuild';
import assert from 'node:assert/strict';
const root = path.resolve(import.meta.dirname, '..');
const executable = process.env.MARKFLOW_VSCODE_EXECUTABLE;
if (!executable) throw new Error('Set MARKFLOW_VSCODE_EXECUTABLE to the VS Code executable.');
const port = 9338;
const temporary = await mkdtemp(path.join(tmpdir(), 'markflow-ui-'));
const fixture = path.join(temporary, 'UI note.md');
const original = await readFile(path.join(root, 'example_rendering/temp.md'), 'utf8') + '\n\n[[Linked note#Destination|Open linked note]]\n';
await writeFile(fixture, original);
await writeFile(path.join(temporary, 'Linked note.md'), '---\ntitle: Target\n---\n\n# Destination\n\n[[Created from link#New section|Create linked note]]\n');
const referenceFile = path.join(temporary, 'References.md');
await writeFile(referenceFile, '[[UI note#Headings|Alias]]\n\n[Standard](UI%20note.md#headings)\n\n`[[UI note]]`\n');
const harness = path.join(root, 'dist/test/ui.cjs');
await build({
  stdin: { contents: `import * as vscode from 'vscode'; import { writeFile } from 'node:fs/promises'; export async function run() {
    vscode.workspace.onDidRenameFiles(async () => { const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(${JSON.stringify(referenceFile)})); await writeFile(${JSON.stringify(path.join(temporary, 'reference-proof.txt'))}, doc.getText()); });
    await vscode.commands.executeCommand('vscode.openWith', vscode.Uri.file(${JSON.stringify(fixture)}), 'markflow.markdownEditor'); await new Promise(() => {}); }`, resolveDir: root },
  outfile: harness, bundle: true, platform: 'node', format: 'cjs', external: ['vscode']
});
const host = spawn(executable, [
  `--remote-debugging-port=${port}`, `--extensionDevelopmentPath=${root}`,
  `--user-data-dir=${path.join(root, '.vscode-test/ui-profile')}`,
  `--extensions-dir=${path.join(root, '.vscode-test/extensions')}`,
  `--extensionTestsPath=${harness}`,
  '--disable-extensions', '--disable-workspace-trust', '--skip-welcome', '--skip-release-notes',
  fixture
], { env: { ...process.env, ELECTRON_RUN_AS_NODE: undefined }, stdio: 'ignore' });
let browser;
try {
  for (let attempt = 0; attempt < 40; attempt++) {
    try { browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`); break; }
    catch { await new Promise(resolve => setTimeout(resolve, 250)); }
  }
  if (!browser) throw new Error('VS Code debugging endpoint did not start.');
  const page = browser.contexts().flatMap(context => context.pages()).find(page => page.url().includes('workbench'));
  if (!page) throw new Error('No VS Code workbench page.');
  let frame;
  for (let attempt = 0; attempt < 60; attempt++) {
    for (const candidate of page.frames()) if (await candidate.locator('.cm-editor').count()) { frame = candidate; break; }
    if (frame) break;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  if (!frame || !await frame.locator('.cm-editor').count()) {
    await page.screenshot({ path: path.join(root, 'test-results/vscode-ui-failure.png') });
    console.log('Frames:', page.frames().map(frame => frame.url()));
    throw new Error('MarkFlow webview was not found.');
  }
  const headings = await frame.locator('.heading').evaluateAll(elements => elements
    .filter(element => /^Heading [1-6]$/.test(element.textContent.replace(/^[▾▸]/, '').trim()))
    .map(element => {
      const style = getComputedStyle(element);
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        if (!node.textContent.trim() || node.parentElement.closest('button')) continue;
        const range = document.createRange(); range.selectNodeContents(node);
        return { text: element.textContent, size: parseFloat(style.fontSize), left: range.getBoundingClientRect().left, topPadding: parseFloat(style.paddingTop), bottomPadding: parseFloat(style.paddingBottom),
          decorations: [element, ...element.querySelectorAll('span')].map(part => getComputedStyle(part).textDecorationLine) };
      }
    }).filter(Boolean));
  assert.equal(headings.length, 6, 'All six heading levels render');
  for (let index = 0; index < headings.length; index++) {
    const heading = headings[index];
    assert(heading.decorations.every(value => !value.includes('underline')), `${heading.text} has no underline`);
    assert(Math.abs(heading.left - headings[0].left) < 1, 'Heading text aligns regardless of fold controls');
    assert(heading.topPadding >= 8 && heading.bottomPadding >= 6, 'Consecutive heading lines retain spacing');
    if (index > 0) assert(heading.size < headings[index - 1].size, 'Each heading level is smaller than the previous level');
  }
  assert(Math.abs(headings[0].size / headings[5].size - 1.802) < .01, 'Heading scale follows the rendering reference');
  await frame.evaluate(async () => {
    const heading = document.querySelector('.heading-1');
    window.scrollTo(0, window.scrollY + heading.getBoundingClientRect().top - 70);
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await mkdir(path.join(root, 'test-results'), { recursive: true });
  await page.screenshot({ path: path.join(root, 'test-results/vscode-headings.png') });
  const exampleHeading = frame.locator('.heading-1').filter({ hasText: 'Heading 1' });
  await exampleHeading.locator('.mf-heading-token').first().click();
  await page.keyboard.press('Home');
  await frame.waitForFunction(() => [...document.querySelectorAll('.heading')].some(element => element.textContent.includes('#')), undefined, { timeout: 5000 });
  await frame.getByRole('button', { name: 'Reading', exact: true }).click();
  const readingSizes = await frame.locator('#reading').evaluate(root => [1, 2, 3, 4, 5, 6].map(level => {
    const element = [...root.querySelectorAll(`h${level}`)].find(element => element.textContent.replace(/^[▾▸]/, '').trim() === `Heading ${level}`);
    return { size: parseFloat(getComputedStyle(element).fontSize), decoration: getComputedStyle(element).textDecorationLine };
  }));
  for (let index = 0; index < headings.length; index++) {
    assert(Math.abs(readingSizes[index].size - headings[index].size) < .1, 'Reading and Live Preview share heading sizes');
    assert(!readingSizes[index].decoration.includes('underline'));
  }
  const title = frame.getByRole('textbox', { name: 'Filename title', exact: true });
  assert.equal(await title.inputValue(), 'UI note');
  await title.fill('Updated filename'); await title.press('Enter');
  let renamedFrame;
  for (let attempt = 0; attempt < 60 && !renamedFrame; attempt++) {
    for (const candidate of page.frames()) {
      try {
        const field = candidate.getByRole('textbox', { name: 'Filename title', exact: true });
        if (await field.count() && await field.inputValue() === 'Updated filename' && !await field.getAttribute('aria-busy')) { renamedFrame = candidate; break; }
      } catch { /* The old webview may be disposed while VS Code moves the editor. */ }
    }
    if (!renamedFrame) await new Promise(resolve => setTimeout(resolve, 250));
  }
  assert(renamedFrame, 'The real editor acknowledges the filename change');
  assert.equal(await readFile(path.join(temporary, 'Updated filename.md'), 'utf8'), original, 'Title editing renames the actual file without rewriting Markdown');
  await renamedFrame.getByRole('button', { name: 'Source', exact: true }).click();
  let referenceText;
  for (let attempt = 0; attempt < 40; attempt++) {
    try { referenceText = await readFile(path.join(temporary, 'reference-proof.txt'), 'utf8'); break; }
    catch { await new Promise(resolve => setTimeout(resolve, 100)); }
  }
  assert(referenceText, 'Rename reference edits are observable in VS Code documents');
  assert(referenceText.includes('[[Updated filename#Headings|Alias]]'), 'Title rename updates incoming wiki links through VS Code');
  assert(referenceText.includes('[Standard](Updated%20filename.md#headings)'), 'Title rename updates ordinary Markdown links');
  assert(referenceText.includes('`[[UI note]]`'), 'Title rename leaves link examples in code unchanged');
  await renamedFrame.getByRole('button', { name: 'Live Preview', exact: true }).click();
  await renamedFrame.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(root, 'test-results/vscode-file-title.png') });
  await renamedFrame.getByRole('button', { name: 'Reading', exact: true }).click();
  await renamedFrame.getByRole('link', { name: 'Open linked note', exact: true }).click();
  const findNote = async name => {
    for (let attempt = 0; attempt < 60; attempt++) {
      for (const candidate of page.frames()) {
        try {
          const field = candidate.getByRole('textbox', { name: 'Filename title', exact: true });
          if (await field.count() && await field.inputValue() === name && await field.isVisible()) return candidate;
        } catch { /* Panels can be replaced while navigation completes. */ }
      }
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error(`The linked note ${name} did not open.`);
  };
  const linkedFrame = await findNote('Linked note');
  await linkedFrame.waitForFunction(() => window.getSelection()?.anchorNode?.parentElement?.closest('.cm-line')?.textContent?.includes('Destination'));
  await linkedFrame.getByRole('button', { name: 'Reading', exact: true }).click();
  await linkedFrame.getByRole('link', { name: 'Create linked note', exact: true }).click();
  const createdFrame = await findNote('Created from link');
  await createdFrame.locator('.cm-line').filter({ hasText: 'New section' }).waitFor();
  await readFile(path.join(temporary, 'Created from link.md'), 'utf8');
  console.log('VS Code UI checks passed: heading appearance, title rename and incoming link updates, wiki navigation, heading reveal and missing-note creation.');
} finally {
  await browser?.close();
  host.kill();
  await rm(temporary, { recursive: true, force: true });
}
