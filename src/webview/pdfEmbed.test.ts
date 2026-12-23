import { afterEach, expect, it, vi } from 'vitest';
import { getDocument, PDFWorker } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { renderPdf } from './pdfEmbed';
vi.mock('pdfjs-dist/legacy/build/pdf.mjs', () => ({ getDocument: vi.fn(), PDFWorker: { create: vi.fn() } }));
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); vi.useRealTimers(); document.body.innerHTML = ''; document.head.innerHTML = ''; });
function setup() {
  const script = document.createElement('script'); script.dataset.pdfWorker = 'https://local.test/dist/pdf.worker.min.mjs'; document.head.append(script);
  const workers: { terminate: ReturnType<typeof vi.fn> }[] = [];
  const construct = vi.fn();
  vi.stubGlobal('Worker', class {
    terminate = vi.fn(); addEventListener = vi.fn();
    constructor(...args: unknown[]) { construct(...args); workers.push(this); }
  });
  const original = URL, create = vi.fn(() => 'blob:https://local.test/pdf-worker'), revoke = vi.fn();
  vi.stubGlobal('URL', Object.assign(class extends original {}, { createObjectURL: create, revokeObjectURL: revoke }));
  const fetch = vi.fn().mockResolvedValue({ ok: true, text: async () => '/* bundled worker source */' }); vi.stubGlobal('fetch', fetch);
  const adapter = { destroy: vi.fn() }; vi.mocked(PDFWorker.create).mockReturnValue(adapter as unknown as PDFWorker);
  const page = { rotate: 0, getViewport: ({ scale }: { scale: number }) => ({ width: 300 * scale, height: 420 * scale }), render: vi.fn(() => ({ promise: Promise.resolve(), cancel: vi.fn() })) };
  const pdf = { numPages: 2, getPage: vi.fn().mockResolvedValue(page) };
  const loading = { promise: Promise.resolve(pdf), destroy: vi.fn().mockResolvedValue(undefined) };
  vi.mocked(getDocument).mockReturnValue(loading as unknown as ReturnType<typeof getDocument>);
  const container = document.createElement('span'); document.body.append(container);
  return { fetch, construct, create, revoke, workers, adapter, pdf, loading, container };
}
it('starts PDF.js with a fetched standalone blob worker and routes asset reads through the webview', async () => {
  const test = setup();
  const dispose = renderPdf(test.container, { key: '![[file.pdf#page=2]]', name: 'file.pdf', kind: 'pdf', href: '', uri: 'https://local.test/media.pdf', page: 2 });
  try {
    await vi.waitFor(() => expect(test.container.textContent).toContain('2 / 2'));
    expect(test.fetch).toHaveBeenCalledWith('https://local.test/dist/pdf.worker.min.mjs', expect.objectContaining({ signal: expect.any(AbortSignal) }));
    expect(test.construct).toHaveBeenCalledWith('blob:https://local.test/pdf-worker', { type: 'module' });
    expect(PDFWorker.create).toHaveBeenCalledWith({ port: test.workers[0] });
    expect(getDocument).toHaveBeenCalledWith(expect.objectContaining({ worker: test.adapter, useWorkerFetch: false, standardFontDataUrl: 'https://local.test/dist/pdf-assets/standard_fonts/' }));
    expect(test.pdf.getPage).toHaveBeenCalledWith(2);
    expect(test.container.querySelector<HTMLElement>('.mf-pdf-body')!.style.aspectRatio).toBe('300 / 420');
    test.container.querySelector<HTMLButtonElement>('[aria-label="Previous page"]')!.click();
    await vi.waitFor(() => expect(test.container.textContent).toContain('1 / 2'));
  } finally { dispose(); }
  expect(test.loading.destroy).toHaveBeenCalled(); expect(test.adapter.destroy).toHaveBeenCalled();
  expect(test.workers[0].terminate).toHaveBeenCalled(); expect(test.revoke).toHaveBeenCalledWith('blob:https://local.test/pdf-worker');
});
it('reports worker fetch failures without starting a worker', async () => {
  const test = setup(); test.fetch.mockResolvedValue({ ok: false }); const error = vi.fn();
  const dispose = renderPdf(test.container, { key: 'pdf', name: 'file.pdf', kind: 'pdf', href: '' }, error);
  try { await vi.waitFor(() => expect(error).toHaveBeenCalledOnce()); expect(test.construct).not.toHaveBeenCalled(); }
  finally { dispose(); }
});
it('aborts a pending worker fetch when the embed is removed', async () => {
  const test = setup(); test.fetch.mockImplementation(() => new Promise(() => {})); const error = vi.fn();
  const dispose = renderPdf(test.container, { key: 'pdf', name: 'file.pdf', kind: 'pdf', href: '' }, error);
  dispose();
  expect(test.fetch.mock.calls[0][1].signal.aborted).toBe(true); expect(test.construct).not.toHaveBeenCalled(); expect(error).not.toHaveBeenCalled();
});
it('turns a stalled startup into an error rather than leaving Loading PDF forever', async () => {
  vi.useFakeTimers(); const test = setup(); test.fetch.mockImplementation(() => new Promise(() => {})); const error = vi.fn();
  const dispose = renderPdf(test.container, { key: 'pdf', name: 'file.pdf', kind: 'pdf', href: '' }, error);
  try {
    await vi.advanceTimersByTimeAsync(30000);
    expect(error).toHaveBeenCalledOnce(); expect(test.fetch.mock.calls[0][1].signal.aborted).toBe(true);
  } finally { dispose(); }
});

it('fits the whole page, zooms independently of viewer height, and supports direct page entry and PDF actions', async () => {
  const test = setup(), open = vi.fn(), edit = vi.fn();
  const dispose = renderPdf(test.container, { key: 'pdf', name: 'file.pdf', kind: 'pdf', href: '', height: 300 }, undefined, { open, edit });
  const click = (name: string) => test.container.querySelector<HTMLButtonElement>(`[aria-label="${name}"]`)!.click();
  try {
    await vi.waitFor(() => expect(test.container.textContent).toContain('1 / 2'));
    const canvas = test.container.querySelector('canvas')!;
    expect(parseFloat(canvas.style.height)).toBeLessThanOrEqual(516);
    const initialWidth = parseFloat(canvas.style.width);
    click('Zoom in');
    await vi.waitFor(() => expect(parseFloat(canvas.style.width)).toBeGreaterThan(initialWidth));
    expect(test.container.style.height).toBe('300px');
    const fit = test.container.querySelector('select')!;
    fit.value = 'page'; fit.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(parseFloat(canvas.style.width)).toBeCloseTo(initialWidth));
    const input = test.container.querySelector('input')!;
    input.value = '99'; input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await vi.waitFor(() => expect(test.container.textContent).toContain('2 / 2'));
    expect(input.value).toBe('2');
    click('Toggle page list');
    expect(test.container.querySelector('.mf-pdf-pages')!.hasAttribute('hidden')).toBe(false);
    expect(test.container.querySelector('[aria-current="page"]')!.textContent).toBe('Page 2');
    click('More PDF options');
    [...test.container.querySelectorAll('button')].find(button => button.textContent === 'Open file')!.click();
    expect(open).toHaveBeenCalledOnce();
    click('Edit embed source'); expect(edit).toHaveBeenCalledOnce();
  } finally { dispose(); }
});

it('preserves a page number being typed while a layout render completes', async () => {
  const test = setup();
  const dispose = renderPdf(test.container, { key: 'pdf', name: 'file.pdf', kind: 'pdf', href: '', page: 2 });
  try {
    await vi.waitFor(() => expect(test.container.textContent).toContain('2 / 2'));
    const input = test.container.querySelector('input')!; input.focus(); input.value = '1';
    const fit = test.container.querySelector('select')!; fit.value = 'width'; fit.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(test.container.querySelector('canvas')!.style.width).toBe('576px'));
    expect(input.value).toBe('1');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await vi.waitFor(() => expect(test.container.textContent).toContain('1 / 2'));
  } finally { dispose(); }
});
