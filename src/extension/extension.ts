import * as vscode from 'vscode';
import { MarkFlowEditorProvider } from './MarkFlowEditorProvider';
import type { Mode } from '../shared/protocol';

export function activate(context: vscode.ExtensionContext) {
  const provider = new MarkFlowEditorProvider(context.extensionUri);
  context.subscriptions.push(provider);
  context.subscriptions.push(vscode.window.registerCustomEditorProvider('markflow.markdownEditor', provider, {
    webviewOptions: { retainContextWhenHidden: true }, supportsMultipleEditorsPerDocument: false
  }));
  const modes: Mode[] = ['livePreview', 'source', 'reading'];
  for (const [command, mode] of [
    ['markflow.cycleMode', undefined], ['markflow.setModeLivePreview', modes[0]],
    ['markflow.setModeSource', modes[1]], ['markflow.setModeReading', modes[2]]
  ] as const) context.subscriptions.push(vscode.commands.registerCommand(command, () => provider.setMode(mode)));
}
