export class FileTitle {
  readonly element = document.createElement('div');
  readonly input = document.createElement('input');
  private readonly error = document.createElement('div');
  private name = '';
  constructor(commit: (title: string) => void) {
    this.element.className = 'file-title'; this.element.hidden = true;
    this.input.type = 'text'; this.input.setAttribute('aria-label', 'Filename title');
    this.input.autocomplete = 'off'; this.input.spellcheck = false;
    this.error.className = 'file-title-error'; this.error.setAttribute('role', 'alert');
    this.error.hidden = true;
    this.element.append(this.input, this.error);
    const submit = () => {
      if (this.input.readOnly || this.input.value === this.name) return;
      commit(this.input.value);
    };
    this.input.addEventListener('blur', submit);
    this.input.addEventListener('input', () => { this.error.hidden = true; });
    this.input.addEventListener('keydown', event => {
      if (event.isComposing) return;
      if (event.key === 'Enter') { event.preventDefault(); this.input.blur(); }
      if (event.key === 'Escape') { event.preventDefault(); this.input.value = this.name; this.input.blur(); }
    });
  }
  update(name: string, canRename: boolean, error?: string) {
    this.name = name.replace(/\.md$/i, '');
    this.input.value = this.name; this.input.readOnly = !canRename;
    this.element.dataset.available = 'true';
    this.error.textContent = error ?? ''; this.error.hidden = !error;
    this.input.setAttribute('aria-invalid', String(Boolean(error)));
  }
  pending() { this.input.readOnly = true; this.input.setAttribute('aria-busy', 'true'); }
  finished() { this.input.removeAttribute('aria-busy'); }
  mode(mode: string) { this.element.hidden = mode === 'source' || !this.element.dataset.available; }
}
