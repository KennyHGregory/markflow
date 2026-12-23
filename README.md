# MarkFlow

A calmer way to write Markdown in VS Code. Edit in Live Preview, connect notes with wiki links, fold outlines, and check off tasks without leaving your editor.

**Preview · 0.2.0** — MarkFlow is under active development. macOS has desktop test coverage; Windows and Linux still need validation. See [current limitations](#current-limitations) before using it for important notes.

![MarkFlow Live Preview showing Properties, formatted text, nested tasks, and note links](media/live-preview.png)

*Captured from the real MarkFlow webview in desktop VS Code using a sample notebook.*

## What you can do

- **Write in three modes.** Live Preview renders basic formatting inline and reveals source markers as you edit. Source shows every character. Reading presents the rendered note.
- **Fold your outline.** Collapse headings and nested ordered, unordered, and task lists. Fold state is shared between Live Preview and Reading for the open editor.
- **Work with tasks.** Click checkboxes in Live Preview or Reading to update the Markdown file.
- **Connect notes and files.** Follow wiki and relative Markdown links, use aliases and heading targets, and find other notes or attachments with `[[` autocomplete. Filter by filename or folder/path; Enter or Tab accepts the highlighted item. The current file is excluded. Create missing notes in trusted workspaces.
- **Embed local files.** Use Obsidian-style `![[file]]` for images, audio/video, PDFs and Markdown notes, including image sizes and note-heading targets. PDFs default to whole-page fit in a viewer proportional to the page; zoom scrolls inside without enlarging it. Page entry/list/navigation, zoom/fit options, rotation, Open file and source controls are available. See [file embeds](docs/EMBEDS.md).
- **Add attachments.** Paste, drop, or pick files to copy them into the configured folder (default: a local `attachments` subfolder), with filename-only wiki links/embeds and workspace-wide name collision checks.
- **Rename with confidence.** Edit the filename title or rename/move through VS Code to update supported note references automatically.
- **View Properties.** See leading YAML as a Properties panel, with tags, lists, and booleans. Edit the original YAML from Live Preview.
- **Add emphasis.** Use headings, bold, italic, strikethrough, inline code, highlights, and constrained HTML text formatting.
- **Check spelling.** Use installed Code Spell Checker diagnostics, suggestions, and dictionary actions in both editing modes.
- **Keep ordinary Markdown files.** Notes remain VS Code text documents, with native dirty state, saving, and version checks to protect conflicting drafts.

## New in 0.2.0

Changes since 0.1.0 include:

- **Visual table editing:** Editable cells, row/column labels, slim hover add buttons, context menus, sorting/alignment, keyboard navigation, compact spacing and automatically aligned Markdown source.
- **Richer Live Preview blocks:** Nested blockquotes, horizontal rules and code cards with language badges, Copy buttons and bundled syntax colors. Code keeps its rounded box, monospace text and highlighting while editing.
- **Local embeds and attachments:** Images, audio/video, Markdown note/heading previews and bundled PDF viewing with page navigation, fit/zoom, rotation and source controls. Paste/drop/picker imports use configurable folders and filename-only references.
- **All-file wiki completion:** Filename/folder filtering, compact file-type suggestions, current-file exclusion and immediate Enter/Tab acceptance.

See [the 0.2.0 changelog](CHANGELOG.md) for the full changes and [feature status](docs/FEATURES.md) for verification limits.

## Get started

Requires **desktop VS Code 1.95 or newer**. Node.js is needed only for development, not for using the installed extension.

1. Install MarkFlow from the VS Code Extensions view once the Marketplace listing is available. For a local preview package, run **Extensions: Install from VSIX…** and select the supplied `.vsix`.
2. Open a `.md` file. MarkFlow registers as the default Markdown editor. If another editor opens, right-click the tab and choose **Reopen Editor With… → MarkFlow**.
3. Use **Live Preview**, **Source**, or **Reading** in the toolbar. The editor title button and Command Palette also switch modes.
4. Install and enable [Code Spell Checker](https://marketplace.visualstudio.com/items?itemName=streetsidesoftware.code-spell-checker) for spelling underlines and suggestions. MarkFlow also offers an **Install spell checker** button when it is missing.

To return to VS Code's text editor, choose **Reopen Editor With… → Text Editor**. Use the editor picker's default-editor option to change your Markdown association.

## Three views, one Markdown file

| Mode | Best for |
| --- | --- |
| **Live Preview** | Writing with inline formatting; source markers appear as you edit their constructs |
| **Source** | Editing every Markdown character directly, with heading sizes and muted syntax markers |
| **Reading** | Viewing rendered notes, following links, folding outlines, and toggling tasks |

Reading Mode has no free-text editing surface, but task checkboxes still change the file. Mode switches keep the current editor state. Folds are kept in memory while the editor is open.

![The same notebook in Source Mode, with the original YAML and Markdown visible](media/source.png)

### Try a small note

```markdown
## Project notes

Write **bold ideas**, add *emphasis*, and ==highlight the next step==.

- [x] Gather ideas
- [ ] Plan the next step
  - Review the outline
  - Capture open questions

Continue in [[Design notes|Design notes]] or link to [[Design notes#Outline]].
```

Edit Live Preview tables directly in their cells. Hover the bottom or right edge to add a row or column; right-click a cell or click a row number/column letter for table actions. Tab moves between cells and Enter moves down. Visual table edits automatically pad the Markdown columns for readable source. Use Source mode to edit the table Markdown, displayed in a monospace font.

Click a heading or nested-list chevron to fold its contents. Type `[[` to find notes, then `#` to choose a heading. Clicking a missing note link creates it in a trusted workspace. Renaming or moving notes through VS Code updates supported references when the rename setting is enabled.

Leading YAML appears as a Properties panel in rendered modes. **Edit properties** opens its YAML source; direct field editing is not available yet. The filename title above the note renames the file in its current folder. See [note-link behavior](docs/NOTE_LINKS.md) for resolution and rename limits.

## Settings and commands

| Setting | Default | Behavior |
| --- | --- | --- |
| `markflow.defaultMode` | `"livePreview"` | Initial mode: `"livePreview"`, `"source"`, or `"reading"`. A restored editor retains its selected mode. |
| `markflow.lineNumbers` | `false` | Show line numbers in Live Preview and Source. Toolbar changes persist in user settings. |
| `markflow.attachments.location` | `"subfolder"` | Import into `"subfolder"`, `"workspace"`, `"currentFolder"`, or a specified `"folder"`. |
| `markflow.attachments.subfolder` | `"attachments"` | Subfolder under the current note folder. |
| `markflow.attachments.folder` | `"attachments"` | Workspace-relative folder used for the `"folder"` location. |
| `markflow.links.autoUpdateOnRename` | `true` | Update note links during VS Code file/folder renames and moves. |

Command Palette:

- **MarkFlow: Switch Editor Mode** (`markflow.cycleMode`)
- **MarkFlow: Live Preview Mode** (`markflow.setModeLivePreview`)
- **MarkFlow: Source Mode** (`markflow.setModeSource`)
- **MarkFlow: Reading Mode** (`markflow.setModeReading`)

For spelling suggestions, right-click an underlined word or press **Ctrl+. / Cmd+.** Dictionary actions use the destination shown in the menu. See [spelling behavior](docs/SPELLING.md).

Paste clipboard files/images, drop files, or click **Attach files** in Live Preview or Source to copy attachments into your notes. By default `notes/note.md` stores them in `notes/attachments/`. Previewable files receive filename-only embeds such as `![[photo.png]]`; other files receive wiki links such as `[[archive.zip]]`. Imports require a saved local note and workspace trust, and allow up to 10 files, 10 MiB each and 20 MiB total.

## Current limitations

- Recursive/block/canvas embeds, remote images, callouts, math, Mermaid, selectable theme presets, and rich Live Preview blocks inside list items are not implemented yet. Live Preview supports document-level tables, nested blockquotes, highlighted code cards with copy buttons, and horizontal rules. Supported local embeds and codec/size limits are listed in [file embeds](docs/EMBEDS.md).
- Live Preview supports a subset of Markdown rendering; Source exposes the complete file. Highlights and constrained HTML formatting have limited nested-context support.
- Note navigation is scoped to the current workspace folder, or the note's folder for standalone files. Hover previews, heading-rename updates, and cross-workspace-folder links are not available.
- Browser-based VS Code and virtual workspaces are outside the current scope.
- Desktop checks have run on macOS. Windows/Linux, accessibility, very large notes, IME input, and full save/undo behavior during rapid webview typing still need testing.

Keep backups or version control for important notes while evaluating this preview. [Feature status](docs/FEATURES.md) records implemented behavior and validation limits; [the roadmap](docs/PLAN.md) lists future work.

## Feedback and contributions

Report bugs and feature requests in [GitHub Issues](https://github.com/KennyHGregory/markflow/issues). For bugs, include your VS Code version, operating system, MarkFlow version, editor mode, and a small Markdown example with reproduction steps. Remove private note content before sharing.

Contributions are welcome. Discuss larger changes in an issue first, follow [AGENTS.md](AGENTS.md), and run the checks below. Contributions must be offered under the project's license; keep third-party license notices intact.

See the [changelog](CHANGELOG.md) for changes and the [security and testing guide](docs/SECURITY.md) for controls and checks. MarkFlow is an independent project and is not affiliated with Obsidian.

## License

MarkFlow is **source available**, under MIT terms with the **Commons Clause 1.0** condition. Personal and internal commercial use, modifications, and free redistribution are permitted under those terms. Selling the software, or a product or service whose value derives entirely or substantially from its functionality, is restricted. This includes the paid hosting/support cases defined by the clause. It is not an OSI-approved open-source license. See [LICENSE](LICENSE) for the controlling terms.

Third-party dependencies retain their own licenses. Their notices are included in `dist/THIRD_PARTY_NOTICES.txt` in the built extension.

## Develop and run

Use **Node.js 24 LTS** and npm. `.nvmrc` specifies the development major version.

```sh
npm ci
npm run typecheck
npm run build
npm run security
```

Open this folder in desktop VS Code and press **F5** with the **Run MarkFlow** launch configuration. In the Extension Development Host, open a Markdown file, such as `test/fixtures/example.md`.

Use `npm run watch` for rebuilding during development. After extension or webview changes, stop the debug session and press **F5** again: rebuilding alone does not refresh an already open editor.

If a build task reports `command not found: npm`, make sure Node.js/npm is available to VS Code's task shell. On macOS with zsh, configure PATH in `~/.zprofile`, then fully quit and reopen VS Code if it still has an old environment.

For packaging, screenshots, and publisher setup, see [the release guide](docs/RELEASING.md).
