# Rendering Reference

## Source and scope

Use [example_rendering/temp.md](../example_rendering/temp.md) and the 36 screenshots in [example_rendering/live view](../example_rendering/live%20view/) as the visual reference for MarkFlow. Both screenshot sets (December 17 and December 22) were reviewed. The December 22 set corresponds most closely to the current sample, including its filename and frontmatter timestamps.

This document describes the target appearance observed in the references, not implemented feature status. See [FEATURES.md](FEATURES.md) for current support. All supplied screenshots use a dark theme; no light-theme appearance can be inferred directly from them.

## Palette

The values below are representative RGB pixel samples from the December 22 PNGs. Embedded color profiles, antialiasing, and display color management can affect their appearance; treat them as starting points for visual comparison rather than authoritative original CSS values.

| Role | Sample color | Reference |
| --- | --- | --- |
| Page background | `#1c1c1c` | Across the screenshot set |
| Main text and headings | `#dadada` | Headings, paragraphs and lists |
| Secondary text | `#b3b3b3` | Properties labels, code language badges, completed tasks |
| Muted syntax and list markers | `#666666` | Comments, heading markers, ordered-list numbers |
| Inline code and code card background | `#232323` | Text formatting and code blocks |
| Tag pill background | `#262231` | Properties and tags |
| Tag text | `#a28cf2` | Properties tags |
| Checked task fill and quote accent | `#835eec` | Task lists and blockquotes |
| Default/yellow highlight background | `#565639` | Colored highlights |
| Red highlight background | `#592e2c` | Colored highlights |
| Orange highlight background | `#55412b` | Colored highlights |
| Green highlight background | `#345038` | Colored highlights |
| Blue highlight background | `#24385e` | Colored highlights |
| Purple highlight background | `#443b5e` | Colored highlights |

Links are underlined lavender/purple. Missing internal-link targets appear dimmer than resolved links. Property tags and body tags use the same purple family. Accent roles must be independently configurable from VS Code's link color: the references do not show blue links just because the surrounding editor theme uses blue accents.

### Callouts

Callouts have softly rounded, subtly tinted backgrounds; colored title text and outline icons; normal gray body text; and generous internal padding. They use the full available content width. Hover/active outlines visible in some images are interaction states, not a permanent border on every card.

| Types and aliases | Title/icon sample | Background sample |
| --- | --- | --- |
| `note`, `info`, `todo` | Blue `#3578f7` | `#1e2532` |
| `abstract`, `summary`, `tldr`, `tip`, `hint`, `important` | Cyan `#7cdcdc` | `#252f2f` |
| `success`, `check`, `done` | Green `#6fcc78` | `#242d25` |
| `question`, `help`, `faq`, `warning`, `caution`, `attention` | Orange `#dd9b51` | `#2f2821` |
| `failure`, `fail`, `missing`, `danger`, `error`, `bug` | Red `#e85553` | `#302221` |
| `example` | Purple `#a284f8` | `#292632` |
| `quote`, `cite` | Gray `#9e9e9e` | `#292929` |

Aliases inherit the canonical type's color and icon. Nested callout fills visibly blend with their parent; use translucent color layers rather than assuming the same opaque background works at every depth. Collapsible callouts show a chevron beside the title, with `+` expanded and `-` collapsed initially. A title-only callout stays compact.

## Typography and layout

- Sans-serif prose and headings, with a clear six-level heading scale, substantial weight, and no heading underlines or divider borders.
- Use proportional sizes and spacing from the references; screenshots have different crops and may use display scaling, so image pixels are not direct CSS measurements.
- Heading colors remain neutral gray. Raw heading markers, when revealed for editing, are much dimmer than the heading text.
- Comfortable paragraph spacing and larger gaps before sections; a readable content column with room for folding controls in the left margin.
- Code uses a separate monospace face. Inline code is a small rounded dark rectangle; fenced code is a padded dark card.
- Folding chevrons are small and muted. They must not shift text alignment when shown or hidden.
- Expanded chevrons appear on hover over their heading/list row or keyboard focus. Collapsed chevrons remain visible in the accent color. Only the chevron activates folding; clicking the text edits or selects it.
- The current implementation shares heading sizes across Live Preview and Reading Mode: H1–H6 use `1.802`, `1.602`, `1.424`, `1.266`, `1.125`, and `1` times the base font size. These are implementation choices for the reference's hierarchy, not extracted original CSS values.
- The filename title precedes the Properties block. The Markdown H1 remains a separate heading below the properties.

## Component details

| Component | Observed target |
| --- | --- |
| Formatting | Bold/italic nesting, strikethrough, underline, escaped markers, highlights containing formatted text |
| Colored highlights | `==🔴text==` and the other color-emoji variants render with the corresponding background; the leading emoji is absent from the rendered label in the screenshots. Preserve it in the Markdown and reveal it when editing. This behavior needs explicit parser/rendering support. |
| HTML text styles | Named text colors, styled badges, small/large text, font families, letter spacing, subscript/superscript, keyboard keys and text alignment match the sample's attributes. These require a constrained HTML/CSS rendering policy, not unrestricted HTML. |
| Lists | Gray bullets/numbers, nested indentation and subtle indentation guides; task rows show checkboxes without an additional bullet |
| Tasks | Rounded empty outlines; purple checked boxes with dark ticks. `[x]` task text is muted and struck through. Custom non-space task markers appear checked in the screenshots, without distinct custom icons or the same completed-text styling. Preserve their original markers. |
| Blockquotes | Normal gray body text and a thin purple left bar; each nested level contributes its own bar |
| Tables | Thin dark-gray grid lines, bold neutral headers, compact natural-width cells, left/center/right column alignment, and rendered inline content. Row numbers/column letters shown around some tables are editor affordances. |
| Links | Underlined purple text, alias labels, subdued missing targets, and a small muted external-link indicator |
| Tags | Rounded purple pills, including slash-separated nested tags |
| Properties | Aligned key/value rows, small type icons, muted keys, editable-looking list chips and tag pills, boolean checkbox and formatted dates |
| Images | Inline images with rounded corners; width-only sizing preserves aspect ratio, while explicit width and height can change it. Image borders belonging to the pictured asset are not a generic renderer border. |
| Missing embeds | Low-contrast rounded placeholder cards, centered muted text, and a create action for missing notes |
| Code cards | Rounded background, preserved whitespace and indentation, muted language badge at top right; copy affordance visible in the examples |
| Syntax colors | Pink keywords (`#ed9ecb` sample), green strings, cyan identifiers, yellow functions/property names (`#e0de80` sample), purple numbers and red operators/deletions. Apply language-aware tokenization. |
| Comments | Visible but dim `%%...%%` and HTML comments in Live Preview; hiding in Reading Mode is a separate requirement |
| Footnotes | Small muted reference syntax/superscripts in the Live Preview examples; do not infer popover behavior from these still images |
| Math | Neutral-gray typeset inline formulas; display formulas centered in the available content width, with generous vertical space and appropriate fractions, matrices and alignment |

## Implementation and comparison guidance

1. Establish shared theme tokens for background, foreground, muted text, border, code surface, link, tag, checkbox, highlight and each callout family. Preserve the visible cursor behavior in both editing modes.
2. Match existing primitives first: typography, heading scale, links, tasks, list spacing, dividers and code surfaces. Keep the approved toolbar order: line numbers on the left, mode buttons on the right.
3. Extend parser/rendering features with source mappings. Highlights, Properties display, wiki links, local file/note embeds and constrained styled HTML are implemented; callouts, remote images and math remain planned. CSS alone cannot add missing parser/rendering support. See [FEATURES.md](FEATURES.md) for exact support and verification limits.
4. Compare Live Preview and Reading Mode using the same Markdown. In Live Preview, compare both rendered and active-syntax states; the second screenshot set includes an active H1 marker.
5. Recheck caret visibility, selection, focus indicators and contrast in dark, light and high-contrast modes. Define light-theme tokens separately; these references only establish a dark-theme target.

The historical sample includes iframe embeds, custom URI links, PDFs/audio/video and other file embeds; those screenshots alone do not establish support. Local image/audio/video/PDF and Markdown note/heading embeds are now implemented, with exact formats and verification limits in [EMBEDS.md](EMBEDS.md). Successful embeds have no filename header or generic card frame; errors and unsupported files retain labeled cards. PDFs retain a toolbar and page backdrop, default to whole-page fit with a viewer proportional to the actual page (US Letter fallback), and scroll internally during zoom without resizing the viewer. Their controls include page entry/list/navigation, zoom/fit options, rotation, Open file and source editing. Live Preview arrow navigation stops on standalone embed lines to reveal their syntax. Raw HTML iframes and arbitrary custom URI navigation remain blocked; preserve the documented navigation and sanitization boundaries.
