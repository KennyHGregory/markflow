import type { CompletionSource } from '@codemirror/autocomplete';
import { syntaxTree } from '@codemirror/language';
import { frontmatter } from '../shared/frontmatter';
import { indexedNote, wikiHref, relativeNotePath, type NoteEntry } from '../shared/noteLinks';
import { noteHeadings } from '../shared/markdown';
import type { WikiCompletion } from './completionAppearance';
import { attachmentMarkdown } from '../shared/attachments';

export function noteCompletion(notes: () => NoteEntry[], current: () => string, files: () => string[] = () => []): CompletionSource {
  return context => {
    const text = context.state.doc.toString();
    if (context.pos <= (frontmatter(text)?.to ?? -1)) return null;
    let node = syntaxTree(context.state).resolveInner(context.pos, -1);
    for (;;) {
      if (['InlineCode', 'FencedCode', 'CodeBlock', 'HTMLBlock', 'HTMLTag'].includes(node.name)) return null;
      if (!node.parent) break; node = node.parent;
    }
    const match = context.matchBefore(/\[\[[^\]\n]*/);
    if (!match || match.text.includes('|') || (match.from > 0 && context.state.doc.sliceString(match.from - 1, match.from) === '!')) return null;
    const currentPath = current();
    const entries = new Map(notes().map(note => [note.path, note]));
    // The bound document can be missing from the filesystem index; its headings
    // must also reflect local typing before the next host acknowledgement.
    if (currentPath) entries.set(currentPath, { path: currentPath, headings: noteHeadings(text) });
    const paths = [...new Set([...entries.keys(), ...files()])].sort((a, b) => a.localeCompare(b));
    const basename = (path: string) => path.split('/').pop()!;
    const counts = new Map<string, number>();
    for (const path of paths) {
      const name = basename(path).normalize('NFC').toLowerCase(); counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    const query = match.text.slice(2); const hash = query.indexOf('#');
    const file = hash < 0 ? '' : query.slice(0, hash);
    const selected = hash < 0 ? undefined : indexedNote([...entries.values()], currentPath, wikiHref(file));
    const pathQuery = hash < 0 && /[/\\]/.test(query);
    const normalizedQuery = query.replace(/\\/g, '/').normalize('NFC').toLowerCase();
    const matchesPath = (path: string) => {
      if (!pathQuery) return true;
      if (/^\.\.?\//.test(normalizedQuery)) {
        const parts = currentPath.split('/').slice(0, -1);
        for (const part of normalizedQuery.split('/')) {
          if (part === '..') { if (!parts.length) return false; parts.pop(); }
          else if (part && part !== '.') parts.push(part);
        }
        const prefix = parts.join('/').normalize('NFC').toLowerCase() + (parts.length && normalizedQuery.endsWith('/') ? '/' : '');
        return path.normalize('NFC').toLowerCase().startsWith(prefix);
      }
      const candidate = path.normalize('NFC').toLowerCase();
      return normalizedQuery.startsWith('/') ? candidate.startsWith(normalizedQuery.slice(1)) : candidate.includes(normalizedQuery);
    };
    const values = hash < 0 ? paths.filter(path => path !== currentPath && matchesPath(path)).map(path => {
      const markdown = /\.md$/i.test(path);
      const name = basename(path);
      const target = !markdown && counts.get(name.normalize('NFC').toLowerCase()) === 1 ? name : relativeNotePath(currentPath, path);
      const image = /\.(?:png|jpe?g|gif|webp|svg|avif|bmp|ico|tiff?|heic)$/i.test(name);
      return { label: path, displayLabel: name, path: path.split('/').slice(0, -1).join('/'), type: markdown ? 'note' : image ? 'image' : 'file', detail: markdown ? 'Note' : image ? 'Image' : name.includes('.') ? name.split('.').pop()!.toUpperCase() : 'File', insert: attachmentMarkdown(target).slice(2, -2) };
    }) : (selected?.headings ?? []).map(heading => ({ label: heading.text, displayLabel: heading.text, path: selected!.path, type: 'heading', detail: 'Heading', insert: file + '#' + (selected!.headings.filter(other => other.text === heading.text).length > 1 ? heading.slug : heading.text) }));
    return {
      from: match.from + 2 + (hash < 0 ? 0 : hash + 1),
      // Matching still uses full paths; translate highlights to the visible basename.
      getMatch(completion, matched = []) {
        if (pathQuery) {
          const filename = normalizedQuery.slice(normalizedQuery.lastIndexOf('/') + 1);
          const start = (completion.displayLabel ?? completion.label).normalize('NFC').toLowerCase().indexOf(filename);
          return filename && start >= 0 ? [start, start + filename.length] : [];
        }
        const offset = completion.label.length - (completion.displayLabel ?? completion.label).length;
        const ranges: number[] = [];
        for (let i = 0; i < matched.length; i += 2) if (matched[i + 1] > offset) ranges.push(Math.max(0, matched[i] - offset), matched[i + 1] - offset);
        return ranges;
      },
      options: values.map((value): WikiCompletion => ({ label: value.label, displayLabel: value.displayLabel, path: value.path, detail: value.detail, type: value.type, apply(view, _completion, _from, to) {
        const end = view.state.doc.sliceString(to, to + 2) === ']]' ? to + 2 : to;
        const insert = value.insert + ']]'; const start = match.from + 2;
        view.dispatch({ changes: { from: start, to: end, insert }, selection: { anchor: start + insert.length } });
      } })),
      filter: pathQuery ? false : undefined,
      validFor: pathQuery ? undefined : /^[^\]\n|#/\\]*$/
    };
  };
}
