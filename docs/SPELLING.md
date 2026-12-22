# Spell checking

MarkFlow uses the installed **Code Spell Checker** extension (`streetsidesoftware.code-spell-checker`) for its dictionaries, language configuration, diagnostics, replacements and dictionary actions. It is already recommended in `.vscode/extensions.json`. If unavailable, an **Install spell checker** button appears in editing modes; it installs that fixed extension ID through VS Code. MarkFlow does not include a separate dictionary engine.

## Editing and presentation

- **Live Preview and Source:** Misspelled prose gets a wavy underline. Hover shows the spelling message. Right-click the word, or place the cursor in it and press Ctrl+. / Cmd+., for replacement and dictionary actions returned by Code Spell Checker.
- **Reading:** No spelling underlines, spelling menus or installation button. Browser spellcheck is disabled on the reading surface. Ordinary formatting such as underlined hyperlinks is unaffected.

Headings, plain text, lists, Markdown formatting, rendered highlights, inline HTML text and ordinary Markdown link labels support spelling marks. YAML properties, inline/fenced/indented code, raw HTML blocks and tags, URLs, and wiki-link syntax are excluded. Filename titles are not part of document spelling. Code Spell Checker settings and ignore directives can exclude additional text.

Dictionary actions use the target chosen in the menu. Workspace entries can be shared through settings; user entries affect personal settings. Available languages and actions depend on the installed Code Spell Checker version and configuration. See its official [configuration guide](https://streetsidesoftware.com/vscode-spell-checker/).

## Synchronization and trust

The extension host reads diagnostics for the bound VS Code TextDocument and maps their ranges to normalized LF offsets. Text changes clear marks and cached actions until updated diagnostics arrive. Suggestions and fixes check the current URI, document version and exact word before use; stale requests are rejected.

Only opaque action IDs and display titles cross into the webview. Commands and WorkspaceEdits remain on the host and come from trusted spelling code actions. The webview cannot send an arbitrary command, URI or replacement edit to this bridge. Corrections follow native VS Code document save/undo behavior. Dictionary changes follow Code Spell Checker's settings behavior.

## Verification

- Unit tests cover prose exclusions, stale decoration clearing, presentation-mode suppression and rendering of spelling marks in preview widgets.
- Browser tests cover both editing modes, formatted words, correction menus and absence of marks in Reading Mode.
- `npm run test:spelling` checks real Code Spell Checker diagnostics, CRLF offsets, corrections, stale action rejection and workspace dictionary updates.
- `npm run test:spelling-ui` exercises real right-click corrections and dictionary actions inside VS Code's webview and verifies Reading Mode stays clear.

The last two commands require `MARKFLOW_VSCODE_EXECUTABLE` and `MARKFLOW_CSPELL_PATH` pointing to a VS Code executable and an installed Code Spell Checker directory. They copy the extension into an ignored test directory and use temporary workspaces/profiles; they do not alter personal dictionaries. They were verified on macOS with Code Spell Checker 4.10.0. Native Chromium spellchecking remains deferred; Windows/Linux and additional languages need platform testing.
