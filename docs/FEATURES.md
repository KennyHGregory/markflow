# MarkFlow – Feature Status

The imported experiment documentation described a completed extension. This repository starts with a new implementation. Only the items under the current milestone below have been built and tested here.

## Current milestone: desktop editor foundation

The extension manifest uses `media/icon.png`, a square charcoal-and-lavender MarkFlow monogram, for its extension/Marketplace icon. See [icon generation details](ICON.md).

The initial `0.1.0` package uses the regular release channel with a Preview label. The owner reported that manual testing of the packaged VSIX passed; automatic first-open editor association was not separately confirmed. The initial changelog is dated 2026-12-22; Marketplace publication remains pending.

Release preparation keeps version `0.1.0` and marks the Marketplace listing as a Preview. The manifest includes Kenny Gregory's author attribution and public GitHub repository/issue links. The README includes real desktop webview screenshots. Packaging uses bundled runtime files, generated third-party notices, and an explicit file allowlist. An isolated local-preview VSIX passed installed-extension activation, all modes, task editing and save checks on macOS through an explicit test driver; automatic first-open editor selection remains a release check. See [RELEASING.md](RELEASING.md). The manifest sets publisher `KennyGregory`, giving the extension the identity `KennyGregory.markflow`; Marketplace publication remains pending. MarkFlow uses MIT terms with the Commons Clause restriction; see the root LICENSE.

| Area | Implemented behavior | Verification |
| --- | --- | --- |
| Extension | `markflow.markdownEditor` custom text editor for `*.md`, registered with default priority | Desktop activation and custom-tab smoke test |
| Documents | Backed by VS Code `TextDocument`; native dirty state and save; minimal range replacements using normalized LF offsets | Desktop edits/save/undo/redo smoke test; text replacement tests |
| Synchronization | One edit request in flight, queued typing retained, version checks, external snapshots, conflict recovery into an untitled Markdown document. Save/dirty notifications and echoes of in-flight edits do not trigger false conflicts; the host releases its edit lock before delivering acknowledgements. | Webview synchronization test; desktop regression with delayed acknowledgement delivery, save notifications, and genuine stale edits |
| Modes | Live Preview, Source, Reading; toolbar buttons, editor title cycle button, four Command Palette commands | Browser mode switching; desktop command smoke test |
| Filename title | Large bold filename field above Properties/content in Live Preview and Reading, separate from Markdown H1; hides `.md`/`.MD`. Enter or blur renames the local file in its existing folder; Escape cancels. Invalid names and existing targets show an error and restore the filename. Source Mode hides the field. Queued text edits are acknowledged before renaming; the extension retains the Markdown extension. | Filename validation, browser title interactions, synchronization tests, and VS Code file-rename checks with unsaved text and continued editing |
| Source appearance | Neutral light text in dark themes, gray Markdown list markers and checkbox brackets, and the shared six-level heading scale with gray `#` markers. Theme-aware foregrounds remain readable in light themes. All source characters remain visible and editable. | Browser color, source-text and mode-switch checks |
| Live Preview | ATX headings without syntax underlines, bold, italic, GFM strikethrough and inline code. Heading `#` markers appear whenever the caret/selection is on that heading line. List/checkbox prefixes reveal only near their markers; inline formatting/link syntax reveals within its individual span. Editing item text leaves its bullet or checkbox rendered. Standalone highlight/HTML preview paragraphs retain paragraph-level source editing. | CodeMirror selection tests and real-browser startup/interactions |
| Reading Mode | Rendered CommonMark, tables and strikethrough from markdown-it defaults, blockquotes, fenced code, horizontal rules, highlights and constrained sanitized HTML formatting | Renderer tests; browser interactions |
| Properties | Leading YAML mapping rendered as a Properties panel with tag pills, list chips and read-only booleans in both views; Edit properties reveals the original YAML in Live Preview. Invalid YAML shows an error with source-edit access. YAML is excluded from list/heading analysis. | YAML, CodeMirror and renderer tests |
| Highlights and HTML | Default and emoji-selected colored highlights, nested inline formatting, underline, small/sub/sup/kbd, styled span/div text using a limited CSS allowlist. Live Preview currently supports these in standalone paragraphs/HTML blocks; full nested-list/heading parity is pending. | Nested-markup and HTML/CSS safety tests |
| Heading folding | Chevrons fold content until the next heading of the same or higher level. Expanded chevrons appear on row hover or keyboard focus; collapsed chevrons remain visible in the accent color. Only the chevron toggles a fold. | Parser, renderer, CodeMirror and browser interaction tests |
| List folding | Nested ordered, unordered, and task lists, including mixed types and independent nested folds; parent and peer items remain visible. Chevrons follow the same hover, focus and collapsed-color behavior as headings. Collapsed unordered bullets and ordered numbers match the accent chevron; expanding restores their gray color without recoloring the item text. | Parser, renderer, CodeMirror and browser tests |
| Fold state | Shared between Live Preview and Reading; mapped through document edits; Source shows the full Markdown | CodeMirror edit test and browser mode switching |
| Hyperlinks | Click rendered HTTP(S) links in Live Preview and Reading; URL and descriptive labels; Ctrl/Cmd+Click on inline link syntax in editing modes. Live Preview uses lavender underlined link labels and URLs, gray syntax delimiters while editing, and muted external-link indicators. Reading links share the indicator. | URL rendering tests and browser color/navigation-message checks |
| Note links | Wiki links with aliases and heading targets, display without `.md`, source-relative Markdown links, same-note headings, ambiguous-note picker, missing-note creation and dimmed unresolved targets. Navigation opens MarkFlow and reveals/unfolds the heading. | Parser and renderer tests; browser click checks; real VS Code navigation, heading reveal and file creation |
| Note index and completion | Workspace-scoped Markdown file/heading index with filesystem refresh and unsaved heading updates; sibling index for standalone files. `[[` offers notes; `#` offers headings; Enter/Tab completes links. | Completion tests and browser selection/insertion checks; desktop indexing checks |
| Link updates | VS Code file/folder renames and moves update indexed wiki and inline Markdown paths, including note-embed references and relative links from moved sources. Preserve aliases, fragments, source examples and dirty document edits. Controlled by `markflow.links.autoUpdateOnRename`. | Desktop rename edit tests; actual VS Code title rename updates incoming links |
| Spell checking | Installed Code Spell Checker diagnostics become wavy underlines and hover messages in Live Preview and Source, including rendered highlight/inline-HTML text and link labels. Right-click or Ctrl/Cmd+. offers replacements and dictionary actions. Source ranges and action versions are validated. Code, URLs, wiki syntax and properties are excluded. Reading Mode has no spelling marks or menus. | Unit/browser tests; real Code Spell Checker 4.10.0 diagnostics, corrections, dictionary and webview checks on macOS |
| Tasks | Clickable `- [ ]` / `- [x]` checkboxes in Live Preview and Reading; completed tasks use muted text. Active Live Preview task syntax uses readable gray brackets instead of default blue highlighting. | Source mapping, renderer tests, browser task edit and active-marker color checks |
| List appearance | Unordered markers render as round bullet dots; only a caret/selection touching the marker reveals its source. Checkbox syntax reveals only within its prefix, not when editing the task text. Clicking a rendered bullet moves to its source marker; clicking a checkbox toggles it. Nested items use consistent indentation and vertical ancestor guides. Task items have no extra bullet; Source preserves raw Markdown. | Selection tests; browser checks for nesting, bullets, guides, task markers and unchanged source |
| Line numbers | Editing modes only; checkbox on the left of the toolbar, mode buttons on the right; toolbar persists `markflow.lineNumbers` | Implemented setting and webview configuration path; manual persistence check pending |
| Line-number appearance | Smaller, muted gray tabular numerals, right-aligned in a transparent gutter with separation from folding controls and content; numbers are centered beside heading and prose rows | Browser layout and mode-toggle checks |
| Appearance | Reference-based dark content palette (charcoal, soft-gray text and purple links/tasks), shared six-level heading sizing in Live Preview and Reading, spacing between consecutive headings, aligned text with controls in a reserved folding gutter, responsive toolbar and keyboard-focus indicators; cursor uses the theme cursor color with editor-text fallback in both editing modes | Real macOS VS Code checks for heading sizes, alignment, spacing and absence of underlines; browser checks for dark/light themes and custom cursor colors; broader theme/platform variations pending |
| Security | Nonce-based script CSP, runtime validation of client message shapes, HTML tag/attribute and style allowlists with DOMPurify on rendered output, HTTP(S) external navigation, contained local Markdown note navigation/creation with symlink and trust checks | Renderer safety tests; desktop traversal/symlink tests; host implementation review |

Folding uses compact, lightly stroked chevrons with subtly rounded corners in a 22px control in both Live Preview and Reading Mode, pointing down when expanded and right when collapsed. Folding and task toggles preserve Markdown structure. Reading Mode permits task edits but has no free-text editing surface. Fold state is kept in memory for the current editor, not written into notes or persisted across closing/reopening.

Bare HTTP(S) URLs are clickable in both rendered modes, including Markdown links whose labels contain inline code. Ctrl/Cmd+Click opens bare HTTP(S) URLs while editing their source. URLs inside ordinary inline code and fenced code remain literal.

Handled link clicks stop propagation to VS Code's built-in webview navigation so each click opens the destination once. Rendered anchors share pointer handling for normal and Ctrl/Cmd activation (including macOS Ctrl+Click); source syntax uses the modifier-click path.

### Settings

| Setting | Default | Options / purpose |
| --- | --- | --- |
| `markflow.defaultMode` | `"livePreview"` | `"livePreview"`, `"source"`, `"reading"` |
| `markflow.lineNumbers` | `false` | Show line numbers in editing modes |
| `markflow.links.autoUpdateOnRename` | `true` | Update note references during VS Code file/folder renames and moves |

### Commands

- `markflow.cycleMode` — MarkFlow: Switch Editor Mode
- `markflow.setModeLivePreview` — MarkFlow: Live Preview Mode
- `markflow.setModeSource` — MarkFlow: Source Mode
- `markflow.setModeReading` — MarkFlow: Reading Mode

## Planned, not implemented

- **Spelling enhancements:** Native Chromium/OS spellchecking remains deferred. The implemented Code Spell Checker bridge is described in [SPELLING.md](SPELLING.md); Reading Mode intentionally remains free of spelling UI.
- **Note-link enhancements:** Hover previews, YAML aliases, cross-workspace-folder links, reference-definition/HTML-link rewrites, and automatic updates after heading-title changes. See [note-link behavior](NOTE_LINKS.md) for resolution rules and current limits.
- **Attachments:** Clipboard image saving, configurable location, unique filenames, local image resolution, standard Markdown image syntax and `![[image.png|width]]` embeds.
- **Rich Live Preview:** Rendered tables, nested blockquotes, language-highlighted code cards and copy buttons, horizontal rules, depth-specific bullet shapes, and full GFM formatting parity.
- **Callouts:** All 13 standard types (`note`, `abstract`, `info`, `todo`, `tip`, `success`, `question`, `warning`, `failure`, `danger`, `bug`, `example`, `quote`), aliases and collapsible `+`/`-` cards.
- **Properties enhancements:** Type icons, direct field editing, adding/removing fields and localized date presentation. The current card edits through YAML source.
- **Math:** Offline KaTeX inline/display rendering with protection against interpreting currency values as math.
- **Other syntax:** Tags and nested tags, hidden/dimmed `%%comments%%`, block references, broader nested-context inline HTML support, note embeds and Mermaid diagrams.
- **Theming:** Selectable light/dark presets and `markflow.theme`, and later custom CSS snippets.
- **Future tools:** Backlinks, daily notes/templates, quick switcher, and graph view.

`markflow.defaultMode`, `markflow.lineNumbers`, and `markflow.links.autoUpdateOnRename` are registered. Attachment, theme, and native-spellcheck settings in the roadmap are not available yet.

## Validation limits

Automated tests cover Markdown structure, rendering safety, CodeMirror decorations, note references and completion, queued edits and conflict recovery. Real Chrome checks cover interactions in the bundled webview. The macOS VS Code smoke test covers activation, native document edits/save/undo/redo, note indexing, safe creation and rename edits. The desktop UI test checks headings, filename-title renaming, incoming link updates, note navigation and missing-note creation. These do not verify native undo/redo end to end through webview typing. Windows/Linux, accessibility, very large documents, IME input, and full save/undo behavior during rapid typing need further desktop testing.
