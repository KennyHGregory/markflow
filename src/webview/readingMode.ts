import { codeCard, hydrateCodeCards } from './codeCards';
import { analyze, markdown } from '../shared/markdown';
import { frontmatter, markdownBody } from '../shared/frontmatter';
import { sanitize } from './sanitize';
import { propertiesCard } from './properties';
import { noteHref } from '../shared/noteLinks';

export function decorateNoteAnchors(root: HTMLElement, exists?: (href: string) => boolean) {
  for (const anchor of root.querySelectorAll('a')) {
    const href = anchor.getAttribute('href') ?? '';
    if (noteHref(href)) { anchor.classList.add('note-link'); anchor.classList.toggle('note-link-missing', exists ? !exists(href) : false); }
  }
}

export function renderReading(text: string, embeds = true): string {
  // Source attributes come from trusted parser maps, never from note HTML.
  const tokens = markdown.parse(markdownBody(text), { disableEmbeds: !embeds });
  for (const token of tokens) {
    if (token.map && token.nesting === 1) token.attrSet('data-line', String(token.map[0]));
  }
  const properties = frontmatter(text);
  const root = document.createElement('div');
  root.innerHTML = sanitize(markdown.renderer.render(tokens, markdown.options, { disableEmbeds: !embeds }));
  // Obtain language labels from parser tokens rather than trusting note HTML classes.
  const blocks = tokens.filter(token => token.type === 'fence' || token.type === 'code_block');
  const codeElements = [...root.querySelectorAll<HTMLElement>('pre')];
  let index = 0;
  for (const token of blocks) {
    const pre = codeElements.slice(index).find(element => element.querySelector('code')?.textContent === token.content);
    if (!pre) continue;
    index = codeElements.indexOf(pre) + 1;
    codeCard(pre, token.type === 'fence' ? token.info.trim().split(/\s+/)[0] : '');
  }
  return (properties ? propertiesCard(properties).outerHTML : '') + root.innerHTML;
}

export function renderInline(text: string): string { return sanitize(markdown.renderInline(text)); }

export function decorateReading(root: HTMLElement, text: string, folded: Set<number>, toggle: (line: number) => void, task: (line: number) => void, exists?: (href: string) => boolean) {
  hydrateCodeCards(root);
  decorateNoteAnchors(root, exists);
  const model = analyze(text);
  for (const fold of model.folds) {
    const element = root.querySelector<HTMLElement>(`${fold.kind === 'heading' ? 'h1,h2,h3,h4,h5,h6' : 'li'}`.split(',').map(tag => `${tag}[data-line="${fold.line}"]`).join(','));
    if (!element) continue;
    const button = document.createElement('button');
    button.className = 'fold-button';
    button.setAttribute('aria-label', `${folded.has(fold.line) ? 'Expand' : 'Collapse'} ${fold.kind}`);
    button.setAttribute('aria-expanded', String(!folded.has(fold.line)));
    button.addEventListener('click', () => toggle(fold.line));
    element.prepend(button);
    if (folded.has(fold.line)) {
      if (fold.kind === 'list') {
        for (const child of element.children) if (child.matches('ol,ul')) (child as HTMLElement).hidden = true;
      } else {
        for (const other of root.querySelectorAll<HTMLElement>('[data-line]')) {
          const line = Number(other.dataset.line);
          if (line > fold.line && line < fold.end) other.hidden = true;
        }
      }
    }
  }
  for (const item of model.tasks) {
    const li = root.querySelector<HTMLElement>(`li[data-line="${item.line}"]`);
    if (!li) continue;
    const walker = document.createTreeWalker(li, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    while ((node = walker.nextNode())) {
      if (/^\[[ xX]\](?:\s|$)/.test(node.textContent ?? '')) {
        node.textContent = node.textContent!.slice(3);
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox'; checkbox.checked = item.checked;
        checkbox.setAttribute('aria-label', 'Toggle task');
        checkbox.addEventListener('change', () => task(item.line));
        node.parentNode!.insertBefore(checkbox, node);
        li.classList.toggle('task-done', item.checked);
        break;
      }
    }
  }
}
