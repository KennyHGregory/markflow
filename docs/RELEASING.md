# Preparing MarkFlow for Visual Studio Marketplace

## Initial version and status

Keep **0.1.0** for the initial release. This version already exists in `package.json` and the root lockfile entries; this preparation does not bump it. `preview: true` gives the Marketplace listing a Preview label. That label is separate from the opt-in pre-release update channel.

The owner selected the **regular release channel with the Preview label** for the initial release. Package with `npm run package:vsix` without `--pre-release`. Marketplace versions use numeric `major.minor.patch`; keep `0.1.0`.

The initial changelog was finalized under `[0.1.0] - 2026-12-22`, leaving an empty Unreleased section. This records release preparation, not Marketplace publication. Future version changes must also synchronize both root package-lock version entries.

## Publisher and author

The author is **Kenny Gregory** and the registered Marketplace publisher ID supplied by the owner is **KennyGregory**. The manifest uses that exact ID, giving the extension the identity `KennyGregory.markflow-markdown`. GitHub links target `https://github.com/KennyHGregory/markflow`. These links need to be public and available before upload, including README images on the `main` branch.

The Marketplace publisher is a separate identity, not imported from GitHub:

1. Sign in to [Marketplace publisher management](https://marketplace.visualstudio.com/manage) with your Microsoft account.
2. Create a publisher and choose its public display name and permanent publisher ID.
3. Keep the exact registered ID in the top-level `publisher` field in `package.json`; `KennyGregory` is configured for this project.
4. The Marketplace rejected both `markflow` and `markflow-editor` as already taken. The package now uses `markflow-markdown`, with the display name **MarkFlow Markdown** because **MarkFlow** is also taken. Availability of the new name remains subject to Marketplace upload validation. Upload `markflow-markdown-0.1.0.vsix`; older `markflow-0.1.0.vsix` and `markflow-editor-0.1.0.vsix` artifacts have rejected identities.

No publishing token belongs in the repository, screenshots, or chat. For automated publishing, follow Microsoft's current [Trusted Publishing instructions](https://code.visualstudio.com/api/working-with-extensions/publishing-extension#secure-automated-publishing-to-visual-studio-marketplace). For an initial manual upload, the publisher management page accepts a packaged VSIX.

## License and presentation review

- Review the root LICENSE before publication: MIT terms plus Commons Clause 1.0, with Kenny Gregory as licensor. It permits internal commercial use while restricting selling the software and paid products/services deriving their value entirely or substantially from it. It is source available, not OSI-approved open source. This does not prohibit every independently valuable commercial derivative; consult the actual terms and obtain legal review if a broader prohibition is essential.
- Bundled third-party software keeps its original terms. The build emits its license texts separately in `dist/THIRD_PARTY_NOTICES.txt`.
- The README uses actual desktop webview PNGs. PNGs make the appearance easy to inspect; a short optional GIF can later demonstrate editing, folding, and mode switching. Do not use the imported reference screenshots as pictures of implemented functionality.
- The manifest uses the square PNG at `media/icon.png` for the Marketplace icon. Its generation details are in [ICON.md](ICON.md). Check its appearance at small sizes when reviewing the listing. Do not use SVG for the Marketplace icon.
- Retain the preview label and explicit limitations. Do not claim untested Windows/Linux behavior or unsupported embed variants, math, or callout support.

## Local verification and packaging

Use Node.js 24 LTS:

```sh
npm ci
npm run typecheck
npm run build
npm run security
npm audit --audit-level=moderate
npm run package:list
npm run package:vsix
```

The packaging command requires the registered `publisher` field. It invokes `vscode:prepublish` automatically, then creates `markflow-markdown-0.1.0.vsix`. It does not publish, create a release, or increment the version. `private: true` prevents accidental npm publication; it does not make a VSIX private in Marketplace.

For a separate local test identity, run `npm run package:local` to build `markflow-markdown-0.1.0-local-preview.vsix`. This stages the allowlisted files in a temporary directory, gives only that copy the explicit test identity `markflow-local-preview.markflow-markdown` and display name **MarkFlow (local preview)**, and leaves the real manifest untouched. It is for local installation only; never upload it. Uninstall the local preview before installing the eventual published extension, since their identities differ. The release command rejects missing and local-test publisher IDs; `vsce` itself can otherwise generate a package with an undefined publisher.

The file list should contain only `package.json`, README, changelog, LICENSE, documentation, listing images, the three runtime bundles, and third-party notices. No `node_modules`, `dist/test`, source maps, test results, development profiles, or environment files should appear. `--no-dependencies` is deliberate: runtime dependencies are already bundled.

Install the resulting VSIX in a clean desktop VS Code profile with **Extensions: Install from VSIX…**. Verify opening Markdown, all modes, typing/save/reopen, task edits, folds, note creation and renaming, and Code Spell Checker. Run the documented browser/desktop suites in [SECURITY.md](SECURITY.md); test on Windows and Linux before claiming those platforms are validated. Minimum supported VS Code is declared as 1.95; also smoke-test that version before claiming minimum-version validation.

The local preview VSIX was installed in an isolated macOS profile and verified through a separate test driver that activated the installed extension and opened the note with MarkFlow. All modes, a task edit, and saving that edit to disk passed. A preceding fresh-profile launch initially selected the built-in text editor; automatic first-open selection remains a release check. The README documents **Reopen Editor With… → MarkFlow**. This installed-package check does not establish automatic association or full typing/undo coverage.

The owner subsequently reported that the manual test of `markflow-0.1.0.vsix` passed. This is owner-reported validation of the packaged extension, separate from the automated test-driver check. Automatic first-open association was not separately confirmed.

## Refresh screenshots

```sh
MARKFLOW_VSCODE_EXECUTABLE="/Applications/Visual Studio Code.app/Contents/MacOS/Code" \
MARKFLOW_CSPELL_PATH="/path/to/streetsidesoftware.code-spell-checker-version" \
npm run screenshots
```

The script creates a temporary sample workspace and isolated profile, opens the real extension, and captures its webview without desktop chrome or personal paths. It writes `media/live-preview.png`, `media/source.png`, and `media/reading.png`. Code Spell Checker is optional, but supplying it avoids the missing-checker installation prompt in editing-mode screenshots. Inspect the images before committing.

## Final publication steps

1. Confirm access to the `KennyGregory` publisher account; review the license and icon.
2. Make the GitHub repository public and push all README-linked files to `main`.
3. Finalize the changelog and rerun verification/packaging. Inspect and install the exact VSIX intended for upload.
4. Upload that VSIX from the publisher management page when ready to publish.
5. Verify the live listing, screenshots, license, preview status, and a fresh installation.

The publisher ID was supplied by the owner. These preparation steps do not sign in to Marketplace or publish a package.

References: [Publishing extensions](https://code.visualstudio.com/api/working-with-extensions/publishing-extension), [extension manifest](https://code.visualstudio.com/api/references/extension-manifest), and [Commons Clause](https://commonsclause.com/).
