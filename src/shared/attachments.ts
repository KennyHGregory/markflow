export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const MAX_ATTACHMENT_TOTAL = 20 * 1024 * 1024;
export const MAX_ATTACHMENT_FILES = 10;
export interface AttachmentData { name: string; data: string }
export type AttachmentLocation = 'workspace' | 'currentFolder' | 'subfolder' | 'folder';
export function attachmentName(name: string): string {
  if (!name || name === '.' || name === '..' || /[<>:"/\\|?*]/.test(name) || [...name].some(c => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127) || /[. ]$/.test(name) || /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name) || new TextEncoder().encode(name).length > 220) {
    throw new Error('Attachment names must be valid filenames without folders (up to 220 bytes).');
  }
  return name;
}
export function attachmentFolder(value: string): string {
  if (!value || value.split('/').some(part => { try { attachmentName(part); return false; } catch { return true; } })) throw new Error('Attachment folders must be relative paths without empty, dot or parent components.');
  return value;
}
const attachmentExtensions = /\.(?:png|jpe?g|gif|webp|svg|avif|bmp|ico|tiff?|heic|pdf|txt|csv|json|xml|html?|css|js|ts|zip|gz|tar|7z|rar|docx?|xlsx?|pptx?|odt|ods|rtf|mp[34]|m4[av]|mov|wav|ogg|flac|webm|bin|exe|dmg|pkg)$/i;
function safeRelativeAttachment(path: string): string | undefined {
  if (!path || path.includes('\\') || [...path].some(c => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127) || /\.md$/i.test(path) || path.startsWith('/') || /^[a-z][a-z\d+.-]*:/i.test(path)) return;
  return path;
}
export function wikiAttachmentPath(target: string): string | undefined {
  // Ordinary dotted note names (for example Version 1.2) retain note semantics.
  // Explicit ./ paths also identify extensionless or uncommon attachment types.
  if (target.includes('#') || target.includes('|')) return;
  try {
    const decoded = decodeURIComponent(target);
    if (!target.startsWith('./') && !attachmentExtensions.test(decoded)) return;
    return safeRelativeAttachment(decoded);
  } catch { return; }
}
export function attachmentHref(href: string): string | undefined {
  try {
    if (href.startsWith('#markflow-wiki=')) return wikiAttachmentPath(decodeURIComponent(href.slice('#markflow-wiki='.length)));
    if (!href || /^(?:[a-z][a-z\d+.-]*:|[/\\#])/i.test(href) || href.includes('?') || href.includes('#')) return;
    return safeRelativeAttachment(decodeURIComponent(href));
  } catch { return; }
}
export function wikiFileCandidate(href: string): string | undefined {
  if (!href.startsWith('#markflow-wiki=')) return;
  try {
    const target = decodeURIComponent(href.slice('#markflow-wiki='.length));
    if (target.includes('#') || target.includes('|')) return;
    return safeRelativeAttachment(decodeURIComponent(target));
  } catch { return; }
}
export function decodeWikiPath(value: string): string {
  return value.replace(/%(23|25|5b|5d|7c)/gi, (_match, hex: string) => String.fromCharCode(parseInt(hex, 16)));
}
export function attachmentMarkdown(name: string): string {
  const escaped = name.replace(/[%#|[\]]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  return `[[${escaped}]]`;
}
export function isAttachmentData(value: unknown): value is AttachmentData[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_ATTACHMENT_FILES) return false;
  let total = 0;
  return value.every(file => {
    if (!file || typeof file !== 'object' || typeof file.name !== 'string' || typeof file.data !== 'string') return false;
    try { attachmentName(file.name); } catch { return false; }
    if (file.data.length > Math.ceil(MAX_ATTACHMENT_BYTES / 3) * 4 || file.data.length % 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(file.data)) return false;
    const size = file.data.length / 4 * 3 - (file.data.endsWith('==') ? 2 : file.data.endsWith('=') ? 1 : 0);
    total += size;
    return size <= MAX_ATTACHMENT_BYTES && total <= MAX_ATTACHMENT_TOTAL;
  });
}
