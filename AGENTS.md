# MarkFlow – Agent Instructions

## Project Overview
MarkFlow is a desktop VS Code `CustomTextEditorProvider` extension for Obsidian-style Markdown editing, backed by a real `TextDocument` on the extension host (`src/extension/`) and **CodeMirror 6** + **markdown-it** + **DOMPurify** in the webview (`src/webview/`), communicating via `src/shared/protocol.ts`. **KaTeX** is planned for the math milestone. Use Node.js 24 LTS and npm. See `docs/FEATURES.md` for implemented behavior and verification limits; the imported experiment's requirements are not proof of implementation.

Note links use a shared wiki parser/reference model, CodeMirror autocomplete, and a host-side workspace index. Preserve host containment/trust checks and parser exclusions when changing navigation, creation, or rename updates. See `docs/NOTE_LINKS.md` for resolution rules.

Spell checking uses installed Code Spell Checker diagnostics and host-owned code actions. Keep commands/edits off the webview protocol and preserve URI/version/word validation. Spelling marks and menus belong only in Live Preview and Source; Reading Mode is presentation-only. See `docs/SPELLING.md`.

## Build & Verification
- Type-check: `npm run typecheck` (`tsc --noEmit`)
- Bundle extension & webview: `npm run build` (`node esbuild.config.mjs`)
- Watch mode: `npm run watch`
- Security & tests: `npm run lint`, `npm test`, `npm run security` (see [docs/SECURITY.md](docs/SECURITY.md))

Always run `npm run typecheck` and `npm run build` after code changes to verify there are no TypeScript or bundling errors.

## Documentation & Feature Tracking (Mandatory)
- **Track all features in [docs/FEATURES.md](docs/FEATURES.md):** Whenever a new feature, editor mode behavior, syntax construct, command, UI control, or `markflow.*` setting is added, changed, or removed, you **must** update `docs/FEATURES.md` in the same task.
- Keep [docs/PLAN.md](docs/PLAN.md) aligned if high-level roadmap priorities or architectural decisions change.
- Only document behavior that is actually implemented and verified in the codebase.

## Changelog & Versioning (Mandatory)

- Update [CHANGELOG.md](CHANGELOG.md) in the same task for notable features, behavior changes, fixes, removals, security changes, and significant development workflow changes.
- Add concise entries under `## Unreleased`, using `### Added`, `### Changed`, `### Fixed`, `### Removed`, `### Deprecated`, or `### Security` as appropriate. Omit empty category headings, avoid duplicate entries, and describe the resulting behavior rather than implementation history. Do not list planned or unverified work as completed.
- Keep `Unreleased` at the top and version sections in newest-first order. Do not bump the version merely to record a change.
- Whenever the package version is updated, move all `Unreleased` entries into a new `## [X.Y.Z] - YYYY-MM-DD` section immediately below it, matching the new version and the actual date of the version update. Leave an empty `## Unreleased` section for future work.
- Keep `package.json` and the root package version entries in `package-lock.json` synchronized when changing versions. Update feature and roadmap documentation as needed in the same task.
- A version heading records the version update; it does not imply the extension was published. Do not invent past releases or release dates.
