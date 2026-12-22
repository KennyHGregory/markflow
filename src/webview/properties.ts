import type { Frontmatter } from '../shared/frontmatter';

function scalar(value: unknown): string {
  return value === null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
}

export function propertiesCard(properties: Frontmatter, edit?: () => void): HTMLElement {
  const card = document.createElement('section');
  card.className = 'properties'; card.setAttribute('aria-label', 'Note properties');
  const header = document.createElement('div'); header.className = 'properties-header';
  const title = document.createElement('h2'); title.textContent = 'Properties'; header.append(title);
  if (edit) {
    const button = document.createElement('button'); button.textContent = 'Edit properties';
    button.addEventListener('click', edit); header.append(button);
  }
  card.append(header);
  if (properties.error) {
    const error = document.createElement('p'); error.textContent = `Invalid properties: ${properties.error}`; card.append(error); return card;
  }
  const list = document.createElement('dl');
  for (const [key, value] of properties.entries) {
    const label = document.createElement('dt'); label.textContent = key;
    const content = document.createElement('dd');
    if (typeof value === 'boolean') {
      const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.checked = value; checkbox.disabled = true;
      checkbox.setAttribute('aria-label', key); content.append(checkbox);
    } else if (Array.isArray(value)) {
      for (const item of value) {
        const chip = document.createElement('span'); chip.className = key === 'tags' ? 'tag' : 'property-chip';
        chip.textContent = scalar(item); content.append(chip);
      }
    } else content.textContent = scalar(value);
    list.append(label, content);
  }
  card.append(list); return card;
}
