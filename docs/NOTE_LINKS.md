# Note links

Version **0.2.0** expands wiki completion to other regular file types, adds filename/folder filtering and compact file-type suggestions, and fixes immediate Enter acceptance. Note navigation and rename updates remain part of the 0.1.0 foundation; see [the changelog](../CHANGELOG.md).

MarkFlow opens local Markdown notes in its custom editor. HTTP(S) URLs continue to open externally.

| Syntax | Behavior |
| --- | --- |
| `[[Note]]` or `[[Note.md]]` | Open a note; render the filename without `.md` |
| `[[folder/Note.md|Label]]` | Display the alias, navigate to the file |
| `[[Note#Heading]]` | Open a note and reveal the heading |
| `[[#Heading]]` | Reveal a heading in the current note |
| `[Label](Note.md)` | Resolve a standard Markdown link relative to the current note |
| `[Label](Note.md#heading-slug)` | Navigate using a heading slug or its text |
| `[Label](<My Note.md>)` | Support angle-wrapped Markdown destinations containing spaces |
| `[[report.pdf]]` | Find a common attachment type anywhere in the workspace folder and open it in VS Code; never create a missing Markdown note |
| `[[LICENSE]]` | Open an existing extensionless attachment by filename; otherwise use ordinary note resolution |

Click links in Live Preview off the active syntax line or in Reading Mode. Ctrl/Cmd+Click works while editing source syntax. A navigation target unfolds hidden sections and reveals the heading. Duplicate headings get numbered slugs (`heading`, `heading-1`, etc.). YAML and fenced-code lookalikes are excluded from heading indexing.

## Index and completion

The index includes `.md` and `.MD` files in the current VS Code workspace folder, excluding `.git`, `node_modules`, generated bundles, coverage, and test output. File watchers refresh it after changes, and open-document edits update heading metadata without requiring a save. Multi-root folders are separate scopes. With no workspace folder, the index covers sibling notes beside the open file.

Typing `[[` excludes the current document and suggests other regular files of every type recursively throughout the current workspace folder, including images, PDFs, extensionless files and files outside the Markdown heading-index exclusions. Standalone notes use their containing folder recursively. Completion scanning omits symlinks and requires workspace trust for the all-file list. The current document is excluded whether it appears in the note index, all-file list, or both. File creation, deletion and rename notifications refresh that list. Enter immediately accepts the highlighted suggestion and supplies the closing `]]`, including inside lists and blockquotes in Live Preview and Source. Tab also accepts suggestions. When no suggestion is selected, Enter retains normal Markdown newline/list continuation. Typing `#` after a note name suggests its headings; `[[#` suggests headings in the current note. Suggestions avoid YAML, code and alias text, and also work after `![[` for embeds. Unique non-Markdown files insert filename-only wiki targets; duplicates and Markdown notes use paths relative to the source so similarly named files remain distinguishable. The current document’s heading suggestions use its unsaved editor text. The menu shows a compact filename row above its folder path, with an outline icon and small file-type badge; long names truncate with an ellipsis. Filename queries use fuzzy matching across full paths. Queries containing a slash filter by contiguous, case-insensitive paths: `projects/design/` narrows to that folder, `design/report` matches a partial path, and `./` or `../` searches relative to the current note. A leading `/` anchors the search to the workspace root; backslashes are accepted as search separators. Matching folder names and filename text are emphasized. The inserted link format stays the same when searching by path.

Wiki targets resolve first beside the current file, then against the workspace root, then by a unique path suffix/name in the index. If several notes match, navigation shows a note picker. Standard Markdown destinations are source-relative only. Unresolved links are dimmed.

## Missing notes

Clicking a missing note creates a `.md` file relative to the current note, preserving an explicit subfolder. If the link requests a heading, the new document starts with that heading. A missing heading in an existing file produces a message instead of changing that file.

Creation requires workspace trust. Note targets stay inside the current workspace folder, or the current file's folder when no workspace is open. Paths and symlinks that escape this scope are rejected. Explicit arbitrary file URIs, commands, scripts, invalid filenames, and overwriting existing files are not supported. Unsaved file content follows normal VS Code saving behavior.

## Renames and moves

`markflow.links.autoUpdateOnRename` defaults to `true`. Renaming through the filename title, Explorer, or VS Code file operations updates indexed note references before the operation. File and folder moves within the scope update incoming links and relative outgoing links from moved notes. Aliases, heading fragments, `.md` omission in wiki targets, and ordinary Markdown labels are retained. Note-embed targets (`![[Note]]`) are updated too, with full-note and heading-section preview support described in [file embeds](EMBEDS.md).

Updates use native WorkspaceEdits, including unsaved document content, and can leave affected notes dirty until saved. Code examples, YAML, escaped links, unresolved/ambiguous links and external URLs are not rewritten. Disable the setting to leave links unchanged. Renames performed outside VS Code refresh the index but do not rewrite links. Moves outside the scope and heading-title renames are not automatically repaired.

## Current limits

There are no note hover previews, backlinks, block-reference navigation, recursive/block note embeds, YAML alias lookup, or cross-workspace-folder navigation yet. Link rewrites cover inline Markdown destinations and wiki references, not Markdown reference-definition links or raw HTML `href` attributes. Readability checks cover both rendered modes; native interaction and filesystem checks currently run on macOS.

Filename-only attachment wiki links search the current workspace folder recursively (the containing folder for standalone notes). Existing duplicate filenames show a picker. Explicit path-based wiki links and standard Markdown attachment links still resolve relative to the current note. Imports choose case-insensitively unique filenames across that tree and insert only the filename. Symlink directories are not traversed; canonical containment and trust checks still apply before opening. Common attachment extensions are classified as files; otherwise an existing non-Markdown file with the exact basename takes precedence over note resolution. Names such as `Version 1.2` retain note semantics when no matching file exists. Attachment aliases display as text. Common attachment types remain outside the note index and rename updates; extensionless/uncommon wiki references retain normal note parser behavior. Local file and note embeds are implemented; see [file embeds](EMBEDS.md) for syntax, supported formats and remaining limits.
