import path from 'node:path';
import type { EmbedReference } from '../shared/embeds';
import { safeAttachmentPath } from './attachmentStorage';

export async function resolveEmbedPath(ref: EmbedReference, source: string, root: string, files: string[]): Promise<string> {
    const name = ref.target;
    if (!name) return source;
    if (/^[a-z][a-z\d+.-]*:/i.test(name) || name.startsWith('/') || name.includes('\\') || [...name].some(c => c.charCodeAt(0) < 32)) throw new Error('Only contained local files can be embedded.');
    const local = path.resolve(path.dirname(source), name);
    await safeAttachmentPath(root, local);
    const candidates = [local, ...(ref.wiki ? [path.resolve(root, name)] : [])];
    if (ref.wiki && !path.extname(name)) candidates.push(...candidates.map(file => file + '.md'));
    let found = candidates.find(candidate => files.includes(candidate));
    if (!found && ref.wiki) {
      const requested = name.split('/').join(path.sep);
      let matches = files.filter(file => file.endsWith(path.sep + requested));
      if (!matches.length && !path.extname(name)) matches = files.filter(file => file.endsWith(path.sep + requested + '.md'));
      if (matches.length > 1) throw new Error('Multiple files match this embed. Include its folder path.');
      found = matches[0];
    }
    if (!found) throw new Error('Embedded file was not found.');
    await safeAttachmentPath(root, found); return found;
  }
