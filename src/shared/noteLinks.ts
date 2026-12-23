import { attachmentHref, wikiAttachmentPath, wikiFileCandidate, decodeWikiPath } from './attachments';
import { parser, GFM, type MarkdownConfig } from '@lezer/markdown';
import { frontmatter } from './frontmatter';
import type { SyntaxNode } from '@lezer/common';

export interface NoteHeading { text: string; slug: string; line: number }
export interface NoteEntry { path: string; headings: NoteHeading[] }
export interface NoteReference { from: number; to: number; path: string; heading: string; wiki: boolean }
export function markdownLink(node: SyntaxNode, text: string) {
  const url = node.getChild('URL'); const marks = node.getChildren('LinkMark');
  if (!url || marks.length < 2) return undefined;
  const raw = text.slice(url.from, url.to);
  const href = raw.startsWith('<') && raw.endsWith('>') ? raw.slice(1, -1) : raw;
  return { href, label: text.slice(marks[0].to, marks[1].from), labelFrom: marks[0].to };
}
const wikiPrefix = '#markflow-wiki=';
export function wikiLink(raw: string) {
  const inner = raw.replace(/^!?\[\[/, '').replace(/\]\]$/, '');
  if (!inner.trim() || /[\r\n]/.test(inner) || inner.includes('[') || inner.includes(']')) return undefined;
  const pipe = inner.indexOf('|');
  const target = (pipe < 0 ? inner : inner.slice(0, pipe)).trim();
  if (!target) return undefined;
  const hash = target.indexOf('#');
  const file = hash < 0 ? target : target.slice(0, hash);
  const fragment = hash < 0 ? '' : target.slice(hash);
  const attachment = wikiAttachmentPath(target) ?? wikiFileCandidate(wikiHref(target));
  const label = pipe < 0 ? (attachment ?? decodeWikiPath(file)).split('/').pop()!.replace(/\.md$/i, '') + fragment : inner.slice(pipe + 1);
  return { target, label };
}
export const wikiHref = (target: string) => wikiPrefix + encodeURIComponent(target);
export function noteHref(href: string): { path: string; heading: string; wiki: boolean } | undefined {
  try {
    if (attachmentHref(href)) return undefined;
    const wiki = href.startsWith(wikiPrefix);
    const target = wiki ? decodeURIComponent(href.slice(wikiPrefix.length)) : href;
    if (wiki && wikiAttachmentPath(target.split('#')[0])) return undefined;
    const hash = target.indexOf('#');
    const rawPath = hash < 0 ? target : target.slice(0, hash);
    const rawHeading = hash < 0 ? '' : target.slice(hash + 1);
    const path = wiki ? decodeWikiPath(rawPath) : decodeURIComponent(rawPath);
    const heading = wiki ? rawHeading : decodeURIComponent(rawHeading);
    if (/^[a-z][a-z\d+.-]*:/i.test(path) || path.startsWith('/') || path.includes('\\') || path.includes('?') || [...path + heading].some(char => char.charCodeAt(0) < 32)) return undefined;
    if (!wiki && path && !/\.md$/i.test(path)) return undefined;
    return { path, heading, wiki };
  } catch { return undefined; }
}
export function headingSlug(text: string): string { return text.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-'); }
export function relativeNotePath(current: string, target: string): string {
  const from = current.split('/').slice(0, -1); const to = target.split('/');
  while (from.length && to.length && from[0] === to[0]) { from.shift(); to.shift(); }
  return [...from.map(() => '..'), ...to].join('/');
}

export const wikiSyntax: MarkdownConfig = {
  defineNodes: ['WikiLink', 'WikiEmbed'],
  parseInline: [{ name: 'WikiLink', before: 'Link', parse(context, next, pos) {
    const embed = next === 33 && context.slice(pos, pos + 3) === '![[';
    if (!embed && (next !== 91 || context.slice(pos, pos + 2) !== '[[')) return -1;
    const start = pos + (embed ? 3 : 2);
    const remaining = context.slice(start, Math.min(context.end, start + 4096));
    const end = remaining.indexOf(']]');
    if (end < 0 || !wikiLink(remaining.slice(0, end))) return -1;
    return context.addElement(context.elt(embed ? 'WikiEmbed' : 'WikiLink', pos, start + end + 2));
  } }]
};
const noteParser = parser.configure([GFM, wikiSyntax]);
export function noteReferences(text: string): NoteReference[] {
  const references: NoteReference[] = [];
  const properties = frontmatter(text);
  noteParser.parse(text).iterate({ enter(node) {
    if (properties && node.name !== 'Document' && node.from < properties.to) return false;
    if (node.name === 'WikiLink' || node.name === 'WikiEmbed') {
      const raw = text.slice(node.from, node.to);
      const link = wikiLink(raw);
      if (!link) return false;
      const target = noteHref(wikiHref(link.target));
      if (target) {
        const from = node.from + (raw.startsWith('!') ? 3 : 2) + raw.replace(/^!?\[\[/, '').search(/\S/);
        references.push({ from, to: from + link.target.split('#')[0].length, ...target });
      }
      return false;
    }
    if (node.name === 'Link' || node.name === 'Image') {
      const url = node.node.getChild('URL');
      if (!url) return false;
      const raw = text.slice(url.from, url.to);
      const offset = raw.startsWith('<') ? 1 : 0;
      const href = offset ? raw.slice(1, -1) : raw;
      const target = noteHref(href);
      if (target) references.push({ from: url.from + offset, to: url.from + offset + href.split('#')[0].length, ...target });
      return false;
    }
  } });
  return references;
}

// Mirrors the host's local/root/unique-name preference for display and completion.
export function indexedNote(entries: NoteEntry[], current: string, href: string): NoteEntry | undefined {
  const ref = noteHref(href);
  if (!ref) return undefined;
  if (!ref.path) return entries.find(entry => entry.path === current);
  const path = /\.md$/i.test(ref.path) ? ref.path : ref.path + '.md';
  const parts = (current.split('/').slice(0, -1).join('/') + '/' + path).split('/');
  const normalized: string[] = [];
  for (const part of parts) { if (part === '..') { if (!normalized.length) return undefined; normalized.pop(); } else if (part && part !== '.') normalized.push(part); }
  const local = entries.find(entry => entry.path === normalized.join('/'));
  if (local || !ref.wiki) return local;
  const root = entries.find(entry => entry.path === path);
  if (root) return root;
  const matches = entries.filter(entry => entry.path === path || entry.path.endsWith('/' + path));
  return matches.length === 1 ? matches[0] : undefined;
}
