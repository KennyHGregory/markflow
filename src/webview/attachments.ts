import { EditorView, ViewPlugin } from '@codemirror/view';
import type { ClientMessage, HostMessage } from '../shared/protocol';
import { attachmentName, MAX_ATTACHMENT_BYTES, MAX_ATTACHMENT_FILES, MAX_ATTACHMENT_TOTAL, type AttachmentData } from '../shared/attachments';

export class AttachmentView {
  private view?: EditorView;
  private button?: HTMLButtonElement;
  private sequence = 0;
  private removeDropListeners?: () => void;
  private pending?: { request: number; from: number; to: number };
  constructor(private readonly send: (message: ClientMessage) => void, private readonly error: (text: string) => void, private readonly enabled: () => boolean) {}
  readonly extension = [
    EditorView.domEventHandlers({
      paste: (event, view) => {
        const files = Array.from(event.clipboardData?.files ?? []);
        if (!files.length) return false;
        event.preventDefault();
        void this.import(files, view.state.selection.main.from, view.state.selection.main.to);
        return true;
      }
    }),
    ViewPlugin.define(view => ({ destroy: () => { if (this.view === view) this.removeDropListeners?.(); } })),
    EditorView.updateListener.of(update => {
      if (this.pending && update.docChanged) {
        this.pending.from = update.changes.mapPos(this.pending.from, 1);
        this.pending.to = Math.max(this.pending.from, update.changes.mapPos(this.pending.to, -1));
      }
    })
  ];
  attach(view: EditorView, button: HTMLButtonElement | null) {
    this.removeDropListeners?.();
    this.view = view; this.button = button ?? undefined;
    button?.addEventListener('click', () => {
      if (!this.enabled() || this.pending) return;
      const range = view.state.selection.main;
      this.pending = { request: ++this.sequence, from: range.from, to: range.to };
      this.update(); this.send({ type: 'attachments', request: this.pending.request });
    });
    // VS Code starts its open-file drag overlay on dragenter. Capture file drags
    // before its window listeners, including events on widgets and note margins.
    const document = view.dom.ownerDocument;
    const handle = (event: DragEvent) => {
      const transfer = event.dataTransfer;
      if (!transfer || !(Array.from(transfer.types).includes('Files') || Array.from(transfer.items ?? []).some(item => item.kind === 'file') || transfer.files.length)) return;
      event.preventDefault(); event.stopPropagation();
      transfer.dropEffect = this.enabled() && !this.pending ? 'copy' : 'none';
      if (event.type !== 'drop') return;
      const files = Array.from(transfer.files);
      if (!files.length) { this.error('This drop did not provide readable files. Use Attach files to select them.'); return; }
      const position = event.target instanceof Node && view.contentDOM.contains(event.target)
        ? view.posAtCoords({ x: event.clientX, y: event.clientY }) ?? view.state.selection.main.head
        : view.state.selection.main.head;
      void this.import(files, position, position);
    };
    const types = ['dragenter', 'dragover', 'drop'] as const;
    for (const type of types) document.addEventListener(type, handle, true);
    this.removeDropListeners = () => { for (const type of types) document.removeEventListener(type, handle, true); };
    this.update();
  }
  update() { if (this.button) this.button.disabled = !this.enabled() || Boolean(this.pending); }
  private async import(files: File[], from: number, to: number) {
    if (!this.enabled() || this.pending) { this.error('Switch to an editing mode and finish the current operation before attaching files.'); return; }
    if (files.length > MAX_ATTACHMENT_FILES || files.some(file => file.size > MAX_ATTACHMENT_BYTES) || files.reduce((size, file) => size + file.size, 0) > MAX_ATTACHMENT_TOTAL) {
      this.error('Add at most 10 files, 10 MiB per file and 20 MiB total.'); return;
    }
    const pending = this.pending = { request: ++this.sequence, from, to }; this.update();
    try {
      const data: AttachmentData[] = [];
      for (const file of files) {
        const name = attachmentName(file.name || 'pasted-image.png');
        const encoded = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(',')[1]);
          reader.onerror = () => reject(new Error('The attachment could not be read.'));
          reader.readAsDataURL(file);
        });
        data.push({ name, data: encoded });
      }
      this.send({ type: 'attachments', request: pending.request, files: data });
    } catch (error) { this.pending = undefined; this.update(); this.error(String(error)); }
  }
  receive(message: Extract<HostMessage, { type: 'attachments' }>) {
    if (!this.pending || message.request !== this.pending.request || !this.view) return;
    const { from, to } = this.pending; this.pending = undefined; this.update();
    // Imports initiated in an editing mode can complete while Reading Mode is visible.
    if (message.markdown) {
      if (!this.enabled() && this.view.state.facet(EditorView.editable) === false) this.error('Files were saved. Resolve the current conflict, then add these links: ' + message.markdown);
      else {
        this.view.dispatch({ changes: { from, to, insert: message.markdown }, selection: { anchor: from + message.markdown.length }, userEvent: 'input.paste' });
        this.view.focus();
      }
    }
    if (message.error) this.error(message.error);
  }
}
