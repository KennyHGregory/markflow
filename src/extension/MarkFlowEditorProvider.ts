import { Embeds } from './Embeds';
import * as vscode from 'vscode';
import { randomBytes } from 'node:crypto';
import { isClientMessage, isMode, type HostMessage, type Mode, type Settings } from '../shared/protocol';
import { normalize, replacement } from '../shared/text';
import { renamedFile } from '../shared/filename';
import { posix } from 'node:path';
import { NoteLinks } from './NoteLinks';
import { Attachments } from './Attachments';
import { Spelling } from './Spelling';

export class MarkFlowEditorProvider implements vscode.CustomTextEditorProvider, vscode.Disposable {
  private active?: vscode.WebviewPanel;
  private readonly notes = new NoteLinks();
  private readonly panels = new Map<vscode.WebviewPanel, { uri: () => vscode.Uri; send: (message: HostMessage) => Thenable<boolean>; ready: boolean }>();
  private readonly reveals = new Map<string, number>();
  dispose() { this.notes.dispose(); }
  constructor(private readonly extensionUri: vscode.Uri) {}
  setMode(mode?: Mode) {
    if (this.active?.active) void this.active.webview.postMessage({ type: 'mode', mode: mode ?? 'cycle' });
  }
  resolveCustomTextEditor(document: vscode.TextDocument, panel: vscode.WebviewPanel): void {
    const dist = vscode.Uri.joinPath(this.extensionUri, 'dist');
    panel.webview.options = { enableScripts: true, localResourceRoots: [dist] };
    this.active = panel;
    let applying = false;
    let busy = false;
    let renaming = false;
    let importing = false;
    const attachments = new Attachments();
    const send = (message: HostMessage) => panel.webview.postMessage(message);
    const embeds = new Embeds(() => document, panel.webview, dist, send);
    let attachmentGeneration = 0;
    const attachmentIndex = async () => {
      const generation = ++attachmentGeneration, source = document.uri;
      try {
        const value = await attachments.index(source);
        if (generation === attachmentGeneration && source.toString() === document.uri.toString()) await send({ type: 'attachmentIndex', ...value });
      } catch { /* Untrusted or unreadable scopes do not expose completion files. */ }
    };
    let attachmentTimer: ReturnType<typeof setTimeout> | undefined;
    let attachmentWatcher: vscode.Disposable | undefined;
    const watchAttachments = () => {
      attachmentWatcher?.dispose();
      if (document.uri.scheme !== 'file') return;
      const root = vscode.workspace.getWorkspaceFolder(document.uri)?.uri ?? vscode.Uri.joinPath(document.uri, '..');
      const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(root, '**/*'), false, false, false);
      const changed = () => { embeds.schedule(); clearTimeout(attachmentTimer); attachmentTimer = setTimeout(() => { void attachmentIndex(); }, 150); };
      const created = watcher.onDidCreate(changed), deleted = watcher.onDidDelete(changed), modified = watcher.onDidChange(() => embeds.schedule());
      attachmentWatcher = new vscode.Disposable(() => { watcher.dispose(); created.dispose(); deleted.dispose(); modified.dispose(); });
    };
    watchAttachments();
    const entry = { uri: () => document.uri, send, ready: false }; this.panels.set(panel, entry);
    const index = async () => { if (document.uri.scheme === 'file') { const value = await this.notes.index(document.uri); await send({ type: 'noteIndex', ...value }); } };
    const spelling = new Spelling(() => document, send, () => busy || renaming);
    const snapshot = async (ack?: number, accepted?: boolean) => { await send({ type: 'snapshot', text: normalize(document.getText()), version: document.version, ack, accepted }); await spelling.refresh(); embeds.schedule(); };
    const info = (error?: string) => send({ type: 'documentInfo', name: posix.basename(document.uri.path), canRename: document.uri.scheme === 'file' && !document.isUntitled, error });
    const rebind = async (uri: vscode.Uri) => { document = await vscode.workspace.openTextDocument(uri); watchAttachments(); await attachmentIndex(); await snapshot(); await info(); await index(); };
    const settings = () => {
      const config = vscode.workspace.getConfiguration('markflow', document.uri);
      const mode: unknown = config.get('defaultMode');
      const value: Settings = { defaultMode: isMode(mode) ? mode : 'livePreview', lineNumbers: config.get('lineNumbers', false) };
      return send({ type: 'settings', settings: value });
    };
    const disposables = [
      spelling, embeds,
      vscode.workspace.onDidGrantWorkspaceTrust(() => { embeds.schedule(); void attachmentIndex(); }),
      new vscode.Disposable(() => { attachmentGeneration++; clearTimeout(attachmentTimer); attachmentWatcher?.dispose(); }),
      this.notes.onDidChange(() => { void index().catch(() => {}); }),
      panel.onDidChangeViewState(() => { if (panel.active) { this.active = panel; void attachmentIndex(); } }),
      vscode.workspace.onDidChangeTextDocument(event => {
        if (event.document.uri.toString() === document.uri.toString() && event.contentChanges.length > 0 && !applying) void snapshot();
      }),
      vscode.workspace.onDidChangeConfiguration(event => { if (event.affectsConfiguration('markflow', document.uri)) void settings(); }),
      vscode.workspace.onDidRenameFiles(event => {
        const file = event.files.find(file => file.oldUri.toString() === document.uri.toString());
        if (file && !renaming) void rebind(file.newUri).catch(error => info(String(error)));
      }),
      panel.webview.onDidReceiveMessage(async (raw: unknown) => {
        if (!isClientMessage(raw)) return;
        try {
          switch (raw.type) {
            case 'attachments': {
              if (importing || renaming) { await send({ type: 'attachments', request: raw.request, markdown: '', error: 'An attachment import or rename is already running.' }); break; }
              importing = true;
              let result: { markdown: string; error?: string };
              try {
                const source = document.uri;
                result = await attachments.import(source, raw.files);
                if (source.toString() !== document.uri.toString()) { result.markdown = ''; result.error = 'The note moved during import. Files were saved at the original location; add their links after the move.'; }
              } catch (error) { result = { markdown: '', error: error instanceof Error ? error.message : 'Could not import attachments.' }; }
              finally { importing = false; }
              // Delivery can reach the client before postMessage resolves; release the import lock first.
              await send({ type: 'attachments', request: raw.request, ...result });
              await attachmentIndex();
              break;
            }
            case 'spellingRefresh': await spelling.refresh(); break;
            case 'spellingActions': await spelling.suggestions(raw.request, raw.issue, raw.version); break;
            case 'spellingApply': await spelling.apply(raw.request, raw.action, raw.version); break;
            case 'installSpelling': await vscode.commands.executeCommand('workbench.extensions.installExtension', 'streetsidesoftware.code-spell-checker'); break;
            case 'ready': {
              await settings(); await info(); await snapshot(); entry.ready = true;
              void attachmentIndex();
              void spelling.start().catch(error => send({ type: 'error', message: `Spell checker could not start: ${String(error)}` }));
              const line = this.reveals.get(document.uri.toString());
              if (line !== undefined) { this.reveals.delete(document.uri.toString()); await send({ type: 'revealLine', line }); }
              await index(); break;
            }
            case 'rename': {
              try {
                if (busy || importing || document.uri.scheme !== 'file' || document.isUntitled) throw new Error('This document cannot be renamed right now.');
                const filename = renamedFile(posix.basename(document.uri.path), raw.title);
                const target = vscode.Uri.joinPath(document.uri, '..', filename);
                if (target.toString() === document.uri.toString()) { await info(); break; }
                busy = true; renaming = true;
                try {
                  const edit = new vscode.WorkspaceEdit();
                  edit.renameFile(document.uri, target, { overwrite: false });
                  if (!await vscode.workspace.applyEdit(edit)) throw new Error('The file could not be renamed.');
                  document = await vscode.workspace.openTextDocument(target);
                } finally { busy = false; renaming = false; }
                await snapshot(); await info(); await index();
              } catch (error) { await info(error instanceof Error ? error.message : 'The file could not be renamed.'); }
              break;
            }
            case 'edit': {
              if (busy || raw.version !== document.version) { await snapshot(raw.id, false); break; }
              busy = true;
              applying = true;
              let accepted: boolean;
              try {
                const current = normalize(document.getText());
                const change = replacement(current, normalize(raw.text));
                // CodeMirror offsets use LF; VS Code offsets include CRLF on Windows.
                const position = (offset: number) => {
                  const prefix = current.slice(0, offset);
                  const line = prefix.split('\n').length - 1;
                  return new vscode.Position(line, offset - (prefix.lastIndexOf('\n') + 1));
                };
                const edit = new vscode.WorkspaceEdit();
                edit.replace(document.uri, new vscode.Range(position(change.from), position(change.to)), change.insert);
                accepted = await vscode.workspace.applyEdit(edit);
              } finally { applying = false; busy = false; }
              // Delivery can reach the webview before postMessage's promise resolves.
              // Release the edit lock first so its next queued edit can proceed.
              await snapshot(raw.id, accepted);
              break;
            }
            case 'lineNumbers': await vscode.workspace.getConfiguration('markflow', document.uri).update('lineNumbers', raw.value, vscode.ConfigurationTarget.Global); break;
            case 'openLink': {
              if (/^https?:\/\//i.test(raw.href)) { await vscode.env.openExternal(vscode.Uri.parse(raw.href, true)); break; }
              if (await attachments.open(document.uri, raw.href)) break;
              const note = await this.notes.open(document.uri, raw.href);
              if (!note) break;
              if (note.line !== undefined) this.reveals.set(note.uri.toString(), note.line);
              await vscode.commands.executeCommand('vscode.openWith', note.uri, 'markflow.markdownEditor');
              for (const target of this.panels.values()) if (target.ready && target.uri().toString() === note.uri.toString() && this.reveals.has(note.uri.toString())) {
                this.reveals.delete(note.uri.toString()); await target.send({ type: 'revealLine', line: note.line! });
              }
              break;
            }
            case 'saveDraft': {
              const draft = await vscode.workspace.openTextDocument({ content: raw.text, language: 'markdown' });
              await vscode.window.showTextDocument(draft, { viewColumn: vscode.ViewColumn.Beside });
              await send({ type: 'draftSaved' });
              break;
            }
            case 'undo': case 'redo': if (panel.active && !busy) await vscode.commands.executeCommand(raw.type); break;
          }
        } catch (error) {
          applying = false; busy = false;
          await send({ type: 'error', message: error instanceof Error ? error.message : 'The operation failed.' });
          if (raw.type === 'edit') await snapshot(raw.id, false);
        }
      })
    ];
    panel.onDidDispose(() => { for (const disposable of disposables) disposable.dispose(); this.panels.delete(panel); if (this.active === panel) this.active = undefined; });
    const nonce = randomBytes(16).toString('hex');
    // A newly resolved editor must not reuse cached assets from an earlier build.
    const script = panel.webview.asWebviewUri(vscode.Uri.joinPath(dist, 'webview.js')).with({ query: `build=${nonce}` });
    const css = panel.webview.asWebviewUri(vscode.Uri.joinPath(dist, 'webview.css')).with({ query: `build=${nonce}` });
    panel.webview.html = `<!doctype html><html lang="en"><head><meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}' 'wasm-unsafe-eval' ${panel.webview.cspSource}; worker-src ${panel.webview.cspSource} blob:; style-src ${panel.webview.cspSource} 'unsafe-inline'; img-src ${panel.webview.cspSource}; media-src ${panel.webview.cspSource}; connect-src ${panel.webview.cspSource}; font-src ${panel.webview.cspSource} blob:;">
      <link rel="stylesheet" href="${css}"><title>MarkFlow</title></head><body>
      <header><button id="attach-files" type="button">Attach files</button><label><input id="line-numbers" type="checkbox"> Line numbers</label>
      <nav aria-label="Editor mode"><button data-mode="livePreview">Live Preview</button><button data-mode="source">Source</button><button data-mode="reading">Reading</button></nav></header>
      <div id="notice" role="status" hidden><span></span><button id="recover" hidden>Save draft copy and reload</button></div>
      <main><div id="editor"></div><article id="reading" hidden aria-label="Markdown reading view"></article></main>
      <script nonce="${nonce}" data-pdf-worker="${panel.webview.asWebviewUri(vscode.Uri.joinPath(dist, 'pdf.worker.min.mjs'))}" src="${script}"></script></body></html>`;
  }
}
