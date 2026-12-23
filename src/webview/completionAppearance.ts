import type { EditorState } from '@codemirror/state';
import type { Completion } from '@codemirror/autocomplete';

export interface WikiCompletion extends Completion { path?: string }
const symbols = new Map([
  ['note', 'M5 3h10l4 4v14H5z M14 3v5h5 M8 12h8 M8 16h6'],
  ['image', 'M3 4h18v16H3z M3 16l5-5 4 4 3-3 6 6 M15 8h.01'],
  ['heading', 'M5 4v16 M19 4v16 M5 12h14'],
  ['file', 'M5 3h10l4 4v14H5z M14 3v5h5']
]);
export const wikiCompletionAppearance = {
  icons: false,
  addToOptions: [{
    position: 20,
    render(completion: Completion) {
      const icon = document.createElement('span'); icon.className = 'mf-completion-icon'; icon.setAttribute('aria-hidden', 'true');
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', '1.5'); svg.setAttribute('stroke-linejoin', 'round'); svg.setAttribute('stroke-linecap', 'round');
      const path = document.createElementNS(svg.namespaceURI, 'path'); path.setAttribute('d', symbols.get(completion.type ?? '') ?? symbols.get('file')!);
      svg.append(path); icon.append(svg); return icon;
    }
  }, {
    position: 60,
    render(completion: Completion, state: EditorState) {
      const path = document.createElement('span'); path.className = 'mf-completion-path';
      const option = completion as WikiCompletion;
      const text = option.path || 'Root folder';
      const head = state.selection.main.head;
      const before = state.doc.sliceString(state.doc.lineAt(head).from, head);
      const startOfLink = before.lastIndexOf('[[');
      const query = startOfLink < 0 || completion.type === 'heading' ? '' : before.slice(startOfLink + 2).replace(/\\/g, '/');
      const folder = (query.includes('/') ? query.slice(0, query.lastIndexOf('/')) : query).split('/').filter(part => part && part !== '.' && part !== '..').join('/');
      const start = folder ? text.toLowerCase().indexOf(folder.toLowerCase()) : -1;
      if (start < 0) path.textContent = text;
      else {
        const match = document.createElement('span'); match.className = 'cm-completionMatchedText'; match.textContent = text.slice(start, start + folder.length);
        path.append(document.createTextNode(text.slice(0, start)), match, document.createTextNode(text.slice(start + folder.length)));
      }
      path.title = completion.label;
      return path;
    }
  }]
};
