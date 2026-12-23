import DOMPurify from 'dompurify';

const color = (value: string) => /^(?:#[\da-f]{3,8}|[a-z]+|rgba?\([\d\s,.%]+\)|hsla?\([\d\s,.%]+\))$/i.test(value);
const length = (value: string) => {
  const match = /^([\d.]+)(px|em|rem|%)$/.exec(value);
  return Boolean(match && Number.isFinite(Number(match[1])) && Number(match[1]) <= 200);
};
const styles = new Map<string, (value: string) => boolean>([
  ['color', color], ['background-color', color], ['font-size', length],
  ['font-family', value => ['monospace', 'serif', 'sans-serif'].includes(value)],
  ['letter-spacing', length],
  ['text-align', value => ['left', 'center', 'right', 'justify'].includes(value)],
  ['padding', value => { const parts = value.split(/\s+/); return parts.length <= 4 && parts.every(length); }],
  ['border-radius', length]
]);

DOMPurify.addHook('afterSanitizeAttributes', node => {
  if (!(node instanceof Element)) return;
  const raw = node.getAttribute('style');
  node.removeAttribute('style');
  if (raw && node instanceof HTMLElement) {
    const parsed = document.createElement('span').style;
    parsed.cssText = raw;
    for (const [property, allowed] of styles) {
      const value = parsed.getPropertyValue(property).trim();
      if (value.length < 128 && allowed(value)) node.style.setProperty(property, value);
    }
  }
  if (node.hasAttribute('class') && !/^highlight-(red|orange|yellow|green|blue|purple)$/.test(node.getAttribute('class')!)) node.removeAttribute('class');
});

export function sanitize(html: string): string {
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ['p', 'div', 'span', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'em', 's', 'del', 'mark', 'u', 'small', 'sub', 'sup', 'kbd', 'code', 'pre', 'blockquote', 'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'a'],
    ALLOWED_ATTR: ['href', 'title', 'style', 'class', 'start', 'align', 'data-line', 'data-mf-embed'],
    ALLOW_DATA_ATTR: false
  });
}
