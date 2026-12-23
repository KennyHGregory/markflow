import stringWidth from 'string-width';
import { markdown } from './markdown';

export type TableAlignment = '' | 'left' | 'center' | 'right';
export interface TableCell { text: string; from: number; to: number }
export interface MarkdownTable { rows: TableCell[][]; align: TableAlignment[] }

// GFM splits on unescaped pipes, including pipes inside code spans. Keep exact
// source offsets for parsed cells; visual edits serialize a padded source table.
function cells(line: string, offset: number): TableCell[] {
  const pipes: number[] = [];
  let escaped = false;
  for (let index = 0; index < line.length; index++) {
    if (line[index] === '|' && !escaped) pipes.push(index);
    escaped = line[index] === '\\';
  }
  let start = 0; let end = line.length;
  if (pipes.length && !line.slice(0, pipes[0]).trim()) start = pipes.shift()! + 1;
  if (pipes.length && !line.slice(pipes[pipes.length - 1] + 1).trim()) end = pipes.pop()!;
  const result: TableCell[] = [];
  for (const stop of [...pipes, end]) {
    const raw = line.slice(start, stop);
    const leading = raw.length - raw.trimStart().length;
    const text = raw.trim();
    result.push({ text, from: offset + start + leading, to: offset + start + leading + text.length });
    start = stop + 1;
  }
  return result;
}
export function parseTable(raw: string): MarkdownTable | undefined {
  const lines = raw.split('\n');
  if (lines.length < 2) return;
  const header = cells(lines[0], 0);
  const delimiters = cells(lines[1], lines[0].length + 1);
  if (!header.length || delimiters.length !== header.length || delimiters.some(cell => !/^:?-+:?$/.test(cell.text))) return;
  const align: TableAlignment[] = delimiters.map(cell => cell.text.startsWith(':') ? cell.text.endsWith(':') ? 'center' : 'left' : cell.text.endsWith(':') ? 'right' : '');
  const rows = [header];
  let offset = lines[0].length + lines[1].length + 2;
  for (const line of lines.slice(2)) { rows.push(cells(line, offset)); offset += line.length + 1; }
  return { rows, align };
}
export function tableMarkdown(rows: string[][], align: TableAlignment[]): string {
  const width = (text: string) => stringWidth(text, { countAnsiEscapeCodes: true });
  const widths = align.map(value => 3 + (value === 'center' ? 2 : value ? 1 : 0));
  for (const row of rows) for (let column = 0; column < row.length; column++) widths[column] = Math.max(widths[column] ?? 3, width(row[column]));
  const padded = (text: string, column: number) => {
    const remaining = widths[column] - width(text);
    const before = align[column] === 'right' ? remaining : align[column] === 'center' ? Math.floor(remaining / 2) : 0;
    return ' '.repeat(before) + text + ' '.repeat(remaining - before);
  };
  const line = (row: string[]) => '| ' + Array.from({ length: Math.max(row.length, align.length) }, (_, column) => padded(row[column] ?? '', column)).join(' | ') + ' |';
  const separator = align.map((value, column) => {
    const left = value === 'left' || value === 'center' ? ':' : '';
    const right = value === 'right' || value === 'center' ? ':' : '';
    return left + '-'.repeat(widths[column] - left.length - right.length) + right;
  });
  return [line(rows[0]), line(separator), ...rows.slice(1).map(line)].join('\n');
}
export type TableAction = 'rowAbove' | 'rowBelow' | 'rowUp' | 'rowDown' | 'rowDuplicate' | 'rowDelete' | 'columnLeft' | 'columnRight' | 'columnPrevious' | 'columnNext' | 'columnDuplicate' | 'columnDelete' | 'alignLeft' | 'alignCenter' | 'alignRight' | 'sortAscending' | 'sortDescending';
export function tableActionEnabled(table: MarkdownTable, action: TableAction, row: number, column: number): boolean {
  if (row < 0 || row >= table.rows.length || column < 0 || column >= table.align.length) return false;
  switch (action) {
    case 'rowAbove': case 'rowDelete': return row > 0;
    case 'rowUp': return row > 1;
    case 'rowDown': return row > 0 && row < table.rows.length - 1;
    case 'columnPrevious': return column > 0;
    case 'columnNext': return column < table.align.length - 1;
    case 'columnDelete': return table.align.length > 1;
    default: return true;
  }
}
function label(raw: string): string {
  const tokens = markdown.parseInline(raw.replace(/\\\|/g, '|'), {});
  return tokens.flatMap(token => token.children ?? []).filter(token => ['text', 'code_inline'].includes(token.type)).map(token => token.content).join('');
}
export function changeTable(table: MarkdownTable, action: TableAction, row: number, column: number): string | undefined {
  if (!tableActionEnabled(table, action, row, column)) return;
  // Keep surplus source cells as well as padding short rows. All visual edits
  // use the same aligned Markdown serializer.
  const rows = table.rows.map(cells => Array.from({ length: Math.max(cells.length, table.align.length) }, (_, index) => cells[index]?.text ?? ''));
  const align = [...table.align];
  const blank = () => Array<string>(align.length).fill('');
  switch (action) {
    case 'rowAbove': rows.splice(row, 0, blank()); break;
    case 'rowBelow': rows.splice(row + 1, 0, blank()); break;
    case 'rowUp': [rows[row - 1], rows[row]] = [rows[row], rows[row - 1]]; break;
    case 'rowDown': [rows[row + 1], rows[row]] = [rows[row], rows[row + 1]]; break;
    case 'rowDuplicate': rows.splice(row + 1, 0, [...rows[row]]); break;
    case 'rowDelete': rows.splice(row, 1); break;
    case 'columnLeft': case 'columnRight': case 'columnDuplicate': {
      const index = column + (action === 'columnLeft' ? 0 : 1);
      for (const cells of rows) cells.splice(index, 0, action === 'columnDuplicate' ? cells[column] : '');
      align.splice(index, 0, action === 'columnDuplicate' ? align[column] : ''); break;
    }
    case 'columnPrevious': case 'columnNext': {
      const next = column + (action === 'columnPrevious' ? -1 : 1);
      for (const cells of rows) [cells[column], cells[next]] = [cells[next], cells[column]];
      [align[column], align[next]] = [align[next], align[column]]; break;
    }
    case 'columnDelete': for (const cells of rows) cells.splice(column, 1); align.splice(column, 1); break;
    case 'alignLeft': align[column] = 'left'; break;
    case 'alignCenter': align[column] = 'center'; break;
    case 'alignRight': align[column] = 'right'; break;
    case 'sortAscending': case 'sortDescending': {
      const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
      const sorted = rows.slice(1).map((cells, index) => ({ cells, index, label: label(cells[column]) })).sort((a, b) => (action === 'sortAscending' ? 1 : -1) * collator.compare(a.label, b.label) || a.index - b.index);
      rows.splice(1, rows.length - 1, ...sorted.map(item => item.cells)); break;
    }
  }
  return tableMarkdown(rows, align);
}
export function columnLabel(index: number): string {
  let label = '';
  for (let number = index + 1; number > 0; number = Math.floor((number - 1) / 26)) label = String.fromCharCode(97 + (number - 1) % 26) + label;
  return label;
}
