import { getDocument, PDFWorker, type PDFDocumentProxy, type PDFDocumentLoadingTask, type RenderTask } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { EmbedResource } from '../shared/embeds';

interface PdfActions { open?: () => void; edit?: () => void }
const icons = {
  pages: '<rect x="3" y="3" width="5" height="7" rx="1"/><rect x="3" y="14" width="5" height="7" rx="1"/><path d="M12 4h9M12 9h9M12 15h9M12 20h9"/>',
  previous: '<path d="m14 6-6 6 6 6"/>', next: '<path d="m10 6 6 6-6 6"/>',
  minus: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M6 10h8"/>',
  plus: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M6 10h8M10 6v8"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  source: '<path d="m7 6-5 6 5 6m10-12 5 6-5 6M14 3l-4 18"/>'
};
function iconButton(label: string, icon: keyof typeof icons, run: () => void) {
  const button = document.createElement('button'); button.type = 'button'; button.title = label; button.setAttribute('aria-label', label);
  // All SVG markup is static; filenames and document content never enter it.
  button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icons[icon]}</svg>`;
  button.addEventListener('click', event => { event.preventDefault(); event.stopPropagation(); run(); });
  return button;
}

export function renderPdf(container: HTMLElement, resource: EmbedResource, onError?: () => void, actions: PdfActions = {}): () => void {
  const workerUri = document.querySelector<HTMLScriptElement>('script[data-pdf-worker]')?.dataset.pdfWorker ?? new URL('pdf.worker.min.mjs', location.href).href;
  const assets = new URL('pdf-assets/', workerUri).href;
  container.classList.add('mf-embed-pdf'); container.setAttribute('aria-busy', 'true');
  if (resource.height) { container.classList.add('mf-pdf-fixed-height'); container.style.height = `${Math.max(160, resource.height)}px`; }
  container.setAttribute('aria-label', `${resource.name} PDF viewer`);
  const controls = document.createElement('span'); controls.className = 'mf-pdf-controls'; controls.setAttribute('role', 'group'); controls.setAttribute('aria-label', 'PDF controls');
  const body = document.createElement('span'); body.className = 'mf-pdf-body';
  const pages = document.createElement('span'); pages.className = 'mf-pdf-pages'; pages.hidden = true; pages.setAttribute('aria-label', 'PDF pages');
  const viewportElement = document.createElement('span'); viewportElement.className = 'mf-pdf-viewport'; viewportElement.tabIndex = 0; viewportElement.setAttribute('aria-label', 'PDF page; scroll when zoomed');
  const stage = document.createElement('span'); stage.className = 'mf-pdf-stage';
  const canvas = document.createElement('canvas'); canvas.setAttribute('role', 'img'); canvas.hidden = true; stage.append(canvas); viewportElement.append(stage); body.append(pages, viewportElement);
  const label = document.createElement('span'); label.className = 'mf-pdf-status'; label.setAttribute('role', 'status'); label.textContent = 'Loading PDF…';
  const input = document.createElement('input'); input.type = 'number'; input.min = '1'; input.value = String(resource.page ?? 1); input.setAttribute('aria-label', 'Page number');
  const count = document.createElement('span'); count.className = 'mf-pdf-count'; count.textContent = 'of …';
  const fit = document.createElement('select'); fit.setAttribute('aria-label', 'PDF zoom');
  for (const [value, text] of [['page', 'Fit page'], ['width', 'Fit width'], ['1', 'Actual size'], ['0.5', '50%'], ['1.5', '150%'], ['2', '200%'], ['custom', '100%']]) {
    const option = document.createElement('option'); option.value = value; option.textContent = text; option.hidden = value === 'custom'; fit.append(option);
  }
  let page = resource.page ?? 1, disposed = false, failed = false, pdf: PDFDocumentProxy | undefined;
  let zoom = 1, rotation = 0, fitMode = 'page', revision = 0;
  let loading: PDFDocumentLoadingTask | undefined, worker: Worker | undefined, pdfWorker: PDFWorker | undefined, blobUri: string | undefined, task: RenderTask | undefined;
  const controller = new AbortController();
  const go = (target: number) => {
    if (!pdf || disposed || failed) return;
    page = Number.isFinite(target) ? Math.max(1, Math.min(Math.round(target), pdf.numPages)) : page;
    input.value = String(page); viewportElement.scrollTop = viewportElement.scrollLeft = 0; void render();
  };
  const pageList = iconButton('Toggle page list', 'pages', () => {
    pages.hidden = !pages.hidden; pageList.setAttribute('aria-expanded', String(!pages.hidden));
    if (!pages.hidden) populatePages();
    void render();
  }); pageList.setAttribute('aria-expanded', 'false');
  const previous = iconButton('Previous page', 'previous', () => go(page - 1));
  const next = iconButton('Next page', 'next', () => go(page + 1));
  const adjustZoom = (factor: number) => { zoom = Math.max(0.1, Math.min(4, zoom * factor)); fitMode = 'custom'; fit.value = 'custom'; void render(); };
  const minus = iconButton('Zoom out', 'minus', () => adjustZoom(1 / 1.25));
  const plus = iconButton('Zoom in', 'plus', () => adjustZoom(1.25));
  const menu = document.createElement('span'); menu.className = 'mf-pdf-menu'; menu.hidden = true;
  const more = iconButton('More PDF options', 'more', () => { menu.hidden = !menu.hidden; more.setAttribute('aria-expanded', String(!menu.hidden)); }); more.setAttribute('aria-expanded', 'false');
  const menuAction = (text: string, run: () => void) => {
    const button = document.createElement('button'); button.type = 'button'; button.textContent = text;
    button.addEventListener('click', () => { menu.hidden = true; more.setAttribute('aria-expanded', 'false'); run(); }); menu.append(button);
  };
  menuAction('Rotate clockwise', () => { rotation = (rotation + 90) % 360; void render(); });
  if (actions.open) menuAction('Open file', actions.open);
  controls.append(pageList, minus, plus, fit, previous, input, count, next, more);
  if (actions.edit) controls.append(iconButton('Edit embed source', 'source', actions.edit));
  container.append(controls, menu, body, label);
  // Keep very large page counts bounded; the number field reaches every page.
  const populatePages = () => {
    if (!pdf || pages.hidden) return;
    const start = Math.max(1, Math.min(page - 25, pdf.numPages - 49)), end = Math.min(pdf.numPages, start + 49);
    const restoreFocus = pages.contains(document.activeElement);
    pages.replaceChildren();
    const add = (number: number) => {
      const button = document.createElement('button'); button.type = 'button'; button.textContent = `Page ${number}`;
      if (number === page) button.setAttribute('aria-current', 'page');
      button.addEventListener('click', () => go(number)); pages.append(button);
    };
    if (start > 1) { add(1); add(start - 1); }
    for (let number = start; number <= end; number++) add(number);
    if (end < pdf.numPages) { add(end + 1); add(pdf.numPages); }
    if (restoreFocus) pages.querySelector<HTMLButtonElement>('[aria-current]')?.focus({ preventScroll: true });
  };
  const updateControls = () => {
    const unavailable = disposed || failed || !pdf;
    for (const control of [pageList, minus, plus, fit, input, more]) control.disabled = unavailable;
    previous.disabled = unavailable || page <= 1; next.disabled = unavailable || page >= (pdf?.numPages ?? 1);
    if (document.activeElement !== input) input.value = String(page);
    input.max = String(pdf?.numPages ?? 1); count.textContent = `of ${pdf?.numPages ?? '…'}`;
    fit.querySelector<HTMLOptionElement>('[value="custom"]')!.textContent = `${Math.round(zoom * 100)}%`;
    minus.disabled ||= zoom <= 0.1; plus.disabled ||= zoom >= 4;
  };
  updateControls();
  const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(() => { if (fitMode !== 'custom') void render(); });
  observer?.observe(viewportElement);
  const stop = () => {
    clearTimeout(timeout); controller.abort(); observer?.disconnect(); task?.cancel();
    if (loading) void loading.destroy().catch(() => {});
    pdfWorker?.destroy(); worker?.terminate();
    if (blobUri) { URL.revokeObjectURL(blobUri); blobUri = undefined; }
  };
  const fail = () => {
    if (disposed || failed) return;
    failed = true; updateControls(); label.textContent = 'PDF preview failed. Use Open file.';
    stop(); onError?.();
  };
  const timeout = setTimeout(fail, 30000);
  const render = async () => {
    if (disposed || failed || !pdf) return;
    const current = ++revision, currentPage = page;
    task?.cancel();
    try {
      await task?.promise.catch(() => {});
      const value = await pdf.getPage(currentPage);
      if (disposed || failed || current !== revision) return;
      const angle = (value.rotate + rotation) % 360;
      const original = value.getViewport({ scale: 1, rotation: angle });
      // The page shape controls the unzoomed viewer, independently of zoom.
      if (!resource.height) body.style.aspectRatio = `${original.width} / ${original.height}`;
      const width = Math.max(1, (viewportElement.clientWidth || 600) - 24);
      const height = Math.max(1, (viewportElement.clientHeight || 540) - 24);
      if (fitMode === 'page') zoom = Math.min(width / original.width, height / original.height);
      else if (fitMode === 'width') zoom = width / original.width;
      const viewport = value.getViewport({ scale: zoom, rotation: angle });
      // Bound bitmap memory independently of CSS zoom and device pixel ratio.
      const scale = Math.min(2, window.devicePixelRatio || 1, 8192 / viewport.width, 8192 / viewport.height, Math.sqrt(8000000 / (viewport.width * viewport.height)));
      canvas.width = Math.ceil(viewport.width * scale); canvas.height = Math.ceil(viewport.height * scale);
      canvas.style.width = `${viewport.width}px`; canvas.style.height = `${viewport.height}px`;
      task = value.render({ canvas, viewport, transform: [scale, 0, 0, scale, 0, 0] });
      await task.promise;
      if (disposed || failed || current !== revision) return;
      canvas.setAttribute('aria-label', `${resource.name}, page ${currentPage} of ${pdf.numPages}`);
      canvas.hidden = false; container.setAttribute('aria-busy', 'false');
      label.textContent = `${currentPage} / ${pdf.numPages}`;
      updateControls(); populatePages();
    } catch { if (!disposed && current === revision) fail(); }
  };
  input.addEventListener('change', () => { if (input.valueAsNumber !== page) go(input.valueAsNumber); });
  input.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); go(input.valueAsNumber); } });
  fit.addEventListener('change', () => { fitMode = fit.value; if (fitMode !== 'page' && fitMode !== 'width') { zoom = Number(fitMode) || zoom; fitMode = 'custom'; } viewportElement.scrollTop = viewportElement.scrollLeft = 0; void render(); });
  container.addEventListener('keydown', event => { if (event.key === 'Escape') { menu.hidden = true; more.setAttribute('aria-expanded', 'false'); } });
  // VS Code workers cannot import extension URLs. Fetch the complete bundled
  // module in the webview and give PDF.js a worker port backed by a blob.
  void (async () => {
    try {
      const response = await fetch(workerUri, { signal: controller.signal });
      if (!response.ok) throw new Error('The PDF worker could not be loaded.');
      const source = await response.text();
      if (disposed || failed) return;
      blobUri = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
      worker = new Worker(blobUri, { type: 'module' });
      worker.addEventListener('error', fail); worker.addEventListener('messageerror', fail);
      pdfWorker = PDFWorker.create({ port: worker });
      loading = getDocument({ url: resource.uri, worker: pdfWorker, useWorkerFetch: false, enableXfa: false, useSystemFonts: true, cMapUrl: assets + 'cmaps/', cMapPacked: true, standardFontDataUrl: assets + 'standard_fonts/', wasmUrl: assets + 'wasm/' });
      const value = await loading.promise;
      if (disposed || failed) return;
      clearTimeout(timeout); pdf = value; page = Math.max(1, Math.min(page, pdf.numPages)); await render();
    } catch { fail(); }
  })();
  return () => { disposed = true; stop(); };
}
