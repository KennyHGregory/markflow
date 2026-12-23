import { afterEach, expect, it, vi } from 'vitest';
import { EditorState, StateEffect } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { AttachmentView } from './attachments';
import type { ClientMessage } from '../shared/protocol';
const views: EditorView[] = [];
afterEach(() => { views.splice(0).forEach(view => view.destroy()); document.body.innerHTML = ''; });
function setup() {
  const messages: ClientMessage[] = [], errors: string[] = [];
  let enabled = true;
  const attachments = new AttachmentView(message => messages.push(message), error => errors.push(error), () => enabled);
  const view = new EditorView({ parent: document.body, state: EditorState.create({ doc: 'hello', selection: { anchor: 5 }, extensions: attachments.extension }) }); views.push(view);
  const button = document.createElement('button'); document.body.append(button); attachments.attach(view, button);
  return { attachments, view, button, messages, errors, disable: () => { enabled = false; attachments.update(); } };
}
it('keeps the import insertion point mapped through typing and ignores unrelated results', () => {
  const { attachments, view, button, messages } = setup();
  button.click(); expect(messages).toEqual([{ type: 'attachments', request: 1 }]); expect(button.disabled).toBe(true);
  view.dispatch({ changes: { from: 0, insert: 'new ' } });
  attachments.receive({ type: 'attachments', request: 2, markdown: 'wrong' });
  expect(view.state.doc.toString()).toBe('new hello');
  attachments.receive({ type: 'attachments', request: 1, markdown: '[file](attachments/file.pdf)' });
  expect(view.state.doc.toString()).toBe('new hello[file](attachments/file.pdf)'); expect(button.disabled).toBe(false);
});
it('transports pasted file bytes and leaves ordinary text pastes to CodeMirror', async () => {
  const { attachments, view, messages } = setup();
  const event = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', { value: { files: [new File(['hello'], 'file.txt')] } });
  view.contentDOM.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true);
  await vi.waitFor(() => expect(messages).toHaveLength(1));
  expect(messages[0]).toEqual({ type: 'attachments', request: 1, files: [{ name: 'file.txt', data: 'aGVsbG8=' }] });
  attachments.receive({ type: 'attachments', request: 1, markdown: '[file](attachments/file.txt)' });
  expect(view.state.doc.toString()).toContain('[file](attachments/file.txt)');
});
it('blocks imports when editing is unavailable and preserves saved links on a conflict', () => {
  const { attachments, view, button, disable, messages, errors } = setup();
  button.click(); disable();
  // Conflict handling makes the underlying editor noneditable.
  view.dispatch({ effects: StateEffect.appendConfig.of(EditorView.editable.of(false)) });
  attachments.receive({ type: 'attachments', request: 1, markdown: '[saved](attachments/saved.txt)' });
  expect(errors[0]).toContain('[saved](attachments/saved.txt)');
  button.click(); expect(messages).toHaveLength(1); expect(button.disabled).toBe(true);
});
function fileDrag(type: string, files: File[] = []) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  const transfer = { types: ['Files'], items: [{ kind: 'file' }], files, dropEffect: 'none' };
  Object.defineProperty(event, 'dataTransfer', { value: transfer });
  Object.defineProperties(event, { clientX: { value: 20 }, clientY: { value: 20 } });
  return { event, transfer };
}
it('claims file drags before VS Code window handlers and imports drops on note margins', async () => {
  const { attachments, view, messages } = setup();
  const nativeOpen = vi.fn();
  for (const type of ['dragenter', 'dragover', 'drop']) window.addEventListener(type, nativeOpen);
  try {
    for (const type of ['dragenter', 'dragover']) {
      const { event, transfer } = fileDrag(type);
      document.body.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true); expect(transfer.dropEffect).toBe('copy');
    }
    const { event } = fileDrag('drop', [new File(['content'], 'report.pdf')]);
    document.body.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true); expect(nativeOpen).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(messages).toHaveLength(1));
    expect(messages[0]).toEqual({ type: 'attachments', request: 1, files: [{ name: 'report.pdf', data: 'Y29udGVudA==' }] });
    attachments.receive({ type: 'attachments', request: 1, markdown: '[report.pdf](attachments/report.pdf)' });
    expect(view.state.doc.toString()).toBe('hello[report.pdf](attachments/report.pdf)');
  } finally { for (const type of ['dragenter', 'dragover', 'drop']) window.removeEventListener(type, nativeOpen); }
});
it('uses the drop position inside rendered editor content and removes handlers on disposal', async () => {
  const { attachments, view, messages } = setup();
  vi.spyOn(view, 'posAtCoords').mockReturnValue(2);
  const { event } = fileDrag('drop', [new File(['a'], 'a.txt')]);
  view.contentDOM.dispatchEvent(event);
  await vi.waitFor(() => expect(messages).toHaveLength(1));
  attachments.receive({ type: 'attachments', request: 1, markdown: '[a](attachments/a.txt)' });
  expect(view.state.doc.toString()).toBe('he[a](attachments/a.txt)llo');
  view.destroy(); views.splice(views.indexOf(view), 1);
  const next = fileDrag('dragenter').event;
  document.body.dispatchEvent(next); expect(next.defaultPrevented).toBe(false);
});
it('prevents disabled file drops from opening elsewhere and leaves text drags untouched', () => {
  const { disable, messages, errors } = setup(); disable();
  const drag = fileDrag('dragenter'); document.body.dispatchEvent(drag.event);
  expect(drag.transfer.dropEffect).toBe('none');
  const drop = fileDrag('drop', [new File(['a'], 'a.txt')]); document.body.dispatchEvent(drop.event);
  expect(drop.event.defaultPrevented).toBe(true); expect(messages).toHaveLength(0); expect(errors).toHaveLength(1);
  const text = new Event('drop', { bubbles: true, cancelable: true });
  Object.defineProperty(text, 'dataTransfer', { value: { types: ['text/plain'], items: [{ kind: 'string' }], files: [] } });
  document.body.dispatchEvent(text); expect(text.defaultPrevented).toBe(false);
});
