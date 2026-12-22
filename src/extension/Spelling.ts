import * as vscode from 'vscode';
import { normalize } from '../shared/text';
import { spellingExclusions, type SpellingIssue } from '../shared/spelling';
import type { HostMessage } from '../shared/protocol';

const spellingDiagnostic = (diagnostic: vscode.Diagnostic) => /^cspell$/i.test(diagnostic.source ?? '');
type Fix = vscode.CodeAction | vscode.Command;
interface Action { fix: Fix; uri: string; version: number; range: vscode.Range; word: string }
export class Spelling implements vscode.Disposable {
  private readonly disposables: vscode.Disposable[];
  private readonly issues = new Map<string, { issue: SpellingIssue; range: vscode.Range; version: number; uri: string }>();
  private readonly actions = new Map<string, Action>();
  private sequence = 0;
  private diagnosticRevision: string;
  constructor(private readonly document: () => vscode.TextDocument, private readonly send: (message: HostMessage) => Thenable<boolean>, private readonly busy: () => boolean) {
    this.diagnosticRevision = document().uri.toString() + ':' + document().version;
    this.disposables = [vscode.languages.onDidChangeDiagnostics(event => {
      if (event.uris.some(uri => uri.toString() === document().uri.toString())) { this.diagnosticRevision = document().uri.toString() + ':' + document().version; void this.refresh(); }
    }), vscode.workspace.onDidChangeTextDocument(event => {
      if (event.document.uri.toString() === document().uri.toString() && event.contentChanges.length) {
        this.issues.clear(); this.actions.clear();
        this.diagnosticRevision = '';
        void send({ type: 'spelling', version: document().version, issues: [], available: this.available });
      }
    }), vscode.extensions.onDidChange(() => { void this.refresh(); })];
  }
  get available() { return Boolean(vscode.extensions.getExtension('streetsidesoftware.code-spell-checker')); }
  async start() {
    const extension = vscode.extensions.getExtension('streetsidesoftware.code-spell-checker');
    if (extension && !extension.isActive) await extension.activate();
    await this.refresh();
  }
  dispose() { for (const item of this.disposables) item.dispose(); this.actions.clear(); this.issues.clear(); }
  async refresh() {
    const document = this.document();
    const text = normalize(document.getText());
    const lines = text.split('\n'); const starts: number[] = []; let offset = 0;
    for (const line of lines) { starts.push(offset); offset += line.length + 1; }
    const excluded = spellingExclusions(text);
    this.issues.clear();
    for (const diagnostic of this.diagnosticRevision === document.uri.toString() + ':' + document.version ? vscode.languages.getDiagnostics(document.uri) : []) {
      if (!spellingDiagnostic(diagnostic)) continue;
      const range = diagnostic.range;
      if (range.start.line !== range.end.line || range.start.line >= lines.length || range.end.character > lines[range.end.line].length) continue;
      const from = starts[range.start.line] + range.start.character; const to = starts[range.end.line] + range.end.character;
      const word = text.slice(from, to);
      if (!word || excluded.some(span => from < span.to && to > span.from)) continue;
      // Ignore stale ranges from an earlier language-server revision.
      if (!diagnostic.message.toLowerCase().includes(word.toLowerCase())) continue;
      const issue = { id: String(++this.sequence), from, to, word, message: diagnostic.message };
      this.issues.set(issue.id, { issue, range, version: document.version, uri: document.uri.toString() });
    }
    await this.send({ type: 'spelling', version: document.version, issues: [...this.issues.values()].map(value => value.issue), available: this.available });
  }
  async suggestions(request: number, id: string, version: number) {
    try {
      const document = this.document(); const found = this.issues.get(id);
      if (this.busy() || !found || found.uri !== document.uri.toString() || version !== document.version || found.version !== version || document.getText(found.range) !== found.issue.word) throw new Error('The text changed. Request spelling suggestions again.');
      const fixes = await vscode.commands.executeCommand<Fix[]>('vscode.executeCodeActionProvider', document.uri, found.range, vscode.CodeActionKind.QuickFix.value, 50) ?? [];
      if (document.version !== version) throw new Error('The text changed. Request spelling suggestions again.');
      const choices = [];
      this.actions.clear();
      for (const fix of fixes) {
        const command = typeof fix.command === 'string' ? fix.command : fix.command?.command;
        const diagnostics = 'diagnostics' in fix ? fix.diagnostics : undefined;
        if (!diagnostics?.some(spellingDiagnostic) && !/^cspell\./i.test(command ?? '')) continue;
        if ('disabled' in fix && fix.disabled) continue;
        const key = `${++this.sequence}`;
        this.actions.set(key, { fix, uri: document.uri.toString(), version, range: found.range, word: found.issue.word });
        choices.push({ id: key, title: fix.title });
      }
      await this.send({ type: 'spellingActions', request, actions: choices });
    } catch (error) { await this.send({ type: 'spellingActions', request, actions: [], error: error instanceof Error ? error.message : 'Spelling suggestions are unavailable.' }); }
  }
  async apply(request: number, id: string, version: number) {
    try {
      const document = this.document(); const action = this.actions.get(id); this.actions.clear();
      if (this.busy() || !action || action.uri !== document.uri.toString() || action.version !== version || document.version !== version || document.getText(action.range) !== action.word) throw new Error('The text changed. Request spelling suggestions again.');
      const fix = action.fix;
      if ('edit' in fix && fix.edit && !await vscode.workspace.applyEdit(fix.edit)) throw new Error('The spelling correction could not be applied.');
      const command = typeof fix.command === 'string' ? fix as vscode.Command : fix.command;
      if (command) await vscode.commands.executeCommand(command.command, ...(command.arguments ?? []));
      await this.send({ type: 'spellingApplied', request }); await this.refresh();
    } catch (error) { await this.send({ type: 'spellingApplied', request, error: error instanceof Error ? error.message : 'The spelling action failed.' }); }
  }
}
