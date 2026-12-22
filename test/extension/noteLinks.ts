import * as vscode from 'vscode';
import assert from 'node:assert/strict';
import { mkdir, writeFile, mkdtemp, symlink, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { NoteLinks } from '../../src/extension/NoteLinks';
import { wikiHref } from '../../src/shared/noteLinks';

export async function checkNoteLinks(root: string) {
  const directory = path.join(root, 'links');
  await mkdir(path.join(directory, 'nested'), { recursive: true });
  const source = vscode.Uri.file(path.join(directory, 'Source.md'));
  const target = vscode.Uri.file(path.join(directory, 'Old note.md'));
  const sourceText = '---\ntitle: "[[Old note]]"\n---\n\n# Source heading\n\n[[Old note#Deep heading|Alias]]\n\n![[Old note#Deep heading]]\n\n[Relative](Old%20note.md#deep-heading)\n\n`[[Old note]]`\n\n```\n[[Old note]]\n```';
  await writeFile(source.fsPath, sourceText);
  await writeFile(target.fsPath, '# Intro\n\n## Deep heading\n');
  const incoming = vscode.Uri.file(path.join(root, 'Incoming.md'));
  await writeFile(incoming.fsPath, '[Incoming](links/Source.md#source-heading)');
  const outside = await mkdtemp(path.join(tmpdir(), 'markflow-outside-'));
  await writeFile(path.join(outside, 'outside.md'), '# Outside');
  await symlink(path.join(outside, 'outside.md'), path.join(directory, 'Escape.md'));
  await symlink(path.join(outside, 'missing.md'), path.join(directory, 'Dangling.md'));
  await symlink(outside, path.join(directory, 'shortcut'));
  const links = new NoteLinks();
  try {
    const index = await links.index(source);
    assert(index.entries.some(note => note.path.endsWith('/Old note.md') && note.headings[1].text === 'Deep heading'), 'Workspace index includes notes and real headings');
    assert(!index.entries.some(note => note.path.endsWith('/Escape.md')), 'Index excludes symlinks leaving the workspace');
    const wiki = await links.open(source, wikiHref('Old note#Deep heading'));
    assert.equal(wiki?.uri.toString(), target.toString()); assert.equal(wiki?.line, 2);
    assert.equal((await links.open(source, 'Old%20note.md#deep-heading'))?.line, 2, 'Relative Markdown heading navigation works');
    assert.equal((await links.open(source, '#Source heading'))?.line, 4, 'Current-note headings preserve YAML source offsets');
    const missing = await links.open(source, wikiHref('Created note#New heading'));
    assert(missing && missing.uri.path.endsWith('/Created note.md'), 'Clicking a missing wiki note creates a Markdown file');
    const created = await vscode.workspace.openTextDocument(missing.uri);
    assert.equal(created.getText(), '# New heading\n'); await created.save();
    for (const href of ['../../../../escape.md', 'command:evil', 'file:///tmp/evil.md', 'Escape.md', 'Dangling.md', 'shortcut/New.md']) {
      await assert.rejects(() => links.open(source, href), `Reject unsafe note target ${href}`);
    }
    const movedSource = vscode.Uri.file(path.join(directory, 'nested', 'Source moved.md'));
    const renamed = vscode.Uri.file(path.join(directory, 'Renamed note.md'));
    const folderPlan = await links.renameEdits([{ oldUri: vscode.Uri.file(directory), newUri: vscode.Uri.file(path.join(root, 'links renamed')) }]);
    assert(folderPlan.get(incoming).some(change => change.newText === 'links%20renamed/Source.md'), 'Folder moves update paths from outside the moved folder');
    const config = vscode.workspace.getConfiguration('markflow', source);
    await config.update('links.autoUpdateOnRename', false, vscode.ConfigurationTarget.Workspace);
    try {
      assert.equal((await links.renameEdits([{ oldUri: target, newUri: renamed }])).size, 0, 'The rename-link setting can disable automatic edits');
    } finally { await config.update('links.autoUpdateOnRename', undefined, vscode.ConfigurationTarget.Workspace); }
    const edit = await links.renameEdits([{ oldUri: source, newUri: movedSource }, { oldUri: target, newUri: renamed }]);
    assert(edit.size > 0, 'Rename plans include incoming links');
    assert(await vscode.workspace.applyEdit(edit));
    const updated = await vscode.workspace.openTextDocument(source);
    const value = updated.getText();
    assert(value.includes('[[../Renamed note#Deep heading|Alias]]'), 'Wiki paths update while retaining aliases and headings');
    assert(value.includes('![[../Renamed note#Deep heading]]'), 'Note embed targets update too');
    assert(value.includes('[Relative](../Renamed%20note.md#deep-heading)'), 'Moved-source relative links and encoded spaces update');
    assert(value.includes('title: "[[Old note]]"') && value.includes('`[[Old note]]`') && value.includes('```\n[[Old note]]\n```'), 'YAML and code examples remain unchanged');
    await updated.save();
    console.log('Note-link desktop checks passed: indexing, wiki/relative/heading targets, creation, path containment, symlinks and rename edits.');
  } finally { links.dispose(); await rm(outside, { recursive: true, force: true }); }
}
