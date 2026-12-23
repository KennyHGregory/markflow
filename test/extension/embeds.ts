import * as vscode from 'vscode';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile, symlink, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { Embeds } from '../../src/extension/Embeds';
import type { EmbedResource } from '../../src/shared/embeds';

export async function run() {
  const root = vscode.workspace.workspaceFolders![0].uri.fsPath;
  const outside = await mkdtemp(path.join(tmpdir(), 'markflow-embed-external-'));
  await mkdir(path.join(root, 'assets')); await mkdir(path.join(root, 'other'));
  for (const file of ['assets/image.png', 'assets/report.pdf', 'assets/archive.zip', 'assets/repeat.pdf', 'other/repeat.pdf']) await writeFile(path.join(root, file), 'fixture');
  await writeFile(path.join(root, 'Other.md'), '# Intro\nIntro\n## Details\nOriginal\n## Next\nExcluded');
  await writeFile(path.join(outside, 'secret.png'), 'outside');
  await symlink(outside, path.join(root, 'escape'));
  const uri = vscode.Uri.file(path.join(root, 'Source.md'));
  await writeFile(uri.fsPath, '![[image.png|120]]\n\n![[report.pdf#page=2]]\n\n![[Other#Details]]\n\n![[archive.zip]]\n\n![[repeat.pdf]]\n\n![[missing.png]]\n\n![[escape/secret.png]]');
  const document = await vscode.workspace.openTextDocument(uri), original = document.getText();
  const dist = vscode.Uri.file(path.join(root, 'dist'));
  let options: vscode.WebviewOptions = { enableScripts: true, localResourceRoots: [dist] };
  const batches: EmbedResource[][] = [];
  const webview = {
    get options() { return options; }, set options(value: vscode.WebviewOptions) { options = value; },
    asWebviewUri: (file: vscode.Uri) => file.with({ scheme: 'https', authority: 'assets.example' })
  } as vscode.Webview;
  const host = new Embeds(() => document, webview, dist, message => { if (message.type === 'embeds') batches.push(message.entries); return Promise.resolve(true); });
  const until = async (condition: () => boolean) => { const end = Date.now() + 10000; while (!condition()) { assert(Date.now() < end, 'Timed out waiting for embeds'); await new Promise(resolve => setTimeout(resolve, 20)); } };
  try {
    host.schedule(); await until(() => batches.length > 0);
    const entries = batches.at(-1)!;
    assert.equal(entries.find(entry => entry.key === '![[image.png|120]]')?.kind, 'image');
    assert.equal(entries.find(entry => entry.key === '![[image.png|120]]')?.width, 120);
    assert.equal(entries.find(entry => entry.kind === 'pdf')?.page, 2);
    assert(entries.find(entry => entry.kind === 'note')?.text?.includes('Original'));
    assert(!entries.find(entry => entry.kind === 'note')?.text?.includes('Excluded'));
    assert.equal(entries.find(entry => entry.key === '![[archive.zip]]')?.kind, 'file');
    for (const key of ['![[repeat.pdf]]', '![[missing.png]]', '![[escape/secret.png]]']) assert.equal(entries.find(entry => entry.key === key)?.kind, 'error');
    assert.equal(options.localResourceRoots?.length, 2, 'Only bundles and a private preview directory get resource access');
    const preview = options.localResourceRoots!.find(file => file.fsPath !== dist.fsPath)!;
    assert(!preview.fsPath.startsWith(root + path.sep), 'The original workspace is not a resource root');
    for (const entry of entries.filter(entry => entry.uri)) assert(vscode.Uri.parse(entry.uri!).path.startsWith(preview.path + '/'), 'Media URLs refer only to preview copies');
    assert.equal(document.getText(), original, 'Preview does not alter the bound note');
    const other = await vscode.workspace.openTextDocument(vscode.Uri.file(path.join(root, 'Other.md')));
    const edit = new vscode.WorkspaceEdit(); edit.replace(other.uri, new vscode.Range(other.positionAt(0), other.positionAt(other.getText().length)), '# Intro\n## Details\nUpdated live');
    assert(await vscode.workspace.applyEdit(edit));
    await until(() => batches.at(-1)!.some(entry => entry.kind === 'note' && entry.text?.includes('Updated live')));
    console.log('Embed host checks passed: resolution, sizing, note sections/live edits, ambiguity, missing files, symlink rejection and isolated preview-directory grants.');
  } finally { host.dispose(); await vscode.commands.executeCommand('workbench.action.closeAllEditors'); await rm(outside, { recursive: true, force: true }); }
}
