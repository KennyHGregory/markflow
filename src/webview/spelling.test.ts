import { expect, it } from 'vitest';
import { EditorState } from '@codemirror/state';
import { spellingState, spellingEffect, renderSpelling } from './spelling';
import { renderInline, renderReading } from './readingMode';
it('clears stale spelling ranges after edits and removes all marks in presentation mode', () => {
  let state = EditorState.create({ doc: 'mispeling', extensions: [spellingState] });
  const issue = { id: '1', from: 0, to: 9, word: 'mispeling', message: 'Unknown word: mispeling' };
  state = state.update({ effects: spellingEffect.of({ issues: [issue] }) }).state;
  expect(state.field(spellingState).decorations.size).toBe(1);
  state = state.update({ effects: spellingEffect.of({ enabled: false }) }).state;
  expect(state.field(spellingState).decorations.size).toBe(0);
  state = state.update({ effects: spellingEffect.of({ enabled: true }) }).state;
  expect(state.field(spellingState).decorations.size).toBe(1);
  state = state.update({ changes: { from: 0, to: 9, insert: 'correct' } }).state;
  expect(state.field(spellingState).issues).toEqual([]);
});
it('renders exact spelling wrappers inside preview highlights without adding them to ordinary reading HTML', () => {
  const raw = '==mispeling==';
  const state = EditorState.create({ doc: raw, extensions: [spellingState] }).update({ effects: spellingEffect.of({ issues: [{ id: '2', from: 2, to: 11, word: 'mispeling', message: 'Unknown word: mispeling' }] }) }).state;
  const root = document.createElement('div'); root.innerHTML = renderSpelling(raw, 0, state, renderInline);
  expect(root.querySelector('mark .spelling-error')?.textContent).toBe('mispeling');
  expect(root.querySelector('.spelling-error')?.getAttribute('data-spell-id')).toBe('2');
  expect(renderInline(raw)).not.toContain('spelling-error');
});

it('keeps source-derived spelling marks in rendered quote and table text only in editing modes', () => {
  const raw = '> mispeling\n\n| Word |\n| --- |\n| mispeling |';
  const issues = [raw.indexOf('mispeling'), raw.lastIndexOf('mispeling')].map((from, id) => ({ id: String(id), from, to: from + 9, word: 'mispeling', message: 'Unknown word' }));
  const state = EditorState.create({ doc: raw, extensions: [spellingState] }).update({ effects: spellingEffect.of({ issues }) }).state;
  const root = document.createElement('div'); root.innerHTML = renderSpelling(raw, 0, state, renderReading);
  expect(root.querySelectorAll('blockquote .spelling-error, td .spelling-error')).toHaveLength(2);
  expect(renderReading(raw)).not.toContain('spelling-error');
});
