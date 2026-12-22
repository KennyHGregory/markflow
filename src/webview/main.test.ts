import { expect, it, vi } from 'vitest';
import { EditorView } from '@codemirror/view';
import type { ClientMessage, HostMessage } from '../shared/protocol';

it('serializes fast edits, preserves queued typing after acknowledgement, and recovers conflicting drafts', async () => {
  document.body.innerHTML = '<nav><button data-mode="livePreview"></button><button data-mode="source"></button><button data-mode="reading"></button></nav><input id="line-numbers" type="checkbox"><div id="notice" hidden><span></span><button id="recover" hidden></button></div><div id="editor"></div><article id="reading" hidden></article>';
  const messages: ClientMessage[] = [];
  vi.stubGlobal('acquireVsCodeApi', () => ({ postMessage: (message: ClientMessage) => messages.push(message), getState: () => undefined, setState: vi.fn() }));
  await import('./main');
  const receive = (data: HostMessage) => window.dispatchEvent(new MessageEvent('message', { data }));
  receive({ type: 'snapshot', text: 'Start', version: 1 });
  const view = EditorView.findFromDOM(document.querySelector('.cm-editor')!)!;
  view.dispatch({ changes: { from: 5, insert: ' one' } });
  view.dispatch({ changes: { from: 9, insert: ' two' } });
  expect(messages.filter(message => message.type === 'edit')).toHaveLength(1);
  // Save/dirty notifications can repeat the known snapshot while typing is queued.
  receive({ type: 'snapshot', text: 'Start', version: 1 });
  expect(document.querySelector<HTMLElement>('#notice')!.hidden).toBe(true);
  // The text-change event can also echo our own edit before its acknowledgement.
  receive({ type: 'snapshot', text: 'Start one', version: 2 });
  expect(document.querySelector<HTMLElement>('#notice')!.hidden).toBe(true);
  expect(view.state.doc.toString()).toBe('Start one two');
  receive({ type: 'snapshot', text: 'Start one', version: 2, ack: 1, accepted: true });
  const edits = messages.filter(message => message.type === 'edit');
  expect(edits).toHaveLength(2);
  expect(edits[1]).toMatchObject({ text: 'Start one two', version: 2 });
  expect(view.state.doc.toString()).toBe('Start one two');
  receive({ type: 'snapshot', text: 'Remote edit', version: 3, ack: 2, accepted: false });
  expect(view.state.doc.toString()).toBe('Start one two');
  expect(document.querySelector<HTMLButtonElement>('#recover')!.hidden).toBe(false);
  document.querySelector<HTMLButtonElement>('#recover')!.click();
  expect(messages.at(-1)).toEqual({ type: 'saveDraft', text: 'Start one two' });
  receive({ type: 'draftSaved' });
  expect(view.state.doc.toString()).toBe('Remote edit');
  document.querySelector<HTMLButtonElement>('[data-mode="reading"]')!.click();
  expect(document.querySelector<HTMLElement>('#editor')!.hidden).toBe(true);
  expect(document.querySelector('#reading')!.textContent).toContain('Remote edit');
  receive({ type: 'documentInfo', name: 'note.md', canRename: true });
  const title = document.querySelector<HTMLInputElement>('.file-title input')!;
  expect(title.value).toBe('note');
  view.dispatch({ changes: { from: view.state.doc.length, insert: '!' } });
  title.focus(); title.value = 'Renamed'; title.blur();
  expect(messages.some(message => message.type === 'rename')).toBe(false);
  receive({ type: 'snapshot', text: 'Remote edit!', version: 4, ack: 3, accepted: true });
  expect(messages.at(-1)).toEqual({ type: 'rename', title: 'Renamed' });
  receive({ type: 'documentInfo', name: 'Renamed.md', canRename: true });
  expect(title.value).toBe('Renamed');
  view.destroy(); vi.unstubAllGlobals();
});
