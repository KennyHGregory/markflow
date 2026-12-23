import { PreviewCache } from './previewCache';
import { embeddedSection } from '../shared/embeddedNote';
import * as vscode from 'vscode';
import { realpath } from 'node:fs/promises';
import { resolveEmbedPath } from './embedStorage';
import path from 'node:path';
import { embedReferences, embedKind, type EmbedResource } from '../shared/embeds';
import { attachmentCompletionFiles, safeAttachmentPath } from './attachmentStorage';
import { wikiHref } from '../shared/noteLinks';
import type { HostMessage } from '../shared/protocol';

export class Embeds implements vscode.Disposable {
  private timer?: ReturnType<typeof setTimeout>;
  private generation = 0;
  private disposed = false;
  private readonly cache = new PreviewCache();
  private readonly changes: vscode.Disposable;
  constructor(private readonly document: () => vscode.TextDocument, private readonly webview: vscode.Webview, private readonly dist: vscode.Uri, private readonly send: (message: HostMessage) => Thenable<boolean>) {
    this.changes = vscode.workspace.onDidChangeTextDocument(event => { if (event.contentChanges.length) this.schedule(); });
  }
  schedule() { if (this.disposed) return; this.generation++; clearTimeout(this.timer); this.timer = setTimeout(() => { void this.refresh(); }, 100); }
  dispose() { this.disposed = true; this.generation++; clearTimeout(this.timer); this.changes.dispose(); void this.cache.dispose().catch(() => {}); }
  private async refresh() {
    const generation = this.generation, document = this.document(), source = document.uri, version = document.version;
    const refs = embedReferences(document.getText());
    const resources: EmbedResource[] = [], roots = [this.dist];
    try {
      const trusted = vscode.workspace.isTrusted && source.scheme === 'file';
      const root = vscode.workspace.getWorkspaceFolder(source)?.uri.fsPath ?? path.dirname(source.fsPath);
      const files = trusted && refs.length ? await attachmentCompletionFiles(root) : [];
      for (const ref of refs) {
        const escapedTarget = ref.target.replace(/[%#|[\]]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
        const base = { key: ref.key, name: ref.label, href: ref.wiki ? wikiHref(escapedTarget) : ref.target, width: ref.width, height: ref.height, page: ref.page };
        try {
          if (!trusted) throw new Error('Trust this workspace and save the note locally to preview embeds.');
          const file = await resolveEmbedPath(ref, source.fsPath, root, files);
          // eslint-disable-next-line security/detect-non-literal-fs-filename -- resolveEmbedPath validated lexical/canonical containment.
          const actual = await realpath(file); await safeAttachmentPath(await realpath(root), actual);
          const uri = vscode.Uri.file(actual);
          const info = await vscode.workspace.fs.stat(uri);
          if (info.size > 20 * 1024 * 1024) throw new Error('Embed previews are limited to files of 20 MiB or smaller.');
          const kind = embedKind(file);
          if (kind === 'note') {
            if (file === source.fsPath) throw new Error('A note cannot embed itself.');
            if (info.size > 1024 * 1024) throw new Error('Embedded notes are limited to 1 MiB.');
            const note = await vscode.workspace.openTextDocument(vscode.Uri.file(file));
            if (new TextEncoder().encode(note.getText()).length > 1024 * 1024) throw new Error('Embedded notes are limited to 1 MiB.');
            resources.push({ ...base, kind, text: embeddedSection(note.getText(), ref.fragment), source: path.relative(path.dirname(source.fsPath), file).split(path.sep).join('/'), href: wikiHref(escapedTarget + (ref.fragment ? '#' + ref.fragment : '')) });
          } else if (kind === 'file') resources.push({ ...base, kind });
          else {
            const cached = await this.cache.resource(actual, `${info.mtime}-${info.size}`);
            if (!roots.some(root => root.fsPath === cached.root)) roots.push(vscode.Uri.file(cached.root));
            resources.push({ ...base, kind, uri: this.webview.asWebviewUri(vscode.Uri.file(cached.file)).with({ query: `v=${info.mtime}-${info.size}` }).toString() });
          }
        } catch (error) { resources.push({ ...base, kind: 'error', error: error instanceof Error ? error.message : 'The embed could not be loaded.' }); }
      }
    } catch (error) { for (const ref of refs) resources.push({ key: ref.key, name: ref.label, href: '', kind: 'error', error: String(error) }); }
    if (this.disposed || generation !== this.generation || version !== this.document().version || source.toString() !== this.document().uri.toString()) return;
    // VS Code roots must be directories: expose the bundle and this panel’s
    // validated preview copies, rather than original workspace files/folders.
    this.webview.options = { ...this.webview.options, localResourceRoots: roots };
    await this.send({ type: 'embeds', entries: resources });
  }
}
