import { parser, GFM } from '@lezer/markdown';
import { wikiSyntax } from './noteLinks';
import { frontmatter } from './frontmatter';

export interface SpellingIssue { id: string; from: number; to: number; word: string; message: string }
export interface SpellingAction { id: string; title: string }
const proseParser = parser.configure([GFM, wikiSyntax]);
export function spellingExclusions(text: string): { from: number; to: number }[] {
  const properties = frontmatter(text);
  const excluded = properties ? [{ from: 0, to: properties.to }] : [];
  proseParser.parse(text).iterate({ enter(node) {
    if (['InlineCode', 'FencedCode', 'CodeBlock', 'URL', 'WikiLink', 'WikiEmbed', 'HTMLTag', 'HTMLBlock'].includes(node.name)) {
      excluded.push({ from: node.from, to: node.to }); return false;
    }
  } });
  return excluded;
}
