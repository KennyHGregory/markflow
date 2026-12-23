import { pythonLanguage } from '@codemirror/lang-python';
import { jsonLanguage } from '@codemirror/lang-json';
import { yamlLanguage } from '@codemirror/lang-yaml';
import { StandardSQL } from '@codemirror/lang-sql';
import { StreamLanguage } from '@codemirror/language';
import { shell } from '@codemirror/legacy-modes/mode/shell';
import { diff } from '@codemirror/legacy-modes/mode/diff';
import { javascriptLanguage, typescriptLanguage, jsxLanguage, tsxLanguage } from '@codemirror/lang-javascript';
import { cssLanguage } from '@codemirror/lang-css';
import { htmlLanguage } from '@codemirror/lang-html';
import { highlightTree, classHighlighter } from '@lezer/highlight';

const languages = new Map([
  ['js', javascriptLanguage], ['javascript', javascriptLanguage], ['jsx', jsxLanguage],
  ['ts', typescriptLanguage], ['typescript', typescriptLanguage], ['tsx', tsxLanguage],
  ['css', cssLanguage], ['html', htmlLanguage],
  ['python', pythonLanguage], ['py', pythonLanguage], ['json', jsonLanguage],
  ['yaml', yamlLanguage], ['yml', yamlLanguage], ['sql', StandardSQL.language],
  ['bash', StreamLanguage.define(shell)], ['sh', StreamLanguage.define(shell)], ['shell', StreamLanguage.define(shell)],
  ['diff', StreamLanguage.define(diff)]
]);

export function highlightCode(text: string, language: string, emit: (from: number, to: number, classes: string) => void) {
  const parser = languages.get(language.trim().split(/\s+/)[0].toLowerCase())?.parser;
  if (parser) highlightTree(parser.parse(text), classHighlighter, emit);
}

// All controls and token classes are created after sanitizing note HTML.
export function codeCard(pre: HTMLElement, language: string) {
  const code = pre.querySelector('code');
  if (!code) return;
  pre.classList.add('code-card');
  const text = code.textContent ?? '';
  const content = document.createDocumentFragment();
  let position = 0;
  highlightCode(text, language, (from, to, classes) => {
    content.append(document.createTextNode(text.slice(position, from)));
    const span = document.createElement('span'); span.className = classes; span.textContent = text.slice(from, to);
    content.append(span); position = to;
  });
  content.append(document.createTextNode(text.slice(position))); code.replaceChildren(content);
  const toolbar = document.createElement('div'); toolbar.className = 'code-toolbar';
  const badge = document.createElement('span'); badge.className = 'code-language'; badge.textContent = language;
  const copy = document.createElement('button'); copy.type = 'button'; copy.className = 'code-copy'; copy.textContent = 'Copy'; copy.setAttribute('aria-label', 'Copy code');
  toolbar.append(badge, copy); pre.prepend(toolbar);
}

export function hydrateCodeCards(root: HTMLElement) {
  for (const button of root.querySelectorAll<HTMLButtonElement>('.code-copy')) {
    button.addEventListener('mousedown', event => event.preventDefault());
    button.addEventListener('click', async event => {
      event.preventDefault(); event.stopPropagation();
      try {
        await navigator.clipboard.writeText(button.closest('pre')?.querySelector('code')?.textContent ?? '');
        button.textContent = 'Copied';
      } catch { button.textContent = 'Copy failed'; }
    });
  }
}
