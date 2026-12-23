import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { mount } from './browser-harness.mjs';
import { checkTableEditing } from './table-editing-checks.mjs';
const root = path.resolve(import.meta.dirname, '..');
await mkdir(path.join(root, 'test-results'), { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.MARKFLOW_CHROME_EXECUTABLE, headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 1000 } });
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await checkTableEditing(page, mount, root);
  assert.deepEqual(errors, []);
  console.log('Table browser checks passed: editing, hover controls, menus, sorting, keyboard navigation and modes.');
} finally { await browser.close(); }
