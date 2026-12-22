export function renamedFile(name: string, title: string): string {
  const value = title.trim();
  const controls = [...value].some(character => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127);
  if (!value || value === '.' || value === '..' || controls || /[<>:"/\\|?*]/.test(value) || /[. ]$/.test(value) || /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(value)) {
    throw new Error('Enter a valid filename without folders or reserved characters.');
  }
  const extension = /\.md$/i.exec(name)?.[0] ?? '';
  const result = value.replace(/\.md$/i, '') + extension;
  if (!result || result === extension || new TextEncoder().encode(result).length > 255) throw new Error('The filename is empty or too long.');
  return result;
}
