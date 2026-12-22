// A minimal replacement keeps host edits and undo steps local to the changed range.
export function replacement(before: string, after: string) {
  let from = 0;
  while (from < before.length && from < after.length && before[from] === after[from]) from++;
  let endBefore = before.length;
  let endAfter = after.length;
  while (endBefore > from && endAfter > from && before[endBefore - 1] === after[endAfter - 1]) { endBefore--; endAfter--; }
  // Do not split UTF-16 surrogate pairs at either boundary.
  if (from > 0 && /[\uD800-\uDBFF]/.test(before[from - 1])) from--;
  if (endBefore < before.length && /[\uDC00-\uDFFF]/.test(before[endBefore])) { endBefore++; endAfter++; }
  return { from, to: endBefore, insert: after.slice(from, endAfter) };
}
export const normalize = (text: string) => text.replace(/\r\n/g, '\n');
