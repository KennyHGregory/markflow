import { readFile } from 'node:fs/promises';

const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const lock = JSON.parse(await readFile(new URL('../package-lock.json', import.meta.url), 'utf8'));
if (!manifest.publisher || !/^[a-z0-9][a-z0-9-]*$/i.test(manifest.publisher) || ['undefined', 'markflow-local-preview'].includes(manifest.publisher)) {
  console.error('Add your registered Marketplace publisher ID to package.json before packaging for release. See docs/RELEASING.md. For an isolated local test package, use npm run package:local.');
  process.exit(1);
}
if (manifest.version !== lock.version || manifest.version !== lock.packages[''].version) {
  throw new Error('Synchronize package.json and both root package-lock.json version entries before release.');
}
