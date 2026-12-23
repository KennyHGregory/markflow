import { parser, GFM } from '@lezer/markdown';
import { wikiSyntax } from './noteLinks';
import { markdownBody } from './frontmatter';
import { noteHeadings } from './markdown';

const embedParser = parser.configure([GFM, wikiSyntax]);
export function embeddedSection(text: string, fragment: string): string {
  const body = markdownBody(text);
  if (!fragment) return body;
  if (fragment.startsWith('^')) throw new Error('Block embeds are not supported yet. Use a heading target.');
  // ATX and setext headings, excluding code blocks, come from the Markdown parser.
  const indexed = noteHeadings(body);
  const headings: { from: number; level: number; name: string; slug: string }[] = [];
  embedParser.parse(body).iterate({ enter(node) {
    if (/^(?:ATXHeading[1-6]|SetextHeading[12])$/.test(node.name)) {
      const heading = indexed[headings.length];
      if (heading) headings.push({ from: node.from, level: Number(node.name.slice(-1)), name: heading.text, slug: heading.slug });
    }
  } });
  const selected = headings.find(heading => heading.name === fragment || heading.slug === fragment);
  if (!selected) throw new Error(`Heading “${fragment}” was not found.`);
  const end = headings.find(heading => heading.from > selected.from && heading.level <= selected.level)?.from ?? body.length;
  return body.slice(selected.from, end);
}

