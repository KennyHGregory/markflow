import * as vscode from 'vscode';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { checkSynchronization } from './synchronization';
import { checkNoteLinks } from './noteLinks';

export async function run() {
  const temporary = await mkdtemp(path.join(vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? tmpdir(), 'markflow-smoke-'));
  try {
    const uri = vscode.Uri.file(path.join(temporary, 'note.md'));
    await writeFile(uri.fsPath, '# Test\n\n- [ ] Parent\n  - Child\n');
    await vscode.commands.executeCommand('vscode.openWith', uri, 'markflow.markdownEditor');
    const extension = vscode.extensions.all.find(item => item.packageJSON.name === 'markflow-markdown');
    assert(extension?.isActive, 'MarkFlow activated');
    const typingUri = vscode.Uri.file(path.join(temporary, 'typing.md'));
    await writeFile(typingUri.fsPath, '');
    await checkSynchronization(typingUri, extension.extensionUri);
    await checkNoteLinks(temporary);
    assert(vscode.window.tabGroups.all.some(group => group.tabs.some(tab => tab.input instanceof vscode.TabInputCustom && tab.input.viewType === 'markflow.markdownEditor')), 'Custom editor tab opened');
    const commands = await vscode.commands.getCommands(true);
    for (const command of ['markflow.cycleMode', 'markflow.setModeReading', 'markflow.setModeSource', 'markflow.setModeLivePreview']) {
      assert(commands.includes(command)); await vscode.commands.executeCommand(command);
    }
    const document = await vscode.workspace.openTextDocument(uri);
    const edit = new vscode.WorkspaceEdit();
    edit.insert(uri, new vscode.Position(0, 0), 'Updated\n');
    assert(await vscode.workspace.applyEdit(edit));
    assert(document.isDirty); assert(document.getText().startsWith('Updated\n'));
    assert(await document.save()); assert(!document.isDirty);
    await vscode.commands.executeCommand('undo');
    assert(!document.getText().startsWith('Updated\n'), 'Host undo restores the document');
    await vscode.commands.executeCommand('redo');
    assert(document.getText().startsWith('Updated\n'), 'Host redo reapplies the edit');
    await document.save();
    console.log('MarkFlow desktop smoke checks passed: activation, custom editor, modes, native document edits/save/undo/redo.');
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
  } finally { await rm(temporary, { recursive: true, force: true }); }
}
