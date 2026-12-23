import { wikiEmbed, markdownImage, type EmbedReference } from './embeds';
import MarkdownIt from 'markdown-it';
import mark from 'markdown-it-mark';
import { markdownBody } from './frontmatter';
import { wikiLink, wikiHref, headingSlug, type NoteHeading } from './noteLinks';

export const markdown = new MarkdownIt({ html: true, linkify: true, breaks: false }).use(mark);
markdown.linkify.set({ fuzzyLink: false, fuzzyEmail: false }).add('mailto:', null).add('ftp:', null);
markdown.inline.ruler.before('link', 'wiki-link', (state, silent) => {
  if (!state.src.startsWith('[[', state.pos) || state.src[state.pos - 1] === '!') return false;
  const end = state.src.indexOf(']]', state.pos + 2);
  if (end < 0 || end - state.pos > 4096) return false;
  const link = wikiLink(state.src.slice(state.pos, end + 2));
  if (!link) return false;
  if (!silent) {
    state.push('link_open', 'a', 1).attrSet('href', wikiHref(link.target));
    state.push('text', '', 0).content = link.label;
    state.push('link_close', 'a', -1);
  }
  state.pos = end + 2; return true;
});
function embedPlaceholder(ref: EmbedReference) {
  return `<span data-mf-embed="${markdown.utils.escapeHtml(ref.key)}">${markdown.utils.escapeHtml(ref.label)}</span>`;
}
markdown.inline.ruler.before('wiki-link', 'wiki-embed', (state, silent) => {
  if (state.env?.disableEmbeds || !state.src.startsWith('![[', state.pos)) return false;
  const end = state.src.indexOf(']]', state.pos + 3);
  if (end < 0 || end - state.pos > 4096) return false;
  const ref = wikiEmbed(state.src.slice(state.pos, end + 2)); if (!ref) return false;
  if (!silent) state.push('mf_embed', 'span', 0).meta = ref;
  state.pos = end + 2; return true;
});
markdown.renderer.rules.mf_embed = (tokens, index) => embedPlaceholder(tokens[index].meta as EmbedReference);
markdown.renderer.rules.image = (tokens, index, _options, env) => {
  const token = tokens[index];
  if (env?.disableEmbeds) return markdown.utils.escapeHtml(token.content);
  return embedPlaceholder(markdownImage('', token.attrGet('src') ?? '', token.content));
};
export function noteHeadings(text: string): NoteHeading[] {
  const tokens = markdown.parse(markdownBody(text), {});
  const used = new Map<string, number>();
  return tokens.flatMap((token, index) => {
    if (token.type !== 'heading_open' || !token.map) return [];
    const inline = tokens[index + 1];
    const label = (inline.children ?? []).filter(child => child.type === 'text' || child.type === 'code_inline').map(child => child.content).join('');
    const base = headingSlug(label); const count = used.get(base) ?? 0; used.set(base, count + 1);
    return [{ text: label, slug: base + (count ? '-' + count : ''), line: token.map[0] }];
  });
}
markdown.core.ruler.after('inline', 'colored-highlights', state => {
  const colors = new Map([['🔴', 'red'], ['🟠', 'orange'], ['🟡', 'yellow'], ['🟢', 'green'], ['🔵', 'blue'], ['🟣', 'purple']]);
  for (const token of state.tokens) {
    const children = token.children ?? [];
    for (let index = 0; index < children.length; index++) {
      if (children[index].type !== 'mark_open') continue;
      const text = children[index + 1];
      if (text?.type !== 'text') continue;
      for (const [emoji, color] of colors) if (text.content.startsWith(emoji)) {
        children[index].attrSet('class', `highlight-${color}`);
        text.content = text.content.slice(emoji.length);
        break;
      }
    }
  }
});
export interface Fold { line: number; end: number; kind: 'heading' | 'list' }
export interface Task { line: number; from: number; checked: boolean }
export interface ListItem { line: number; end: number; depth: number; indent: number; marker: string; task: boolean }
export interface Model { folds: Fold[]; tasks: Task[]; lists: ListItem[] }

// Token source maps distinguish real list items/headings from lookalikes inside fences.
export function analyze(text: string): Model {
  const lines = text.split('\n');
  const tokens = markdown.parse(markdownBody(text), {});
  const folds: Fold[] = [];
  const tasks: Task[] = [];
  const lists: ListItem[] = [];
  const headings = tokens.filter(token => token.type === 'heading_open' && token.map);
  for (let i = 0; i < headings.length; i++) {
    const heading = headings[i];
    const line = heading.map![0];
    const next = headings.slice(i + 1).find(token => Number(token.tag.slice(1)) <= Number(heading.tag.slice(1)));
    let end = next?.map?.[0] ?? lines.length;
    while (end > line + 1 && !lines[end - 1].trim()) end--;
    if (end > line + 1) folds.push({ line, end, kind: 'heading' });
  }
  const items = tokens.filter(token => token.type === 'list_item_open' && token.map);
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const [line, limit] = item.map!;
    const child = items[i + 1];
    if (child && child.level > item.level && child.map![0] < limit) {
      let end = limit;
      while (end > line + 1 && !lines[end - 1].trim()) end--;
      folds.push({ line, end, kind: 'list' });
    }
    const match = /^(\s*(?:[-+*]|\d+[.)])\s+)\[([ xX])\](?:\s|$)/.exec(lines[line]);
    if (match) tasks.push({ line, from: match[1].length, checked: match[2].toLowerCase() === 'x' });
    const prefix = /^([ \t]*)([-+*]|\d+[.)])([ \t]+)/.exec(lines[line]);
    let listEnd = limit;
    while (listEnd > line + 1 && !lines[listEnd - 1].trim()) listEnd--;
    if (prefix) lists.push({ line, end: listEnd, depth: items.slice(0, i).filter(parent => parent.map![0] < line && parent.map![1] > line).length, indent: prefix[1].length, marker: prefix[2], task: Boolean(match) });
  }
  return { folds, tasks, lists };
}
