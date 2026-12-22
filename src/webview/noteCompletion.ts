import type { CompletionSource } from '@codemirror/autocomplete';
import { syntaxTree } from '@codemirror/language';
import { frontmatter } from '../shared/frontmatter';
import { indexedNote, wikiHref, relativeNotePath, type NoteEntry } from '../shared/noteLinks';

export function noteCompletion(notes: () => NoteEntry[], current: () => string): CompletionSource {
  return context => {
    if (context.pos <= (frontmatter(context.state.doc.toString())?.to ?? -1)) return null;
    let node = syntaxTree(context.state).resolveInner(context.pos, -1);
    for (;;) {
      if (['InlineCode', 'FencedCode', 'CodeBlock', 'HTMLBlock', 'HTMLTag'].includes(node.name)) return null;
      if (!node.parent) break; node = node.parent;
    }
    const match = context.matchBefore(/\[\[[^\]\n]*/);
    if (!match || match.text.includes('|') || (match.from > 0 && context.state.doc.sliceString(match.from - 1, match.from) === '!')) return null;
    const query = match.text.slice(2); const hash = query.indexOf('#');
    const file = hash < 0 ? '' : query.slice(0, hash);
    const selected = hash < 0 ? undefined : indexedNote(notes(), current(), wikiHref(file));
    const values = hash < 0 ? notes().map(note => ({ label: note.path, detail: 'Markdown note', insert: relativeNotePath(current(), note.path) }))
      : (selected?.headings ?? []).map(heading => ({ label: heading.text, detail: selected!.path, insert: file + '#' + (selected!.headings.filter(other => other.text === heading.text).length > 1 ? heading.slug : heading.text) }));
    return {
      from: match.from + 2 + (hash < 0 ? 0 : hash + 1),
      options: values.map(value => ({ label: value.label, detail: value.detail, type: hash < 0 ? 'text' : 'keyword', apply(view, _completion, _from, to) {
        const end = view.state.doc.sliceString(to, to + 2) === ']]' ? to + 2 : to;
        const insert = value.insert + ']]'; const start = match.from + 2;
        view.dispatch({ changes: { from: start, to: end, insert }, selection: { anchor: start + insert.length } });
      } })),
      validFor: /^[^\]\n|#]*$/
    };
  };
}
