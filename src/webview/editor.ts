import { highlightCode } from './codeCards';
import { TableWidget, focusTable } from './tableEditing';
import { parseTable } from '../shared/tables';
import { wikiEmbed, markdownImage, type EmbedReference } from '../shared/embeds';
import { createEmbed, embedResource, disposeEmbed, hydrateEmbeds } from './embeds';
import { attachmentHref } from '../shared/attachments';
import { EditorState, EditorSelection, Prec, StateEffect, StateField, type Extension } from '@codemirror/state';
import { Decoration, EditorView, WidgetType, keymap, type DecorationSet } from '@codemirror/view';
import { syntaxTree } from '@codemirror/language';
import { analyze } from '../shared/markdown';
import type { Mode } from '../shared/protocol';
import { frontmatter } from '../shared/frontmatter';
import type { Frontmatter } from '../shared/frontmatter';
import { propertiesCard } from './properties';
import { renderInline, renderReading, decorateReading, decorateNoteAnchors } from './readingMode';
import { activateLink } from './linkActivation';
import { wikiLink, wikiHref, noteHref, markdownLink } from '../shared/noteLinks';

export const refresh = StateEffect.define<void>();
class PropertiesWidget extends WidgetType {
  constructor(readonly properties: Frontmatter) { super(); }
  toDOM(view: EditorView) {
    return propertiesCard(this.properties, () => { view.dispatch({ selection: { anchor: 0 }, scrollIntoView: true }); view.focus(); });
  }
  ignoreEvent() { return true; }
}
class InlinePreviewWidget extends WidgetType {
  constructor(readonly html: string, readonly from: number, readonly open: (href: string) => void, readonly block = false, readonly noteExists?: (href: string) => boolean) { super(); }
  toDOM(view: EditorView) {
    const element = document.createElement(this.block ? 'div' : 'span');
    element.className = 'inline-preview'; element.innerHTML = this.html;
    decorateNoteAnchors(element, this.noteExists);
    hydrateEmbeds(element, this.open);
    element.addEventListener('mousedown', event => {
      if (!(event instanceof MouseEvent)) return;
      const link = (event.target as Element).closest('a');
      if (link) activateLink(event, link.getAttribute('href') ?? '', this.open);
    });
    element.addEventListener('click', event => {
      if (!(event instanceof MouseEvent)) return;
      const link = (event.target as Element).closest('a');
      if (link) activateLink(event, link.getAttribute('href') ?? '', this.open);
      else { view.dispatch({ selection: { anchor: this.from }, scrollIntoView: true }); view.focus(); }
    });
    return element;
  }
  ignoreEvent() { return true; }
}
class BlockPreviewWidget extends WidgetType {
  constructor(readonly html: string, readonly raw: string, readonly from: number, readonly line: number, readonly actions: EditorActions) { super(); }
  toDOM(view: EditorView) {
    const root = document.createElement('div'); root.className = 'block-preview'; root.innerHTML = this.html;
    const edit = () => { view.dispatch({ selection: { anchor: this.from }, scrollIntoView: true }); view.focus(); };
    const folded = new Set([...this.actions.folded()].map(line => line - this.line));
    decorateReading(root, this.raw, folded, line => this.actions.toggleFold(line + this.line), line => this.actions.toggleTask(line + this.line), this.actions.noteExists);
    hydrateEmbeds(root, this.actions.open, edit);
    root.addEventListener('mousedown', event => {
      const link = (event.target as Element).closest('a');
      if (link) activateLink(event, link.getAttribute('href') ?? '', this.actions.open);
    });
    root.addEventListener('click', event => {
      const target = event.target as Element;
      const link = target.closest('a');
      if (link) activateLink(event, link.getAttribute('href') ?? '', this.actions.open);
      else if (!target.closest('button,input,audio,video,select,.mf-embed')) edit();
    });
    return root;
  }
  destroy(dom: HTMLElement) { for (const embed of dom.querySelectorAll<HTMLElement>('.mf-embed')) disposeEmbed(embed); }
  ignoreEvent() { return true; }
}
class EmbedWidget extends WidgetType {
  readonly resource;
  constructor(readonly ref: EmbedReference, readonly from: number, readonly open: (href: string) => void) { super(); this.resource = embedResource(ref.key); }
  eq(other: EmbedWidget) { return this.ref.key === other.ref.key && this.resource === other.resource && this.from === other.from; }
  toDOM(view: EditorView) { return createEmbed(this.ref, this.open, () => { view.dispatch({ selection: { anchor: this.from }, scrollIntoView: true }); view.focus(); }, this.resource); }
  destroy(dom: HTMLElement) { disposeEmbed(dom); }
  ignoreEvent() { return true; }
}
class ButtonWidget extends WidgetType {
  constructor(readonly label: string, readonly collapsed: boolean, readonly click: () => void) { super(); }
  toDOM() {
    const button = document.createElement('button');
    button.className = 'fold-button';
    button.setAttribute('aria-label', `${this.collapsed ? 'Expand' : 'Collapse'} ${this.label}`);
    button.setAttribute('aria-expanded', String(!this.collapsed));
    button.addEventListener('mousedown', event => event.preventDefault());
    button.addEventListener('click', this.click);
    return button;
  }
  ignoreEvent() { return true; }
}
class BulletWidget extends WidgetType {
  constructor(readonly from: number) { super(); }
  toDOM(view: EditorView) {
    const bullet = document.createElement('span'); bullet.className = 'list-bullet'; bullet.setAttribute('aria-hidden', 'true');
    bullet.addEventListener('mousedown', event => event.preventDefault());
    bullet.addEventListener('click', () => { view.dispatch({ selection: { anchor: this.from } }); view.focus(); });
    return bullet;
  }
  ignoreEvent() { return true; }
}
class ListGuidesWidget extends WidgetType {
  constructor(readonly depth: number) { super(); }
  toDOM() {
    const guides = document.createElement('span'); guides.className = 'list-guides'; guides.setAttribute('aria-hidden', 'true');
    for (let level = 0; level < this.depth; level++) {
      const guide = document.createElement('span'); guide.style.left = `calc(4px + ${level * 2 + .5}em)`; guides.append(guide);
    }
    return guides;
  }
}
class TaskWidget extends WidgetType {
  constructor(readonly checked: boolean, readonly toggle: () => void) { super(); }
  toDOM() {
    const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.checked = this.checked;
    checkbox.setAttribute('aria-label', 'Toggle task');
    checkbox.addEventListener('mousedown', event => event.preventDefault());
    checkbox.addEventListener('click', this.toggle); return checkbox;
  }
  ignoreEvent() { return true; }
}
class ExternalLinkWidget extends WidgetType {
  toDOM() { const icon = document.createElement('span'); icon.className = 'external-link-icon'; icon.textContent = '↗'; icon.setAttribute('aria-hidden', 'true'); return icon; }
}
class LinkWidget extends WidgetType {
  constructor(readonly label: string, readonly href: string, readonly open: (href: string) => void, readonly noteExists?: (href: string) => boolean, readonly html?: string) { super(); }
  toDOM() {
    const link = document.createElement('a'); link.href = this.href;
    const label = document.createElement('span');
    if (this.href.startsWith('#markflow-wiki=')) label.textContent = this.label;
    else label.innerHTML = this.html ?? renderInline(this.label);
    // A link label may contain formatting, but must not contain nested anchors.
    for (const nested of label.querySelectorAll('a')) nested.replaceWith(...nested.childNodes);
    link.append(...label.childNodes);
    link.title = this.href;
    if (noteHref(this.href)) { link.classList.add('note-link'); link.classList.toggle('note-link-missing', this.noteExists ? !this.noteExists(this.href) : false); }
    link.addEventListener('mousedown', event => { event.preventDefault(); activateLink(event, this.href, this.open); });
    link.addEventListener('click', event => activateLink(event, this.href, this.open)); return link;
  }
  ignoreEvent() { return true; }
}

export interface EditorActions {
  mode: () => Mode;
  folded: () => Set<number>;
  toggleFold: (line: number) => void;
  toggleTask: (line: number) => void;
  open: (href: string) => void;
  noteExists?: (href: string) => boolean;
  renderTableCell?: (text: string, from: number, state: EditorState) => string;
  renderBlock?: (text: string, from: number, state: EditorState) => string;
  renderInline?: (text: string, from: number, state: EditorState) => string;
}

export function previewExtension(actions: EditorActions): Extension {
  function build(state: EditorState): DecorationSet {
    if (actions.mode() === 'reading') return Decoration.none;
    const text = state.doc.toString();
    const model = analyze(text);
    const properties = frontmatter(text);
    const decorations: { from: number; to: number; decoration: Decoration }[] = [];
    const add = (from: number, to: number, decoration: Decoration) => decorations.push({ from, to, decoration });
    if (actions.mode() === 'source') {
      const muted = (from: number, to: number) => add(from, to, Decoration.mark({ class: 'source-marker' }));
      for (const item of model.lists) {
        const from = state.doc.line(item.line + 1).from + item.indent;
        muted(from, from + item.marker.length);
      }
      for (const task of model.tasks) {
        const from = state.doc.line(task.line + 1).from + task.from;
        muted(from, from + 3);
      }
      syntaxTree(state).iterate({ enter(node) {
        if (properties && node.name !== 'Document' && node.from < properties.to) return false;
        if (/^ATXHeading[1-6]$/.test(node.name)) {
          const line = state.doc.lineAt(node.from);
          add(line.from, line.from, Decoration.line({ class: `heading heading-${node.name.slice(-1)}` }));
        }
        if (node.name === 'Table') {
          for (let number = state.doc.lineAt(node.from).number; number <= state.doc.lineAt(node.to).number; number++) {
            const row = state.doc.line(number); add(row.from, row.from, Decoration.line({ class: 'source-table-line' }));
          }
        }
        if (node.name === 'CodeInfo') add(node.from, node.to, Decoration.mark({ class: 'code-fence-info' }));
        if (['HeaderMark', 'EmphasisMark', 'CodeMark', 'StrikethroughMark'].includes(node.name)) muted(node.from, node.to);
        if (node.name === 'WikiLink') { muted(node.from, node.from + 2); muted(node.to - 2, node.to); }
      } });
      return Decoration.set(decorations.map(item => item.decoration.range(item.from, item.to)), true);
    }
    const hidden = model.folds.filter(fold => actions.folded().has(fold.line));
    const hiddenLine = (line: number) => hidden.some(fold => line > fold.line && line < fold.end);
    const active = (from: number, to: number) => state.selection.ranges.some(range => range.empty ? range.head >= from && range.head <= to : range.from < to && range.to > from);
    const blocks: { from: number; to: number }[] = [];
    syntaxTree(state).iterate({ enter(node) {
      if (properties && node.name !== 'Document' && node.from < properties.to) return false;
      if (!['Table', 'Blockquote', 'FencedCode', 'CodeBlock', 'HorizontalRule'].includes(node.name)) return;
      // A quote owns its nested blocks; list-contained blocks keep their source
      // until list-wide preview supports those layouts without overlapping ranges.
      if (node.node.parent?.name !== 'Document') return;
      const first = state.doc.lineAt(node.from);
      const to = state.doc.lineAt(node.to).to;
      if (hiddenLine(first.number - 1) || (node.name !== 'Table' && active(first.from, to))) return false;
      const raw = state.doc.sliceString(first.from, to);
      if (node.name === 'Table') {
        const table = parseTable(raw);
        if (table) {
          const html = table.rows.map(cells => Array.from({ length: table.align.length }, (_, column) => {
            const cell = cells[column];
            return cell ? actions.renderTableCell?.(cell.text, first.from + cell.from, state) ?? renderInline(cell.text.replace(/\\\|/g, '|')) : '';
          }));
          blocks.push({ from: first.from, to });
          add(first.from, to, Decoration.replace({ block: true, widget: new TableWidget(raw, first.from, html, state.facet(EditorView.editable), actions) }));
          return false;
        }
      }
      blocks.push({ from: first.from, to });
      add(first.from, to, Decoration.replace({ block: true, widget: new BlockPreviewWidget(actions.renderBlock?.(raw, first.from, state) ?? renderReading(raw), raw, first.from, first.number - 1, actions) }));
      return false;
    } });
    const inBlock = (position: number) => blocks.some(block => position >= block.from && position < block.to);
    const prefixActive = (item: typeof model.lists[number]) => {
      const line = state.doc.line(item.line + 1);
      const task = model.tasks.find(task => task.line === item.line);
      return active(line.from, line.from + (task ? task.from + 3 : item.indent + item.marker.length));
    };
    const listDepths = new Map<number, number>();
    for (const item of model.lists) {
      for (let number = item.line; number < item.end; number++) listDepths.set(number, Math.max(listDepths.get(number) ?? 0, item.depth));
      if (hiddenLine(item.line) || inBlock(state.doc.line(item.line + 1).from)) continue;
      const line = state.doc.line(item.line + 1);
      add(line.from, line.from, Decoration.line({ class: 'list-line', attributes: { style: `--mf-list-indent: ${item.depth * 2}em; padding-left: calc(4px + var(--mf-list-indent))` } }));
      if (item.indent) add(line.from, line.from + item.indent, Decoration.replace({}));
      if (!prefixActive(item)) {
        const from = line.from + item.indent;
        if (item.task) add(from, from + item.marker.length + 1, Decoration.replace({}));
        else if (/^[-+*]$/.test(item.marker)) add(from, from + item.marker.length, Decoration.replace({ widget: new BulletWidget(from) }));
      }
      if (/^\d/.test(item.marker) || (!item.task && prefixActive(item))) add(line.from + item.indent, line.from + item.indent + item.marker.length, Decoration.mark({ class: 'list-marker' }));
    }
    for (const [number, depth] of listDepths) {
      if (!depth || hiddenLine(number) || inBlock(state.doc.line(number + 1).from)) continue;
      const line = state.doc.line(number + 1);
      add(line.from, line.from, Decoration.widget({ widget: new ListGuidesWidget(depth), side: -1 }));
    }
    if (properties && !active(0, properties.to)) add(0, properties.to, Decoration.replace({ block: true, widget: new PropertiesWidget(properties) }));
    for (const fold of model.folds) {
      if (hiddenLine(fold.line) || inBlock(state.doc.line(fold.line + 1).from)) continue;
      const line = state.doc.line(fold.line + 1);
      add(line.from, line.from, Decoration.widget({ widget: new ButtonWidget(fold.kind, actions.folded().has(fold.line), () => actions.toggleFold(fold.line)), side: -1 }));
      if (actions.folded().has(fold.line)) {
        const end = state.doc.line(Math.min(fold.end, state.doc.lines)).to;
        if (end > line.to) add(line.to, end, Decoration.replace({}));
      }
    }
    for (const task of model.tasks) {
      if (hiddenLine(task.line) || inBlock(state.doc.line(task.line + 1).from)) continue;
      const line = state.doc.line(task.line + 1);
      if (task.checked) add(line.from, line.from, Decoration.line({ class: 'task-done' }));
      const prefix = active(line.from, line.from + task.from + 3);
      if (!prefix) add(line.from + task.from, line.from + task.from + 3, Decoration.replace({ widget: new TaskWidget(task.checked, () => actions.toggleTask(task.line)) }));
      else add(line.from + task.from, line.from + task.from + 3, Decoration.mark({ class: 'task-source-marker' }));
    }
    syntaxTree(state).iterate({ enter(node) {
      if (node.name !== 'Document' && properties && node.from < properties.to) return false;
      const line = state.doc.lineAt(node.from);
      if (hiddenLine(line.number - 1) || (node.name !== 'Document' && inBlock(node.from))) return false;
      if ((node.name === 'FencedCode' || node.name === 'CodeBlock') && node.node.parent?.name === 'Document') {
        const last = state.doc.lineAt(node.to);
        for (let number = line.number; number <= last.number; number++) {
          const current = state.doc.line(number);
          const classes = ['code-edit-line', 'code-token-colors', ...(number === line.number ? ['code-edit-start'] : []), ...(number === last.number ? ['code-edit-end'] : [])];
          add(current.from, current.from, Decoration.line({ class: classes.join(' ') }));
        }
        const info = node.node.getChild('CodeInfo');
        if (info) add(info.from, info.to, Decoration.mark({ class: 'code-fence-info' }));
        for (const mark of node.node.getChildren('CodeMark')) add(mark.from, mark.to, Decoration.mark({ class: 'code-fence-marker' }));
        const body = node.node.getChild('CodeText');
        if (body && info) highlightCode(state.doc.sliceString(body.from, body.to), state.doc.sliceString(info.from, info.to), (from, to, classes) => {
          add(body.from + from, body.from + to, Decoration.mark({ class: classes }));
        });
        // These are real editable document lines. Keep all fence characters and
        // code literal; Markdown's inline decorations must not enter the block.
        return false;
      }
      if (node.name === 'WikiEmbed' || node.name === 'Image') {
        const raw = state.doc.sliceString(node.from, node.to);
        const url = node.node.getChild('URL');
        const ref = node.name === 'WikiEmbed' ? wikiEmbed(raw) : url ? markdownImage(raw, state.doc.sliceString(url.from, url.to).replace(/^<|>$/g, ''), raw.slice(2, raw.indexOf(']'))) : undefined;
        const focused = active(node.from, node.to) || state.selection.ranges.some(range => range.head === node.from || range.head === node.to);
        if (ref && !focused) add(node.from, node.to, Decoration.replace({ block: node.from === line.from && node.to === line.to, widget: new EmbedWidget(ref, node.from, actions.open) }));
        return false;
      }
      if (node.name === 'WikiLink') {
        const link = wikiLink(state.doc.sliceString(node.from, node.to));
        if (!link) return false;
        if (!active(node.from, node.to)) add(node.from, node.to, Decoration.replace({ widget: new LinkWidget(link.label, wikiHref(link.target), actions.open, actions.noteExists) }));
        else {
          add(node.from, node.to, Decoration.mark({ class: 'mf-link-token' }));
          add(node.from, node.from + 2, Decoration.mark({ class: 'md-link-marker' }));
          add(node.to - 2, node.to, Decoration.mark({ class: 'md-link-marker' }));
        }
        return false;
      }
      if (node.name === 'Paragraph' && node.node.parent?.name === 'Document') {
        for (let number = line.number; number <= state.doc.lineAt(node.to).number; number++) {
          const current = state.doc.line(number);
          if (!active(current.from, current.to) && /==|<\/?(?:u|span|small|sub|sup|kbd|br)\b/i.test(current.text)) {
            add(current.from, current.to, Decoration.replace({ widget: new InlinePreviewWidget(actions.renderInline?.(current.text, current.from, state) ?? renderInline(current.text), current.from, actions.open, false, actions.noteExists) }));
          }
        }
        // Do not overlap the whole-line replacements with nested inline decorations.
        if (/==|<\/?(?:u|span|small|sub|sup|kbd|br)\b/i.test(state.doc.sliceString(node.from, node.to))) return false;
      }
      if (node.name === 'HTMLBlock' && !active(node.from, node.to)) {
        add(node.from, node.to, Decoration.replace({ block: true, widget: new InlinePreviewWidget(renderReading(state.doc.sliceString(node.from, node.to)), node.from, actions.open, true, actions.noteExists) }));
        return false;
      }
      if (/^ATXHeading[1-6]$/.test(node.name)) add(line.from, line.from, Decoration.line({ class: `heading heading-${node.name.slice(-1)}` }));
      if (node.name === 'LinkMark') add(node.from, node.to, Decoration.mark({ class: 'md-link-marker' }));
      if (node.name === 'Link' && active(node.from, node.to) && /^\[[^\]]+\]\(https?:\/\/[^\s)]+\)$/.test(state.doc.sliceString(node.from, node.to))) {
        add(node.to, node.to, Decoration.widget({ widget: new ExternalLinkWidget(), side: 1 }));
      }
      if (node.name === 'CodeInfo') { add(node.from, node.to, Decoration.mark({ class: 'code-fence-info' })); return; }
      if (node.name === 'HeaderMark') {
        if (!active(line.from, line.to)) add(node.from, Math.min(node.to + 1, line.to), Decoration.replace({}));
        return;
      }
      if (node.name === 'EmphasisMark' || node.name === 'CodeMark' || node.name === 'StrikethroughMark') {
        const parent = node.node.parent!;
        if (!active(parent.from, parent.to)) add(node.from, node.to, Decoration.replace({}));
        return;
      }
      if (node.name === 'StrongEmphasis' || node.name === 'Emphasis' || node.name === 'InlineCode' || node.name === 'Strikethrough') {
        const classes: Record<string, string> = { StrongEmphasis: 'md-bold', Emphasis: 'md-italic', InlineCode: 'md-code', Strikethrough: 'md-strike' };
        add(node.from, node.to, Decoration.mark({ class: classes[node.name] }));
        return;
      }
      if (node.name === 'URL' && node.node.parent?.name === 'Link' && active(node.node.parent.from, node.node.parent.to)) return;
      if (active(node.from, node.to)) return;
      if (node.name === 'URL') {
        const href = state.doc.sliceString(node.from, node.to);
        if (/^https?:\/\//.test(href)) { add(node.from, node.to, Decoration.replace({ widget: new LinkWidget(href, href, actions.open) })); return false; }
      } else if (node.name === 'Escape') {
        add(node.from, node.to, Decoration.replace({ widget: new InlinePreviewWidget(renderInline(state.doc.sliceString(node.from, node.to)), node.from, actions.open) }));
      } else if (node.name === 'Link') {
        const link = markdownLink(node.node, text);
        if (link && (/^https?:\/\//.test(link.href) || noteHref(link.href) || attachmentHref(link.href))) { add(node.from, node.to, Decoration.replace({ widget: new LinkWidget(link.label, link.href, actions.open, actions.noteExists, actions.renderInline?.(link.label, link.labelFrom, state)) })); return false; }
      }
    } });
    return Decoration.set(decorations.map(item => item.decoration.range(item.from, item.to)), true);
  }
  const field = StateField.define<DecorationSet>({
    create: build,
    update(value, transaction) {
      if (transaction.docChanged) {
        const folded = actions.folded();
        const mapped = [...folded].map(line => transaction.state.doc.lineAt(transaction.changes.mapPos(transaction.startState.doc.line(Math.min(line + 1, transaction.startState.doc.lines)).from)).number - 1);
        folded.clear();
        for (const line of mapped) folded.add(line);
      }
      return transaction.docChanged || transaction.selection || transaction.reconfigured || transaction.effects.some(effect => effect.is(refresh)) ? build(transaction.state) : value;
    },
    provide: field => [EditorView.decorations.from(field), EditorView.atomicRanges.of(view => view.state.field(field).update({ filter: (_from, _to, decoration) => decoration.spec.widget instanceof TableWidget }))]
  });
  const enterPreviewBlock = (view: EditorView, forward: boolean, extend = false): boolean => {
    if (actions.mode() !== 'livePreview' || view.state.selection.ranges.length !== 1) return false;
    const range = view.state.selection.main;
    if (!extend && !range.empty) return false;
    const line = view.state.doc.lineAt(range.head);
    const number = line.number + (forward ? 1 : -1);
    if (number < 1 || number > view.state.doc.lines) return false;
    const next = view.state.doc.line(number);
    let embed: { from: number; to: number } | undefined;
    view.state.field(field).between(next.from, next.to, (from, to, decoration) => {
      if ((decoration.spec.widget instanceof EmbedWidget || decoration.spec.widget instanceof BlockPreviewWidget || decoration.spec.widget instanceof TableWidget) && !view.state.doc.sliceString(next.from, from).trim()) embed = { from, to };
    });
    if (!embed && !extend && view.dom.querySelector('.table-preview')) {
      const moved = view.moveVertically(range, forward);
      let crossed: { from: number; to: number; table: boolean } | undefined;
      view.state.field(field).between(Math.min(range.head, moved.head), Math.max(range.head, moved.head), (from, to, decoration) => {
        const widget = decoration.spec.widget;
        if (!(widget instanceof TableWidget || widget instanceof BlockPreviewWidget || widget instanceof EmbedWidget)) return;
        if (!crossed || (forward ? from < crossed.from : to > crossed.to)) crossed = { from, to, table: widget instanceof TableWidget };
      });
      if (crossed?.table) {
        const root = view.dom.querySelector<HTMLElement>(`.table-preview[data-table-from="${crossed.from}"]`);
        if (root) { focusTable(root, !forward); return true; }
      }
    }
    if (!embed) return false;
    // Let wrapped rows within the current text line retain ordinary vertical
    // movement; intervene only when the visual move would enter/skip the preview.
    const moved = view.moveVertically(range, forward);
    if (forward ? moved.head < next.from : moved.head > next.to) return false;
    const tableRoot = view.dom.querySelector<HTMLElement>(`.table-preview[data-table-from="${embed.from}"]`);
    if (tableRoot && !extend) { focusTable(tableRoot, !forward); return true; }
    const head = Math.max(embed.from, Math.min(next.from + range.head - line.from, embed.to));
    const selection = extend ? EditorSelection.range(range.anchor, head, moved.goalColumn) : EditorSelection.cursor(head, forward ? 1 : -1, undefined, moved.goalColumn);
    view.dispatch({ selection, scrollIntoView: true, userEvent: extend ? 'select.extend' : 'select' });
    return true;
  };
  return [field, Prec.high(keymap.of([
    { key: 'ArrowDown', run: view => enterPreviewBlock(view, true) },
    { key: 'ArrowUp', run: view => enterPreviewBlock(view, false) },
    { key: 'Shift-ArrowDown', run: view => enterPreviewBlock(view, true, true) },
    { key: 'Shift-ArrowUp', run: view => enterPreviewBlock(view, false, true) }
  ]))];
}
