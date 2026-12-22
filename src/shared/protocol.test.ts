import { expect, it } from 'vitest';
import { isClientMessage } from './protocol';

it('rejects malformed and unknown webview messages', () => {
  for (const value of [null, {}, { type: 'edit', text: 1, version: 1, id: 1 }, { type: 'edit', text: '', version: NaN, id: 1 }, { type: 'openLink', href: 1 }, { type: 'executeCommand', command: 'arbitrary' }, { type: 'lineNumbers', value: 'yes' }]) expect(isClientMessage(value)).toBe(false);
  expect(isClientMessage({ type: 'edit', text: '', version: 1, id: 1 })).toBe(true);
  expect(isClientMessage({ type: 'spellingApply', request: 1, action: '1', version: 1 })).toBe(true);
  expect(isClientMessage({ type: 'spellingApply', request: 1, command: 'arbitrary', version: 1 })).toBe(false);
  expect(isClientMessage({ type: 'spellingActions', request: NaN, issue: '1', version: 1 })).toBe(false);
});
