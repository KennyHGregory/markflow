import { hydrateEmbeds, setEmbedResources, disposeEmbed } from './embeds';
import { wikiCompletionAppearance } from './completionAppearance';
import { AttachmentView } from './attachments';
import { attachmentHref, wikiFileCandidate } from '../shared/attachments';
import { Compartment, EditorState, Transaction } from '@codemirror/state';
import { EditorView, drawSelection, keymap, lineNumbers } from '@codemirror/view';
import { defaultKeymap, indentWithTab, indentLess } from '@codemirror/commands';
import { markdown as markdownLanguage } from '@codemirror/lang-markdown';
import { defaultHighlightStyle, HighlightStyle, syntaxHighlighting, syntaxTree } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { GFM } from '@lezer/markdown';
import { frontmatter } from '../shared/frontmatter';
import { analyze } from '../shared/markdown';
import { normalize, replacement } from '../shared/text';
import { isMode, type ClientMessage, type HostMessage, type Mode, type Settings } from '../shared/protocol';
import { previewExtension, refresh } from './editor';
import { decorateReading, renderReading, renderInline } from './readingMode';
import './style.css';
import { FileTitle } from './fileTitle';
import { activateLink } from './linkActivation';
import { autocompletion, acceptCompletion } from '@codemirror/autocomplete';
import { wikiSyntax, wikiLink, wikiHref, indexedNote, noteHref, markdownLink, type NoteEntry } from '../shared/noteLinks';
import { noteCompletion } from './noteCompletion';
import { SpellingView, spellingState, spellingEffect, renderSpelling } from './spelling';

declare function acquireVsCodeApi(): { postMessage(message: ClientMessage): void; getState(): { draft?: string; mode?: Mode } | undefined; setState(value: unknown): void };
const api = acquireVsCodeApi();
const send = (message: ClientMessage) => api.postMessage(message);
const reading = document.querySelector<HTMLElement>('#reading')!;
const editor = document.querySelector<HTMLElement>('#editor')!;
reading.spellcheck = false;
const notice = document.querySelector<HTMLElement>('#notice')!;
const recover = document.querySelector<HTMLButtonElement>('#recover')!;
const saved = api.getState();
let mode: Mode = saved?.mode ?? 'livePreview';
let settings: Settings = { defaultMode: 'livePreview', lineNumbers: false };
let version = 0;
let ready = false;
let conflict = false;
let hostText = '';
let pending: { id: number; text: string } | undefined;
let sequence = 0;
const attachments = new AttachmentView(send, text => message(text), () => ready && !conflict && !renaming && mode !== 'reading');
const folded = new Set<number>();
const numbers = new Compartment();
const editable = new Compartment();
let queuedTitle: string | undefined;
let renaming = false;
let notes: NoteEntry[] = [];
let currentNote = '';
let hasNoteIndex = false;
let requestedLine: number | undefined;
let attachmentNames = new Set<string>();
let completionFiles: string[] = [];
let completionPaths = new Set<string>();
const noteExists = (href: string) => {
  const file = wikiFileCandidate(href);
  if (file) {
    if (!file.includes('/') && attachmentNames.has(file.normalize('NFC').toLowerCase())) return true;
    const parts = currentNote.split('/').slice(0, -1);
    for (const part of file.split('/')) {
      if (part === '..') { if (!parts.length) return false; parts.pop(); }
      else if (part && part !== '.') parts.push(part);
    }
    if (completionPaths.has(parts.join('/').normalize('NFC').toLowerCase())) return true;
  }
  return !hasNoteIndex || Boolean(indexedNote(notes, currentNote, href));
};
const fileTitle = new FileTitle(title => { queuedTitle = title; fileTitle.pending(); pump(); });
const spelling: SpellingView = new SpellingView(send, () => ({ version, clean: ready && !pending && !conflict && !renaming && view.state.doc.toString() === hostText }));
editor.before(fileTitle.element);
function persist() { api.setState({ mode, draft: view.state.doc.toString() === hostText ? undefined : view.state.doc.toString() }); }
function message(text: string, canRecover = false) {
  notice.hidden = false; notice.querySelector('span')!.textContent = text; recover.hidden = !canRecover;
}
function pump() {
  persist();
  if (!ready || pending || conflict) return;
  const text = view.state.doc.toString();
  if (text === hostText) {
    if (queuedTitle !== undefined && !renaming) {
      const title = queuedTitle; queuedTitle = undefined; renaming = true;
      view.dispatch({ effects: editable.reconfigure(EditorView.editable.of(false)) });
      if (mode === 'reading') render();
      send({ type: 'rename', title });
    }
    return;
  }
  if (renaming) return;
  pending = { id: ++sequence, text };
  send({ type: 'edit', text, version, id: pending.id });
}
function open(href: string) { send({ type: 'openLink', href }); }
function toggleTask(line: number) {
  if (conflict || !ready || renaming) return;
  const task = analyze(view.state.doc.toString()).tasks.find(task => task.line === line);
  if (!task) return;
  const from = view.state.doc.line(line + 1).from + task.from + 1;
  view.dispatch({ changes: { from, to: from + 1, insert: task.checked ? ' ' : 'x' } });
}
function render() {
  for (const element of reading.querySelectorAll<HTMLElement>('.mf-embed')) disposeEmbed(element);
  reading.innerHTML = renderReading(view.state.doc.toString());
  hydrateEmbeds(reading, open, key => {
    const from = view.state.doc.toString().indexOf(key);
    if (from < 0) return;
    setMode('livePreview');
    view.dispatch({ selection: { anchor: from }, scrollIntoView: true });
    view.focus();
  });
  decorateReading(reading, view.state.doc.toString(), folded, toggleFold, toggleTask, noteExists);
  for (const input of reading.querySelectorAll<HTMLInputElement>('li input[type="checkbox"]')) input.disabled = conflict || !ready || renaming;
}
function toggleFold(line: number) {
  if (folded.has(line)) folded.delete(line); else folded.add(line);
  view.dispatch({ effects: refresh.of() });
  if (mode === 'reading') render();
}
const view: EditorView = new EditorView({
  parent: editor,
  state: EditorState.create({ doc: saved?.draft ?? '', extensions: [
    markdownLanguage({ extensions: [GFM, wikiSyntax] }), syntaxHighlighting(HighlightStyle.define([
      ...defaultHighlightStyle.specs.filter(spec => spec.tag !== tags.heading && spec.tag !== tags.link && spec.tag !== tags.url),
      { tag: tags.heading, class: 'mf-heading-token' },
      { tag: tags.link, class: 'mf-link-token' },
      { tag: tags.url, class: 'mf-url-token' }
    ])), drawSelection(), EditorView.lineWrapping,
    numbers.of([]), editable.of(EditorView.editable.of(false)),
    spellingState,
    autocompletion({ ...wikiCompletionAppearance, override: [noteCompletion(() => notes, () => currentNote, () => completionFiles)], interactionDelay: 0 }),
    keymap.of([
      { key: 'Tab', run: acceptCompletion },
      { key: 'Mod-.', run: view => spelling.atCursor(view) },
      { key: 'Mod-z', run: () => { if (!pending && !conflict) send({ type: 'undo' }); return true; } },
      { key: 'Mod-Shift-z', run: () => { if (!pending && !conflict) send({ type: 'redo' }); return true; } },
      { key: 'Mod-y', run: () => { if (!pending && !conflict) send({ type: 'redo' }); return true; } },
      indentWithTab, { key: 'Shift-Tab', run: indentLess }, ...defaultKeymap
    ]),
    attachments.extension,
    EditorView.domEventHandlers({ mousedown(event, view) {
      if (event.button !== 0 || !(event.ctrlKey || event.metaKey)) return false;
      // Rendered anchors handle activation on click; source syntax uses this path.
      if (event.target instanceof Element && event.target.closest('a')) return false;
      const position = view.posAtCoords({ x: event.clientX, y: event.clientY });
      if (position === null) return false;
      let node = syntaxTree(view.state).resolveInner(position, -1);
      while (node.parent && node.name !== 'Link' && node.name !== 'URL' && node.name !== 'WikiLink') node = node.parent;
      if (node.name === 'WikiLink') { const link = wikiLink(view.state.doc.sliceString(node.from, node.to)); if (link) { open(wikiHref(link.target)); return true; } }
      if (node.name === 'URL') {
        const raw = view.state.doc.sliceString(node.from, node.to);
        const href = raw.startsWith('<') && raw.endsWith('>') ? raw.slice(1, -1) : raw;
        if (/^https?:\/\//.test(href) || noteHref(href) || attachmentHref(href)) { open(href); return true; }
      }
      if (node.name !== 'Link') return false;
      const link = markdownLink(node, view.state.doc.toString());
      if (!link || (!/^https?:\/\//.test(link.href) && !noteHref(link.href) && !attachmentHref(link.href))) return false;
      open(link.href); return true;
    } }),
    previewExtension({ mode: () => mode, folded: () => folded, toggleFold, toggleTask, open, noteExists, renderTableCell: (text, from, state) => renderSpelling(text, from, state, raw => renderInline(raw.replace(/\\\|/g, '|'))), renderBlock: (text, from, state) => renderSpelling(text, from, state, renderReading), renderInline: (text, from, state) => renderSpelling(text, from, state, renderInline) }),
    EditorView.updateListener.of(update => {
      if (!update.docChanged) return;
      spelling.close();
      if (!update.transactions.every(transaction => transaction.annotation(Transaction.remote))) pump();
      if (mode === 'reading') render();
    })
  ] })
});
spelling.attach(view);
attachments.attach(view, document.querySelector<HTMLButtonElement>('#attach-files'));
function setMode(next: Mode) {
  mode = next;
  spelling.setMode(mode);
  attachments.update();
  fileTitle.mode(mode);
  view.dom.dataset.mode = mode;
  editor.hidden = mode === 'reading'; reading.hidden = mode !== 'reading';
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-mode]')) button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
  view.dispatch({ effects: [refresh.of(), spellingEffect.of({ enabled: mode !== 'reading' })] });
  if (mode === 'reading') render();
  persist();
}
function load(text: string) {
  const change = replacement(view.state.doc.toString(), text);
  if (change.from !== change.to || change.insert) view.dispatch({ changes: change, annotations: Transaction.remote.of(true) });
}
function revealRequestedLine() {
  if (!ready || requestedLine === undefined) return;
  const number = Math.max(0, Math.min(requestedLine, view.state.doc.lines - 1)); requestedLine = undefined;
  folded.clear();
  view.dispatch({ selection: { anchor: view.state.doc.line(number + 1).from }, effects: refresh.of(), scrollIntoView: mode !== 'reading' });
  if (mode === 'reading') {
    render(); reading.querySelector<HTMLElement>(`[data-line="${number}"]`)?.scrollIntoView({ block: 'center' });
  } else view.focus();
}
function markConflict() {
  conflict = true;
  attachments.update();
  view.dispatch({ effects: editable.reconfigure(EditorView.editable.of(false)) });
  message('The document changed elsewhere. Save your local draft in a separate editor before loading the current file.', true);
  if (mode === 'reading') render();
  persist();
}
recover.addEventListener('click', () => send({ type: 'saveDraft', text: view.state.doc.toString() }));
const readingLink = (event: MouseEvent) => {
  const link = (event.target as Element).closest('a');
  if (link) activateLink(event, link.getAttribute('href') ?? '', open);
};
reading.addEventListener('mousedown', readingLink);
reading.addEventListener('click', readingLink);
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-mode]')) button.addEventListener('click', () => { if (isMode(button.dataset.mode)) setMode(button.dataset.mode); });
document.querySelector<HTMLInputElement>('#line-numbers')!.addEventListener('change', event => send({ type: 'lineNumbers', value: (event.target as HTMLInputElement).checked }));
window.addEventListener('message', (event: MessageEvent<HostMessage>) => {
  const data = event.data;
  if (data.type === 'embeds') {
    setEmbedResources(data.entries); view.dispatch({ effects: refresh.of() }); if (mode === 'reading') render();
  } else if (data.type === 'attachmentIndex') {
    completionFiles = data.paths ?? data.names;
    completionPaths = new Set(completionFiles.map(path => path.normalize('NFC').toLowerCase()));
    attachmentNames = new Set(data.names.map(name => name.normalize('NFC').toLowerCase()));
    view.dispatch({ effects: refresh.of() }); if (mode === 'reading') render();
  } else if (data.type === 'attachments') {
    attachments.receive(data);
  } else if (data.type === 'spelling' || data.type === 'spellingActions' || data.type === 'spellingApplied') {
    spelling.receive(data);
  } else if (data.type === 'noteIndex') {
    notes = data.entries; currentNote = data.current; hasNoteIndex = true;
    view.dispatch({ effects: refresh.of() }); if (mode === 'reading') render();
  } else if (data.type === 'revealLine') {
    requestedLine = data.line; revealRequestedLine();
  } else if (data.type === 'documentInfo') {
    if (!currentNote) currentNote = data.name;
    renaming = false; attachments.update(); fileTitle.finished(); fileTitle.update(data.name, data.canRename, data.error); fileTitle.mode(mode);
    view.dispatch({ effects: editable.reconfigure(EditorView.editable.of(ready && !conflict)) });
    if (mode === 'reading') render();
  } else if (data.type === 'settings') {
    settings = data.settings;
    view.dispatch({ effects: numbers.reconfigure(settings.lineNumbers ? lineNumbers() : []) });
    document.querySelector<HTMLInputElement>('#line-numbers')!.checked = settings.lineNumbers;
    if (!ready && !saved?.mode) setMode(settings.defaultMode);
  } else if (data.type === 'mode') {
    const modes: Mode[] = ['livePreview', 'source', 'reading'];
    setMode(isMode(data.mode) ? data.mode : modes[(modes.indexOf(mode) + 1) % modes.length]);
  } else if (data.type === 'snapshot') {
    const text = normalize(data.text);
    if (!ready) {
      ready = true; hostText = text; version = data.version;
      if (saved?.draft !== undefined && saved.draft !== text) { markConflict(); return; }
      load(text);
      const properties = frontmatter(text);
      view.dispatch({ effects: editable.reconfigure(EditorView.editable.of(true)), ...(properties ? { selection: { anchor: Math.min(properties.to + 1, view.state.doc.length) } } : {}) });
    } else if (data.ack !== undefined && pending?.id === data.ack) {
      const sent = pending.text; pending = undefined; version = data.version; hostText = text;
      if (!data.accepted || sent !== text) { markConflict(); return; }
      pump();
    } else {
      // Dirty/save notifications can repeat a snapshot while local typing is queued.
      // A delayed document-change event can also echo the in-flight edit before its ack.
      // Neither is an external change, and neither should replace the newer local draft.
      if (data.ack !== undefined || data.version < version) return;
      if (text === hostText && data.version === version) return;
      if (pending && text === pending.text) return;
      const dirty = pending !== undefined || view.state.doc.toString() !== hostText;
      hostText = text; version = data.version;
      if (dirty && view.state.doc.toString() !== text) { markConflict(); return; }
      if (!conflict) load(text);
    }
    attachments.update(); persist(); if (mode === 'reading') render(); revealRequestedLine();
  } else if (data.type === 'draftSaved') {
    conflict = false; pending = undefined; load(hostText);
    view.dispatch({ effects: editable.reconfigure(EditorView.editable.of(true)) });
    notice.hidden = true; attachments.update(); persist(); if (mode === 'reading') render();
  } else if (data.type === 'error') message(data.message, conflict);
});
setMode(mode);
send({ type: 'ready' });
