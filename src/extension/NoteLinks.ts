import * as vscode from 'vscode';
import path, { posix } from 'node:path';
import { realpath, lstat } from 'node:fs/promises';
import { noteHeadings } from '../shared/markdown';
import { indexedNote, noteHref, noteReferences, headingSlug, type NoteEntry } from '../shared/noteLinks';
import { renamedFile } from '../shared/filename';

interface Scope { uri: vscode.Uri; notes: Map<string, { uri: vscode.Uri; entry: NoteEntry }>; ready: Promise<void> }
const excluded = '**/{.git,node_modules,dist,coverage,.vscode-test,test-results}/**';
const isMarkdown = (uri: vscode.Uri) => /\.md$/i.test(uri.path);
const contains = (root: string, file: string) => { const rel = path.relative(root, file); return !rel.startsWith('..' + path.sep) && rel !== '..' && !path.isAbsolute(rel); };

export class NoteLinks implements vscode.Disposable {
  private readonly scopes = new Map<string, Scope>();
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChange = this.changed.event;
  private readonly disposables: vscode.Disposable[] = [];
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  constructor() {
    this.disposables.push(vscode.workspace.onDidChangeTextDocument(event => {
      if (!isMarkdown(event.document.uri)) return;
      for (const scope of this.scopes.values()) {
        const note = scope.notes.get(event.document.uri.toString());
        if (note) { note.entry.headings = noteHeadings(event.document.getText()); this.changed.fire(); }
      }
    }), vscode.workspace.onWillRenameFiles(event => {
      if (vscode.workspace.isTrusted) event.waitUntil(this.renameEdits(event.files));
    }));
  }
  dispose() {
    for (const timer of this.timers.values()) clearTimeout(timer);
    for (const disposable of this.disposables) disposable.dispose();
    this.changed.dispose();
  }
  private async text(uri: vscode.Uri): Promise<string> {
    const open = vscode.workspace.textDocuments.find(document => !document.isClosed && document.uri.toString() === uri.toString());
    return open ? open.getText() : new TextDecoder().decode(await vscode.workspace.fs.readFile(uri));
  }
  private root(source: vscode.Uri) { return vscode.workspace.getWorkspaceFolder(source)?.uri ?? vscode.Uri.joinPath(source, '..'); }
  private async scope(source: vscode.Uri): Promise<Scope> {
    if (source.scheme !== 'file') throw new Error('Note links currently require local files.');
    const uri = this.root(source); const key = uri.toString();
    let scope = this.scopes.get(key);
    if (!scope) {
      scope = { uri, notes: new Map(), ready: Promise.resolve() };
      this.scopes.set(key, scope);
      const pattern = new vscode.RelativePattern(uri, vscode.workspace.getWorkspaceFolder(source) ? '**/*.{md,MD}' : '*.{md,MD}');
      const watcher = vscode.workspace.createFileSystemWatcher(pattern);
      const current = scope;
      const reload = () => {
        clearTimeout(this.timers.get(key));
        this.timers.set(key, setTimeout(() => { current.ready = this.refresh(current, pattern).catch(() => {}); }, 150));
      };
      this.disposables.push(watcher, watcher.onDidCreate(reload), watcher.onDidDelete(reload), watcher.onDidChange(reload));
      scope.ready = this.refresh(scope, pattern);
    }
    await scope.ready;
    return scope;
  }
  private async refresh(scope: Scope, pattern: vscode.RelativePattern) {
    const uris = await vscode.workspace.findFiles(pattern, excluded);
    const notes = new Map<string, { uri: vscode.Uri; entry: NoteEntry }>();
    for (const uri of uris) {
      try {
        // Avoid reading through symlinks that leave the note's scope.
        await this.safe(scope, uri);
        const entry = { path: posix.relative(scope.uri.path, uri.path), headings: noteHeadings(await this.text(uri)) };
        notes.set(uri.toString(), { uri, entry });
      } catch { /* Deleted, unreadable or out-of-scope files are omitted. */ }
    }
    scope.notes = notes; this.changed.fire();
  }
  async index(source: vscode.Uri): Promise<{ entries: NoteEntry[]; current: string }> {
    const scope = await this.scope(source);
    return { entries: [...scope.notes.values()].map(note => note.entry).sort((a, b) => a.path.localeCompare(b.path)), current: posix.relative(scope.uri.path, source.path) };
  }
  private async safe(scope: Scope, uri: vscode.Uri) {
    if (uri.scheme !== 'file' || !contains(scope.uri.fsPath, uri.fsPath)) throw new Error('Note links must stay inside the current workspace folder.');
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- root is derived from the bound document/workspace, never supplied by the webview.
    const actualRoot = await realpath(scope.uri.fsPath);
    let candidate = uri.fsPath;
    for (;;) {
      try {
        // eslint-disable-next-line security/detect-non-literal-fs-filename -- lexical containment was checked above; canonical containment is checked immediately below.
        const actual = await realpath(candidate);
        if (!contains(actualRoot, actual)) throw new Error('The note path leaves the workspace through a symbolic link.');
        return;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
        // eslint-disable-next-line security/detect-non-literal-fs-filename -- inspect the same contained candidate to reject dangling symlinks before writes.
        try { if ((await lstat(candidate)).isSymbolicLink()) throw new Error('A linked note cannot use a dangling symbolic link.', { cause: error }); }
        catch (statError) { if ((statError as NodeJS.ErrnoException).code !== 'ENOENT') throw statError; }
        const parent = path.dirname(candidate);
        if (parent === candidate) throw error;
        candidate = parent;
      }
    }
  }
  private resolve(scope: Scope, source: vscode.Uri, href: string): vscode.Uri | undefined {
    const ref = noteHref(href); if (!ref) return undefined;
    if (!ref.path) return source;
    const entries = [...scope.notes.values()].map(note => note.entry);
    const found = indexedNote(entries, posix.relative(scope.uri.path, source.path), href);
    return found ? vscode.Uri.joinPath(scope.uri, found.path) : undefined;
  }
  async open(source: vscode.Uri, href: string): Promise<{ uri: vscode.Uri; line?: number } | undefined> {
    const ref = noteHref(href);
    if (!ref) throw new Error('Only HTTP(S) URLs and Markdown note links can be opened.');
    const scope = await this.scope(source);
    let uri = this.resolve(scope, source, href);
    if (!uri && ref.wiki) {
      const requested = /\.md$/i.test(ref.path) ? ref.path : ref.path + '.md';
      const matches = [...scope.notes.values()].filter(note => note.entry.path === requested || note.entry.path.endsWith('/' + requested));
      if (matches.length > 1) {
        const choice = await vscode.window.showQuickPick(matches.map(note => ({ label: note.entry.path, uri: note.uri })), { placeHolder: 'Choose the linked note' });
        if (!choice) return;
        uri = choice.uri;
      }
    }
    if (!uri) {
      const name = ref.path + (/\.md$/i.test(ref.path) ? '' : '.md');
      uri = vscode.Uri.joinPath(source, '..', name);
      await this.safe(scope, uri);
      // Each path component is a filename, never an arbitrary URI or command.
      for (const part of ref.path.split('/')) if (part !== '.' && part !== '..') renamedFile(part + (/\.md$/i.test(part) ? '' : '.md'), part);
      try { await vscode.workspace.fs.stat(uri); }
      catch (error) {
        if (!(error instanceof vscode.FileSystemError) || error.code !== 'FileNotFound') throw error;
        if (!vscode.workspace.isTrusted) throw new Error('Trust this workspace before creating a linked note.', { cause: error });
        await vscode.workspace.fs.createDirectory(vscode.Uri.joinPath(uri, '..'));
        const edit = new vscode.WorkspaceEdit(); edit.createFile(uri, { overwrite: false });
        if (ref.heading) edit.insert(uri, new vscode.Position(0, 0), '# ' + ref.heading + '\n');
        if (!await vscode.workspace.applyEdit(edit)) throw new Error('The linked note could not be created.', { cause: error });
      }
    }
    await this.safe(scope, uri);
    const document = await vscode.workspace.openTextDocument(uri);
    const headings = noteHeadings(document.getText());
    const heading = ref.heading ? headings.find(item => item.text === ref.heading || item.slug === ref.heading || item.slug === headingSlug(ref.heading)) : undefined;
    if (ref.heading && !heading) void vscode.window.showWarningMessage(`Heading “${ref.heading}” was not found in ${posix.basename(uri.path)}.`);
    return { uri, line: heading?.line };
  }
  async renameEdits(files: readonly { oldUri: vscode.Uri; newUri: vscode.Uri }[]): Promise<vscode.WorkspaceEdit> {
    const edit = new vscode.WorkspaceEdit();
    const sources = [...this.scopes.values()].map(scope => vscode.Uri.joinPath(scope.uri, '__scope__.md'));
    for (const folder of vscode.workspace.workspaceFolders ?? []) sources.push(vscode.Uri.joinPath(folder.uri, '__scope__.md'));
    for (const source of sources) await this.scope(source);
    const mapped = (uri: vscode.Uri) => {
      const move = files.find(file => uri.scheme === file.oldUri.scheme && uri.authority === file.oldUri.authority && (uri.toString() === file.oldUri.toString() || uri.path.startsWith(file.oldUri.path + '/')));
      return move ? move.newUri.with({ path: move.newUri.path + uri.path.slice(move.oldUri.path.length) }) : uri;
    };
    const visited = new Set<string>();
    for (const scope of this.scopes.values()) for (const note of scope.notes.values()) {
      if (visited.has(note.uri.toString()) || !vscode.workspace.getConfiguration('markflow', note.uri).get('links.autoUpdateOnRename', true)) continue;
      visited.add(note.uri.toString());
      const document = await vscode.workspace.openTextDocument(note.uri);
      const afterSource = mapped(note.uri);
      for (const reference of noteReferences(document.getText())) {
        const href = reference.wiki ? '#markflow-wiki=' + encodeURIComponent(reference.path + (reference.heading ? '#' + reference.heading : '')) : reference.path.split('/').map(part => encodeURIComponent(part)).join('/') + (reference.heading ? '#' + encodeURIComponent(reference.heading) : '');
        const target = this.resolve(scope, note.uri, href);
        if (!target || !reference.path) continue;
        const afterTarget = mapped(target);
        if (afterTarget.toString() === target.toString() && afterSource.toString() === note.uri.toString()) continue;
        if (!contains(scope.uri.fsPath, afterSource.fsPath) || !contains(scope.uri.fsPath, afterTarget.fsPath)) continue;
        let replacement = posix.relative(posix.dirname(afterSource.path), afterTarget.path);
        if (reference.wiki && !/\.md$/i.test(reference.path)) replacement = replacement.replace(/\.md$/i, '');
        if (!reference.wiki) replacement = replacement.split('/').map(part => encodeURIComponent(part).replace(/[()]/g, char => '%' + char.charCodeAt(0).toString(16).toUpperCase())).join('/');
        edit.replace(note.uri, new vscode.Range(document.positionAt(reference.from), document.positionAt(reference.to)), replacement);
      }
    }
    return edit;
  }
}
