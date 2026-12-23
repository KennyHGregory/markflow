# MarkFlow – Security & Testing Guide

## Commands

Run from the repository root with Node.js 24 LTS and installed dependencies.

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | Strict TypeScript checks |
| `npm run build` | Bundle extension host and webview separately with esbuild |
| `npm test` | Vitest tests for Markdown structure, rendering safety, CodeMirror, and synchronization |
| `npm run lint` | ESLint, TypeScript rules and compatible security-plugin rules |
| `npm audit --omit=dev --audit-level=moderate` | Check shipped runtime dependencies for known advisories |
| `npm run security` | Lint, unit/component tests, runtime dependency audit |
| `npm audit --audit-level=moderate` | Also audit development dependencies, including the packaging tool |
| `npm run package:list` | Inspect the VSIX file allowlist before packaging |
| `npm run test:integration` | Build and run a VS Code desktop smoke test; downloads a test VS Code unless an executable is supplied |
| `npm run test:embeds` | Host embed resolution, isolated preview-directory grants and live Markdown note updates against real VS Code documents using a captured webview transport |
| `npm run test:embeds-ui` | Native VS Code webview PNG loading, spaced filenames, sizing, Markdown images, PDF canvas rendering, proportional whole-page fit, zoom without viewer resizing, page entry/list/navigation, rotation, source controls, and arrow-key source entry in both rendered modes; requires `MARKFLOW_VSCODE_EXECUTABLE` |
| `npm run test:browser` | Build and exercise the webview in headless Chromium, including media embeds, PDF fit/zoom/navigation/rotation/source controls and editor modes; requires a browser executable |
| `npm run test:tables` | Focused Chrome checks for table cell typing, hover controls, row/column menus, sorting/alignment, source formatting and modes |
| `npm run test:vscode-ui` | Verify headings, filename-title rename and incoming link updates, wiki navigation, heading reveal and missing-note creation in a real desktop webview; requires `MARKFLOW_VSCODE_EXECUTABLE` |
| `npm run test:spelling` | Real Code Spell Checker diagnostics, corrections, CRLF offsets, stale action rejection and dictionary updates in a temporary workspace |
| `npm run test:spelling-ui` | Real spelling UI in both editing modes, correction/dictionary menus, and absence of spelling marks in Reading Mode |

Set `MARKFLOW_VSCODE_EXECUTABLE` to a VS Code executable to reuse an installation. Set `MARKFLOW_CHROME_EXECUTABLE` to a Chrome/Chromium executable for browser tests. For example on macOS:

```sh
MARKFLOW_VSCODE_EXECUTABLE="/Applications/Visual Studio Code.app/Contents/MacOS/Code" npm run test:integration
MARKFLOW_CHROME_EXECUTABLE="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" npm run test:browser
MARKFLOW_VSCODE_EXECUTABLE="/Applications/Visual Studio Code.app/Contents/MacOS/Code" npm run test:vscode-ui
```

Browser screenshots go to ignored `test-results/`. Desktop tests use an isolated `.vscode-test/` profile. They do not use the user's installed extensions. The browser harness simulates host messages; it is not a substitute for full desktop interaction testing.

Spelling tests require `MARKFLOW_CSPELL_PATH` pointing to an installed Code Spell Checker directory; the harness copies it into an ignored extension directory and uses temporary profiles/workspaces so dictionary actions do not change personal settings. See [SPELLING.md](SPELLING.md).

## Implemented controls

- **Webview CSP:** [MarkFlowEditorProvider.ts](../src/extension/MarkFlowEditorProvider.ts) uses `default-src 'none'`, a per-webview random script nonce, local bundled resources, and no remote-image or remote-script loading. Images/media and fetches use the webview resource origin; PDF.js workers run from blob URLs containing the bundled standalone worker code fetched by the main webview. Worker-side asset fetching is disabled; font, character-map and decoder bytes are fetched by the main webview from bundled resource URLs. Script policy permits bundled local modules and WebAssembly decoding, without ordinary `unsafe-eval`. PDF fonts may use generated blob URLs. Inline styles are permitted for CodeMirror's dynamic layout.
- **Rendering:** Note HTML is parsed and then sanitized through a fixed tag/attribute allowlist in [sanitize.ts](../src/webview/sanitize.ts). DOMPurify removes scripts, event handlers, forms, images, iframes and unsafe URLs. CSS is limited to validated colors, bounded lengths, basic font families, alignment, padding and border radius; URL-bearing styles, positioning and arbitrary properties are discarded. Both Reading Mode and HTML/highlight Live Preview widgets use this path. Properties use DOM text nodes, and YAML alias expansion is disabled.
- **Navigation:** HTTP(S) destinations open externally. Wiki and relative Markdown links resolve within the current workspace folder (or the current file's folder for standalone notes). Host-side lexical and canonical path checks reject traversal, symlink escapes and dangling symlinks; arbitrary file URIs, commands and scripts remain blocked. Note metadata sent to the webview contains relative filenames and headings only.
- **Note creation:** Missing notes require workspace trust and use VS Code file creation with overwrite disabled, validated filename components and parent-directory containment. Existing notes are opened without replacing their contents. Explicit heading requests initialize newly created notes; missing headings in existing notes only show a message.
- **Attachments:** Imports and local file opening require a trusted workspace and a local note. Destination paths use lexical/canonical containment and reject dangling/escaping symlinks. Writes use exclusive creation and numeric collision suffixes after a case-insensitive scan of names throughout the current root; imports within MarkFlow are serialized per canonical root. Recursive scans check containment and do not traverse directory symlinks. Bare wiki filenames resolve across the same scope, with a picker for existing duplicates and canonical checks before opening. Names and relative folder settings reject traversal and reserved characters. The host validates clipboard/drop base64 payloads, with limits of 10 files, 10 MiB per file and 20 MiB total. Picker files are read through one handle into a bounded buffer. Wiki completion scans send workspace-relative paths only, omit symlinks, and check containment without reading non-Markdown contents. All-file completion metadata requires workspace trust. Only the host file picker can supply source paths; webview imports carry bytes and basenames. New files use filename-only wiki links; existing Markdown file links still open; inline media previews use host-validated resources only; raw HTML images stay blocked. Storage tests cover escapes, dangling symlinks and concurrent collisions. Native desktop import interactions remain to be verified.
- **Embeds:** The host derives references from the bound document parser, excluding code and YAML; clients cannot request arbitrary embed paths or contents. Resolution uses lexical/canonical containment and a symlink-filtered file list. The webview receives sanitized note previews or URLs for validated media copies. Because VS Code resource roots require directories, `localResourceRoots` contains the bundle directory and an editor-owned temporary preview directory. Media is copied through bounded reads (20 MiB maximum) to generated filenames; original workspace directories are not granted access. Unchanged copies are reused, updates replace them atomically, and closing the panel removes the preview directory. Notes are sanitized again and nested embeds are not expanded. Previews are limited to 100 references, 20 MiB/file and 1 MiB/note. PDF.js renders canvas pages without exposing scripting, forms or annotations. Canvas bitmaps are limited to 8 million pixels and 8192 pixels per dimension independently of CSS zoom; the page list renders a bounded range of nearby pages. Viewer controls do not modify the Markdown. Missing/ambiguous references produce cards, not file creation. See [EMBEDS.md](EMBEDS.md).
- **Message validation:** The host validates incoming message types and fields. Clients cannot select another document to edit; each panel is bound to its own document.
- **Document edits:** Version checks reject stale snapshots. Conflicting local text remains available until the user saves a draft copy in an untitled Markdown document. Save/dirty events without text changes are filtered, and duplicate snapshots or echoes of pending edits do not overwrite queued typing or raise false conflicts. The edit lock is released before acknowledgement delivery so the next queued request can proceed. Desktop regression tests cover that delivery race and verify that actual stale edits still reject. No automatic overwrite/rebase is attempted.
- **Dependencies:** `package-lock.json` is tracked. Dependencies and generated bundles are ignored in Git. Security rules for unsafe regexes remain enabled; the object-injection heuristic is disabled because parser arrays and text offsets use numeric indexing.
- **Packaging:** The VSIX uses an explicit file allowlist and `--no-dependencies` because esbuild bundles runtime dependencies. Source maps, test harnesses, local profiles, reference screenshots, and development dependencies are excluded. Builds generate `dist/THIRD_PARTY_NOTICES.txt` from bundled dependency licenses. The development-only `@vscode/vsce` dependency overrides minimatch to a patched 11.x version; validate packaging and both audits when updating this override.
- **Spelling:** Diagnostics are restricted to Code Spell Checker and the bound document. The host retains code actions and sends opaque IDs/titles to the webview, validating URI, document version and exact word before application. Webview messages cannot specify arbitrary commands or edits. Corrections and dictionary changes use trusted provider actions. Reading Mode does not render spelling marks, and browser spellcheck is disabled on its surface.

Filename-title renames are limited to the bound local file's existing folder. The host rejects paths, control characters, reserved filenames and overlong names, retains the Markdown extension, and uses VS Code's file operation with overwrite disabled. Pending text edits drain before a rename; collision, unsaved-text preservation and subsequent edits have desktop regression coverage. In trusted workspaces, the default-enabled rename-link setting adds parser-derived WorkspaceEdits before VS Code file operations, excluding YAML, code and ambiguous/unresolved targets. Updated reference documents retain normal save/dirty behavior.

## Planned controls

Remote resources, recursive/block/canvas/search embeds, and PDF text selection/search/annotations need separate designs and tests. Local media/note embeds and PDF fit, zoom, page navigation, rotation, Open file and source controls are implemented; see [EMBEDS.md](EMBEDS.md). KaTeX and other future rich renderers will require bundled local assets and their own safety tests.

## Current validation

Version 0.2.0 preparation on 2026-12-23 passed type checking, bundling, lint, all 108 unit/component tests, the full Chrome webview suite, the macOS desktop activation/document/synchronization/note-link smoke checks and the embed host checks. Both the full dependency audit and runtime-only audit reported zero known vulnerabilities at validation time. This does not establish that the extension is vulnerability-free.

The 0.2.0 release VSIX's inventory and isolated macOS installation were also checked using its real publisher identity. A separate driver verified the installed version, activation, the custom editor, all modes, native document edits/save/undo/redo, PDF assets and license notices. This does not establish full webview typing/undo or automatic first-open association; see [RELEASING.md](RELEASING.md).

Native Chromium/OS spelling, platform coverage beyond macOS, and complete desktop save/undo/redo interactions remain unverified. The Code Spell Checker bridge has real extension and webview coverage. See [FEATURES.md](FEATURES.md) for feature status and limits.
