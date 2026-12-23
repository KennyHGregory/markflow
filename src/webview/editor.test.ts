import { wikiSyntax, wikiHref } from '../shared/noteLinks';
import { vi } from 'vitest';
import { describe, expect, it } from 'vitest';
import { EditorState, EditorSelection } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { markdown } from '@codemirror/lang-markdown';
import { previewExtension, refresh } from './editor';
import type { Mode } from '../shared/protocol';
import { GFM } from '@lezer/markdown';

describe('Live Preview', () => {
  it('reveals heading markers anywhere on the heading line while keeping inline syntax local', () => {
    const doc = '## Heading with **bold** text\n\n### Other heading\n\nEnd';
    const view = new EditorView({ parent: document.body, state: EditorState.create({
      doc, selection: { anchor: doc.indexOf('Heading') + 3 },
      extensions: [markdown(), previewExtension({ mode: () => 'livePreview', folded: () => new Set(), toggleFold() {}, toggleTask() {}, open() {} })]
    }) });
    expect(view.contentDOM.textContent).toContain('## Heading');
    expect(view.contentDOM.textContent).not.toContain('### Other');
    expect(view.contentDOM.textContent).not.toContain('**bold**');
    view.dispatch({ selection: { anchor: doc.indexOf('Other') + 2 } });
    expect(view.contentDOM.textContent).not.toContain('## Heading');
    expect(view.contentDOM.textContent).toContain('### Other');
    view.dispatch({ selection: { anchor: doc.length } });
    expect(view.contentDOM.textContent).not.toContain('#');
    expect(view.state.doc.toString()).toBe(doc);
    view.destroy();
  });
  it('reveals only nearby list prefixes and the focused inline formatting, including selections', () => {
    const doc = '- First **bold** and **other**\n- [ ] Task **bold** rest\n\nEnd';
    const view = new EditorView({ parent: document.body, state: EditorState.create({
      doc, selection: { anchor: doc.indexOf('First') + 2 },
      extensions: [markdown({ extensions: [GFM] }), previewExtension({ mode: () => 'livePreview', folded: () => new Set(), toggleFold() {}, toggleTask() {}, open() {} })]
    }) });
    const move = (anchor: number) => view.dispatch({ selection: { anchor } });
    expect(view.dom.querySelector('.list-bullet')).not.toBeNull();
    expect(view.dom.querySelector('input[type="checkbox"]')).not.toBeNull();
    expect(view.contentDOM.textContent).not.toContain('**');
    move(doc.indexOf('bold') + 2);
    expect(view.contentDOM.textContent).toContain('**bold**');
    expect(view.contentDOM.textContent).not.toContain('**other**');
    expect(view.dom.querySelector('.list-bullet')).not.toBeNull();
    move(0);
    expect(view.dom.querySelector('.list-bullet')).toBeNull();
    expect(view.contentDOM.textContent).not.toContain('**');
    move(doc.indexOf('Task') + 2);
    expect(view.dom.querySelector('input[type="checkbox"]')).not.toBeNull();
    expect(view.contentDOM.textContent).not.toContain('[ ]');
    move(doc.indexOf('[ ]') + 1);
    expect(view.dom.querySelector('input[type="checkbox"]')).toBeNull();
    expect(view.contentDOM.textContent).toContain('- [ ] Task');
    expect(view.contentDOM.textContent).not.toContain('**');
    view.dispatch({ selection: EditorSelection.range(2, 7) });
    expect(view.dom.querySelector('.list-bullet')).not.toBeNull();
    expect(view.contentDOM.textContent).not.toContain('**');
    view.dispatch({ selection: EditorSelection.range(0, doc.indexOf('\n')) });
    expect(view.dom.querySelector('.list-bullet')).toBeNull();
    expect(view.contentDOM.textContent).toContain('**other**');
    expect(view.dom.querySelector('input[type="checkbox"]')).not.toBeNull();
    expect(view.state.doc.toString()).toBe(doc);
    view.destroy();
  });
  it('reveals italic, code and strikethrough independently and lets bullets enter source editing', () => {
    const doc = '- Plain *italic* and `code` and ~~strike~~';
    const view = new EditorView({ parent: document.body, state: EditorState.create({
      doc, selection: { anchor: 4 },
      extensions: [markdown({ extensions: [GFM] }), previewExtension({ mode: () => 'livePreview', folded: () => new Set(), toggleFold() {}, toggleTask() {}, open() {} })]
    }) });
    for (const [word, raw] of [['italic', '*italic*'], ['code', '`code`'], ['strike', '~~strike~~']]) {
      view.dispatch({ selection: { anchor: doc.indexOf(word) + 1 } });
      expect(view.contentDOM.textContent).toContain(raw);
      expect(view.dom.querySelector('.list-bullet')).not.toBeNull();
      for (const [other, syntax] of [['italic', '*italic*'], ['code', '`code`'], ['strike', '~~strike~~']]) if (other !== word) expect(view.contentDOM.textContent).not.toContain(syntax);
    }
    view.dom.querySelector<HTMLElement>('.list-bullet')!.click();
    expect(view.state.selection.main.head).toBe(0);
    expect(view.dom.querySelector('.list-bullet')).toBeNull();
    view.destroy();
  });
  it('renders Properties, highlights, underline and GFM strikethrough, revealing YAML on edit', () => {
    const doc = '---\ntitle: Sample\ntags: [one, two]\n---\n\n~~Strike~~\n\n==**Highlight**==\n\n<u>Underline</u>\n\nEnd';
    const view = new EditorView({ parent: document.body, state: EditorState.create({
      doc, selection: { anchor: doc.length },
      extensions: [markdown({ extensions: [GFM] }), previewExtension({ mode: () => 'livePreview', folded: () => new Set(), toggleFold() {}, toggleTask() {}, open() {} })]
    }) });
    expect(view.dom.querySelector('.properties')?.textContent).toContain('Sample');
    expect(view.dom.querySelector('mark strong')?.textContent).toBe('Highlight');
    expect(view.dom.querySelector('u')?.textContent).toBe('Underline');
    expect(view.dom.querySelector('.md-strike')?.textContent).toBe('Strike');
    expect(view.contentDOM.textContent).not.toContain('~~');
    view.dom.querySelector<HTMLButtonElement>('.properties button')!.click();
    expect(view.dom.querySelector('.properties')).toBeNull();
    expect(view.contentDOM.textContent).toContain('title: Sample');
    expect(view.state.doc.toString()).toBe(doc);
    view.destroy();
  });
  it('renders fold controls and task widgets, then switches to raw source', () => {
    let mode: Mode = 'livePreview';
    const folded = new Set<number>();
    const doc = '# Heading\n- [ ] Parent\n  - Child\n\nEnd';
    const view = new EditorView({ parent: document.body, state: EditorState.create({
      doc, selection: { anchor: doc.length },
      extensions: [markdown(), previewExtension({ mode: () => mode, folded: () => folded, toggleFold() {}, toggleTask() {}, open() {} })]
    }) });
    expect(view.dom.querySelectorAll('.fold-button')).toHaveLength(2);
    expect(view.dom.querySelector('input[type="checkbox"]')).not.toBeNull();
    folded.add(1); view.dispatch({ effects: refresh.of() });
    expect(view.contentDOM.textContent).not.toContain('Child');
    view.dispatch({ changes: { from: 0, insert: '\n' } });
    expect(folded.has(2)).toBe(true);
    expect(view.contentDOM.textContent).not.toContain('Child');
    mode = 'source'; view.dispatch({ effects: refresh.of() });
    expect(view.dom.querySelector('.fold-button')).toBeNull();
    expect(view.contentDOM.textContent).toContain('Child');
    view.destroy();
  });
});

it('renders wiki attachments literally and opens them without missing-note styling', () => {
  const open = vi.fn();
  const doc = '[[attachments/_report_.pdf]]\n\nEnd';
  const view = new EditorView({ parent: document.body, state: EditorState.create({
    doc, selection: { anchor: doc.length }, extensions: [markdown({ extensions: [wikiSyntax] }), previewExtension({ mode: () => 'livePreview', folded: () => new Set(), toggleFold() {}, toggleTask() {}, open, noteExists: () => false })]
  }) });
  try {
    const link = view.dom.querySelector('a')!;
    expect(link.textContent).toBe('_report_.pdf'); expect(link.querySelector('em')).toBeNull();
    expect(link.classList.contains('note-link-missing')).toBe(false);
    link.click(); expect(open).toHaveBeenCalledWith(wikiHref('attachments/_report_.pdf'));
  } finally { view.destroy(); }
});
