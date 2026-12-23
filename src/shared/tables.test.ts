import stringWidth from 'string-width';
import { describe, expect, it } from 'vitest';
import { changeTable, columnLabel, parseTable, tableActionEnabled, tableMarkdown } from './tables';

describe('Markdown table editing', () => {
  it('pads every source column to its longest cell and fills the separator row', () => {
    const rows = [['Name', 'Status', 'Priority'], ['Project A', 'Complete', 'High'], ['Project B', 'In Progress', 'Medium'], ['Project C', 'Pending', 'Low']];
    const formatted = tableMarkdown(rows, ['', '', '']);
    expect(formatted).toBe([
      '| Name      | Status      | Priority |',
      '| --------- | ----------- | -------- |',
      '| Project A | Complete    | High     |',
      '| Project B | In Progress | Medium   |',
      '| Project C | Pending     | Low      |'
    ].join('\n'));
    const parsed = parseTable(formatted)!;
    expect(parsed.rows.map(row => row.map(cell => cell.text))).toEqual(rows);
    expect(tableMarkdown(parsed.rows.map(row => row.map(cell => cell.text)), parsed.align)).toBe(formatted);
  });
  it('aligns Unicode and escaped Markdown source while preserving alignment markers and cell content', () => {
    const rows = [['Name', 'Code', 'Value'], ['表', 'a\\|b', '**yes**'], ['e\u0301', '`x`', '10'], ['🟢', 'text', '2']];
    const formatted = tableMarkdown(rows, ['left', 'center', 'right']);
    const pipes = (line: string) => [...line.matchAll(/(?<!\\)\|/g)].map(match => stringWidth(line.slice(0, match.index)));
    const offsets = formatted.split('\n').map(pipes);
    expect(offsets.every(row => JSON.stringify(row) === JSON.stringify(offsets[0]))).toBe(true);
    const parsed = parseTable(formatted)!;
    expect(parsed.rows.map(row => row.map(cell => cell.text))).toEqual(rows);
    expect(parsed.align).toEqual(['left', 'center', 'right']);
    expect(tableMarkdown(parsed.rows.map(row => row.map(cell => cell.text)), parsed.align)).toBe(formatted);
    const short = parseTable(tableMarkdown([['A', 'B'], ['one'], ['two', 'three', 'surplus']], ['', '']))!;
    expect(short.rows[1].map(cell => cell.text)).toEqual(['one', '']);
    expect(short.rows[2].map(cell => cell.text)).toEqual(['two', 'three', 'surplus']);
  });
  it('maps optional border pipes, empty/short cells and escaped pipes to exact source offsets', () => {
    const raw = ' Name | Code | Note\n :--- | :---: | ---:\n a\\|b | `c\\|d` |\n short';
    const table = parseTable(raw)!;
    expect(table.align).toEqual(['left', 'center', 'right']);
    expect(table.rows.map(row => row.map(cell => cell.text))).toEqual([['Name', 'Code', 'Note'], ['a\\|b', '`c\\|d`'], ['short']]);
    for (const row of table.rows) for (const cell of row) expect(raw.slice(cell.from, cell.to)).toBe(cell.text);
    expect(parseTable('not a table')).toBeUndefined();
    expect(parseTable('| a | b |\n| --- | invalid |')).toBeUndefined();
    expect([0, 25, 26, 51, 52, 701, 702].map(columnLabel)).toEqual(['a', 'z', 'aa', 'az', 'ba', 'zz', 'aaa']);
  });
  it('adds, duplicates, reorders and removes body rows while protecting the header', () => {
    const table = parseTable('| Name | Value |\n| --- | ---: |\n| A | 1 |\n| B | 2 |')!;
    const values = (action: Parameters<typeof changeTable>[1], row: number) => parseTable(changeTable(table, action, row, 0)!)?.rows.map(cells => cells.map(cell => cell.text));
    expect(values('rowAbove', 1)).toEqual([['Name', 'Value'], ['', ''], ['A', '1'], ['B', '2']]);
    expect(values('rowBelow', 2)).toEqual([['Name', 'Value'], ['A', '1'], ['B', '2'], ['', '']]);
    expect(values('rowDuplicate', 1)).toEqual([['Name', 'Value'], ['A', '1'], ['A', '1'], ['B', '2']]);
    expect(values('rowUp', 2)).toEqual([['Name', 'Value'], ['B', '2'], ['A', '1']]);
    expect(values('rowDown', 1)).toEqual(values('rowUp', 2));
    expect(values('rowDelete', 1)).toEqual([['Name', 'Value'], ['B', '2']]);
    expect(tableActionEnabled(table, 'rowDelete', 0, 0)).toBe(false);
    expect(tableActionEnabled(table, 'rowAbove', 0, 0)).toBe(false);
    expect(changeTable(table, 'rowUp', 1, 0)).toBeUndefined();
  });
  it('moves column data and alignment together and keeps the last column valid', () => {
    const table = parseTable('| A | B |\n| :--- | ---: |\n| one | two |')!;
    const changed = (action: Parameters<typeof changeTable>[1], column = 0) => parseTable(changeTable(table, action, 1, column)!)!;
    expect(changed('columnLeft').rows[1].map(cell => cell.text)).toEqual(['', 'one', 'two']);
    expect(changed('columnRight').rows[1].map(cell => cell.text)).toEqual(['one', '', 'two']);
    expect(changed('columnDuplicate', 1).align).toEqual(['left', 'right', 'right']);
    expect(changed('columnNext').rows[0].map(cell => cell.text)).toEqual(['B', 'A']);
    expect(changed('columnNext').align).toEqual(['right', 'left']);
    expect(changed('columnPrevious', 1).align).toEqual(['right', 'left']);
    expect(changed('columnDelete', 1).rows[1].map(cell => cell.text)).toEqual(['one']);
    expect(changed('alignCenter').align).toEqual(['center', 'right']);
    expect(changed('alignRight').align).toEqual(['right', 'right']);
    expect(changed('alignLeft', 1).align).toEqual(['left', 'left']);
    expect(changeTable(changed('columnDelete'), 'columnDelete', 0, 0)).toBeUndefined();
  });
  it('sorts visible labels naturally, keeps ties stable and never sorts the header', () => {
    const table = parseTable('| Name | ID |\n| --- | --- |\n| **Item 10** | a |\n| Item 2 | b |\n| *item 2* | c |')!;
    const ids = (action: 'sortAscending' | 'sortDescending') => parseTable(changeTable(table, action, 1, 0)!)!.rows.map(row => row[1].text);
    expect(ids('sortAscending')).toEqual(['ID', 'b', 'c', 'a']);
    expect(ids('sortDescending')).toEqual(['ID', 'a', 'b', 'c']);
  });
});
