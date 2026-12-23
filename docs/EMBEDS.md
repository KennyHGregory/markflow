# File embeds

Local file/note/PDF embeds were added in **0.2.0**. See [the versioned changelog](../CHANGELOG.md) for changes since 0.1.0.

MarkFlow implements Obsidian-style local file embeds in **Live Preview** and **Reading Mode**. Add `!` before a wiki link; Source Mode keeps the original syntax visible. Successful embeds display their content without a filename header or generic card frame; notes have no extra padding. PDF viewers retain a toolbar and page backdrop. Native media and PDF page controls remain available. Live Preview reveals the source when the caret touches an embed; clicking a rendered image or non-interactive note preview also moves to its source. Up/Down arrows and Shift+Up/Down stop on adjacent standalone embed lines and reveal their syntax, including consecutive PNG/PDF embeds. Wrapped text rows retain normal vertical movement, and an open autocomplete menu keeps its arrow-key selection. Loading, failed and unsupported embeds retain a labeled card with relevant actions.

| Syntax | Implemented behavior |
| --- | --- |
| `![[photo.png]]` | Display a local image |
| `![[photo.png\|300]]` | Set image width in pixels; retain its aspect ratio |
| `![[photo.png\|300x200]]` | Set width and height; fit the image within those bounds |
| `![Description](assets/photo.png)` | Display a source-relative local Markdown image |
| `![[recording.mp3]]` | Native audio controls |
| `![[clip.mp4]]` | Native video controls |
| `![[report.pdf]]` | Bundled PDF.js canvas preview; whole-page fit by default in a viewer proportional to the page |
| `![[report.pdf#page=3]]` | Start at the requested page (clamped to the document's page count) |
| `![[report.pdf#height=400]]` | Set the fixed PDF viewer height in pixels (minimum 160) |
| `![[report.pdf#page=3&height=400]]` | Combine page and height options |
| `![[Other note]]` | Display another Markdown note without its YAML properties |
| `![[Other note#Details]]` | Display a heading section, including its child sections |
| `![[archive.zip]]` | File card with **Open file** for formats without an inline preview |

Wiki embed syntax follows [Obsidian's embed reference](https://obsidian.md/help/embeds). This is a supported subset, not complete Obsidian compatibility.

## Adding and locating files

Pasting clipboard files/images, dropping files, or using **Attach files** retains the configured attachment storage and workspace-wide collision checks. Previewable files (images, audio/video, PDFs and Markdown notes) now insert filename-only embed syntax such as `![[photo.png]]`. Other file types insert normal wiki links. Existing `[[file.pdf]]` links remain ordinary links; add `!` to display a preview.

`![[` offers the same file/path autocomplete as `[[`, excluding the current document. Typing `#` offers Markdown note headings; size/page options can be typed directly. Bare filenames resolve locally, at the workspace root, or by a unique suffix in the current workspace folder. Explicit folder paths disambiguate existing duplicates. Standard Markdown image paths are source-relative only. Missing and ambiguous embeds show an explanation instead of creating a new note.

The root for standalone notes is their containing folder. Embeds require workspace trust and a saved local note. Filesystem changes and edits to embedded Markdown documents refresh previews. Relative links inside a note preview are rebased to that note's folder. All previewed notes are presentation-only; open their original files through a normal wiki link or VS Code Explorer to edit them.

## PDF controls

PDFs default to **Fit page** so the complete current page fits without scrolling inside the viewer. The default viewer height follows the PDF page’s actual proportions at the available note width, with US Letter (8.5 × 11) as the initial fallback, so a portrait page does not leave wide empty side gutters. Resizing the note or rotating/changing to a differently shaped page updates those proportions; `#height=N` instead sets an explicit fixed height (minimum 160px). Zoom changes the page inside this fixed area, with internal scrolling when needed. Zooming does not expand the embed or the note layout.

The toolbar provides a toggleable page list, zoom out/in, Fit page, Fit width, Actual size and percentage options, previous/next page buttons, and a page-number field (Enter or leaving the field navigates; out-of-range numbers are clamped). The page list shows up to 50 nearby pages plus first/last and neighboring range entries; the number field can reach any page. The options menu provides clockwise rotation and Open file. The source button reveals the embed syntax in Live Preview; using it in Reading Mode switches to Live Preview first. Canvas rendering has bounded bitmap dimensions independently of zoom. Viewer controls are temporary and do not change the Markdown options.

## Supported formats and limits

- Images: PNG, JPEG, GIF, WebP, SVG, AVIF, BMP, ICO and TIFF. Display depends on Chromium's image decoders; unsupported images show an error with **Open file**.
- Audio/video: MP3, M4A, WAV, OGG, FLAC, AAC, Opus, MP4, WebM, OGV, MOV and MKV. Native playback depends on the browser's available codecs. No autoplay is enabled.
- PDFs: bundled PDF.js, its worker, fonts, character maps and decoding assets. The webview fetches the bundled standalone worker module, starts it through a blob URL and supplies PDF.js with that worker port. Font, character-map and decoder asset reads run through the main webview to satisfy VS Code worker restrictions. Closing a preview aborts loading, terminates the worker and revokes the blob URL; failed or stalled startup shows a file card. The viewer renders pages to a canvas; text selection/search, annotations, forms and PDF scripting are not exposed.
- Notes: full Markdown documents and heading sections by heading text or slug. Nested embeds are not expanded. Whole-note self-embeds are rejected.
- Up to 100 distinct embed references per note, 20 MiB per previewed file, and 1 MiB per embedded Markdown note. Width/height options accept positive pixel values up to 4096. Imported attachments keep the separate 10 MiB/file, 20 MiB/import and 10-file limits.

Remote/data/file-URI resources, files outside the current workspace folder, symlink targets omitted by the contained file scan, recursive/block embeds (`#^block`), canvas embeds, and Obsidian search-result embeds are not implemented. Inline raw HTML images/iframes remain stripped; previews are created only from parsed references and host-validated resources. The host copies validated media into a private temporary directory for each editor panel and grants webview access to that directory, because VS Code resource roots require directories. Original workspace folders are not granted resource access. Preview copies refresh when source files change and are removed when the panel closes.

## Verification

Parser/renderer tests cover syntax, sizes, PDF options, source exclusions, note sections, imported embed syntax and link rebasing. Storage tests cover contained resolution, missing/ambiguous files and path/symlink escapes. CodeMirror tests cover preview/source switching. The browser regression exercises local images, audio/video metadata and controls, PDF whole-page fitting, fixed-size zoom, page-number entry, page lists, rotation and page navigation under a content security policy, note previews, error/file cards and all three modes. `npm run test:embeds` checks the host against real VS Code documents with a captured webview transport, including preview-directory grants and unsaved note updates. `npm run test:embeds-ui` loads real PNGs in a native VS Code webview, covering spaced filenames, image sizing, standard Markdown images, both rendered modes, real PDF canvas loading, whole-page fitting, fixed-size zoom, page entry/list navigation, rotation, source-button mode switching, and arrow-key entry from a blank line into consecutive PNG/PDF source. Worker lifecycle tests cover startup, asset routing, cancellation, failure and timeout. Native audio/video rendering and additional operating systems remain manual verification work.
