import { hydrateCodeCards } from './codeCards';
import { activateLink } from './linkActivation';
import { rebaseEmbedHref, MAX_EMBEDS, type EmbedReference, type EmbedResource } from '../shared/embeds';
import { renderReading } from './readingMode';

let resources = new Map<string, EmbedResource>();
let limitReached = false;
const cleanup = new WeakMap<HTMLElement, () => void>();
export function setEmbedResources(entries: EmbedResource[]) {
  limitReached = entries.length >= MAX_EMBEDS;
  resources = new Map(entries.map(entry => [entry.key, JSON.stringify(resources.get(entry.key)) === JSON.stringify(entry) ? resources.get(entry.key)! : entry]));
}
export function embedResource(key: string) { return resources.get(key); }
export function disposeEmbed(element: HTMLElement) { cleanup.get(element)?.(); }
function button(label: string, run: () => void) {
  const element = document.createElement('button'); element.type = 'button'; element.textContent = label;
  element.addEventListener('click', event => { event.preventDefault(); event.stopPropagation(); run(); }); return element;
}
export function createEmbed(ref: Pick<EmbedReference, 'key' | 'label'>, open: (href: string) => void, edit?: () => void, resource = resources.get(ref.key), editPdf = edit): HTMLElement {
  const root = document.createElement('span'); root.className = 'mf-embed';
  const showCard = () => {
    root.classList.add('mf-embed-card');
    if (root.querySelector('.mf-embed-header')) return;
    const header = document.createElement('span'); header.className = 'mf-embed-header';
    const title = document.createElement('span'); title.textContent = resource?.name ?? ref.label; header.append(title);
    if (edit) header.append(button('Edit embed', edit));
    if (resource?.href) header.append(button('Open file', () => open(resource.href)));
    root.prepend(header);
  };
  const status = (text: string) => {
    showCard();
    const message = root.querySelector<HTMLElement>('.mf-embed-status') ?? document.createElement('span');
    message.className = 'mf-embed-status'; message.textContent = text; root.append(message);
  };
  if (!resource) status(limitReached ? 'Embed preview limit reached (100 references).' : 'Loading embed…');
  else if (resource.kind === 'error') status(resource.error ?? 'The embed could not be loaded.');
  else if (resource.kind === 'file') status('Preview is unavailable for this file type.');
  else if (resource.kind === 'note') {
    const content = document.createElement('span'); content.className = 'mf-embed-note';
    content.innerHTML = renderReading(resource.text ?? '', false);
    hydrateCodeCards(content);
    for (const link of content.querySelectorAll<HTMLAnchorElement>('a')) {
      const href = rebaseEmbedHref(link.getAttribute('href') ?? '', resource.source ?? '');
      link.setAttribute('href', href);
      link.addEventListener('mousedown', event => activateLink(event, href, open));
      link.addEventListener('click', event => activateLink(event, href, open));
    }
    // Nested note/media embeds stay literal, avoiding recursive inclusion.
    root.append(content);
  } else if (resource.kind === 'pdf') {
    const container = document.createElement('span'); container.className = 'mf-embed-pdf'; root.append(container);
    const failed = () => { container.remove(); status('This PDF could not be displayed. Use Open file.'); };
    void import('./pdfEmbed').then(module => {
      if (!root.isConnected) { requestAnimationFrame(() => { if (root.isConnected) cleanup.set(root, module.renderPdf(container, resource, failed, { open: () => open(resource.href), edit: editPdf })); }); return; }
      cleanup.set(root, module.renderPdf(container, resource, failed, { open: () => open(resource.href), edit: editPdf }));
    }).catch(() => status('The PDF preview could not start. Use Open file.'));
  } else {
    const media = document.createElement(resource.kind === 'image' ? 'img' : resource.kind);
    media.className = 'mf-embed-media';
    if (media instanceof HTMLImageElement) { media.alt = resource.name; media.loading = 'lazy'; }
    else { media.controls = true; media.preload = 'metadata'; media.setAttribute('aria-label', resource.name); }
    if (resource.width) media.style.width = `${resource.width}px`;
    if (resource.height) media.style.height = `${resource.height}px`;
    media.addEventListener('error', () => { media.remove(); status('This media could not be displayed. Use Open file.'); });
    media.src = resource.uri ?? ''; root.append(media);
  }
  root.addEventListener('mousedown', event => event.stopPropagation());
  root.addEventListener('click', event => {
    event.stopPropagation();
    if (edit && event.target instanceof Element && !event.target.closest('a, button, audio, video, .mf-embed-pdf')) edit();
  });
  return root;
}
export function hydrateEmbeds(root: HTMLElement, open: (href: string) => void, editPdf?: (key: string) => void) {
  for (const placeholder of root.querySelectorAll<HTMLElement>('[data-mf-embed]')) {
    const key = placeholder.getAttribute('data-mf-embed')!;
    const element = createEmbed({ key, label: placeholder.textContent ?? 'Embedded file' }, open, undefined, resources.get(key), editPdf ? () => editPdf(key) : undefined);
    placeholder.replaceWith(element);
  }
}
