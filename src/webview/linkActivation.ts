// VS Code also handles anchor clicks at the window level, ignoring defaultPrevented.
// Own both pointer events so modifier activation opens once, including macOS Ctrl+Click.
export function activateLink(event: MouseEvent, href: string, open: (href: string) => void) {
  if (event.button !== 0) return;
  const modified = event.ctrlKey || event.metaKey;
  if (event.type === 'mousedown' && !modified) return;
  event.preventDefault(); event.stopPropagation();
  if (event.type === 'mousedown' || !modified) open(href);
}
