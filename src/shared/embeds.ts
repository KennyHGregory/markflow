import { parser, GFM } from '@lezer/markdown';
import { wikiSyntax } from './noteLinks';
import { decodeWikiPath, attachmentMarkdown } from './attachments';
import { frontmatter } from './frontmatter';

export interface EmbedReference { key: string; target: string; fragment: string; label: string; wiki: boolean; width?: number; height?: number; page?: number }
export interface EmbedResource { key: string; kind: 'image' | 'audio' | 'video' | 'pdf' | 'note' | 'file' | 'error'; name: string; href: string; uri?: string; text?: string; source?: string; error?: string; width?: number; height?: number; page?: number }
export const MAX_EMBEDS = 100;
const embedParser = parser.configure([GFM, wikiSyntax]);
const dimension = (value: string | undefined) => value && /^\d{1,4}$/.test(value) && Number(value) > 0 && Number(value) <= 4096 ? Number(value) : undefined;
export function wikiEmbed(raw: string): EmbedReference | undefined {
  if (!raw.startsWith('![[') || !raw.endsWith(']]')) return;
  const inner = raw.slice(3, -2);
  if (!inner.trim() || /[\r\n[\]]/.test(inner)) return;
  const pipe = inner.indexOf('|'); const target = (pipe < 0 ? inner : inner.slice(0, pipe)).trim();
  const size = pipe < 0 ? '' : inner.slice(pipe + 1).trim();
  const hash = target.indexOf('#');
  const file = decodeWikiPath(hash < 0 ? target : target.slice(0, hash));
  const fragment = hash < 0 ? '' : target.slice(hash + 1);
  if (!file && !fragment) return;
  const [w, h] = size.split('x');
  const options = new URLSearchParams(fragment);
  return { key: raw, target: file, fragment, label: size && !dimension(w) ? size : file.split('/').pop() || fragment, wiki: true, width: dimension(w), height: dimension(h) ?? dimension(options.get('height') ?? undefined), page: dimension(options.get('page') ?? undefined) };
}
export function markdownImage(_raw: string, href: string, label: string): EmbedReference {
  let target: string;
  try { target = decodeURIComponent(href); } catch { target = href; }
  return { key: JSON.stringify(['image', target, label]), target, fragment: '', label: label || target.split('/').pop() || 'Image', wiki: false };
}
export function embedReferences(text: string): EmbedReference[] {
  const refs: EmbedReference[] = [];
  const properties = frontmatter(text);
  embedParser.parse(text).iterate({ enter(node) {
    if (properties && node.name !== 'Document' && node.from < properties.to) return false;
    if (node.name === 'WikiEmbed') {
      const ref = wikiEmbed(text.slice(node.from, node.to)); if (ref) refs.push(ref); return false;
    }
    if (node.name === 'Image') {
      const url = node.node.getChild('URL'); if (!url) return false;
      const raw = text.slice(node.from, node.to), href = text.slice(url.from, url.to).replace(/^<|>$/g, '');
      refs.push(markdownImage(raw, href, raw.slice(2, raw.indexOf(']')))); return false;
    }
  } });
  return [...new Map(refs.map(ref => [ref.key, ref])).values()].slice(0, MAX_EMBEDS);
}
export function embedKind(name: string): EmbedResource['kind'] {
  if (/\.(?:png|jpe?g|gif|webp|svg|avif|bmp|ico|tiff?)$/i.test(name)) return 'image';
  if (/\.(?:mp3|m4a|wav|ogg|flac|aac|opus)$/i.test(name)) return 'audio';
  if (/\.(?:mp4|webm|ogv|mov|mkv)$/i.test(name)) return 'video';
  if (/\.pdf$/i.test(name)) return 'pdf';
  if (/\.md$/i.test(name)) return 'note';
  return 'file';
}
export function attachmentInsertion(name: string): string {
  return (embedKind(name) === 'file' ? '' : '!') + attachmentMarkdown(name);
}
export function rebaseEmbedHref(href: string, source: string): string {
  const wiki = href.startsWith('#markflow-wiki=');
  if (!wiki && (/^[a-z][a-z\d+.-]*:/i.test(href) || href.startsWith('/'))) return href;
  try {
    const target = wiki ? decodeURIComponent(href.slice('#markflow-wiki='.length)) : href;
    const hash = target.indexOf('#');
    const raw = hash < 0 ? target : target.slice(0, hash), fragment = hash < 0 ? '' : target.slice(hash);
    const decoded = wiki ? decodeWikiPath(raw) : decodeURIComponent(raw);
    const parts: string[] = [];
    for (const part of (decoded ? source.split('/').slice(0, -1).join('/') + '/' + decoded : source).split('/')) {
      if (!part || part === '.') continue;
      if (part === '..' && parts.length && parts.at(-1) !== '..') parts.pop(); else parts.push(part);
    }
    const path = parts.join('/');
    return wiki ? '#markflow-wiki=' + encodeURIComponent(attachmentMarkdown(path).slice(2, -2) + fragment) : path.split('/').map(part => encodeURIComponent(part).replace(/[()]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase())).join('/') + fragment;
  } catch { return href; }
}
