import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
export async function mount(page, source, resourceBase) {
  await page.setContent((resourceBase ? `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${resourceBase} 'wasm-unsafe-eval'; worker-src ${resourceBase} blob:; connect-src ${resourceBase}; img-src ${resourceBase}; media-src ${resourceBase}; style-src ${resourceBase} 'unsafe-inline'; font-src ${resourceBase} blob:;">` : '') + '<header><label><input id="line-numbers" type="checkbox"> Line numbers</label><nav><button data-mode="livePreview">Live Preview</button><button data-mode="source">Source</button><button data-mode="reading">Reading</button></nav></header><div id="notice" hidden><span></span><button id="recover" hidden>Save draft copy and reload</button></div><main><div id="editor"></div><article id="reading" hidden></article></main>');
  await page.evaluate(source => {
    window.markflowMessages = [];
    window.markflowNativeLinks = [];
    // VS Code's webview handles bubbling anchor clicks even if defaultPrevented.
    window.addEventListener('click', event => {
      if (!event.isTrusted) return;
      const anchor = event.composedPath().find(element => element instanceof HTMLAnchorElement && element.href);
      if (anchor) { window.markflowNativeLinks.push(anchor.href); event.preventDefault(); }
    });
    window.markflowDocument = source;
    window.markflowVersion = 1;
    window.acquireVsCodeApi = () => ({
      getState() {}, setState() {},
      postMessage(message) {
        window.markflowMessages.push(message);
        const send = data => setTimeout(() => window.dispatchEvent(new MessageEvent('message', { data })), 0);
        if (message.type === 'ready') {
          send({ type: 'settings', settings: { defaultMode: 'livePreview', lineNumbers: false } });
          send({ type: 'snapshot', text: window.markflowDocument, version: window.markflowVersion });
        } else if (message.type === 'lineNumbers') {
          send({ type: 'settings', settings: { defaultMode: 'livePreview', lineNumbers: message.value } });
        } else if (message.type === 'spellingActions') {
          send({ type: 'spellingActions', request: message.request, actions: [{ id: 'fix-' + message.issue, title: 'Replace with misspelling' }, { id: 'dictionary-' + message.issue, title: 'Add to workspace dictionary' }] });
        } else if (message.type === 'spellingApply') {
          const issue = window.testSpellingIssues.find(issue => message.action.endsWith('-' + issue.id));
          if (message.action.startsWith('fix-')) {
            window.markflowDocument = window.markflowDocument.slice(0, issue.from) + 'misspelling' + window.markflowDocument.slice(issue.to);
            send({ type: 'snapshot', text: window.markflowDocument, version: ++window.markflowVersion });
          }
          send({ type: 'spelling', version: window.markflowVersion, issues: [], available: true });
          send({ type: 'spellingApplied', request: message.request });
        } else if (message.type === 'edit') {
          window.markflowDocument = message.text;
          send({ type: 'snapshot', text: message.text, version: ++window.markflowVersion, ack: message.id, accepted: true });
        }
      }
    });
  }, source);
  await page.addStyleTag({ path: path.join(root, 'dist/webview.css') });
  const script = await page.addScriptTag(resourceBase ? { url: resourceBase + '/webview.js' } : { path: path.join(root, 'dist/webview.js') });
  if (resourceBase) await script.evaluate((node, base) => { node.dataset.pdfWorker = base + '/pdf.worker.min.mjs'; }, resourceBase);
  await page.locator('.cm-content[contenteditable="true"]').waitFor();
}
