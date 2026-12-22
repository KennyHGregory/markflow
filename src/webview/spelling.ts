import { StateEffect, StateField, type EditorState } from '@codemirror/state';
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view';
import type { ClientMessage, HostMessage, Mode } from '../shared/protocol';
import type { SpellingIssue } from '../shared/spelling';
import { refresh } from './editor';

export const spellingEffect = StateEffect.define<{ issues?: SpellingIssue[]; enabled?: boolean }>();
interface SpellingState { issues: SpellingIssue[]; enabled: boolean; decorations: DecorationSet }
export const spellingState = StateField.define<SpellingState>({
  create: () => ({ issues: [], enabled: true, decorations: Decoration.none }),
  update(value, transaction) {
    let issues = transaction.docChanged ? [] : value.issues; let enabled = value.enabled;
    for (const effect of transaction.effects) if (effect.is(spellingEffect)) { issues = effect.value.issues ?? issues; enabled = effect.value.enabled ?? enabled; }
    const marks = enabled ? issues.filter(issue => issue.from >= 0 && issue.to <= transaction.state.doc.length && issue.to > issue.from).map(issue => Decoration.mark({ class: 'spelling-error', attributes: { 'data-spell-id': issue.id, title: issue.message } }).range(issue.from, issue.to)) : [];
    return { issues, enabled, decorations: Decoration.set(marks, true) };
  },
  provide: field => EditorView.decorations.from(field, value => value.decorations)
});

// Inject wrappers before Markdown rendering, then add trusted decoration attributes
// after sanitization. This preserves exact source ranges in replaced preview widgets.
export function renderSpelling(raw: string, from: number, state: EditorState, render: (text: string) => string): string {
  const value = state.field(spellingState, false);
  if (!value?.enabled) return render(raw);
  const issues = value.issues.filter(issue => issue.from >= from && issue.to <= from + raw.length && raw.slice(issue.from - from, issue.to - from) === issue.word && !/[<>&\n]/.test(issue.word));
  if (!issues.length) return render(raw);
  let marked = raw;
  for (const issue of [...issues].sort((a, b) => b.from - a.from)) {
    const start = issue.from - from; const end = issue.to - from;
    marked = marked.slice(0, start) + `<span title="markflow-spelling-${issue.id}">` + marked.slice(start, end) + '</span>' + marked.slice(end);
  }
  const root = document.createElement('span'); root.innerHTML = render(marked);
  for (const span of root.querySelectorAll('span[title]')) {
    const issue = issues.find(item => span.getAttribute('title') === `markflow-spelling-${item.id}` && span.textContent === item.word);
    if (!issue) continue;
    span.classList.add('spelling-error'); span.setAttribute('data-spell-id', issue.id); span.setAttribute('title', issue.message);
  }
  return root.innerHTML;
}

export class SpellingView {
  private view?: EditorView;
  private mode: Mode = 'livePreview';
  private readonly install = document.createElement('button');
  private available = true;
  private menu?: HTMLDivElement;
  private removeOutside?: () => void;
  private request = 0;
  constructor(private readonly send: (message: ClientMessage) => void, private readonly context: () => { version: number; clean: boolean }) {
    this.install.textContent = 'Install spell checker'; this.install.type = 'button'; this.install.className = 'spell-install'; this.install.hidden = true;
    this.install.addEventListener('click', () => send({ type: 'installSpelling' }));
    const label = document.querySelector('header label');
    if (label) { const group = document.createElement('div'); group.className = 'editor-options'; label.before(group); group.append(label, this.install); }
  }
  attach(view: EditorView) {
    this.view = view;
    view.dom.addEventListener('contextmenu', event => {
      if (!this.context().clean || this.mode === 'reading') return;
      const target = event.target instanceof Element ? event.target.closest('[data-spell-id]') : null;
      const issue = view.state.field(spellingState).issues.find(item => item.id === target?.getAttribute('data-spell-id'));
      if (issue) { event.preventDefault(); event.stopPropagation(); this.show(issue, event.clientX, event.clientY); }
    }, true);
  }
  setMode(mode: Mode) { this.mode = mode; this.close(); this.install.hidden = this.available || mode === 'reading'; }
  close() { this.removeOutside?.(); this.removeOutside = undefined; this.menu?.remove(); this.menu = undefined; }
  atCursor(view: EditorView): boolean {
    if (this.mode === 'reading' || !this.context().clean) return false;
    const pos = view.state.selection.main.head;
    const issue = view.state.field(spellingState).issues.find(item => item.from <= pos && item.to >= pos);
    if (!issue) return false;
    const coords = view.coordsAtPos(issue.from); this.show(issue, coords?.left ?? 30, coords?.bottom ?? 80); return true;
  }
  private show(issue: SpellingIssue, x: number, y: number) {
    this.close(); const menu = this.menu = document.createElement('div'); menu.className = 'spelling-menu'; menu.setAttribute('role', 'menu'); menu.setAttribute('aria-label', 'Spelling suggestions');
    menu.style.left = `${Math.max(8, Math.min(x, window.innerWidth - 330))}px`; menu.style.top = `${Math.max(8, Math.min(y, window.innerHeight - 240))}px`;
    menu.textContent = 'Loading spelling suggestions…'; document.body.append(menu);
    menu.addEventListener('keydown', event => {
      if (event.key === 'Escape') { event.preventDefault(); this.close(); this.view?.focus(); }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault(); const buttons = [...menu.querySelectorAll('button')]; const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
        buttons[(current + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length]?.focus();
      }
    });
    const outside = (event: MouseEvent) => { if (!menu.contains(event.target as Node)) { document.removeEventListener('mousedown', outside, true); if (this.menu === menu) this.close(); } };
    document.addEventListener('mousedown', outside, true);
    this.removeOutside = () => document.removeEventListener('mousedown', outside, true);
    this.send({ type: 'spellingActions', request: ++this.request, issue: issue.id, version: this.context().version });
  }
  receive(data: HostMessage) {
    if (!this.view) return;
    if (data.type === 'spelling') {
      this.available = data.available; this.install.hidden = data.available || this.mode === 'reading';
      if (data.version !== this.context().version || !this.context().clean) return;
      this.view.dispatch({ effects: [spellingEffect.of({ issues: data.issues }), refresh.of()] });
    } else if (data.type === 'spellingActions' && data.request === this.request && this.menu) {
      const menu = this.menu; menu.replaceChildren();
      if (data.error || !data.actions.length) { const message = document.createElement('p'); message.textContent = data.error ?? 'No spelling actions are available.'; menu.append(message); }
      for (const action of data.actions) {
        const button = document.createElement('button'); button.textContent = action.title; button.setAttribute('role', 'menuitem');
        button.addEventListener('click', () => { button.disabled = true; this.send({ type: 'spellingApply', request: this.request, action: action.id, version: this.context().version }); }); menu.append(button);
      }
      const dismiss = document.createElement('button'); dismiss.textContent = 'Dismiss'; dismiss.setAttribute('role', 'menuitem'); dismiss.addEventListener('click', () => { this.close(); this.view?.focus(); }); menu.append(dismiss);
      menu.querySelector('button')?.focus();
    } else if (data.type === 'spellingApplied' && data.request === this.request) {
      if (data.error && this.menu) {
        this.menu.textContent = data.error;
        const dismiss = document.createElement('button'); dismiss.textContent = 'Dismiss'; dismiss.setAttribute('role', 'menuitem');
        dismiss.addEventListener('click', () => { this.close(); this.view?.focus(); }); this.menu.append(dismiss); dismiss.focus();
      } else { this.close(); this.view.focus(); }
    }
  }
}
