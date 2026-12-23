# MarkFlow – Extension Plan

> **Goal:** Bring an Obsidian-like Markdown editing and note-taking experience to VS Code, centered on seamless **Live Preview** editing, rich syntax support, wiki links, attachment management, and reliable **spell checking** across all editing modes.

**Scope:** Desktop VS Code on macOS, Windows, and Linux. Browser-based VS Code is deferred. Code Spell Checker is an accepted dependency for spelling diagnostics and suggestions.

**Progress:** The initial desktop foundation has been built: three modes, versioned document synchronization, basic Live Preview, HTTP(S) hyperlinks, heading/list folding, task checkboxes, line-number configuration, YAML Properties display, highlights and constrained HTML text formatting. Dark content styling now follows the supplied references. Automated component/browser checks and a macOS desktop activation/document smoke test pass. Windows/Linux and full desktop editing lifecycle verification remain pending. [FEATURES.md](FEATURES.md) is the source of truth for implemented behavior; requirements below describe the target product.

The rendered views also include an editable filename title above Properties/content. Renaming uses a validated same-folder VS Code file operation after pending text edits complete; the title is independent of Markdown headings and YAML properties. Note links now include workspace indexing, wiki/relative navigation, aliases, heading targets, autocomplete, safe missing-note creation, and link updates during VS Code renames/moves. See [NOTE_LINKS.md](NOTE_LINKS.md) for scope and limits.

---

## 1. Core Requirements

### 1.1 Editor Modes
- **Live Preview (Default):** Shows rendered Markdown inline. When the cursor moves onto or near a Markdown construct (e.g., heading, bold, link, callout, math, code), the raw Markdown syntax for that line/token is revealed for direct editing.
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
- Configurable default attachment location (mirroring Obsidian's *Default location for new attachments*):
  - Workspace / vault root
  - Specific folder (e.g., `attachments/` or `assets/`)
  - Same folder as current file
  - Subfolder under current folder (e.g., `./attachments`) **(Default)**
- Pasting an image from the clipboard automatically saves the file to the configured location with a clean filename and inserts the link (`![[pasted-image-...png]]` or standard Markdown `![...](...)` depending on link style setting).

### 1.6 Wiki Links & Navigation
- Click / `Ctrl+Click` to open linked note (creating it if it doesn't exist yet, or prompting).
- Autocomplete suggestions when typing `[[` (matching workspace Markdown files and headings).
- Hover preview for `[[Wiki Links]]` (optional / Phase 2).
- Automatic link updates when renaming/moving files.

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
3. Attachment previews and embeds. Clipboard-file/image saving, drop/picker imports, configurable storage and path/payload safeguards are implemented using filename-only wiki file links; inline image rendering remains pending.
4. Rich Live Preview blocks, selectable themes, callouts, direct property-field editing, and offline math. Properties display, highlights and constrained HTML formatting have already been added in response to showcase rendering feedback.

The MVP checklist below is the target scope, not a completion checklist.

### MVP (v0.1)
- **Editor Modes:** Live Preview (default), Source Mode, Reading Mode, and quick mode switching
- **Core Syntax:** CommonMark/GFM, `==highlight==`, `%%comments%%`, `[[wiki links]]`, `![[image.png]]` (with optional `|width`)
- **Interactive Checkboxes:** Click `- [ ]` in Live Preview & Reading Mode to toggle `[x]`
- **Clickable Hyperlinks:** Open Markdown link destinations, including links whose label is the URL itself
- **List Folding:** Heading-style collapse/expand controls for nested ordered lists, unordered lists, and checklists
- **Wiki Link Essentials:** `[[` autocomplete, click to open/create note, and **auto-update links on file rename/move**
- **Spell Check:** Reliable spell check across both Live Preview and Source Mode
- **Theming:** Theme setting with Obsidian-inspired default styling (light/dark aware)
- **Attachments:** Configurable default folder for pasted images/attachments

### Phase 2
- **Callouts / Admonitions:** `> [!NOTE]`, `> [!WARNING]`, collapsible callouts (`> [!INFO]-`)
- **Frontmatter / Properties:** Properties display is implemented; direct field editing remains planned
- **Backlinks Panel:** Sidebar view showing all notes linking to the active note
- **Rich Extensions:** `#tags` styling/search, Note Embeds (`![[Note]]`), LaTeX Math (`$...$`), Mermaid diagrams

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
  - **Live Preview:** CM6 state fields provide decorations that change block layout, including folding and future block widgets. Reveal heading markers on the active heading line. Reveal list/task prefixes only when a caret or selection touches the prefix; reveal inline format/link markers only within that parsed span. Properties and standalone HTML/highlight preview widgets retain block/paragraph source editing. Use parser structure rather than line-only regexes for fold ranges; regexes are limited to local syntax within known parsed constructs.
  - **Source Mode:** Same CM6 instance with syntax-hiding and folding decorations disabled; source-only decorations provide heading sizes and muted gray markers while preserving every character. Mode switches retain editor state.
  - **Reading Mode:** Clean rendered HTML view (or read-only rendered CM6/HTML surface) with clickable links, interactive checkboxes, and code copy buttons.

### 3.2 Spell Check Strategy (Editing Modes Only)
The installed Code Spell Checker extension is the spelling engine. MarkFlow uses its real TextDocument diagnostics and trusted quick fixes.
1. **VS Code Diagnostics Bridge (implemented):** Subscribe to `vscode.languages.onDidChangeDiagnostics` for the bound document and forward Code Spell Checker diagnostics into Live Preview and Source. Normalize CRLF ranges, exclude non-prose constructs, clear stale marks on edits, and validate URI/version/word before applying provider code actions. Rendered preview widgets retain source-derived spelling spans. Reading Mode never renders spelling marks or suggestion menus. See [SPELLING.md](SPELLING.md).
2. **Native Chromium Spellcheck (experimental, deferred):** Evaluate desktop support before enabling it; scope it off inside code/URLs if supported. Code Spell Checker remains the accepted baseline.

### 3.3 Links & Attachments
- **Default Link Format:** `[[Wiki Links]]` by default (`[[Note]]`, `[[Note|Alias]]`, `[[Note#Heading]]`, `![[image.png]]`).
- **Link Resolution & Auto-Update:**
  - Maintain a lightweight workspace index of `.md` files and headings.
  - Implemented: `vscode.workspace.onWillRenameFiles` supplies text edits before VS Code file/folder renames and moves. Wiki, note-embed and inline Markdown destinations preserve labels/fragments and use rewritten relative paths. The filesystem index refreshes afterward. This includes title-field renames; external filesystem renames only refresh the index.
  - Host-side scope and realpath checks constrain local note navigation/creation. Missing notes use WorkspaceEdit creation without overwrite and require workspace trust. The webview receives relative filenames/headings, not arbitrary filesystem authority.
- **Attachments:**
  - Implemented: clipboard files/images exposed to the webview, file drops and a host file picker copy attachments into configurable folders and insert filename-only wiki file links. The default is an `attachments` subfolder beside the note. Host-side trust, containment, exclusive writes and payload limits apply.
  - Pending: inline image previews, wiki embeds and link-style selection.

### 3.4 Synchronization and tooling

- VS Code's document is authoritative. The webview sends normalized text with a base version and request ID; only one edit is in flight. The host applies a minimal range replacement and acknowledges the resulting version. External changes update clean views; conflicting drafts are preserved for user recovery.
- Source and Live Preview share one CodeMirror instance. Folding state is mapped through edits and shared with Reading Mode, without changing note contents.
- Plain TypeScript/CSS, npm, esbuild, Vitest, ESLint and DOMPurify are used now. KaTeX will be added when math is implemented; no UI framework is currently required.

---

## 4. Planned Settings (`markflow.*`)

| Setting | Default | Options / Description |
| :--- | :--- | :--- |
| `markflow.defaultMode` | `"livePreview"` | `"livePreview"` \| `"source"` \| `"reading"` |
| `markflow.theme` | `"obsidian"` | `"obsidian"` (auto light/dark), `"obsidian-dark"`, `"obsidian-light"`, `"vscode"` |
| `markflow.attachments.location` | `"subfolder"` | `"subfolder"` \| `"workspace"` \| `"folder"` \| `"currentFolder"` |
| `markflow.attachments.subfolder` | `"attachments"` | Implemented: relative path beneath the current note folder for `"subfolder"` |
| `markflow.attachments.folder` | `"attachments"` | Implemented: workspace-relative path for `"folder"` |
| `markflow.links.autoUpdateOnRename` | `true` | Automatically update `[[wiki links]]` when `.md` files are renamed/moved |
| `markflow.spellcheck.native` | `true` | Enable Chromium/OS spellcheck in editor (in addition to VS Code diagnostics) |

---

## 5. Next Planning Steps
- Continue desktop lifecycle and cross-platform validation; spelling diagnostics and code actions are implemented.
- Keep README, FEATURES and SECURITY aligned with verified progress. Planned settings above must not be advertised as available until registered and implemented.

