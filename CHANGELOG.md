# Changelog

## 2.1.0 (unreleased)

- Give the toolbar icon a lavender rim for visibility on dark backgrounds.
- By default, trim selected text and collapse whitespace before searching from the menu, toolbar or shortcut.
- Search selected text with a toolbar click or a configurable shortcut. Both use activeTab and scripting on demand.

- Add English and Arabic options to open results in the background. The new storage permission saves the tab preferences locally.

## 2.0.2 — Introducing Text to Tube (2026-12-25)

- Refresh the extension name and icons while keeping the same right-click command in English and Arabic. No new permissions are required.
- Skip searches when the selection contains only whitespace.
- Remove references to a missing 64px icon and shorten the Arabic description.
- Simplify the build with strict TypeScript and add tests for localized menus, query encoding and the packaged extension in Chrome.
- Add automated checks, GitHub release packaging and weekly dependency updates.

## 2.0.1 (2024-10-12)

- Localize the extension and its search menu in English and Arabic.
- Update toolbar icons and remove the `activeTab` permission.
