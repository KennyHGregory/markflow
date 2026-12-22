import * as vscode from 'vscode';
import assert from 'node:assert/strict';
import { Spelling } from '../../src/extension/Spelling';
import type { HostMessage } from '../../src/shared/protocol';

async function until<T>(get: () => T | undefined, message: string): Promise<T> {
  for (let attempt = 0; attempt < 160; attempt++) {
    const value = get(); if (value !== undefined) return value;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(message);
}
export async function run() {
  const root = vscode.workspace.workspaceFolders![0].uri;
  const uri = vscode.Uri.joinPath(root, 'spelling.md');
  await vscode.workspace.fs.writeFile(uri, new TextEncoder().encode('This is a mispeling word.\n\n==mispeling==\n\n`mispeling`\n'.replace(/\n/g, '\r\n')));
  await vscode.commands.executeCommand('vscode.openWith', uri, 'markflow.markdownEditor');
  const document = await vscode.workspace.openTextDocument(uri);
  const sent: HostMessage[] = [];
  const bridge = new Spelling(() => document, message => { sent.push(message); return Promise.resolve(true); }, () => false);
  try {
    await bridge.start();
    await until(() => vscode.languages.getDiagnostics(uri).some(issue => /^cspell$/i.test(issue.source ?? '')) ? true : undefined, 'Code Spell Checker did not publish diagnostics for the custom editor document.');
    await bridge.refresh();
    const diagnostic = sent.findLast(message => message.type === 'spelling' && message.issues.length > 0);
    assert(diagnostic?.type === 'spelling' && diagnostic.available, 'Installed Code Spell Checker is available');
    assert.equal(diagnostic.issues.length, 2, 'Prose and highlight spelling are forwarded; inline code is excluded');
    const issue = diagnostic.issues[0];
    assert.equal(diagnostic.issues[1].from, document.getText().replace(/\r\n/g, '\n').indexOf('mispeling', issue.to), 'Diagnostic offsets use LF even for CRLF documents');
    await bridge.suggestions(1, issue.id, document.version);
    const result = sent.findLast(message => message.type === 'spellingActions');
    assert(result?.type === 'spellingActions' && !result.error);
    console.log('Real cSpell actions:', result.actions.map(action => action.title));
    const correction = result.actions.find(action => /misspelling/i.test(action.title));
    assert(correction, 'Real spelling replacement suggestions are offered');
    const before = document.getText();
    const oldVersion = document.version;
    await bridge.apply(1, correction.id, oldVersion);
    assert.notEqual(document.getText(), before, 'The real cSpell correction changes the VS Code document');
    assert(document.getText().startsWith('This is a misspelling word.'), 'Correction changes the selected spelling range');
    const corrected = document.getText();
    await bridge.apply(99, correction.id, oldVersion);
    assert(sent.some(message => message.type === 'spellingApplied' && message.request === 99 && message.error), 'Stale spelling actions are rejected');
    assert.equal(document.getText(), corrected, 'Stale actions never change newer text');
    await until(() => vscode.languages.getDiagnostics(uri).filter(issue => /^cspell$/i.test(issue.source ?? '') && issue.range.start.line === 0).length === 0 ? true : undefined, 'Corrected spelling diagnostic did not clear.');
    await bridge.refresh();
    const next = sent.findLast(message => message.type === 'spelling' && message.issues.length > 0);
    assert(next?.type === 'spelling');
    await bridge.suggestions(2, next.issues[0].id, document.version);
    const additions = sent.findLast(message => message.type === 'spellingActions');
    assert(additions?.type === 'spellingActions');
    const dictionary = additions.actions.find(action => /add/i.test(action.title) && /workspace settings/i.test(action.title));
    assert(dictionary, 'Real cSpell workspace dictionary action is available');
    await bridge.apply(2, dictionary.id, document.version);
    await until(() => vscode.workspace.getConfiguration('cSpell', uri).get<string[]>('words', []).includes('mispeling') ? true : undefined, 'The dictionary action did not update the workspace dictionary.');
    await until(() => vscode.languages.getDiagnostics(uri).filter(issue => /^cspell$/i.test(issue.source ?? '')).length === 0 ? true : undefined, 'Adding the word did not clear spelling diagnostics.');
    await document.save();
    console.log('Real Code Spell Checker checks passed: diagnostics in the custom editor, replacements, code exclusions and dictionary actions.');
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
  } finally { bridge.dispose(); }
}
