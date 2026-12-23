import { autocompletion, startCompletion, selectedCompletion } from '@codemirror/autocomplete';
import { afterEach, expect, it, vi } from 'vitest';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { markdown } from '@codemirror/lang-markdown';
import { wikiSyntax } from '../shared/noteLinks';
import { wikiEmbed } from '../shared/embeds';
import { createEmbed, hydrateEmbeds, setEmbedResources } from './embeds';
import { renderReading } from './readingMode';
import { previewExtension } from './editor';
afterEach(() => { document.body.innerHTML = ''; setEmbedResources([]); });
it('renders validated image dimensions, native audio/video controls and explicit file errors', () => {
  const ref = wikiEmbed('![[photo.png|160x90]]')!;
  setEmbedResources([{ key: ref.key, name: 'photo.png', kind: 'image', uri: 'https://local.test/photo.png', href: '#markflow-wiki=photo.png', width: 160, height: 90 }]);
  const root = document.createElement('div'); root.innerHTML = renderReading(ref.key); hydrateEmbeds(root, vi.fn());
  const image = root.querySelector('img')!; expect(image.style.width).toBe('160px'); expect(image.style.height).toBe('90px'); expect(image.alt).toBe('photo.png');
  expect(root.querySelector('.mf-embed-header,.mf-embed-card')).toBeNull();
  for (const kind of ['audio', 'video'] as const) {
    const media = createEmbed(ref, vi.fn(), undefined, { key: ref.key, name: 'media', kind, uri: 'https://local.test/media', href: '' });
    expect(media.querySelector(kind)?.controls).toBe(true);
  }
  const error = createEmbed(ref, vi.fn(), undefined, { key: ref.key, name: 'missing', kind: 'error', href: '', error: 'Not found' });
  expect(error.textContent).toContain('Not found'); expect(error.querySelector('img')).toBeNull(); expect(error.classList.contains('mf-embed-card')).toBe(true);
});
it('sanitizes embedded note contents, rebases their links and does not expand nested embeds', () => {
  const ref = wikiEmbed('![[Other]]')!;
  setEmbedResources([{ key: ref.key, name: 'Other', kind: 'note', href: '#markflow-wiki=Other', source: '../notes/Other.md', text: '# Title\n\n[Sibling](Sibling.md)\n\n![[Nested]]\n\n<img src=x onerror=alert(1)>' }]);
  const open = vi.fn();
  const root = createEmbed(ref, open);
  root.querySelector('a')!.click(); expect(open).toHaveBeenCalledWith('../notes/Sibling.md');
  expect(root.querySelector('.mf-embed-note h1')?.textContent).toBe('Title');
  expect(root.querySelector('a')?.getAttribute('href')).toBe('../notes/Sibling.md');
  expect(root.querySelector('img,script,[data-mf-embed]')).toBeNull(); expect(root.textContent).toContain('![[Nested]]');
});
it('renders Live Preview embeds away from the caret and restores source while editing', () => {
  const doc = '![[photo.png]]\n\nEnd';
  setEmbedResources([{ key: '![[photo.png]]', kind: 'image', name: 'photo.png', href: '#markflow-wiki=photo.png', uri: 'https://local.test/photo.png' }]);
  const view = new EditorView({ parent: document.body, state: EditorState.create({ doc, selection: { anchor: doc.length }, extensions: [markdown({ extensions: [wikiSyntax] }), previewExtension({ mode: () => 'livePreview', folded: () => new Set(), toggleFold() {}, toggleTask() {}, open() {} })] }) });
  try {
    expect(view.dom.querySelector('img.mf-embed-media')).not.toBeNull();
    view.dom.querySelector<HTMLImageElement>('img.mf-embed-media')!.click();
    expect(view.dom.querySelector('img.mf-embed-media')).toBeNull(); expect(view.contentDOM.textContent).toContain('![[photo.png]]');
  } finally { view.destroy(); }
});
it('stops vertical arrow navigation on adjacent embed source lines, including selection extension', () => {
  const photo = '![[Screenshot 2026-01-26 at 11.03.32\u202fAM.png]]';
  const doc = '- [ ] clothes\n\n' + photo + '\n![[Google.pdf]]\n\nEnd';
  const blank = doc.indexOf('\n') + 1, image = blank + 1, pdf = image + photo.length + 1;
  const view = new EditorView({ parent: document.body, state: EditorState.create({ doc, selection: { anchor: blank }, extensions: [markdown({ extensions: [wikiSyntax] }), previewExtension({ mode: () => 'livePreview', folded: () => new Set(), toggleFold() {}, toggleTask() {}, open() {} })] }) });
  const press = (key: string, shiftKey = false) => view.contentDOM.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true }));
  try {
    // Reproduce the visual command skipping the non-text PNG block to the PDF.
    const visual = vi.spyOn(view, 'moveVertically').mockReturnValue(EditorState.create({ doc, selection: { anchor: pdf } }).selection.main);
    press('ArrowDown');
    expect(view.state.selection.main.head).toBe(image); expect(view.contentDOM.textContent).toContain(photo);
    press('ArrowDown'); expect(view.state.selection.main.head).toBe(pdf);
    visual.mockReturnValue(EditorState.create({ doc, selection: { anchor: blank } }).selection.main);
    press('ArrowUp'); expect(view.state.selection.main.head).toBe(image); expect(view.contentDOM.textContent).toContain(photo);
    view.dispatch({ selection: { anchor: blank } });
    visual.mockReturnValue(EditorState.create({ doc, selection: { anchor: pdf } }).selection.main);
    press('ArrowDown', true);
    expect(view.state.selection.main.anchor).toBe(blank); expect(view.state.selection.main.head).toBe(image);
    expect(view.contentDOM.textContent).toContain(photo); expect(view.state.doc.toString()).toBe(doc);
  } finally { view.destroy(); }
});
it('leaves wrapped-row movement to CodeMirror before entering the next embed', () => {
  const doc = 'Wrapped prose before the image\n![[photo.png]]';
  const view = new EditorView({ parent: document.body, state: EditorState.create({ doc, selection: { anchor: 2 }, extensions: [markdown({ extensions: [wikiSyntax] }), previewExtension({ mode: () => 'livePreview', folded: () => new Set(), toggleFold() {}, toggleTask() {}, open() {} })] }) });
  try {
    vi.spyOn(view, 'moveVertically').mockReturnValue(EditorState.create({ doc, selection: { anchor: 12 } }).selection.main);
    const event = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true });
    view.contentDOM.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false); expect(view.state.selection.main.head).toBe(2);
  } finally { view.destroy(); }
});

it('lets the autocomplete menu keep arrow-key priority over embed navigation', async () => {
  const doc = '[[\n![[photo.png]]';
  const view = new EditorView({ parent: document.body, state: EditorState.create({ doc, selection: { anchor: 2 }, extensions: [markdown({ extensions: [wikiSyntax] }), autocompletion({ override: [() => ({ from: 2, options: [{ label: 'A' }, { label: 'B' }] })], interactionDelay: 0 }), previewExtension({ mode: () => 'livePreview', folded: () => new Set(), toggleFold() {}, toggleTask() {}, open() {} })] }) });
  try {
    startCompletion(view);
    await vi.waitFor(() => expect(selectedCompletion(view.state)?.label).toBe('A'));
    view.contentDOM.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    expect(selectedCompletion(view.state)?.label).toBe('B'); expect(view.state.selection.main.head).toBe(2);
  } finally { view.destroy(); }
});
