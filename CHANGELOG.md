# Changelog

All notable changes to MarkFlow are recorded here, newest first. Work in progress belongs in **Unreleased**. When the package version changes, move those entries into a dated version section and keep an empty **Unreleased** section for subsequent work.

## Unreleased

## [0.2.0] - 2026-12-23

### Added

- Focused Chrome table checks cover cell editing, source formatting, hover controls, row/column menus, sorting, keyboard navigation and mode switching.

- Editable Live Preview table cells, row numbers and column letters, hover plus buttons for adding rows/columns, and context menus for inserting, moving, duplicating, deleting, aligning and sorting. Tab/Enter navigate cells and can append rows; Source retains access to table Markdown.
- Live Preview tables with aligned columns and inline formatting, nested blockquotes, code cards and horizontal rules. Tables retain cell editing; clicking or selecting other blocks reveals their Markdown source.
- Code cards in Live Preview and Reading include language badges, Copy buttons and bundled highlighting for JavaScript/TypeScript, Python, JSON, YAML, SQL, shell, diff, CSS and HTML.
- Obsidian-style local file embeds in Live Preview and Reading: images with dimensions, audio/video controls, PDF pages with page navigation, Markdown notes/heading sections, and local Markdown images. Unsupported files and missing/ambiguous targets show file/error cards.
- Embed autocomplete after `![[`, host-validated preview resources, live preview refresh, bundled PDF.js worker/font/decoding assets, and host/browser embed regression checks.
- Wiki-link autocomplete excludes the current document and includes all other regular file types throughout the workspace folder, with filename-only attachment targets, paths for duplicate names, live current-note headings, and file-list refresh after filesystem changes.
- Paste or drop files and clipboard images, or use the Attach files picker, to copy attachments into notes as filename-only wiki references such as `![[report.pdf]]`. Names already used anywhere under the workspace folder receive numeric suffixes, using case-insensitive comparisons.
- Attachment location settings with a default `attachments` subfolder beside the current note, plus workspace-root, same-folder, and specified-folder options.

### Fixed

- The desktop smoke test locates the current `markflow-markdown` extension identity after the package rename.

- Code-fence language labels use readable theme text colors when their syntax is visible in Live Preview or Source.
- Center table add-strip plus icons in both directions and retain a single border where each strip meets the table.
- Embedded PDFs load and navigate pages in VS Code using a standalone blob worker, with font/character-map/decoder reads handled by the main webview and cleanup when previews close. Failed or stalled startup shows an error instead of remaining on Loading PDF.
- Up/Down arrow navigation in Live Preview stops on adjacent embed lines and reveals their Markdown syntax, including Shift selection, instead of skipping rendered images.
- PNG and other local media embeds load in VS Code through a dedicated temporary preview directory, including filenames with spaces and standard Markdown images.
- Enter immediately accepts the highlighted wiki-link completion in Live Preview and Source, including inside Markdown lists and blockquotes.
- Claim file drags when they enter an open MarkFlow note so drops on content, widgets, and margins import attachments instead of reaching VS Code’s open-file drag handling.
- Resize the Marketplace icon to 256×256 pixels to meet its maximum image dimensions.

### Changed

- Tighten rendered table cell padding and line spacing in Live Preview and Reading Mode to match the reference.
- Live Preview table edits keep Markdown source neatly padded with aligned columns, pipe separators and matching separator dashes. Source-mode table rows use a monospace font.
- Live Preview code blocks keep their rounded background, monospace text and language-aware syntax colors while editing, with readable fences inside the card.
- Table add-row and add-column controls use slimmer hover strips and smaller, thin muted plus icons to match the rendering reference.
- Embedded PDFs default to fitting a whole page inside a viewer proportional to the PDF’s page dimensions (US Letter fallback), avoiding wide empty side gutters. Zoom scrolls internally without enlarging the embed; controls include page entry/list/navigation, fit and zoom options, rotation, Open file and source editing.
- Successful embeds omit the filename header and generic card frame; PDFs retain their toolbar and page backdrop. Failed and unsupported embeds retain labeled cards and file actions.
- Previewable pasted, dropped or picked files now insert filename-only `![[file]]` embeds; other files keep ordinary wiki links.
- Wiki autocomplete filters by folder and partial file paths, supports note-relative `./` and `../` queries, and highlights matching folder names.
- Wiki-link suggestions use compact UI text, filename and folder rows, file-type badges, outline icons, and a softer selection highlight; long names truncate to fit narrow editors.
- Use `markflow-markdown` as the Marketplace package name because `markflow` and `markflow-editor` are already taken; use MarkFlow Markdown as the display name because MarkFlow is also taken.

## [0.1.0] - 2026-12-22

### Security

- Use a patched minimatch dependency for the development-only VSIX packaging tool.

### Added

- A purple MarkFlow monogram icon for the extension and Marketplace listing.
- Marketplace preview metadata under publisher `KennyGregory`, public repository/author links, and a screenshot-led README with setup instructions and current limitations.
- VSIX packaging commands with publisher/version checks, an isolated local-preview package, an allowlist of shipped files, bundled third-party license notices, a repeatable desktop screenshot capture, and a release preparation guide.
- Source-available licensing under MIT terms with the Commons Clause restriction on selling the software.
- Code Spell Checker integration with spelling underlines and hover messages in Live Preview and Source, right-click/keyboard suggestions, and dictionary actions. Reading Mode remains free of spelling marks.
- Real Code Spell Checker integration and webview tests, including CRLF ranges, corrections, dictionary updates and stale action rejection.
- Wiki and relative Markdown note navigation with aliases, heading targets, filename labels without `.md`, missing-note creation, and dimmed unresolved links.
- Workspace note/heading indexing and `[[` / heading autocomplete in both editing modes.
- Automatic note-link updates for VS Code file/folder renames and moves, preserving aliases, heading fragments, code examples and unsaved edits; controlled by `markflow.links.autoUpdateOnRename`.
- Editable filename title above rendered notes, larger and heavier than H1, with `.md` hidden. Enter/blur renames the file; Escape cancels; invalid names and collisions preserve the existing file.
- Vertical indentation guides for nested unordered, ordered and task lists in Live Preview and Reading Mode.
- Rendered YAML Properties panels with tags, list values, booleans and access to source editing.
- Default and colored Markdown highlights plus constrained HTML text formatting in Reading Mode and standalone Live Preview paragraphs.
- Added troubleshooting guidance for VS Code build tasks that cannot find npm in the login-shell PATH.
- Documented the supplied Markdown and screenshot references, including the dark-theme palette and component rendering targets.
- Initial desktop VS Code extension with Live Preview, Source, and Reading modes.
- Basic Markdown Live Preview with source syntax revealed on active lines.
- Clickable HTTP(S) links, including links whose label is the URL itself.
- Collapsible headings and nested ordered lists, unordered lists, and checklists.
- Interactive task checkboxes in Live Preview and Reading Mode.
- Native document integration, queued edits, version checks, and conflicting-draft recovery.
- Default-mode and line-number settings, toolbar controls, and mode commands.
- Build tooling, development launch configuration, automated tests, and security checks.
- Changelog tracking and version rollover instructions for contributors.

### Changed

- Live Preview reveals heading markers anywhere on the active heading line, list/task prefixes only near their markers, and inline formatting or links only within the focused span. Editing ordinary text keeps unrelated syntax rendered; clicking a bullet enters marker editing.
- Line numbers use smaller muted gray text, right alignment, and a clean gutter with more breathing room beside the content.
- Source Mode uses neutral text, gray syntax markers and checkbox brackets, and clearly sized headings instead of saturated default token colors.
- Replaced filled folding triangles with compact, lightly stroked chevrons with subtly rounded corners in both Live Preview and Reading Mode; click targets retain their original size.
- Expanded folding chevrons appear only on hover or keyboard focus; collapsed chevrons stay visible in the accent color. Clicking the text does not toggle folding.
- Applied the supplied dark rendering palette, a shared six-level heading scale in Live Preview and Reading Mode, and consistent folding gutter spacing.
- Positioned the line-numbers checkbox on the left and mode buttons on the right of the toolbar.
- Updated documentation to distinguish verified implementation from planned features.

### Fixed

- Collapsed unordered bullets and ordered list numbers now match the accent chevron in Live Preview and Reading; expanding restores gray markers.
- Visible checkbox brackets in Live Preview use readable gray text for both unchecked and checked task syntax.
- Link clicks open once: handled clicks no longer bubble into VS Code's native webview navigation, and modifier clicks on rendered anchors do not also trigger source navigation.
- Bare HTTP(S) URLs now open when clicked in rendered views and with Ctrl/Cmd+Click in source; Markdown link labels retain inline-code formatting and remain clickable.
- Live Preview link labels and URLs use readable lavender instead of dark blue, with muted syntax delimiters and external-link indicators.
- Unordered lists now show bullet dots in Live Preview, with consistent nesting indentation and no extra bullet before task checkboxes.
- Removed unintended heading underlines, aligned heading text independently of fold controls, and added spacing between consecutive headings.
- Newly opened webviews request fresh scripts and styles so cached assets do not retain older rendering.
- Enabled GFM strikethrough in the editor.
- Excluded YAML frontmatter from Markdown heading and list analysis.
- False conflict warnings caused by save/dirty notifications and acknowledgement timing during typing.
- Invisible editing cursor in dark themes; cursor colors now follow the theme with an editor-text fallback.
