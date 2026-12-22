import { parseDocument } from 'yaml';

export interface Frontmatter {
  endLine: number;
  to: number;
  entries: [string, unknown][];
  error?: string;
}

export function frontmatter(text: string): Frontmatter | undefined {
  const lines = text.split('\n');
  if (lines[0] !== '---') return;
  const endLine = lines.findIndex((line, index) => index > 0 && (line === '---' || line === '...'));
  if (endLine < 0) return;
  const to = lines.slice(0, endLine + 1).join('\n').length;
  try {
    const document = parseDocument(lines.slice(1, endLine).join('\n'), { schema: 'core', uniqueKeys: true });
    if (document.errors.length) throw new Error(document.errors[0].message);
    const value: unknown = document.toJS({ maxAliasCount: 0 });
    if (value !== null && (typeof value !== 'object' || Array.isArray(value))) throw new Error('Properties must be a YAML mapping.');
    return { endLine, to, entries: Object.entries(value ?? {}) };
  } catch (error) {
    return { endLine, to, entries: [], error: error instanceof Error ? error.message : 'Invalid YAML properties.' };
  }
}

// Preserve original source line numbers while excluding YAML from Markdown parsing.
export function markdownBody(text: string): string {
  const properties = frontmatter(text);
  return properties ? '\n'.repeat(properties.endLine) + text.slice(properties.to) : text;
}
