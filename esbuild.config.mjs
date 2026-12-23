import { context } from 'esbuild';
import { readFile, readdir, writeFile, copyFile, cp } from 'node:fs/promises';
import path from 'node:path';

// The VSIX ships bundles rather than node_modules; retain their license texts.
const bundledPackages = new Map();
let noticesWrite = Promise.resolve();
const notices = {
  name: 'third-party-notices',
  setup(build) {
    build.onEnd(async result => {
      if (result.errors.length || !result.metafile) return;
      for (const input of Object.keys(result.metafile.inputs)) {
        const match = input.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//);
        if (!match) continue;
        const directory = match[1];
        if (bundledPackages.has(directory)) continue;
        const manifest = JSON.parse(await readFile(path.join(directory, 'package.json'), 'utf8'));
        const files = (await readdir(directory)).filter(file => /^(license|licence|copying|notice)(\.|-|$)/i.test(file)).sort();
        if (!files.length) throw new Error(`Missing license text for bundled dependency ${manifest.name}`);
        const texts = await Promise.all(files.map(async file => `${file}\n${await readFile(path.join(directory, file), 'utf8')}`));
        bundledPackages.set(directory, `${manifest.name}@${manifest.version}\nLicense: ${manifest.license}\n\n${texts.join('\n\n')}`);
      }
      noticesWrite = noticesWrite.then(() => writeFile('dist/THIRD_PARTY_NOTICES.txt',
        'MarkFlow bundled third-party software\n\n' + [...bundledPackages.values()].sort().join('\n\n' + '='.repeat(72) + '\n\n') + '\n'));
      await noticesWrite;
      if (Object.keys(result.metafile.inputs).some(input => input.includes('node_modules/pdfjs-dist/'))) {
        await copyFile('node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs', 'dist/pdf.worker.min.mjs');
        for (const folder of ['cmaps', 'standard_fonts', 'wasm']) await cp('node_modules/pdfjs-dist/' + folder, 'dist/pdf-assets/' + folder, { recursive: true });
      }
    });
  }
};
const common = { bundle: true, sourcemap: true, metafile: true, plugins: [notices], logLevel: 'info' };
const builds = await Promise.all([
  context({ ...common, entryPoints: ['src/extension/extension.ts'], outfile: 'dist/extension.js', platform: 'node', format: 'cjs', external: ['vscode'], target: 'node20' }),
  context({ ...common, entryPoints: ['src/webview/main.ts'], outfile: 'dist/webview.js', platform: 'browser', format: 'iife', target: 'es2022' })
]);
if (process.argv.includes('--watch')) await Promise.all(builds.map(build => build.watch()));
else {
  await Promise.all(builds.map(build => build.rebuild()));
  await Promise.all(builds.map(build => build.dispose()));
}
