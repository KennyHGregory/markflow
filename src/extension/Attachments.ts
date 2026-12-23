import { attachmentInsertion } from '../shared/embeds';
import * as vscode from 'vscode';
import path from 'node:path';
import { open } from 'node:fs/promises';
import { attachmentHref, wikiFileCandidate, MAX_ATTACHMENT_BYTES, MAX_ATTACHMENT_FILES, MAX_ATTACHMENT_TOTAL, type AttachmentData, type AttachmentLocation } from '../shared/attachments';
import { attachmentDestination, attachmentCompletionFiles, attachmentMatches, safeAttachmentPath, saveAttachment } from './attachmentStorage';

export class Attachments {
  private context(source: vscode.Uri) {
    if (!vscode.workspace.isTrusted) throw new Error('Trust this workspace before importing or opening attachments.');
    if (source.scheme !== 'file') throw new Error('Save this note to a local file before adding attachments.');
    const root = vscode.workspace.getWorkspaceFolder(source)?.uri.fsPath ?? path.dirname(source.fsPath);
    return { root };
  }
  async import(source: vscode.Uri, files?: AttachmentData[]): Promise<{ markdown: string; error?: string }> {
    const { root } = this.context(source);
    const config = vscode.workspace.getConfiguration('markflow', source);
    const directory = attachmentDestination(source.fsPath, root, config.get<AttachmentLocation>('attachments.location', 'subfolder'), config.get('attachments.subfolder', 'attachments'), config.get('attachments.folder', 'attachments'));
    await safeAttachmentPath(root, directory);
    const selected = files ? undefined : await vscode.window.showOpenDialog({ canSelectMany: true, canSelectFolders: false, openLabel: 'Attach files' });
    if (!files && !selected) return { markdown: '' };
    if ((files?.length ?? selected!.length) > MAX_ATTACHMENT_FILES) throw new Error('Add at most 10 attachments at a time.');
    const links: string[] = [];
    let total = 0;
    try {
      for (const file of files ?? selected!) {
        let name: string, bytes: Uint8Array;
        if ('data' in file) { name = file.name; bytes = Buffer.from(file.data, 'base64'); }
        else {
          if (file.scheme !== 'file') throw new Error('Choose local files to attach.');
          name = path.basename(file.fsPath);
          // Read through one handle with a fixed bound, even if the selected file grows.
          // eslint-disable-next-line security/detect-non-literal-fs-filename -- URI comes only from the host file picker.
          const handle = await open(file.fsPath, 'r');
          try {
            const info = await handle.stat();
            if (!info.isFile() || info.size > MAX_ATTACHMENT_BYTES || total + info.size > MAX_ATTACHMENT_TOTAL) throw new Error('Attachments are limited to 10 MiB per file and 20 MiB per import.');
            const buffer = Buffer.alloc(MAX_ATTACHMENT_BYTES + 1);
            let size = 0;
            while (size < buffer.length) {
              const result = await handle.read(buffer, size, buffer.length - size, null);
              if (!result.bytesRead) break;
              size += result.bytesRead;
            }
            if (size > MAX_ATTACHMENT_BYTES) throw new Error('Each attachment must be 10 MiB or smaller.');
            bytes = buffer.subarray(0, size);
          } finally { await handle.close(); }
        }
        total += bytes.byteLength;
        if (total > MAX_ATTACHMENT_TOTAL) throw new Error('Attachments are limited to 20 MiB per import.');
        // Recheck trust after the picker or asynchronous filesystem operations.
        this.context(source);
        const target = await saveAttachment(root, directory, name, bytes);
        links.push(attachmentInsertion(path.basename(target)));
      }
      return { markdown: links.join('\n') };
    } catch (error) { return { markdown: links.join('\n'), error: error instanceof Error ? error.message : 'Could not import attachments.' }; }
  }
  async index(source: vscode.Uri): Promise<{ names: string[]; paths: string[] }> {
    const { root } = this.context(source);
    const files = await attachmentCompletionFiles(root);
    return {
      names: [...new Set(files.map(file => path.basename(file)).filter(name => !/\.md$/i.test(name)))],
      paths: files.map(file => path.relative(root, file).split(path.sep).join('/')).sort((a, b) => a.localeCompare(b))
    };
  }
  async open(source: vscode.Uri, href: string): Promise<boolean> {
    const relative = attachmentHref(href) ?? wikiFileCandidate(href);
    if (!relative) return false;
    if (!attachmentHref(href) && (!vscode.workspace.isTrusted || source.scheme !== 'file')) return false;
    const { root } = this.context(source);
    let target = path.resolve(path.dirname(source.fsPath), relative);
    if (href.startsWith('#markflow-wiki=') && !relative.includes('/')) {
      const matches = await attachmentMatches(root, relative);
      if (!matches.length) {
        if (!attachmentHref(href)) return false;
        throw new Error(`Attachment “${relative}” was not found.`);
      }
      if (matches.length > 1) {
        const choice = await vscode.window.showQuickPick(matches.map(file => ({ label: path.relative(root, file), file })), { placeHolder: 'Choose the linked attachment' });
        if (!choice) return true;
        target = choice.file;
      } else target = matches[0];
    }
    await safeAttachmentPath(root, target);
    if ((await vscode.workspace.fs.stat(vscode.Uri.file(target))).type !== vscode.FileType.File) throw new Error('The attachment is not a file.');
    await vscode.commands.executeCommand('vscode.open', vscode.Uri.file(target));
    return true;
  }
}
