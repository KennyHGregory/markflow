import { afterEach, describe, expect, it, vi } from 'vitest';
import { Compartment, EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { markdown } from '@codemirror/lang-markdown';
import { GFM } from '@lezer/markdown';
import { previewExtension, refresh } from './editor';
import { cellMarkdown } from './tableEditing';
import { parseTable } from '../shared/tables';
import type { Mode } from '../shared/protocol';

const views: EditorView[] = [];
afterEach(() => { views.splice(0).forEach(view => view.destroy()); document.body.replaceChildren(); });
function setup(raw = '| Name | Status |\n| --- | ---: |\n| **Project A** | Complete |\n| Project B | Pending |') {
  let mode: Mode = 'livePreview'; const editable = new Compartment(); const open = vi.fn();
  const view = new EditorView({ parent: document.body, state: EditorState.create({ doc: raw + '\n\nEnd', selection: { anchor: raw.length + 5 }, extensions: [editable.of(EditorView.editable.of(true)), markdown({ extensions: [GFM] }), previewExtension({ mode: () => mode, folded: () => new Set(), toggleFold() {}, toggleTask() {}, open })] }) });
  views.push(view);
  const cell = (row: number, column: number) => view.dom.querySelector<HTMLElement>(`.table-cell[data-table-row="${row}"][data-table-column="${column}"]`)!;
  return { view, cell, open, mode: (next: Mode) => { mode = next; view.dispatch({ effects: refresh.of() }); }, editable };
}
function input(cell: HTMLElement, text: string) { cell.focus(); cell.textContent = text; cell.dispatchEvent(new Event('input', { bubbles: true })); }
function menu(cell: HTMLElement) { cell.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 })); }
function command(label: string) { const button = [...document.querySelectorAll<HTMLButtonElement>('.table-menu button')].find(button => button.textContent === label)!; expect(button, label).toBeDefined(); button.click(); }

describe('Live table editing', () => {
  it('edits cells through document transactions, retains focus and renders on blur', () => {
    const { view, cell } = setup();
    const target = cell(1, 1);
    input(target, 'In progress | next');
    expect(parseTable(view.state.doc.toString().split('\n\n')[0])!.rows[1].map(cell => cell.text)).toEqual(['**Project A**', 'In progress \\| next']);
    expect(view.state.doc.toString()).toMatch(/\n\nEnd$/);
    expect(document.activeElement).toBe(target);
    expect(cell(1, 1)).toBe(target);
    input(target, 'Done');
    expect(parseTable(view.state.doc.toString().split('\n\n')[0])!.rows[1][1].text).toBe('Done');
    cell(1, 0).focus();
    expect(cell(1, 0).querySelector('strong')?.textContent).toBe('Project A');
    expect(view.dom.querySelector('.table-preview')).not.toBeNull();
    expect(view.contentDOM.textContent).not.toContain('| ---');
  });
  it('retains typing focus through boundary spaces, document offsets and short source rows', () => {
    const { view, cell } = setup('| A | B |\n| --- | --- |\n| short |');
    const target = cell(1, 1);
    input(target, 'Working ');
    expect(document.activeElement).toBe(target);
    expect(view.state.doc.toString()).toContain('Working&#32;');
    view.dispatch({ changes: { from: 0, insert: 'Intro\n\n' } });
    input(target, 'Working now');
    expect(document.activeElement).toBe(target);
    expect(view.state.doc.toString()).toContain('| short | Working now |');
    expect(view.state.doc.toString()).toMatch(/^Intro\n\n/);
    input(cell(0, 0), ''); input(cell(0, 1), '');
    expect(view.dom.querySelector('.table-preview')).not.toBeNull();
  });
  it('adds rows/columns, aligns and sorts through context menus and keeps the document tail', () => {
    const { view, cell } = setup();
    view.dom.querySelector<HTMLButtonElement>('[aria-label="Add row below"]')!.click();
    expect(view.dom.querySelectorAll('.table-cell')).toHaveLength(8);
    view.dom.querySelector<HTMLButtonElement>('[aria-label="Add column to the right"]')!.click();
    expect(view.dom.querySelectorAll('.table-cell')).toHaveLength(12);
    menu(cell(1, 1)); command('Column›'); command('Align center');
    expect(cell(1, 1).parentElement!.style.textAlign).toBe('center');
    menu(cell(1, 0)); command('Row›'); command('Duplicate row');
    expect(view.dom.querySelectorAll('.table-cell')).toHaveLength(15);
    menu(cell(1, 0)); command('Sort by column (Z to A)');
    expect(cell(1, 0).textContent).toBe('Project B');
    expect(view.state.doc.toString()).toMatch(/\n\nEnd$/);
    expect(document.querySelector('.table-menu')).toBeNull();
  });
  it('navigates by Tab and Enter, adds a last row and keeps Source/Reading free of controls', () => {
    const { view, cell, mode } = setup();
    cell(1, 0).focus(); cell(1, 0).dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(cell(1, 1));
    cell(2, 1).focus(); cell(2, 1).dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(cell(3, 0));
    cell(3, 0).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(cell(4, 0));
    mode('source'); expect(view.dom.querySelector('.table-preview')).toBeNull();
    expect(view.contentDOM.textContent).toMatch(/\| Name\s+\|\s+Status\s+\|/);
    mode('reading'); expect(view.dom.querySelector('.table-add')).toBeNull();
  });
  it('honors read-only transitions and updates the cell after external document edits', () => {
    const { view, cell, editable } = setup();
    input(cell(1, 1), 'Draft');
    const from = view.state.doc.toString().indexOf('Draft');
    view.dispatch({ changes: { from, to: from + 5, insert: 'External' } });
    expect(cell(1, 1).textContent).toBe('External');
    menu(cell(1, 1)); expect(document.querySelector('.table-menu')).not.toBeNull();
    view.dispatch({ effects: editable.reconfigure(EditorView.editable.of(false)) });
    expect(document.querySelector('.table-menu')).toBeNull();
    expect(cell(1, 1).contentEditable).toBe('false');
    const before = view.state.doc.toString(); input(cell(1, 1), 'Blocked');
    view.dom.querySelector<HTMLButtonElement>('.table-add')!.click();
    expect(view.state.doc.toString()).toBe(before);
    view.destroy(); expect(document.querySelector('.table-menu')).toBeNull(); views.splice(views.indexOf(view), 1);
  });
  it('preserves formatted cell content and escapes literal syntax and pasted HTML', () => {
    const root = document.createElement('div'); root.innerHTML = '<strong>Bold</strong> <em>italic</em> <code>a|b</code><br><span class="spelling-error" data-spell-id="1">word</span>';
    expect(cellMarkdown(root)).toBe('**Bold** *italic* `a\\|b`<br>word');
    root.innerHTML = '<code>a\nb</code><a href="https://example.com/a\nb">link</a>';
    expect(cellMarkdown(root)).toBe('`a b`[link](<https://example.com/a%0Ab>)');
    const { view, cell } = setup();
    const target = cell(1, 1); target.focus();
    const selection = window.getSelection()!; const range = document.createRange(); range.selectNodeContents(target); selection.removeAllRanges(); selection.addRange(range);
    const paste = new Event('paste', { bubbles: true, cancelable: true }); Object.defineProperty(paste, 'clipboardData', { value: { getData: () => '<img src=x onerror=alert(1)> | literal' } }); target.dispatchEvent(paste);
    expect(view.dom.querySelector('img[onerror]')).toBeNull();
    expect(parseTable(view.state.doc.toString().split('\n\n')[0])!.rows[1][1].text).toContain('\\<img');
    expect(view.state.doc.toString()).toContain('\\| literal');
  });
});
