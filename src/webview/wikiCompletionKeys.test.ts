import { expect, it, vi } from 'vitest';
import { EditorView } from '@codemirror/view';
import { startCompletion, selectedCompletion } from '@codemirror/autocomplete';
import type { ClientMessage, HostMessage, Mode } from '../shared/protocol';

it('Enter accepts the highlighted wiki suggestion before Markdown newline handling in both editing modes', async () => {
  document.body.innerHTML = '<nav><button data-mode="livePreview"></button><button data-mode="source"></button><button data-mode="reading"></button></nav><input id="line-numbers" type="checkbox"><div id="notice" hidden><span></span><button id="recover" hidden></button></div><div id="editor"></div><article id="reading" hidden></article>';
  const receive = (data: HostMessage) => window.dispatchEvent(new MessageEvent('message', { data }));
  let version = 1;
  vi.stubGlobal('acquireVsCodeApi', () => ({
    postMessage(message: ClientMessage) {
      if (message.type === 'edit') queueMicrotask(() => receive({ type: 'snapshot', text: message.text, version: ++version, ack: message.id, accepted: true }));
    }, getState: () => undefined, setState: vi.fn()
  }));
  await import('./main');
  receive({ type: 'snapshot', text: '', version });
  receive({ type: 'noteIndex', current: 'Source.md', entries: [{ path: 'Note.md', headings: [] }] });
  receive({ type: 'attachmentIndex', names: ['report.pdf'], paths: ['attachments/report.pdf'] });
  const view = EditorView.findFromDOM(document.querySelector('.cm-editor')!)!;
  try {
    for (const mode of ['livePreview', 'source'] as Mode[]) for (const prefix of ['', '- ', '> ']) for (const [query, target] of [['No', 'Note.md'], ['rep', 'report.pdf'], ['attachments/rep', 'report.pdf'], ['./attachments/rep', 'report.pdf']]) {
      receive({ type: 'mode', mode });
      receive({ type: 'snapshot', text: prefix + '[[' + query, version: ++version });
      view.dispatch({ selection: { anchor: view.state.doc.length } }); view.focus();
      startCompletion(view);
      await vi.waitFor(() => expect(selectedCompletion(view.state)?.label).toBe(target === 'report.pdf' ? 'attachments/report.pdf' : target));
      const event = new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true });
      view.contentDOM.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
      expect(view.state.doc.toString()).toBe(prefix + '[[' + target + ']]');
      await Promise.resolve();
    }
    // Without an open completion menu, Markdown keeps its usual list continuation.
    receive({ type: 'snapshot', text: '- Item', version: ++version });
    view.dispatch({ selection: { anchor: view.state.doc.length } });
    view.contentDOM.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }));
    expect(view.state.doc.toString()).toBe('- Item\n- ');
    await Promise.resolve();
  } finally { view.destroy(); vi.unstubAllGlobals(); }
});
