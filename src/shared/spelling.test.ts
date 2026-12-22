import { expect, it } from 'vitest';
import { spellingExclusions } from './spelling';
it('excludes code, YAML, wiki targets and URLs while retaining Markdown prose', () => {
  const text = '---\ntitle: ignored\n---\n\n# Prosee\n\n**misspelt** and ==highlighted==\n\n`codeterm`\n\n```\ncodeword\n```\n\nhttps://example.com/urlword\n\n[[Note]]\n\n<u>underlined</u>';
  const exclusions = spellingExclusions(text);
  const excluded = (word: string) => exclusions.some(range => text.indexOf(word) >= range.from && text.indexOf(word) < range.to);
  for (const word of ['ignored', 'codeterm', 'codeword', 'urlword', 'Note']) expect(excluded(word)).toBe(true);
  for (const word of ['Prosee', 'misspelt', 'highlighted', 'underlined']) expect(excluded(word)).toBe(false);
});
