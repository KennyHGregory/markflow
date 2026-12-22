import * as vscode from 'vscode';
import assert from 'node:assert/strict';
import { MarkFlowEditorProvider } from '../../src/extension/MarkFlowEditorProvider';
import type { ClientMessage, HostMessage } from '../../src/shared/protocol';

export async function checkSynchronization(uri: vscode.Uri, extensionUri: vscode.Uri) {
  const document = await vscode.workspace.openTextDocument(uri);
  let receive!: (message: ClientMessage) => Promise<void>;
  let release!: (value: boolean) => void;
  let posted!: () => void;
  const firstAck = new Promise<void>(resolve => { posted = resolve; });
  const delivery = new Promise<boolean>(resolve => { release = resolve; });
  const dispose = new vscode.EventEmitter<void>();
  const sent: HostMessage[] = [];
  const panel = {
    active: true,
    onDidChangeViewState: () => new vscode.Disposable(() => {}),
    onDidDispose: dispose.event,
    webview: {
      options: {}, html: '', cspSource: 'test:',
      asWebviewUri: (resource: vscode.Uri) => resource,
      onDidReceiveMessage: (handler: typeof receive) => { receive = handler; return new vscode.Disposable(() => {}); },
      postMessage: (message: HostMessage) => {
        sent.push(message);
        if (message.type === 'snapshot' && message.ack === 1) { posted(); return delivery; }
        return Promise.resolve(true);
      }
    }
  } as unknown as vscode.WebviewPanel;
  const provider = new MarkFlowEditorProvider(extensionUri);
  provider.resolveCustomTextEditor(document, panel);
  try {
    const first = receive({ type: 'edit', text: 'one', version: document.version, id: 1 });
    await firstAck;
    // A real webview can receive the ack and send its next edit before postMessage resolves.
    await receive({ type: 'edit', text: 'one two', version: document.version, id: 2 });
    release(true); await first;
    assert.equal(document.getText(), 'one two', 'Typing after ack delivery must not be rejected as busy');
    assert(sent.some(message => message.type === 'snapshot' && message.ack === 2 && message.accepted));
    sent.length = 0;
    await document.save();
    assert.equal(sent.length, 0, 'Saving without text changes must not emit conflicting snapshots');
    const stale = document.version;
    const edit = new vscode.WorkspaceEdit(); edit.insert(uri, new vscode.Position(0, 0), 'external ');
    await vscode.workspace.applyEdit(edit);
    await receive({ type: 'edit', text: 'stale draft', version: stale, id: 3 });
    assert(sent.some(message => message.type === 'snapshot' && message.ack === 3 && message.accepted === false), 'Actual stale edits still reject');
    assert.equal(document.getText(), 'external one two');
    await document.save();
    await receive({ type: 'rename', title: '../outside' });
    assert(sent.some(message => message.type === 'documentInfo' && message.error), 'Path traversal is rejected');
    const occupied = vscode.Uri.joinPath(uri, '..', 'occupied.md');
    await vscode.workspace.fs.writeFile(occupied, new TextEncoder().encode('Existing content'));
    sent.length = 0;
    await receive({ type: 'rename', title: 'occupied' });
    assert(sent.some(message => message.type === 'documentInfo' && message.error), 'Existing filenames are rejected');
    assert.equal(new TextDecoder().decode(await vscode.workspace.fs.readFile(occupied)), 'Existing content', 'Rename never overwrites a file');
    const unsaved = document.getText() + ' unsaved';
    await receive({ type: 'edit', text: unsaved, version: document.version, id: 4 });
    const renamed = vscode.Uri.joinPath(uri, '..', 'Renamed note.md');
    sent.length = 0;
    await receive({ type: 'rename', title: 'Renamed note' });
    const renamedDocument = await vscode.workspace.openTextDocument(renamed);
    assert.equal(renamedDocument.getText(), unsaved, 'Rename retains unsaved document text');
    assert(sent.some(message => message.type === 'documentInfo' && message.name === 'Renamed note.md' && !message.error), 'Title acknowledges the new filename');
    await receive({ type: 'edit', text: unsaved + ' after rename', version: renamedDocument.version, id: 5 });
    assert.equal(renamedDocument.getText(), unsaved + ' after rename', 'Editing continues against the renamed document');
    await renamedDocument.save();
    console.log('MarkFlow synchronization regression checks passed.');
  } finally { release(true); dispose.fire(); dispose.dispose(); provider.dispose(); }
}
