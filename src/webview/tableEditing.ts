import { EditorSelection } from '@codemirror/state';
import { EditorView, WidgetType, runScopeHandlers } from '@codemirror/view';
import { changeTable, columnLabel, parseTable, tableActionEnabled, tableMarkdown, type MarkdownTable, type TableAction } from '../shared/tables';
import { replacement } from '../shared/text';
import { decorateNoteAnchors } from './readingMode';
import { activateLink } from './linkActivation';
import { disposeEmbed, hydrateEmbeds } from './embeds';

interface TableOptions { open: (href: string) => void; noteExists?: (href: string) => boolean }
const controllers = new WeakMap<HTMLElement, TableEditor>();
const escapeText = (text: string) => text.replace(/&/g, '&amp;').replace(/\u00a0/g, '&nbsp;').replace(/\t/g, '&#9;').replace(/[\\`*_[\]<>~|]/g, '\\$&').replace(/\r?\n/g, '<br>');
const escapePipes = (text: string) => text.replace(/\|/g, '\\|');

// Serialize the small, sanitized inline vocabulary used in cells. Plain-text
// paste prevents external HTML from acquiring editing or navigation authority.
export function cellMarkdown(root: HTMLElement): string {
  function read(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) return escapeText(node.textContent ?? '');
    if (!(node instanceof HTMLElement)) return '';
    if (node.dataset.tableAtom) return node.dataset.tableAtom;
    const children = [...node.childNodes].map(read).join('');
    switch (node.tagName) {
      case 'BR': return '<br>';
      case 'STRONG': case 'B': return children ? '**' + children + '**' : '';
      case 'EM': case 'I': return children ? '*' + children + '*' : '';
      case 'S': case 'DEL': return children ? '~~' + children + '~~' : '';
      case 'CODE': {
        const text = node.textContent ?? '';
        if (!text) return '';
        const fence = '`'.repeat(Math.max(0, ...(text.match(/`+/g) ?? []).map(run => run.length)) + 1);
        const padding = /^[` ]|[` ]$/.test(text) ? ' ' : '';
        return fence + padding + escapePipes(text.replace(/\r?\n/g, ' ')) + padding + fence;
      }
      case 'A': {
        const href = node.getAttribute('href') ?? '';
        if (href.startsWith('#markflow-wiki=')) {
          try { return '[[' + escapePipes(decodeURIComponent(href.slice('#markflow-wiki='.length)).replace(/[\r\n]/g, value => encodeURIComponent(value))) + '\\|' + escapeText(node.textContent ?? '') + ']]'; } catch { return children; }
        }
        return '[' + children + '](<' + href.replace(/[<>\s|]/g, value => encodeURIComponent(value)) + '>)';
      }
      case 'MARK': {
        const colors: Record<string, string> = { red: '🔴', orange: '🟠', yellow: '🟡', green: '🟢', blue: '🔵', purple: '🟣' };
        const color = [...node.classList].find(value => value.startsWith('highlight-'))?.slice(10);
        return '==' + (color ? colors[color] ?? '' : '') + children + '==';
      }
      case 'U': case 'SUB': case 'SUP': case 'SMALL': case 'KBD': return '<' + node.tagName.toLowerCase() + '>' + children + '</' + node.tagName.toLowerCase() + '>';
      case 'SPAN': {
        const style = node.getAttribute('style');
        return style ? '<span style="' + style.replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '">' + children + '</span>' : children;
      }
      case 'DIV': case 'P': return (node.previousSibling ? '<br>' : '') + children;
      default: return children;
    }
  }
  return [...root.childNodes].map(read).join('').replace(/^ +| +$/g, spaces => '&#32;'.repeat(spaces.length));
}

export class TableWidget extends WidgetType {
  constructor(readonly raw: string, readonly from: number, readonly html: string[][], readonly enabled: boolean, readonly options: TableOptions) { super(); }
  toDOM(view: EditorView) {
    const root = document.createElement('div'); root.className = 'table-preview';
    controllers.set(root, new TableEditor(root, view, this));
    return root;
  }
  updateDOM(dom: HTMLElement) { controllers.get(dom)?.update(this); return true; }
  destroy(dom: HTMLElement) { controllers.get(dom)?.destroy(); controllers.delete(dom); }
  ignoreEvent() { return true; }
}
export function focusTable(root: HTMLElement, last: boolean) { controllers.get(root)?.focus(last ? -1 : 0, 0); }

class TableEditor {
  private table!: MarkdownTable;
  private active?: { row: number; column: number; raw: string };
  private closeMenu?: () => void;
  private composing = false;
  private readonly frame = document.createElement('div');
  private readonly grid = document.createElement('table');
  constructor(private readonly root: HTMLElement, private readonly view: EditorView, private widget: TableWidget) {
    this.frame.className = 'live-table'; this.grid.setAttribute('aria-label', 'Editable Markdown table');
    this.root.append(this.frame); this.frame.append(this.grid);
    this.root.addEventListener('keydown', event => this.keydown(event));
    this.root.addEventListener('dragover', event => { if (!event.dataTransfer?.files.length) event.preventDefault(); });
    this.root.addEventListener('drop', event => { if (!event.dataTransfer?.files.length) { event.preventDefault(); event.stopPropagation(); } });
    this.root.addEventListener('contextmenu', event => {
      const target = (event.target as Element).closest<HTMLElement>('[data-table-row],[data-table-column]');
      if (!target || !this.editable()) return;
      event.preventDefault(); event.stopPropagation();
      this.menu(Number(target.dataset.tableRow ?? 0), Number(target.dataset.tableColumn ?? 0), event.clientX, event.clientY);
    });
    this.root.addEventListener('mousedown', event => {
      const target = event.target as Element;
      if (target.closest('button')) event.preventDefault();
      const link = target.closest('a');
      if (link && (event.ctrlKey || event.metaKey)) activateLink(event, link.getAttribute('href') ?? '', this.widget.options.open);
    });
    this.root.addEventListener('click', event => {
      const link = (event.target as Element).closest('a');
      if (link) {
        // Ordinary clicks edit labels; modified clicks retain note navigation.
        if (event.ctrlKey || event.metaKey) activateLink(event, link.getAttribute('href') ?? '', this.widget.options.open);
        else { event.preventDefault(); event.stopPropagation(); }
      }
    });
    this.update(widget);
  }
  private editable() { return this.widget.enabled && this.view.state.facet(EditorView.editable); }
  update(widget: TableWidget) {
    if (widget.raw !== this.widget.raw || !widget.enabled) this.closeMenu?.();
    this.widget = widget; this.table = parseTable(widget.raw)!; this.root.dataset.tableFrom = String(widget.from);
    const focused = this.root.contains(document.activeElement) ? document.activeElement as HTMLElement : undefined;
    const keep = this.active && focused?.classList.contains('table-cell') && this.table.rows[this.active.row]?.[this.active.column]?.text === this.active.raw;
    const shape = `${this.table.rows.length}:${this.table.align.length}`;
    if (this.grid.dataset.shape !== shape) {
      this.active = undefined; this.disposeCells(); this.grid.replaceChildren(); this.grid.dataset.shape = shape;
      const labels = this.grid.createTHead().insertRow(); labels.className = 'table-column-labels'; labels.insertCell().className = 'table-axis';
      for (let column = 0; column < this.table.align.length; column++) {
        const axis = labels.insertCell(); axis.className = 'table-axis';
        axis.append(this.axis(columnLabel(column), 0, column, 'column'));
      }
      const body = this.grid.createTBody();
      for (let row = 0; row < this.table.rows.length; row++) {
        const tr = body.insertRow();
        const axis = document.createElement('th'); axis.className = 'table-axis'; axis.scope = 'row'; axis.append(this.axis(String(row + 1), row, 0, 'row')); tr.append(axis);
        for (let column = 0; column < this.table.align.length; column++) {
          const td = document.createElement(row === 0 ? 'th' : 'td');
          if (td instanceof HTMLTableCellElement && row === 0) td.scope = 'col';
          const cell = document.createElement('div'); cell.className = 'table-cell'; cell.dataset.tableRow = String(row); cell.dataset.tableColumn = String(column);
          cell.setAttribute('role', 'textbox'); cell.setAttribute('aria-label', `Row ${row + 1}, column ${columnLabel(column).toUpperCase()}`); cell.setAttribute('aria-multiline', 'true'); cell.spellcheck = false;
          cell.addEventListener('focus', () => { this.active = { row, column, raw: this.table.rows[row]?.[column]?.text ?? '' }; });
          cell.addEventListener('input', event => { if (!this.composing && !(event.target as Element).closest('[data-table-atom]')) this.commit(cell, row, column); });
          cell.addEventListener('compositionstart', () => { this.composing = true; });
          cell.addEventListener('compositionend', () => { this.composing = false; this.commit(cell, row, column); });
          cell.addEventListener('blur', () => { if (this.active?.row === row && this.active.column === column) { this.active = undefined; this.renderCell(cell, row, column); } });
          cell.addEventListener('paste', event => {
            if ((event.target as Element).closest('[data-table-atom]')) return;
            event.preventDefault(); event.stopPropagation();
            if (!this.editable()) return;
            const pasted = event.clipboardData?.getData('text/plain');
            if (!pasted) return;
            const selection = window.getSelection();
            if (!selection?.rangeCount || !cell.contains(selection.anchorNode)) return;
            const range = selection.getRangeAt(0); range.deleteContents();
            const text = document.createTextNode(pasted); range.insertNode(text); range.setStartAfter(text); range.collapse(true); selection.removeAllRanges(); selection.addRange(range);
            this.commit(cell, row, column);
          });
          td.append(cell); tr.append(td);
        }
      }
      this.frame.querySelectorAll('.table-add').forEach(button => button.remove());
      this.frame.append(this.addButton('row'), this.addButton('column'));
    }
    for (const cell of this.grid.querySelectorAll<HTMLElement>('.table-cell')) {
      const row = Number(cell.dataset.tableRow); const column = Number(cell.dataset.tableColumn);
      cell.contentEditable = String(this.editable()); cell.tabIndex = this.editable() ? 0 : -1;
      cell.setAttribute('aria-readonly', String(!this.editable()));
      cell.parentElement!.style.textAlign = this.table.align[column] || 'left';
      if (!(keep && cell === focused)) this.renderCell(cell, row, column);
    }
    for (const button of this.frame.querySelectorAll<HTMLButtonElement>('.table-axis button, .table-add')) button.disabled = !this.editable();
    this.view.requestMeasure();
  }
  private renderCell(cell: HTMLElement, row: number, column: number) {
    this.disposeCells(cell); cell.innerHTML = this.widget.html[row]?.[column] ?? '';
    decorateNoteAnchors(cell, this.widget.options.noteExists);
    for (const placeholder of cell.querySelectorAll<HTMLElement>('[data-mf-embed]')) {
      const key = placeholder.dataset.mfEmbed!;
      const atom = document.createElement('span'); atom.contentEditable = 'false';
      if (key.startsWith('![[')) atom.dataset.tableAtom = escapePipes(key);
      else {
        try { const [, target, label] = JSON.parse(key) as string[]; atom.dataset.tableAtom = '![' + escapeText(label) + '](<' + target.replace(/[<>\s|]/g, value => encodeURIComponent(value)) + '>)'; } catch { atom.dataset.tableAtom = escapeText(placeholder.textContent ?? ''); }
      }
      placeholder.replaceWith(atom); atom.append(placeholder);
    }
    hydrateEmbeds(cell, this.widget.options.open);
  }
  private disposeCells(root = this.root) { for (const embed of root.querySelectorAll<HTMLElement>('.mf-embed')) disposeEmbed(embed); }
  private axis(label: string, row: number, column: number, kind: 'row' | 'column') {
    const button = document.createElement('button'); button.type = 'button'; button.textContent = label;
    button.dataset.tableRow = String(row); button.dataset.tableColumn = String(column); button.setAttribute('aria-label', `${kind === 'row' ? 'Row ' + label : 'Column ' + label.toUpperCase()} options`);
    button.addEventListener('click', () => { const rect = button.getBoundingClientRect(); this.menu(row, column, rect.left, rect.bottom, kind); });
    return button;
  }
  private addButton(kind: 'row' | 'column') {
    const button = document.createElement('button'); button.type = 'button'; button.className = `table-add table-add-${kind}`; button.textContent = '+';
    button.title = kind === 'row' ? 'Add row below' : 'Add column to the right'; button.setAttribute('aria-label', button.title);
    button.addEventListener('click', () => this.action(kind === 'row' ? 'rowBelow' : 'columnRight', this.table.rows.length - 1, this.table.align.length - 1));
    return button;
  }
  private commit(cell: HTMLElement, row: number, column: number) {
    if (!this.editable()) return;
    for (const mark of cell.querySelectorAll('.spelling-error')) { mark.classList.remove('spelling-error'); mark.removeAttribute('data-spell-id'); mark.removeAttribute('title'); }
    const value = cellMarkdown(cell);
    const source = this.table.rows[row]?.[column];
    if (source?.text === value) return;
    this.active = { row, column, raw: value };
    const rows = this.table.rows.map(cells => Array.from({ length: Math.max(cells.length, this.table.align.length) }, (_, index) => cells[index]?.text ?? ''));
    rows[row][column] = value; this.replace(tableMarkdown(rows, this.table.align));
  }
  private edit(from: number, to: number, insert: string) {
    if (!this.editable() || this.view.state.doc.sliceString(this.widget.from, this.widget.from + this.widget.raw.length) !== this.widget.raw) return;
    this.view.dispatch({ changes: { from: this.widget.from + from, to: this.widget.from + to, insert }, userEvent: 'input.table' });
  }
  private replace(raw: string) { const change = replacement(this.widget.raw, raw); this.edit(change.from, change.to, change.insert); }
  private action(action: TableAction, row: number, column: number) {
    this.closeMenu?.();
    const raw = changeTable(this.table, action, row, column);
    if (raw === undefined || !this.editable()) return;
    this.active = undefined; this.replace(raw);
    const nextRow = action === 'rowAbove' ? row : ['rowBelow', 'rowDuplicate', 'rowDown'].includes(action) ? row + 1 : action === 'rowUp' ? row - 1 : row;
    const nextColumn = ['columnRight', 'columnDuplicate', 'columnNext'].includes(action) ? column + 1 : action === 'columnPrevious' ? column - 1 : column;
    this.focus(nextRow, nextColumn);
  }
  focus(row: number, column: number) {
    if (!this.editable()) return;
    row = row < 0 ? this.table.rows.length - 1 : Math.min(row, this.table.rows.length - 1); column = Math.min(column, this.table.align.length - 1);
    const cell = this.grid.querySelector<HTMLElement>(`.table-cell[data-table-row="${row}"][data-table-column="${column}"]`);
    cell?.focus();
    if (cell) { const range = document.createRange(); range.selectNodeContents(cell); range.collapse(false); const selection = window.getSelection(); selection?.removeAllRanges(); selection?.addRange(range); }
  }
  private keydown(event: KeyboardEvent) {
    const cell = (event.target as Element).closest<HTMLElement>('.table-cell');
    if ((event.target as Element).closest('[data-table-atom]')) return;
    if (!cell || event.isComposing || this.composing) return;
    if ((event.ctrlKey || event.metaKey) && ['z', 'y'].includes(event.key.toLowerCase())) {
      event.preventDefault(); runScopeHandlers(this.view, event, 'editor'); event.stopPropagation(); return;
    }
    event.stopPropagation();
    const row = Number(cell.dataset.tableRow); const column = Number(cell.dataset.tableColumn);
    if (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey)) {
      event.preventDefault(); const rect = cell.getBoundingClientRect(); this.menu(row, column, rect.left, rect.bottom); return;
    }
    if (event.key === 'Tab' || (event.key === 'Enter' && !event.shiftKey)) {
      event.preventDefault();
      let nextRow = row; let nextColumn = column;
      if (event.key === 'Enter') nextRow++;
      else { nextColumn += event.shiftKey ? -1 : 1; if (nextColumn < 0) { nextRow--; nextColumn = this.table.align.length - 1; } if (nextColumn >= this.table.align.length) { nextRow++; nextColumn = 0; } }
      if (nextRow < 0) { this.leave(false); return; }
      if (nextRow >= this.table.rows.length) this.action('rowBelow', this.table.rows.length - 1, column);
      this.focus(nextRow, nextColumn);
    } else if (event.key === 'Escape') { event.preventDefault(); this.leave(true); }
  }
  private leave(after: boolean) {
    const position = after ? Math.min(this.view.state.doc.length, this.widget.from + this.widget.raw.length + 1) : Math.max(0, this.widget.from - 1);
    this.view.dispatch({ selection: EditorSelection.cursor(position), scrollIntoView: true }); this.view.focus();
  }
  private menu(row: number, column: number, x: number, y: number, initial?: 'row' | 'column') {
    if (!this.editable()) return;
    this.closeMenu?.();
    const menu = document.createElement('div'); menu.className = 'table-menu'; menu.setAttribute('role', 'menu'); menu.setAttribute('aria-label', 'Table options');
    const main = document.createElement('div'); main.className = 'table-menu-main'; menu.append(main);
    const submenu = document.createElement('div'); submenu.className = 'table-submenu'; submenu.setAttribute('role', 'menu'); submenu.hidden = true; menu.append(submenu);
    const button = (label: string, action: TableAction) => {
      const element = document.createElement('button'); element.type = 'button'; element.textContent = label; element.setAttribute('role', 'menuitem');
      element.disabled = !tableActionEnabled(this.table, action, row, column);
      element.addEventListener('click', () => this.action(action, row, column));
      return element;
    };
    const groups: Record<'row' | 'column', [string, TableAction][]> = {
      row: [['Add row above', 'rowAbove'], ['Add row below', 'rowBelow'], ['Move row up', 'rowUp'], ['Move row down', 'rowDown'], ['Duplicate row', 'rowDuplicate'], ['Delete row', 'rowDelete']],
      column: [['Add column to the left', 'columnLeft'], ['Add column to the right', 'columnRight'], ['Move column left', 'columnPrevious'], ['Move column right', 'columnNext'], ['Align left', 'alignLeft'], ['Align center', 'alignCenter'], ['Align right', 'alignRight'], ['Duplicate column', 'columnDuplicate'], ['Delete column', 'columnDelete']]
    };
    let owner: HTMLButtonElement | undefined;
    const open = (kind: 'row' | 'column', trigger: HTMLButtonElement) => {
      owner?.setAttribute('aria-expanded', 'false'); owner = trigger; trigger.setAttribute('aria-expanded', 'true');
      const back = document.createElement('button'); back.type = 'button'; back.className = 'table-menu-back'; back.textContent = '‹ Back'; back.setAttribute('role', 'menuitem');
      back.addEventListener('click', () => { submenu.hidden = true; owner?.setAttribute('aria-expanded', 'false'); owner?.focus(); });
      const items = groups[kind].flatMap<HTMLElement>(([label, action], index) => {
        const item = button(label, action);
        if (!(kind === 'row' ? [2, 4] : [2, 4, 7]).includes(index)) return [item];
        const separator = document.createElement('hr'); separator.setAttribute('role', 'separator'); return [separator, item];
      });
      submenu.replaceChildren(back, ...items); submenu.setAttribute('aria-label', `${kind === 'row' ? 'Row' : 'Column'} options`); submenu.hidden = false;
      const rect = main.getBoundingClientRect();
      menu.classList.toggle('table-menu-left', rect.right + submenu.offsetWidth > window.innerWidth - 8 && rect.left >= submenu.offsetWidth);
      menu.classList.toggle('table-menu-stacked', rect.right + submenu.offsetWidth > window.innerWidth - 8 && rect.left < submenu.offsetWidth);
      submenu.style.top = `${Math.max(8 - rect.top, Math.min(trigger.offsetTop, window.innerHeight - rect.top - submenu.offsetHeight - 8))}px`;
    };
    for (const kind of ['row', 'column'] as const) {
      const trigger = document.createElement('button'); trigger.type = 'button'; trigger.setAttribute('role', 'menuitem'); trigger.setAttribute('aria-haspopup', 'menu'); trigger.setAttribute('aria-expanded', 'false'); trigger.dataset.group = kind;
      trigger.textContent = kind === 'row' ? 'Row' : 'Column'; const arrow = document.createElement('span'); arrow.textContent = '›'; arrow.setAttribute('aria-hidden', 'true'); trigger.append(arrow);
      trigger.addEventListener('mouseenter', () => { trigger.focus(); open(kind, trigger); });
      trigger.addEventListener('click', () => { open(kind, trigger); submenu.querySelector<HTMLButtonElement>('button:not(:disabled):not(.table-menu-back)')?.focus(); });
      main.append(trigger);
    }
    const separator = document.createElement('hr'); separator.setAttribute('role', 'separator'); main.append(separator, button('Sort by column (A to Z)', 'sortAscending'), button('Sort by column (Z to A)', 'sortDescending'));
    document.body.append(menu);
    main.style.left = `${Math.max(8, Math.min(x, window.innerWidth - main.offsetWidth - 8))}px`;
    main.style.top = `${Math.max(8, Math.min(y, window.innerHeight - main.offsetHeight - 8))}px`;
    menu.style.left = main.style.left; menu.style.top = main.style.top; main.style.left = ''; main.style.top = '';
    const restore = () => this.focus(row, column);
    const close = () => {
      menu.remove(); document.removeEventListener('mousedown', outside, true); window.removeEventListener('resize', close); window.removeEventListener('blur', close); document.removeEventListener('scroll', scroll, true);
      if (this.closeMenu === close) this.closeMenu = undefined;
    };
    const outside = (event: MouseEvent) => { if (!menu.contains(event.target as Node)) close(); };
    const scroll = (event: Event) => { if (!menu.contains(event.target as Node)) close(); };
    this.closeMenu = close;
    document.addEventListener('mousedown', outside, true); window.addEventListener('resize', close); window.addEventListener('blur', close); document.addEventListener('scroll', scroll, true);
    menu.addEventListener('keydown', event => {
      event.stopPropagation();
      const target = event.target as HTMLButtonElement;
      if (event.key === 'Escape' || event.key === 'Tab') { event.preventDefault(); close(); restore(); return; }
      if (event.key === 'ArrowRight' && target.dataset.group) { event.preventDefault(); open(target.dataset.group as 'row' | 'column', target); submenu.querySelector<HTMLButtonElement>('button:not(:disabled):not(.table-menu-back)')?.focus(); return; }
      if (event.key === 'ArrowLeft' && submenu.contains(target)) { event.preventDefault(); submenu.hidden = true; owner?.setAttribute('aria-expanded', 'false'); owner?.focus(); return; }
      if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
        event.preventDefault(); const scope = submenu.contains(target) ? submenu : main;
        const buttons = [...scope.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')].filter(button => !button.classList.contains('table-menu-back') || menu.classList.contains('table-menu-stacked')); const index = buttons.indexOf(target);
        buttons[event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length]?.focus();
      }
    });
    const trigger = main.querySelector<HTMLButtonElement>(`button[data-group="${initial ?? 'row'}"]`)!; trigger.focus();
    if (initial) { open(initial, trigger); submenu.querySelector<HTMLButtonElement>('button:not(:disabled):not(.table-menu-back)')?.focus(); }
  }
  destroy() { this.closeMenu?.(); this.disposeCells(); }
}
