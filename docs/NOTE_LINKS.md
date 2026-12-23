# Note links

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

Typing `[[` suggests filenames and paths. Enter or Tab accepts a suggestion and supplies the closing `]]`. Typing `#` after a note name suggests its headings; `[[#` suggests headings in the current note. Suggestions avoid YAML, code, embed syntax and alias text. Completion inserts paths relative to the source so similarly named notes remain distinguishable.

Wiki targets resolve first beside the current file, then against the workspace root, then by a unique path suffix/name in the index. If several notes match, navigation shows a note picker. Standard Markdown destinations are source-relative only. Unresolved links are dimmed.

## Missing notes

Clicking a missing note creates a `.md` file relative to the current note, preserving an explicit subfolder. If the link requests a heading, the new document starts with that heading. A missing heading in an existing file produces a message instead of changing that file.

Creation requires workspace trust. Note targets stay inside the current workspace folder, or the current file's folder when no workspace is open. Paths and symlinks that escape this scope are rejected. Explicit arbitrary file URIs, commands, scripts, invalid filenames, and overwriting existing files are not supported. Unsaved file content follows normal VS Code saving behavior.

## Renames and moves

`markflow.links.autoUpdateOnRename` defaults to `true`. Renaming through the filename title, Explorer, or VS Code file operations updates indexed note references before the operation. File and folder moves within the scope update incoming links and relative outgoing links from moved notes. Aliases, heading fragments, `.md` omission in wiki targets, and ordinary Markdown labels are retained. Note-embed targets (`![[Note]]`) are updated too, although embedded-note rendering is still planned.

Updates use native WorkspaceEdits, including unsaved document content, and can leave affected notes dirty until saved. Code examples, YAML, escaped links, unresolved/ambiguous links and external URLs are not rewritten. Disable the setting to leave links unchanged. Renames performed outside VS Code refresh the index but do not rewrite links. Moves outside the scope and heading-title renames are not automatically repaired.

## Current limits

There are no note hover previews, backlinks, block-reference navigation, embedded-note rendering, YAML alias lookup, or cross-workspace-folder navigation yet. Link rewrites cover inline Markdown destinations and wiki references, not Markdown reference-definition links or raw HTML `href` attributes. Readability checks cover both rendered modes; native interaction and filesystem checks currently run on macOS.

Filename-only attachment wiki links search the current workspace folder recursively (the containing folder for standalone notes). Existing duplicate filenames show a picker. Explicit path-based wiki links and standard Markdown attachment links still resolve relative to the current note. Imports choose case-insensitively unique filenames across that tree and insert only the filename. Symlink directories are not traversed; canonical containment and trust checks still apply before opening. Common attachment extensions are classified as files; otherwise an existing non-Markdown file with the exact basename takes precedence over note resolution. Names such as `Version 1.2` retain note semantics when no matching file exists. Attachment aliases display as text. Common attachment types remain outside the note index and rename updates; extensionless/uncommon wiki references retain normal note parser behavior. Inline image and wiki-embed rendering remain pending.
