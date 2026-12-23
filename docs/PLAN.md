# MarkFlow – Extension Plan

> **Goal:** Bring an Obsidian-like Markdown editing and note-taking experience to VS Code, centered on seamless **Live Preview** editing, rich syntax support, wiki links, attachment management, and reliable **spell checking** across all editing modes.

**Scope:** Desktop VS Code on macOS, Windows, and Linux. Browser-based VS Code is deferred. Code Spell Checker is an accepted dependency for spelling diagnostics and suggestions.

**Version 0.2.0:** Prepared on 2026-12-23, bringing visual table editing, aligned table source, richer Live Preview blocks and persistent code editing styles, local embeds/attachment imports, and expanded all-file wiki completion since 0.1.0. See [CHANGELOG.md](../CHANGELOG.md). Remaining scope and validation gaps below are still planned; version preparation does not imply publication.

**Progress:** The initial desktop foundation has been built: three modes, versioned document synchronization, basic Live Preview, HTTP(S) hyperlinks, heading/list folding, task checkboxes, line-number configuration, YAML Properties display, highlights and constrained HTML text formatting. Dark content styling now follows the supplied references. Automated component/browser checks and a macOS desktop activation/document smoke test pass. Windows/Linux and full desktop editing lifecycle verification remain pending. [FEATURES.md](FEATURES.md) is the source of truth for implemented behavior; requirements below describe the target product.

The rendered views also include an editable filename title above Properties/content. Renaming uses a validated same-folder VS Code file operation after pending text edits complete; the title is independent of Markdown headings and YAML properties. Note links now include workspace indexing, wiki/relative navigation, aliases, heading targets, autocomplete, safe missing-note creation, and link updates during VS Code renames/moves. Attachments now support clipboard-file/image saving, drag-and-drop and a file picker, configurable storage defaulting to a local `attachments` subfolder, workspace-wide unique filenames, and filename-only wiki links/embeds. Local image, audio/video, PDF and note/heading previews are implemented. Wiki autocomplete includes other regular files of every type, excludes the current file, accepts Enter/Tab, filters by filename or path, and uses a compact filename/folder menu. See [NOTE_LINKS.md](NOTE_LINKS.md) and [FEATURES.md](FEATURES.md) for scope and verification limits.

---

## 1. Core Requirements

### 1.1 Editor Modes
- **Live Preview (Default):** Shows rendered Markdown inline. When the cursor moves onto or near a Markdown construct (e.g., heading, bold, link, callout, math, code), the raw Markdown syntax for that line/token is revealed for direct editing. Document-level tables use direct rendered-cell editing and row/column controls; Source Mode exposes their full Markdown.
- **Source Mode:** Raw Markdown editing with optional syntax highlighting and familiar VS Code editing behavior.
- **Reading Mode:** Clean, distraction-free rendered view (read-only) with clickable links, checkboxes, and copy buttons.
- **Mode Switching:** Quick toggle via editor title bar button, status bar indicator, and command palette / keybinding.

### 1.2 Markdown Syntax Support
Standard CommonMark / GFM plus Obsidian-flavored extensions:
- **Standard:** Headings, bold/italic/strikethrough, blockquotes, lists (ordered, unordered, nested), task lists (`- [ ]` / `- [x]`), tables, horizontal rules, inline code, fenced code blocks.
- **Clickable Hyperlinks:** Markdown links such as `[https://www.google.com](https://www.google.com)` must open their destination when clicked in Live Preview and Reading Mode. Support both URL labels and descriptive labels; allow `Ctrl/Cmd+Click` while editing link syntax in Live Preview or Source Mode.
- **Collapsible Nested Lists:** Ordered lists, unordered lists, and checklists must support collapsing and expanding indented children in Live Preview and Reading Mode using chevrons like headings. Keep the parent item visible, hide only its descendants up to the next item at the same or lesser indentation, and support mixed list types and independent folding at multiple nesting levels. Folding must preserve the Markdown and checkbox states.
- **Highlights:** `==highlighted text==` (double equals).
- **Wiki Links:** `[[Note]]`, `[[Note|Alias]]`, `[[Note#Heading]]`, `[[#Heading]]`.
- **Embeds:** `![[image.png]]`, `![[image.png|300]]` (width sizing), and optionally `![[OtherNote]]` / `![[OtherNote#Heading]]`.
- **Comments:** `%%hidden comment%%` (hidden in Reading mode, visible/dimmed in Live Preview & Source).
- **Math & Diagrams (TBD scope):** LaTeX (`$...$`, `$$...$$`) and Mermaid code blocks.
- **Callouts (TBD scope):** `> [!NOTE]`, `> [!TIP]`, `> [!WARNING]`, etc.
- **YAML Frontmatter / Properties:** Display is implemented in both rendered modes, with YAML source editing in Live Preview; direct property-field editing remains future scope.

### 1.3 Spell Check Support (Critical Requirement)
- Spell checking **must** work reliably in **every editing mode** (Live Preview and Source Mode).
- **Why this matters:** Many VS Code custom webview editors (e.g., standalone CodeMirror/ProseMirror webviews) break VS Code's native extension ecosystem (like *Code Spell Checker* / `cSpell`), or disable browser spellcheck.
- **Decision, implemented:** A host-side Code Spell Checker diagnostics/code-action bridge supplies editing-mode underlines, hover messages, replacements and dictionary actions. The real VS Code document remains authoritative; preserving it alone does not forward native editor UI into a webview.
- Reading Mode is presentation mode: spelling underlines, menus and native browser spellchecking must stay disabled there.
- Native Chromium spellcheck is optional and must be tested in desktop VS Code before claiming it works. It is not the baseline for reliable suggestions.

### 1.4 Theming & Styling
- Use [RENDERING.md](RENDERING.md) and the Markdown/screenshots in `example_rendering/` as the visual acceptance reference. The supplied examples establish dark-theme targets for typography, semantic colors, highlights, callouts, properties, lists, links and code; light-theme tokens require separate design and validation.
- Configurable theme setting (e.g., `markflow.theme`).
- Default styling modeled after **Obsidian's default theme** (clean typography, subtle muted syntax markers, clear heading hierarchy, crisp highlight/callout/code block colors, adapting to VS Code light/dark base or providing dedicated Obsidian Light/Dark presets).
- Support for custom CSS snippets (optional / later phase).

### 1.5 Attachments & Pasted Media
- **Implemented:** Paste clipboard files/images exposed to the webview, drop files onto an open editing-mode note, or use **Attach files** to copy files and insert filename-only wiki references such as `![[report.pdf]]`.
- **Implemented storage:** Workspace root, specified workspace-relative folder, current note folder, or a subfolder under the note folder. The default is a subfolder named `attachments`.
- **Implemented collision handling:** Scan filenames across the current workspace folder recursively, compare case-insensitively, and add numeric suffixes. Concurrent MarkFlow imports are serialized per root. Filename links resolve within that same tree; existing duplicates show a picker.
- **Verification limits:** Storage, payload, path/symlink and simulated drop/paste tests pass. Native desktop import/picker checks remain pending. See [FEATURES.md](FEATURES.md).
- **Implemented embeds:** Images with sizing, audio/video, PDF pages with proportional whole-page fit, zoom that preserves viewer size, page entry/list/navigation, rotation, Open file and source controls, Markdown notes/heading sections and local Markdown images in rendered modes. Supported imports use `![[filename]]`. See [EMBEDS.md](EMBEDS.md).
- **Still planned:** Nested/block/canvas/search embeds, remote images, attachment rename-link updates, PDF text selection/search/annotations and selectable link formats.

### 1.6 Wiki Links & Navigation
- **Implemented:** Wiki/Markdown note navigation, aliases, heading targets, safe missing-note creation and note-reference updates during VS Code renames/moves.
- **Implemented autocomplete:** Other regular files throughout the folder structure, excluding the current document; Markdown heading suggestions; Enter/Tab selection; filename and folder/path filtering, including `./` and `../`; compact filename/folder rows, file-type icons/badges and long-name truncation.
- **Still planned:** Hover previews, heading-rename updates, reference-style/HTML-link rewrites, and cross-workspace-folder navigation.

---

## 2. Roadmap & Feature Scope

### Initial foundation (implemented)

- Desktop extension manifest, separate host/webview bundles, strict TypeScript, npm lockfile, lint and security tooling, F5 launch configuration, and Git ignore rules.
- Three editor modes, basic Live Preview, HTTP(S) links, interactive tasks, heading and nested-list folding, line-number configuration.
- Versioned synchronization with queued edits and conflict draft recovery.
- Unit/component tests, browser interaction harness, and desktop activation/document smoke test.

### Next implementation order

1. Continue full desktop lifecycle validation and cross-platform spelling checks. Code Spell Checker diagnostics, hovers, replacements and dictionary actions are implemented in editing modes.
2. Note-link enhancements: hover previews, reference-style links, heading-rename updates and cross-workspace-folder support. Workspace indexing, wiki links, heading targets, missing-note creation and file-rename updates are implemented.
3. Embed enhancements: nested/block/canvas/search embeds, remote resources and attachment rename-link updates. Local images/audio/video/PDFs and Markdown note/heading embeds, previewable-file import syntax and file/path completion are implemented.
4. Remaining nested Live Preview formatting, selectable themes, callouts, direct property-field editing, and offline math. Tables, nested blockquotes, code cards and horizontal rules now render in Live Preview, with direct cell editing and row/column controls for document-level tables. Properties display, highlights and constrained HTML formatting have already been added in response to showcase rendering feedback.

### Additional implemented features

- Rich Live Preview tables, nested blockquotes, highlighted code cards with language badges/copy buttons, and horizontal rules; direct cell editing and row/column controls for document-level tables, source reveal for other blocks, persistent card styling/syntax colors while editing code, and shared Reading Mode code cards.
- Editable filename title, YAML Properties display/source editing, highlights and constrained HTML text formatting.
- Wiki/Markdown note navigation, heading targets, indexing, safe creation and note-reference updates during VS Code file/folder renames.
- All-file wiki autocomplete excluding the current file, filename/path filtering, Enter/Tab acceptance, and the compact filename/folder popup.
- Attachment paste/drop/picker imports, four storage choices with an `attachments` subfolder default, workspace-wide filename collision handling, filename-only wiki links/embeds, basename lookup, and local media/PDF/note previews.
- Code Spell Checker diagnostics, suggestion menus, corrections and dictionary actions in editing modes.

Implemented does not imply complete platform or native-interaction verification. The verification columns in [FEATURES.md](FEATURES.md) record those limits.

### Remaining MVP targets

- Nested/block/canvas/search embeds, remote images, PDF text selection/search/annotations, attachment rename-link updates and link-style selection.
- Rich Live Preview blocks inside list items and remaining nested-formatting parity, including direct table editing inside blockquotes; multi-cell paste and AutoFill. Document-level tables, nested blockquotes, highlighted code cards with copy controls and horizontal rules are implemented.
- Hidden/dimmed `%%comments%%` and other unfinished syntax described in [FEATURES.md](FEATURES.md).
- Selectable theme presets and the proposed theme setting.
- Remaining desktop save/undo/redo, accessibility, IME, large-note and cross-platform validation.

### Phase 2
- **Callouts / Admonitions:** `> [!NOTE]`, `> [!WARNING]`, collapsible callouts (`> [!INFO]-`)
- **Frontmatter / Properties:** Properties display is implemented; direct field editing remains planned
- **Backlinks Panel:** Sidebar view showing all notes linking to the active note
- **Rich Extensions:** `#tags` styling/search, Nested/block note embeds, LaTeX Math (`$...$`), Mermaid diagrams

### Future Roadmap
- **Daily Notes & Templates:** Command to open/create today's note from a template
- **Quick Switcher:** Dedicated fuzzy-find modal for notes
- **Graph View:** Interactive node graph of linked notes

---

## 3. Architecture & Technical Decisions (Locked In)

### 3.1 Extension Host + Webview (`CustomTextEditorProvider`)
- **Provider:** VS Code `CustomTextEditorProvider` backed by a real `TextDocument`.
  - Preserves native VS Code file lifecycle: dirty state, auto-save, undo/redo, Git diffs, and workspace search.
  - Configured with `"priority": "default"` for `*.md` in `package.json` so MarkFlow is the default Markdown editor on install (users can still use *Reopen Editor With...* for VS Code's built-in editor).
- **Editor Engine (Webview):** **CodeMirror 6** (TypeScript), matching Obsidian's architecture.
  - **Live Preview:** CM6 state fields provide decorations that change block layout, including folding and rendered block widgets. Document-level tables retain a persistent cell-editing widget and send ordinary document transactions; other block previews reveal source on entry. Reveal heading markers on the active heading line. Reveal list/task prefixes only when a caret or selection touches the prefix; reveal inline format/link markers only within that parsed span. Properties and standalone HTML/highlight preview widgets retain block/paragraph source editing. Use parser structure rather than line-only regexes for fold ranges; regexes are limited to local syntax within known parsed constructs.
  - **Source Mode:** Same CM6 instance with syntax-hiding and folding decorations disabled; source-only decorations provide heading sizes and muted gray markers while preserving every character. Mode switches retain editor state.
  - **Reading Mode:** Clean rendered HTML view (or read-only rendered CM6/HTML surface) with clickable links, interactive checkboxes, and code copy buttons.

### 3.2 Spell Check Strategy (Editing Modes Only)
The installed Code Spell Checker extension is the spelling engine. MarkFlow uses its real TextDocument diagnostics and trusted quick fixes.
1. **VS Code Diagnostics Bridge (implemented):** Subscribe to `vscode.languages.onDidChangeDiagnostics` for the bound document and forward Code Spell Checker diagnostics into Live Preview and Source. Normalize CRLF ranges, exclude non-prose constructs, clear stale marks on edits, and validate URI/version/word before applying provider code actions. Rendered preview widgets retain source-derived spelling spans. Reading Mode never renders spelling marks or suggestion menus. See [SPELLING.md](SPELLING.md).
2. **Native Chromium Spellcheck (experimental, deferred):** Evaluate desktop support before enabling it; scope it off inside code/URLs if supported. Code Spell Checker remains the accepted baseline.

### 3.3 Links & Attachments
- **Implemented wiki links:** `[[Note]]`, `[[Note|Alias]]`, `[[Note#Heading]]` and attachment links such as `[[report.pdf]]`. Local file/note embed rendering is implemented; nested/block/canvas/search embeds and selectable link formats remain planned.
- **Link Resolution & Auto-Update:**
  - Implemented: a Markdown note/heading index plus a trusted host-side list of regular files for completion. Non-Markdown file contents are not read for indexing. Relative paths refresh on file creation/deletion/rename events. Filename/path queries narrow the popup; current-file suggestions are excluded.
  - Implemented: `vscode.workspace.onWillRenameFiles` supplies text edits before VS Code file/folder renames and moves. Wiki, note-embed and inline Markdown destinations preserve labels/fragments and use rewritten relative paths. The filesystem index refreshes afterward. This includes title-field renames; external filesystem renames only refresh the index.
  - Host-side scope and realpath checks constrain local note navigation/creation. Missing notes use WorkspaceEdit creation without overwrite and require workspace trust. The webview receives relative filenames/headings, not arbitrary filesystem authority.
- **Attachments:**
  - Implemented: clipboard files/images exposed to the webview, file drops and a host file picker copy attachments into configurable folders and insert filename-only wiki embeds for previewable files and wiki links for other files. The default is an `attachments` subfolder beside the note. Host-side trust, containment, exclusive writes and payload limits apply.
  - Implemented: host-derived embed references, isolated temporary preview-directory grants for validated media copies, image/audio/video/PDF previews, read-only Markdown note/heading previews, local Markdown images and `![[` completion. PDF.js worker/font/decoding assets are bundled locally. See [EMBEDS.md](EMBEDS.md).
  - Pending: nested/block/canvas/search embeds, remote images, PDF text selection/search/annotations, attachment rename-link updates and link-style selection.

### 3.4 Synchronization and tooling

- VS Code's document is authoritative. The webview sends normalized text with a base version and request ID; only one edit is in flight. The host applies a minimal range replacement and acknowledges the resulting version. External changes update clean views; conflicting drafts are preserved for user recovery.
- Source and Live Preview share one CodeMirror instance. Folding state is mapped through edits and shared with Reading Mode, without changing note contents.
- Plain TypeScript/CSS, npm, esbuild, Vitest, ESLint and DOMPurify are used now. KaTeX will be added when math is implemented; no UI framework is currently required.

---

## 4. Settings (`markflow.*`)

### Implemented and registered

| Setting | Default | Options / Description |
| :--- | :--- | :--- |
| `markflow.defaultMode` | `"livePreview"` | `"livePreview"`, `"source"`, `"reading"` |
| `markflow.lineNumbers` | `false` | Show line numbers in editing modes |
| `markflow.attachments.location` | `"subfolder"` | `"subfolder"`, `"workspace"`, `"folder"`, `"currentFolder"` |
| `markflow.attachments.subfolder` | `"attachments"` | Relative path beneath the current note folder for `"subfolder"` |
| `markflow.attachments.folder` | `"attachments"` | Workspace-relative path for `"folder"` |
| `markflow.links.autoUpdateOnRename` | `true` | Update supported note references during VS Code file/folder renames and moves |

### Proposed, not registered

| Setting | Proposed default | Purpose |
| :--- | :--- | :--- |
| `markflow.theme` | `"obsidian"` | Selectable Obsidian-style or VS Code theme presets |
| `markflow.spellcheck.native` | `true` | Optional native Chromium/OS spelling, subject to desktop verification |

---

## 5. Next Planning Steps
- Continue desktop lifecycle and cross-platform validation; spelling diagnostics and code actions are implemented.
- Keep README, FEATURES and SECURITY aligned with verified progress. Only settings under **Implemented and registered** are available; proposed settings remain future work.

