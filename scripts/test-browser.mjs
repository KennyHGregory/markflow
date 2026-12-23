import { mount } from './browser-harness.mjs';
import { checkTableEditing } from './table-editing-checks.mjs';
import { checkPdfViewer } from './pdf-viewer-checks.mjs';
import { createServer } from 'node:http';
import { pdfFixture, wavFixture } from './embed-fixtures.mjs';
import { chromium } from 'playwright-core';
import { mkdir, readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const assets = new Map([
  ['/art.svg', { mime: 'image/svg+xml', bytes: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><rect width="160" height="90" fill="#835eec"/><circle cx="80" cy="45" r="25" fill="#dadada"/></svg>') }],
  ['/sound.wav', { mime: 'audio/wav', bytes: wavFixture() }],
  ['/report.pdf', { mime: 'application/pdf', bytes: pdfFixture() }]
]);
const server = createServer(async (request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  if (pathname === '/') { response.end('<!doctype html><title>Embed tests</title>'); return; }
  try {
    const asset = assets.get(pathname);
    if (asset) { response.setHeader('Content-Type', asset.mime); response.end(asset.bytes); return; }
    if (!/^\/(?:webview\.js|pdf\.worker\.min\.mjs|pdf-assets\/[^.][^?]*)$/.test(pathname) || pathname.includes('..')) throw new Error('Not found');
    response.setHeader('Content-Type', pathname.endsWith('.wasm') ? 'application/wasm' : /\.m?js$/.test(pathname) ? 'text/javascript' : 'application/octet-stream');
    response.end(await readFile(path.join(root, 'dist', pathname)));
  } catch { response.statusCode = 404; response.end('Not found'); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const resourceBase = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ executablePath: process.env.MARKFLOW_CHROME_EXECUTABLE, headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 850 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const source = await readFile(path.join(root, 'test/fixtures/example.md'), 'utf8');
  await mount(page, source);
  await page.getByRole('link', { name: 'https://www.google.com', exact: true }).click();
  assert(await page.evaluate(() => window.markflowMessages.some(message => message.type === 'openLink' && message.href === 'https://www.google.com')));
  const liveFold = page.getByRole('button', { name: 'Collapse list', exact: true }).first();
  await liveFold.click();
  await page.getByRole('button', { name: 'Expand list', exact: true }).first().waitFor();
  await page.getByRole('button', { name: 'Source', exact: true }).click();
  assert.equal(await page.locator('.fold-button').count(), 0);
  await page.getByRole('button', { name: 'Reading', exact: true }).click();
  // Folding is preserved when switching modes; expand the parent before toggling its task.
  await page.getByRole('button', { name: 'Expand list', exact: true }).first().click();
  const first = page.locator('#reading input[type="checkbox"]').first();
  await first.check();
  await page.waitForFunction(() => window.markflowDocument.includes('- [x] Task grandchild'));
  const parent = page.locator('#reading li').filter({ has: page.locator(':scope > button[aria-label="Collapse list"]') }).first();
  await parent.locator(':scope > button').click();
  assert(await parent.locator(':scope > ul, :scope > ol').first().isHidden());
  await page.getByRole('button', { name: 'Live Preview', exact: true }).click();
  for (const theme of [
    { background: '#1e1e1e', foreground: '#d4d4d4', cursor: null, expected: 'rgb(212, 212, 212)' },
    { background: '#1e1e1e', foreground: '#d4d4d4', cursor: '#ffcc00', expected: 'rgb(255, 204, 0)' },
    { background: '#ffffff', foreground: '#242424', cursor: null, expected: 'rgb(36, 36, 36)' }
  ]) {
    await page.evaluate(theme => {
      const style = document.documentElement.style;
      style.setProperty('--vscode-editor-background', theme.background);
      style.setProperty('--vscode-editor-foreground', theme.foreground);
      if (theme.cursor) style.setProperty('--vscode-editorCursor-foreground', theme.cursor);
      else style.removeProperty('--vscode-editorCursor-foreground');
    }, theme);
    for (const name of ['Source', 'Live Preview']) {
      await page.getByRole('button', { name, exact: true }).click();
      await page.locator('.cm-content').focus();
      await page.waitForFunction(() => document.querySelector('.cm-cursor')?.getBoundingClientRect().height > 0);
      const color = await page.locator('.cm-cursor').first().evaluate(cursor => getComputedStyle(cursor).borderLeftColor);
      assert.equal(color, theme.expected, `${name} caret must follow the theme cursor color or text fallback`);
    }
  }
  await mkdir(path.join(root, 'test-results'), { recursive: true });
  await page.screenshot({ path: path.join(root, 'test-results/live-preview.png'), fullPage: true });
  const folding = await browser.newPage({ viewport: { width: 1100, height: 850 } });
  await mount(folding, '# Fold heading\n\n- Parent\n  - Child\n\nEnd');
  for (const mode of ['Live Preview', 'Reading']) {
    await folding.getByRole('button', { name: mode, exact: true }).click();
    for (const kind of ['heading', 'list']) {
      const button = folding.getByRole('button', { name: `Collapse ${kind}`, exact: true });
      const row = button.locator('..');
      await folding.mouse.move(0, 0);
      assert.equal(await button.evaluate(element => getComputedStyle(element).opacity), '0', `${mode}: expanded ${kind} chevron hides off hover`);
      await row.hover({ position: { x: 200, y: 12 } });
      assert.equal(await button.evaluate(element => getComputedStyle(element).opacity), '0.7', `${mode}: row hover reveals chevron`);
      const expandedColor = await button.evaluate(element => getComputedStyle(element).color);
      await row.click({ position: { x: 200, y: 12 } });
      assert.equal(await button.getAttribute('aria-expanded'), 'true', 'Text click must not collapse content');
      await button.click();
      const collapsed = folding.getByRole('button', { name: `Expand ${kind}`, exact: true });
      await folding.mouse.move(0, 0);
      assert.equal(await collapsed.evaluate(element => getComputedStyle(element).opacity), '1', 'Collapsed chevron stays visible off hover');
      assert.notEqual(await collapsed.evaluate(element => getComputedStyle(element).color), expandedColor, 'Collapsed chevron uses a distinct accent color');
      await collapsed.click();
      await folding.mouse.move(0, 0);
      await folding.getByRole('button', { name: mode, exact: true }).focus();
      await folding.keyboard.press('Shift');
      await button.focus();
      assert.equal(await button.evaluate(element => getComputedStyle(element).opacity), '0.7', `${mode}: keyboard focus reveals the ${kind} chevron`);
      await button.blur();
    }
  }
  const markerColors = await browser.newPage();
  await mount(markerColors, '- Bullet parent\n  - Child\n- Peer\n\n1. Ordered parent\n   1. Child\n2. Peer\n\nEnd');
  await markerColors.locator('.cm-line').filter({ hasText: /^End$/ }).click();
  for (const mode of ['Live Preview', 'Reading']) {
    await markerColors.getByRole('button', { name: mode, exact: true }).click();
    for (const label of ['Bullet parent', 'Ordered parent']) {
      const row = markerColors.locator(mode === 'Reading' ? '#reading li' : '#editor .cm-line').filter({ hasText: label }).first();
      const color = () => row.evaluate((element, reading) => reading ? getComputedStyle(element, '::marker').color : (() => {
        const marker = element.querySelector('.list-bullet, .list-marker');
        return getComputedStyle(marker)[marker.matches('.list-bullet') ? 'backgroundColor' : 'color'];
      })(), mode === 'Reading');
      const expanded = await color(); const textColor = await row.evaluate(element => getComputedStyle(element).color);
      await row.getByRole('button', { name: 'Collapse list', exact: true }).click();
      const chevronColor = await row.getByRole('button', { name: 'Expand list', exact: true }).evaluate(element => getComputedStyle(element).color);
      assert.equal(await color(), chevronColor, `${mode}: collapsed ${label} marker matches its chevron`);
      assert.notEqual(await color(), expanded);
      assert.equal(await row.evaluate(element => getComputedStyle(element).color), textColor, 'Folding recolors the marker, not the list text');
      await row.getByRole('button', { name: 'Expand list', exact: true }).click();
      assert.equal(await color(), expanded, 'Expanded markers return to gray');
    }
  }
  const lists = await browser.newPage({ viewport: { width: 1100, height: 1000 } });
  const listSource = '- Parent\n  - Child\n    - Grandchild\n- Peer\n\n1. Ordered\n   1. Child number\n\n- [ ] Task\n  - [ ] Child task\n\n```\n- Code\n```\n\nEnd';
  await mount(lists, listSource);
  await lists.locator('.cm-line').filter({ hasText: /^End$/ }).click();
  assert.equal(await lists.locator('.list-bullet').count(), 4, 'Render real bullets, excluding checklists and fenced code');
  assert.equal(await lists.locator('.list-guides > span').count(), 5, 'Nested mixed lists show one guide per ancestor');
  const bulletPositions = await lists.locator('.list-bullet').evaluateAll(elements => elements.map(element => element.getBoundingClientRect().left));
  assert.equal(bulletPositions[1] - bulletPositions[0], 32, 'Each list level has a consistent indentation');
  assert.equal(bulletPositions[2] - bulletPositions[1], 32);
  assert.equal(bulletPositions[3], bulletPositions[0], 'Peer bullet returns to the parent indentation');
  await lists.screenshot({ path: path.join(root, 'test-results/lists-live-preview.png'), fullPage: true });
  await lists.getByRole('button', { name: 'Reading', exact: true }).click();
  assert.equal(await lists.locator('#reading ul').first().evaluate(element => getComputedStyle(element).listStyleType), 'disc');
  assert.equal(await lists.locator('#reading li > ul, #reading li > ol').first().evaluate(element => getComputedStyle(element).borderLeftWidth), '1px');
  assert.equal(await lists.locator('#reading li').filter({ has: lists.locator(':scope > input[type="checkbox"]') }).first().evaluate(element => getComputedStyle(element).listStyleType), 'none', 'Tasks have no extra bullet');
  await lists.screenshot({ path: path.join(root, 'test-results/lists-reading.png'), fullPage: true });
  await lists.getByRole('button', { name: 'Source', exact: true }).click();
  assert.equal(await lists.locator('.list-bullet, .list-guides').count(), 0, 'Source retains raw list syntax without visual guides');
  assert.equal(await lists.evaluate(() => window.markflowDocument), listSource, 'List decorations never rewrite the Markdown');
  const smartPreview = await browser.newPage();
  const smartSource = '- Plain **bold** and **other**\n- [ ] Task body\n\nEnd';
  await mount(smartPreview, smartSource);
  const smartMove = async position => {
    await smartPreview.getByRole('button', { name: 'Source', exact: true }).click();
    await smartPreview.locator('.cm-content').focus();
    await smartPreview.keyboard.press('ControlOrMeta+Home');
    for (let index = 0; index < position; index++) await smartPreview.keyboard.press('ArrowRight');
    await smartPreview.getByRole('button', { name: 'Live Preview', exact: true }).click();
  };
  await smartMove(smartSource.indexOf('Plain') + 2);
  assert.equal(await smartPreview.locator('.list-bullet').count(), 1, 'Editing list text retains its rendered bullet');
  assert.equal(await smartPreview.locator('input[aria-label="Toggle task"]').count(), 1);
  assert(!(await smartPreview.locator('.cm-content').textContent()).includes('**'), 'Plain text caret does not reveal unrelated bold syntax');
  await smartPreview.locator('.md-bold').filter({ hasText: 'bold' }).click();
  assert((await smartPreview.locator('.cm-content').textContent()).includes('**bold**'), 'Clicking formatted text reveals its own syntax');
  assert(!(await smartPreview.locator('.cm-content').textContent()).includes('**other**'), 'Other bold spans on the same line remain rendered');
  await smartMove(smartSource.indexOf('Task') + 3);
  assert.equal(await smartPreview.locator('input[aria-label="Toggle task"]').count(), 1, 'Typing within task text retains the rendered checkbox');
  assert(!(await smartPreview.locator('.cm-content').textContent()).includes('[ ]'));
  await smartMove(smartSource.indexOf('[ ]') + 1);
  assert.equal(await smartPreview.locator('input[aria-label="Toggle task"]').count(), 0);
  assert((await smartPreview.locator('.cm-content').textContent()).includes('- [ ] Task'), 'Caret inside the prefix reveals its dash and brackets');
  await smartMove(smartSource.indexOf('Plain') + 2);
  await smartPreview.locator('.list-bullet').click();
  assert.equal(await smartPreview.locator('.list-bullet').count(), 0, 'Clicking a bullet enters its source marker');
  assert.equal(await smartPreview.evaluate(() => window.markflowDocument), smartSource, 'Syntax reveal never rewrites Markdown');
  const sourceStyle = await browser.newPage({ viewport: { width: 1100, height: 850 } });
  const rawSource = '## Heading two\n\n- [ ] Parent\n  - [x] Child\n\n1. Ordered\n\n**Bold** and [Link](https://example.com)';
  await mount(sourceStyle, rawSource);
  await sourceStyle.evaluate(() => document.body.classList.add('vscode-dark'));
  await sourceStyle.getByRole('button', { name: 'Source', exact: true }).click();
  const sourceColors = await sourceStyle.locator('.source-marker').evaluateAll(elements => elements.map(element => ({ text: element.textContent, color: getComputedStyle(element).color })));
  assert(sourceColors.some(marker => marker.text === '[ ]') && sourceColors.some(marker => marker.text === '[x]'), 'Both checkbox states have neutral source styling');
  assert(sourceColors.every(marker => marker.color === 'rgb(179, 179, 179)'), 'Source syntax uses the muted gray theme color');
  assert.equal(await sourceStyle.locator('.mf-heading-token').last().evaluate(element => getComputedStyle(element).color), 'rgb(218, 218, 218)', 'Heading text stays light');
  assert.equal(await sourceStyle.locator('.cm-line').evaluateAll(elements => elements.map(element => element.textContent).join('\n')), rawSource, 'Source styling preserves all Markdown characters');
  await sourceStyle.screenshot({ path: path.join(root, 'test-results/source-neutral.png'), fullPage: true });
  const fenceSyntax = await browser.newPage();
  const fenceSource = '```javascript\nconst message = "Hello";\n```\n\nEnd';
  await mount(fenceSyntax, fenceSource);
  for (const theme of ['vscode-dark', 'vscode-light']) {
    await fenceSyntax.evaluate(theme => { document.body.classList.remove('vscode-dark', 'vscode-light'); document.body.classList.add(theme); }, theme);
    for (const mode of ['Live Preview', 'Source']) {
      await fenceSyntax.getByRole('button', { name: mode, exact: true }).click();
      const label = fenceSyntax.locator('.code-fence-info');
      assert.equal(await label.textContent(), 'javascript');
      if (mode === 'Live Preview') {
        assert.equal(await fenceSyntax.locator('.code-edit-line').count(), 3);
        assert.equal(await fenceSyntax.locator('.code-token-colors .tok-keyword').textContent(), 'const');
        assert(await fenceSyntax.locator('.code-edit-line').evaluateAll((lines, theme) => lines.every(line => getComputedStyle(line).backgroundColor === (theme === 'vscode-dark' ? 'rgb(35, 35, 35)' : 'rgb(243, 243, 243)')), theme), 'Code editing retains the card background on every line');
        assert.equal(await fenceSyntax.locator('.code-edit-start').evaluate(line => getComputedStyle(line).borderTopLeftRadius), '6px');
        assert(await fenceSyntax.locator('.code-fence-marker').evaluateAll((markers, theme) => markers.every(marker => [marker, ...marker.querySelectorAll('span')].every(element => getComputedStyle(element).color === (theme === 'vscode-dark' ? 'rgb(179, 179, 179)' : 'rgb(102, 102, 102)'))), theme), 'Visible fences remain readable inside the editing card');
      } else assert.equal(await fenceSyntax.locator('.code-edit-line').count(), 0);

      assert(await label.evaluate(element => getComputedStyle(element).color === getComputedStyle(document.body).color && [...element.querySelectorAll('span')].every(span => getComputedStyle(span).color === getComputedStyle(document.body).color)), 'Fence labels match readable theme text in both editing modes');
    }
  }
  assert.equal(await fenceSyntax.evaluate(() => window.markflowDocument), fenceSource);
  await fenceSyntax.evaluate(() => { document.body.classList.remove('vscode-light'); document.body.classList.add('vscode-dark'); });
  await fenceSyntax.getByRole('button', { name: 'Live Preview', exact: true }).click();
  await fenceSyntax.locator('.code-edit-line').nth(1).click();
  await fenceSyntax.keyboard.press('End'); await fenceSyntax.keyboard.type(' // typed');
  await fenceSyntax.waitForFunction(() => window.markflowDocument.includes(' // typed'));
  assert.equal(await fenceSyntax.locator('.code-token-colors .tok-keyword').textContent(), 'const');
  assert.equal(await fenceSyntax.locator('.code-token-colors .tok-comment').textContent(), '// typed');
  await fenceSyntax.screenshot({ path: path.join(root, 'test-results/code-card-editing.png'), fullPage: true });
  await fenceSyntax.locator('.cm-line').filter({ hasText: /^End$/ }).click();
  assert.equal(await fenceSyntax.locator('.code-edit-line').count(), 0);
  assert((await fenceSyntax.locator('pre.code-card code').textContent()).includes('// typed'));

  const taskSyntax = await browser.newPage();
  await mount(taskSyntax, '- [ ] Unchecked\n- [x] Checked');
  await taskSyntax.evaluate(() => document.body.classList.add('vscode-dark'));
  for (const marker of ['[ ]', '[x]']) {
    if (marker === '[x]') await taskSyntax.locator('.cm-content').press('ArrowDown');
    const visibleMarker = taskSyntax.locator('.task-source-marker');
    assert.equal(await visibleMarker.textContent(), marker);
    assert(await visibleMarker.evaluate(element => [element, ...element.querySelectorAll('span')].every(span => getComputedStyle(span).color === 'rgb(179, 179, 179)')), 'Active checkbox syntax must remain light gray, including syntax-highlighted children');
  }
  await taskSyntax.screenshot({ path: path.join(root, 'test-results/checkbox-syntax.png'), fullPage: true });
  await taskSyntax.evaluate(() => document.body.classList.remove('vscode-dark'));
  assert.equal(await taskSyntax.locator('.task-source-marker').evaluate(element => getComputedStyle(element).color), 'rgb(102, 102, 102)', 'Light themes retain a darker readable marker');
  const linkStyle = await browser.newPage({ viewport: { width: 1100, height: 600 } });
  await mount(linkStyle, '[Google](https://www.google.com)\n\nhttps://www.google.com\n\nEnd');
  await linkStyle.evaluate(() => document.body.classList.add('vscode-dark'));
  const urlColors = await linkStyle.locator('.mf-url-token').evaluateAll(elements => elements.map(element => getComputedStyle(element).color));
  assert(urlColors.length >= 1 && urlColors.every(color => color === 'rgb(162, 140, 242)'), 'Active-syntax URLs use lavender instead of default blue');
  assert.equal(await linkStyle.getByRole('link', { name: 'https://www.google.com', exact: true }).evaluate(element => getComputedStyle(element).color), 'rgb(162, 140, 242)', 'Rendered bare URLs use lavender');
  assert.equal(await linkStyle.locator('.mf-link-token').first().evaluate(element => getComputedStyle(element).color), 'rgb(162, 140, 242)', 'Active link labels use lavender');
  assert.equal(await linkStyle.locator('.md-link-marker').first().evaluate(element => getComputedStyle(element).color), 'rgb(179, 179, 179)', 'Active link delimiters stay gray');
  assert.equal(await linkStyle.locator('.external-link-icon').count(), 1, 'Editing an external link shows its indicator');
  await linkStyle.screenshot({ path: path.join(root, 'test-results/links-live-preview.png'), fullPage: true });
  await linkStyle.locator('.cm-line').filter({ hasText: /^End$/ }).click();
  const renderedLink = linkStyle.getByRole('link', { name: 'Google', exact: true });
  assert.equal(await renderedLink.evaluate(element => getComputedStyle(element).color), 'rgb(162, 140, 242)', 'Rendered links retain lavender');
  await renderedLink.click();
  assert(await linkStyle.evaluate(() => window.markflowMessages.some(message => message.type === 'openLink' && message.href === 'https://www.google.com')));
  const navigation = await browser.newPage();
  await mount(navigation, 'https://example.com/bare\n\n[`https://example.com/code-label`](https://example.com/code-label)\n\n`https://example.com/literal`\n\n```\nhttps://example.com/fenced\n```\n\nEnd');
  await navigation.locator('.cm-line').filter({ hasText: /^End$/ }).click();
  for (const mode of ['Live Preview', 'Reading']) {
    await navigation.getByRole('button', { name: mode, exact: true }).click();
    const surface = navigation.locator(mode === 'Reading' ? '#reading' : '#editor');
    assert.equal(await surface.locator('a').count(), 2, 'Only the bare URL and explicit link are clickable; code stays literal');
    assert.equal(await surface.locator('a code').textContent(), 'https://example.com/code-label', 'Link labels preserve inline code formatting');
    for (const target of ['bare', 'code-label']) {
      await navigation.evaluate(() => { window.markflowMessages.length = 0; });
      await surface.getByRole('link', { name: `https://example.com/${target}`, exact: true }).click();
      assert.equal(await navigation.evaluate(href => window.markflowMessages.filter(message => message.type === 'openLink' && message.href === href).length, `https://example.com/${target}`), 1, `${mode}: clicking ${target} opens the destination once`);
      assert.equal(await navigation.evaluate(() => window.markflowNativeLinks.length), 0, 'Handled clicks must not also reach VS Code native navigation');
    }
  }
  await navigation.getByRole('button', { name: 'Source', exact: true }).click();
  await navigation.locator('.mf-url-token').filter({ hasText: 'https://example.com/bare' }).click({ modifiers: ['Control'] });
  assert(await navigation.evaluate(() => window.markflowMessages.some(message => message.type === 'openLink' && message.href === 'https://example.com/bare')), 'Ctrl+Click opens a bare URL in source');
  const singleOpen = await browser.newPage();
  await mount(singleOpen, '[Label](https://example.com/plain)\n\n<u>[Formatted](https://example.com/formatted)</u>\n\nEnd');
  await singleOpen.locator('.cm-line').filter({ hasText: /^End$/ }).click();
  for (const mode of ['Live Preview', 'Reading']) {
    await singleOpen.getByRole('button', { name: mode, exact: true }).click();
    const surface = singleOpen.locator(mode === 'Reading' ? '#reading' : '#editor');
    for (const label of ['Label', 'Formatted']) {
      for (const modifiers of [[], ['Control'], ['Meta']]) {
        await singleOpen.evaluate(() => { window.markflowMessages.length = 0; window.markflowNativeLinks.length = 0; });
        await surface.getByRole('link', { name: label, exact: true }).click({ modifiers });
        assert.equal(await singleOpen.evaluate(() => window.markflowMessages.filter(message => message.type === 'openLink').length), 1, `${mode}: ${label} sends one open request with ${modifiers}`);
        assert.equal(await singleOpen.evaluate(() => window.markflowNativeLinks.length), 0, 'VS Code native navigation does not also open the link');
      }
    }
  }
  const numbered = await browser.newPage({ viewport: { width: 1100, height: 900 } });
  await mount(numbered, '## Heading\nBody\n\n- Parent\n  - Child\n\nMore\nText\nHere\nTen\nEleven');
  await numbered.evaluate(() => document.body.classList.add('vscode-dark'));
  await numbered.getByLabel('Line numbers', { exact: true }).check();
  await numbered.locator('.cm-lineNumbers').waitFor();
  for (const mode of ['Live Preview', 'Source']) {
    await numbered.getByRole('button', { name: mode, exact: true }).click();
    const metrics = await numbered.locator('.cm-lineNumbers .cm-gutterElement').evaluateAll(elements => elements.filter(element => getComputedStyle(element).visibility !== 'hidden').map(element => {
      const range = document.createRange(); range.selectNodeContents(element);
      const style = getComputedStyle(element);
      return { right: range.getBoundingClientRect().right, size: parseFloat(style.fontSize), color: style.color, weight: style.fontWeight };
    }));
    assert(metrics.length >= 10, 'Line-number gutter includes multiple digit widths');
    assert(metrics.every(item => Math.abs(item.right - metrics[0].right) < 1), 'Line numbers share a right-aligned edge');
    assert(metrics.every(item => item.size === 12 && item.color === 'rgb(119, 119, 119)' && item.weight === '400'), 'Line numbers use small muted text');
  }
  await numbered.getByRole('button', { name: 'Live Preview', exact: true }).click();
  await numbered.screenshot({ path: path.join(root, 'test-results/line-numbers.png'), fullPage: true });
  await numbered.getByRole('button', { name: 'Reading', exact: true }).click();
  assert(await numbered.locator('#editor').isHidden(), 'Reading Mode does not display the gutter');
  await numbered.getByRole('button', { name: 'Source', exact: true }).click();
  await numbered.getByLabel('Line numbers', { exact: true }).uncheck();
  await numbered.waitForFunction(() => !document.querySelector('.cm-lineNumbers'));
  const titlePage = await browser.newPage({ viewport: { width: 1100, height: 850 } });
  await mount(titlePage, '# Heading 1\n\nBody');
  await titlePage.evaluate(() => {
    document.body.classList.add('vscode-dark');
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'documentInfo', name: 'temp2.md', canRename: true } }));
  });
  const titleField = titlePage.getByRole('textbox', { name: 'Filename title', exact: true });
  assert.equal(await titleField.inputValue(), 'temp2');
  const titleSize = await titleField.evaluate(element => parseFloat(getComputedStyle(element).fontSize));
  const h1Size = await titlePage.locator('.heading-1').evaluate(element => parseFloat(getComputedStyle(element).fontSize));
  assert(titleSize > h1Size, 'Filename title has a distinct larger hierarchy than Markdown H1');
  await titlePage.screenshot({ path: path.join(root, 'test-results/file-title.png'), fullPage: true });
  await titleField.fill('Canceled'); await titleField.press('Escape');
  assert.equal(await titleField.inputValue(), 'temp2');
  assert(!await titlePage.evaluate(() => window.markflowMessages.some(message => message.type === 'rename')), 'Escape cancels without renaming');
  await titleField.fill('New filename'); await titleField.press('Enter');
  assert(await titlePage.evaluate(() => window.markflowMessages.some(message => message.type === 'rename' && message.title === 'New filename')), 'Enter submits a rename');
  await titlePage.evaluate(() => window.dispatchEvent(new MessageEvent('message', { data: { type: 'documentInfo', name: 'New filename.md', canRename: true } })));
  await titlePage.getByRole('button', { name: 'Reading', exact: true }).click();
  assert(await titleField.isVisible(), 'Filename title appears in Reading Mode');
  await titleField.fill('Taken'); await titleField.blur();
  await titlePage.evaluate(() => window.dispatchEvent(new MessageEvent('message', { data: { type: 'documentInfo', name: 'New filename.md', canRename: true, error: 'File already exists.' } })));
  assert.equal(await titleField.inputValue(), 'New filename');
  assert.equal(await titlePage.locator('.file-title-error').textContent(), 'File already exists.');
  await titlePage.getByRole('button', { name: 'Source', exact: true }).click();
  assert(await titleField.isHidden(), 'Source Mode omits the filename field');
  const notePage = await browser.newPage();
  await mount(notePage, '[[Note.md]]\n\n[[Note#Heading|Alias]]\n\n[[Missing]]\n\n[Relative](Note.md#heading)\n\n[Same note](#section)\n\n# Section\n\n`[[Literal]]`\n\nEnd');
  await notePage.locator('.cm-line').filter({ hasText: /^End$/ }).click();
  await notePage.evaluate(() => window.dispatchEvent(new MessageEvent('message', { data: { type: 'noteIndex', current: 'folder/Source.md', entries: [
    { path: 'folder/Note.md', headings: [{ text: 'Heading', slug: 'heading', line: 3 }] },
    { path: 'folder/Source.md', headings: [{ text: 'Section', slug: 'section', line: 10 }] }
  ] } })));
  for (const mode of ['Live Preview', 'Reading']) {
    await notePage.getByRole('button', { name: mode, exact: true }).click();
    const surface = notePage.locator(mode === 'Reading' ? '#reading' : '#editor');
    assert.equal(await surface.locator('a.note-link').count(), 5, 'Wiki and relative links render; code stays literal');
    assert.equal(await surface.locator('a.note-link-missing').textContent(), 'Missing', 'Missing notes appear dimmed');
    for (const [label, href] of [['Note', '#markflow-wiki=Note.md'], ['Alias', '#markflow-wiki=Note%23Heading'], ['Relative', 'Note.md#heading'], ['Same note', '#section']]) {
      await notePage.evaluate(() => { window.markflowMessages.length = 0; window.markflowNativeLinks.length = 0; });
      await surface.getByRole('link', { name: label, exact: true }).click();
      assert.deepEqual(await notePage.evaluate(() => window.markflowMessages.filter(message => message.type === 'openLink')), [{ type: 'openLink', href }]);
      assert.equal(await notePage.evaluate(() => window.markflowNativeLinks.length), 0);
    }
  }
  await notePage.getByRole('button', { name: 'Source', exact: true }).click();
  await notePage.locator('.cm-line').filter({ hasText: /^\[\[Note.md\]\]$/ }).click({ modifiers: ['Control'] });
  assert(await notePage.evaluate(() => window.markflowMessages.some(message => message.type === 'openLink' && message.href === '#markflow-wiki=Note.md')), 'Source wiki modifier-click navigates');
  await notePage.evaluate(() => window.dispatchEvent(new MessageEvent('message', { data: { type: 'revealLine', line: 10 } })));
  assert.equal(await notePage.evaluate(() => window.getSelection()?.anchorNode?.parentElement?.closest('.cm-line')?.textContent), '# Section', 'Heading navigation moves to the requested source line');
  const picker = await browser.newPage({ viewport: { width: 1100, height: 700 } });
  await mount(picker, '');
  await picker.evaluate(() => {
    document.documentElement.style.setProperty('--vscode-font-family', 'Arial, sans-serif');
    document.documentElement.style.setProperty('--vscode-editor-font-size', '28px');
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'noteIndex', current: 'Current.md', entries: [
      { path: 'Links Test.md', headings: [] }, { path: 'test.md', headings: [] }
    ] } }));
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'attachmentIndex', names: ['Screenshot 2026-01-26 at 11.03.32 AM with a very long filename.png'], paths: ['attachments/Screenshot 2026-01-26 at 11.03.32 AM with a very long filename.png'] } }));
  });
  await picker.locator('.cm-content').click(); await picker.keyboard.type('[[');
  await picker.locator('.cm-tooltip-autocomplete li').first().waitFor();
  for (const dark of [true, false]) for (const width of [1100, 360]) {
    await picker.setViewportSize({ width, height: 700 });
    await picker.evaluate(dark => document.body.classList.toggle('vscode-dark', dark), dark);
    await picker.waitForTimeout(50);
    const layout = await picker.locator('.cm-tooltip-autocomplete').evaluate(tooltip => {
      const list = tooltip.querySelector('ul'), row = list.querySelector('li'), label = row.querySelector('.cm-completionLabel'), detail = row.querySelector('.cm-completionDetail');
      return { font: getComputedStyle(list).fontSize, family: getComputedStyle(list).fontFamily, detailFont: getComputedStyle(detail).fontSize, detailStyle: getComputedStyle(detail).fontStyle, width: tooltip.getBoundingClientRect().width, grid: getComputedStyle(row).display, separated: label.getBoundingClientRect().right <= detail.getBoundingClientRect().left, overflow: getComputedStyle(label).textOverflow };
    });
    assert.equal(layout.font, '13px', 'Completion text must not inherit large editor fonts');
    assert(!layout.family.includes('monospace'), 'Completion uses the UI font');
    assert.equal(layout.detailFont, '10px'); assert.equal(layout.detailStyle, 'normal');
    assert.equal(layout.grid, 'grid'); assert(layout.separated); assert.equal(layout.overflow, 'ellipsis');
    assert(layout.width <= width - 16, 'Completion fits narrow viewports');
    assert.equal(await picker.locator('.mf-completion-icon svg').count(), 3);
    assert(await picker.locator('.mf-completion-path').filter({ hasText: 'attachments' }).count());
    await picker.screenshot({ path: path.join(root, `test-results/autocomplete-${dark ? 'dark' : 'light'}-${width}.png`) });
  }
  await picker.keyboard.type('attachments/Screen');
  await picker.waitForFunction(() => document.querySelectorAll('.cm-tooltip-autocomplete li').length === 1);
  assert.equal(await picker.locator('.mf-completion-path .cm-completionMatchedText').textContent(), 'attachments', 'Folder queries highlight the matching directory');
  assert((await picker.locator('.cm-completionLabel').textContent()).startsWith('Screenshot '));
  await picker.locator('.cm-tooltip-autocomplete:not(.cm-tooltip-autocomplete-disabled) li[aria-selected="true"]').waitFor();
  await picker.keyboard.press('Enter');
  await picker.waitForFunction(() => window.markflowDocument === '[[Screenshot 2026-01-26 at 11.03.32 AM with a very long filename.png]]');
  assert.equal(await picker.evaluate(() => window.markflowDocument), '[[Screenshot 2026-01-26 at 11.03.32 AM with a very long filename.png]]', 'Path-filtered choices retain filename-only attachment insertion');
  const completion = await browser.newPage();
  await mount(completion, '');
  await completion.evaluate(() => window.dispatchEvent(new MessageEvent('message', { data: { type: 'noteIndex', current: 'Source.md', entries: [
    { path: 'Note.md', headings: [{ text: 'Heading one', slug: 'heading-one', line: 2 }] }
  ] } })));
  await completion.locator('.cm-content').click();
  await completion.keyboard.type('[[No');
  await completion.locator('.cm-completionLabel').filter({ hasText: 'Note.md' }).waitFor();
  // CodeMirror ignores acceptance keys during its initial interaction-delay window.
  await completion.waitForTimeout(100);
  await completion.keyboard.press('Enter');
  assert.equal(await completion.evaluate(() => window.markflowDocument), '[[Note.md]]', 'Note autocomplete inserts a complete wiki link');
  await completion.keyboard.press('ControlOrMeta+A');
  await completion.keyboard.type('[[Note.md#He');
  await completion.locator('.cm-completionLabel').filter({ hasText: 'Heading one' }).waitFor();
  await completion.waitForTimeout(100);
  await completion.keyboard.press('Tab');
  assert.equal(await completion.evaluate(() => window.markflowDocument), '[[Note.md#Heading one]]', 'Heading autocomplete inserts the heading target');
  const spelling = await browser.newPage({ viewport: { width: 1100, height: 900 } });
  const spellingSource = '# mispeling\n\nPlain mispeling\n\n==mispeling==\n\n<u>mispeling</u>\n\n[mispeling](https://example.com)\n\n`mispeling`\n\nEnd';
  await mount(spelling, spellingSource);
  await spelling.evaluate(() => {
    document.body.classList.add('vscode-dark');
    window.testSpellingIssues = [...window.markflowDocument.matchAll(/mispeling/g)].slice(0, 5).map((match, index) => ({ id: String(index + 1), from: match.index, to: match.index + 9, word: 'mispeling', message: 'mispeling: Unknown word' }));
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'spelling', version: window.markflowVersion, issues: window.testSpellingIssues, available: true } }));
  });
  for (const mode of ['Live Preview', 'Source']) {
    await spelling.getByRole('button', { name: mode, exact: true }).click();
    assert.equal(await spelling.locator('.spelling-error').count(), 5, `${mode}: prose, headings and formatted words have spelling marks`);
    assert(await spelling.locator('.spelling-error').evaluateAll(elements => elements.every(element => getComputedStyle(element).textDecorationStyle === 'wavy')), 'Spelling marks outrank syntax styling');
    await spelling.getByRole('button', { name: 'Reading', exact: true }).click();
    assert.equal(await spelling.locator('.spelling-error, .spelling-menu').count(), 0, 'Reading Mode never renders spelling marks or menus');
    assert.equal(await spelling.locator('#reading').getAttribute('spellcheck'), 'false');
  }
  await spelling.getByRole('button', { name: 'Live Preview', exact: true }).click();
  await spelling.locator('.inline-preview .spelling-error').first().click({ button: 'right' });
  await spelling.getByRole('menuitem', { name: 'Replace with misspelling', exact: true }).click();
  await spelling.waitForFunction(() => window.markflowDocument.includes('==misspelling=='));
  await spelling.getByRole('menu', { name: 'Spelling suggestions', exact: true }).waitFor({ state: 'hidden' });
  assert.equal(await spelling.locator('.spelling-menu').count(), 0, 'Correction closes the spelling menu');
  await spelling.screenshot({ path: path.join(root, 'test-results/spelling.png'), fullPage: true });
  const showcase = await readFile(path.join(root, 'example_rendering/temp.md'), 'utf8');
  const reference = await browser.newPage({ viewport: { width: 1100, height: 1200 } });
  reference.on('pageerror', error => errors.push(error.message));
  await mount(reference, showcase.split('## 4. Colored Text')[0] + '\n<u>Underline sample</u>\n\nEnd');
  await reference.evaluate(() => document.body.classList.add('vscode-dark'));
  assert.equal(await reference.locator('.properties').count(), 1);
  assert.equal(await reference.locator('.properties .tag').count(), 3);
  const headingDecorations = await reference.locator('.heading span').evaluateAll(elements => elements.map(element => getComputedStyle(element).textDecorationLine));
  assert(headingDecorations.every(value => !value.includes('underline')), 'Headings must not inherit syntax-highlighter underlines');
  await reference.getByRole('button', { name: 'Reading', exact: true }).click();
  assert(await reference.locator('#reading .properties input').isDisabled(), 'Property booleans stay read-only');
  assert.equal(await reference.locator('#reading mark.highlight-red').textContent(), 'Red highlight');
  assert.equal(await reference.locator('#reading u').first().textContent(), 'Underlined text');
  assert.equal(await reference.locator('#reading del, #reading s').textContent(), 'Strikethrough text');
  await reference.screenshot({ path: path.join(root, 'test-results/showcase-reading.png'), fullPage: true });
  await reference.getByRole('button', { name: 'Live Preview', exact: true }).click();
  await reference.screenshot({ path: path.join(root, 'test-results/showcase-live-preview.png'), fullPage: true });
  await reference.getByRole('button', { name: 'Edit properties', exact: true }).click();
  assert.equal(await reference.locator('#editor .properties').count(), 0);
  assert(await reference.locator('.cm-content').textContent().then(text => text.includes('title: Obsidian Markdown Showcase')));
  const embedded = await browser.newPage({ viewport: { width: 1100, height: 1000 } });
  const embedErrors = []; embedded.on('pageerror', error => embedErrors.push(error.message));
  await embedded.goto(resourceBase);
  const clip = await embedded.evaluate(() => new Promise(resolve => {
    const canvas = document.createElement('canvas'); canvas.width = 64; canvas.height = 36;
    const context = canvas.getContext('2d'), stream = canvas.captureStream(10), chunks = [];
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8' });
    recorder.ondataavailable = event => chunks.push(event.data);
    recorder.onstop = async () => {
      stream.getTracks().forEach(track => track.stop());
      const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer());
      resolve(btoa(String.fromCharCode(...bytes)));
    };
    recorder.start(); context.fillStyle = '#835eec'; context.fillRect(0, 0, 64, 36);
    setTimeout(() => recorder.stop(), 150);
  }));
  assets.set('/clip.webm', { mime: 'video/webm', bytes: Buffer.from(clip, 'base64') });
  const embedText = '# Embedded files\n\n![[art.svg|160x90]]\n\n![[sound.wav]]\n\n![[clip.webm]]\n\n![[report.pdf#page=2]]\n\n![[Other#Details]]\n\n![[archive.zip]]\n\n![[missing.png]]\n\n![Alt](art.svg)';
  await mount(embedded, embedText, resourceBase);
  await embedded.evaluate(base => window.dispatchEvent(new MessageEvent('message', { data: { type: 'embeds', entries: [
    { key: '![[art.svg|160x90]]', name: 'art.svg', kind: 'image', uri: base + '/art.svg', href: '#markflow-wiki=art.svg', width: 160, height: 90 },
    { key: '![[sound.wav]]', name: 'sound.wav', kind: 'audio', uri: base + '/sound.wav', href: '#markflow-wiki=sound.wav' },
    { key: '![[clip.webm]]', name: 'clip.webm', kind: 'video', uri: base + '/clip.webm', href: '#markflow-wiki=clip.webm' },
    { key: '![[report.pdf#page=2]]', name: 'report.pdf', kind: 'pdf', uri: base + '/report.pdf', href: '#markflow-wiki=report.pdf', page: 2 },
    { key: '![[Other#Details]]', name: 'Other', kind: 'note', href: '#markflow-wiki=Other', source: 'notes/Other.md', text: '## Details\nEmbedded **note** text. [Sibling](Sibling.md)' },
    { key: '![[archive.zip]]', name: 'archive.zip', kind: 'file', href: '#markflow-wiki=archive.zip' },
    { key: '![[missing.png]]', name: 'missing.png', kind: 'error', href: '#markflow-wiki=missing.png', error: 'Embedded file was not found.' },
    { key: JSON.stringify(['image', 'art.svg', 'Alt']), name: 'Alt', kind: 'image', uri: base + '/art.svg', href: 'art.svg' }
  ] } })), resourceBase);
  for (const mode of ['Live Preview', 'Reading']) {
    await embedded.getByRole('button', { name: mode, exact: true }).click();
    const surface = embedded.locator(mode === 'Reading' ? '#reading' : '#editor');
    await surface.locator('canvas[aria-label="report.pdf, page 2 of 2"]').waitFor();
    await surface.locator('.mf-pdf-status').getByText('2 / 2', { exact: true }).waitFor();
    await surface.getByRole('button', { name: 'Previous page', exact: true }).click();
    await surface.locator('.mf-pdf-status').getByText('1 / 2', { exact: true }).waitFor();
    await checkPdfViewer(surface);
    await surface.locator('img.mf-embed-media').first().scrollIntoViewIfNeeded();
    await embedded.waitForFunction(selector => document.querySelector(selector + ' img.mf-embed-media')?.naturalWidth === 160, mode === 'Reading' ? '#reading' : '#editor');
    assert.equal(await surface.locator('img.mf-embed-media').first().evaluate(image => image.style.width), '160px');
    assert(await surface.locator('audio').evaluate(media => media.controls));
    assert(await surface.locator('video').evaluate(media => media.controls));
    await embedded.waitForFunction(selector => ['audio', 'video'].every(tag => document.querySelector(selector + ' ' + tag)?.readyState >= 1), mode === 'Reading' ? '#reading' : '#editor');
    assert.equal(await surface.locator('.mf-embed-note strong').textContent(), 'note');
    assert.equal(await surface.locator('.mf-embed-note a').getAttribute('href'), 'notes/Sibling.md');
    assert(await surface.getByText('Preview is unavailable for this file type.', { exact: true }).count());
    assert(await surface.getByText('Embedded file was not found.', { exact: true }).count());
    assert.equal(await surface.locator('iframe,object,embed').count(), 0);
    assert.equal(await surface.locator('.mf-embed:not(.mf-embed-card) .mf-embed-header').count(), 0, 'Successful embeds have no title bar');
    assert.equal(await surface.locator('.mf-embed:not(.mf-embed-card)').first().evaluate(element => getComputedStyle(element).borderTopWidth), '0px', 'Successful embeds have no card border');
    await embedded.screenshot({ path: path.join(root, `test-results/embeds-${mode === 'Reading' ? 'reading' : 'live-preview'}.png`), fullPage: true });
  }
  await embedded.locator('#reading').getByRole('button', { name: 'Edit embed source', exact: true }).click();
  await embedded.locator('#editor .cm-line').filter({ hasText: '![[report.pdf#page=2]]' }).waitFor();
  assert.equal(await embedded.getByRole('button', { name: 'Live Preview', exact: true }).getAttribute('aria-pressed'), 'true');
  await embedded.getByRole('button', { name: 'Source', exact: true }).click();
  assert.equal(await embedded.locator('#editor .mf-embed').count(), 0);
  assert((await embedded.locator('.cm-content').textContent()).includes('![[art.svg|160x90]]'));
  const rich = await browser.newPage({ viewport: { width: 1100, height: 1000 } });
  rich.on('pageerror', error => errors.push(error.message));
  const richSource = '| Left | Center | Right |\n| :--- | :---: | ---: |\n| **bold** | `code` | [site](https://example.com) |\n\n> Outer\n>\n> > Nested **quote**\n\n```js\nconst value = "safe <tag>";\n  console.log(value);\n```\n\n***\n\nEnd';
  await mount(rich, richSource);
  await rich.locator('.cm-line').filter({ hasText: /^End$/ }).click();
  assert.equal(await rich.locator('.block-preview, .table-preview').count(), 4);
  assert.equal(await rich.locator('.table-cell[data-table-row="0"][data-table-column="1"]').evaluate(cell => getComputedStyle(cell.parentElement).textAlign), 'center');
  assert.equal(await rich.locator('.table-cell[data-table-row="1"][data-table-column="2"]').evaluate(cell => getComputedStyle(cell.parentElement).textAlign), 'right');
  assert.equal(await rich.locator('blockquote blockquote strong').textContent(), 'quote');
  assert.equal(await rich.locator('blockquote').first().evaluate(element => getComputedStyle(element).borderLeftWidth), '2px');
  assert.equal(await rich.locator('.tok-keyword').textContent(), 'const');
  await rich.evaluate(() => { window.copiedCode = null; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => { window.copiedCode = text; } } }); });
  await rich.getByRole('button', { name: 'Copy code', exact: true }).click();
  assert.equal(await rich.evaluate(() => window.copiedCode), 'const value = "safe <tag>";\n  console.log(value);\n');
  assert.equal(await rich.locator('.block-preview, .table-preview').count(), 4, 'Copy retains preview');
  await rich.getByRole('link', { name: 'site', exact: true }).click({ modifiers: ['ControlOrMeta'] });
  assert.equal(await rich.evaluate(() => window.markflowMessages.filter(message => message.type === 'openLink').length), 1);
  for (const selector of ['blockquote blockquote strong', 'pre code', 'hr']) {
    await rich.locator(selector).click();
    assert.equal(await rich.locator('.block-preview, .table-preview').count(), 3, 'Click reveals the selected block source');
    await rich.locator('.cm-line').filter({ hasText: /^End$/ }).click();
    assert.equal(await rich.locator('.block-preview, .table-preview').count(), 4);
  }
  await rich.evaluate(() => document.body.classList.add('vscode-dark'));
  assert.equal(await rich.locator('.tok-keyword').evaluate(element => getComputedStyle(element).color), 'rgb(237, 158, 203)');
  assert.equal(await rich.locator('blockquote').first().evaluate(element => getComputedStyle(element).color), 'rgb(218, 218, 218)');
  await rich.screenshot({ path: path.join(root, 'test-results/rich-live-preview.png'), fullPage: true });
  await rich.setViewportSize({ width: 420, height: 850 });
  assert(await rich.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'Block previews fit narrow views');
  await rich.setViewportSize({ width: 1100, height: 1000 });
  await rich.getByRole('button', { name: 'Reading', exact: true }).click();
  assert.equal(await rich.locator('#reading table, #reading > blockquote, #reading pre, #reading hr').count(), 4);
  await rich.getByRole('button', { name: 'Copy code', exact: true }).click();
  assert.equal(await rich.getByRole('button', { name: 'Copy code', exact: true }).textContent(), 'Copied');
  await rich.getByRole('button', { name: 'Source', exact: true }).click();
  assert.equal(await rich.locator('#editor .block-preview').count(), 0);
  await rich.locator('.cm-content').focus();
  await rich.keyboard.press('ControlOrMeta+End');
  await rich.keyboard.press('ArrowUp');
  await rich.getByRole('button', { name: 'Live Preview', exact: true }).click();
  await rich.locator('.cm-content').focus();
  await rich.keyboard.press('ArrowUp');
  assert.equal(await rich.locator('#editor hr').count(), 0, 'ArrowUp enters the adjacent rendered rule');
  assert.equal(await rich.evaluate(() => window.markflowDocument), richSource, 'Preview interactions never modify Markdown');
  const tables = await browser.newPage({ viewport: { width: 1100, height: 1000 } });
  tables.on('pageerror', error => errors.push(error.message));
  await checkTableEditing(tables, mount, root);
  assert.deepEqual(embedErrors, []);
  assert.deepEqual(errors, []);
  console.log('Browser checks passed: links, folding, tasks, modes, cursors, rich blocks/code copying, and showcase Properties/headings/highlights/HTML rendering.');
} finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
