# Text to Tube roadmap

**Simple by default, powerful by choice.** Highlight text, right-click, and choose the YouTube search command. People who never open settings should keep the familiar single command after every update.

The [changelog](CHANGELOG.md) tracks release changes. [GitHub milestones](https://github.com/w431/chrome-extension-search-youtube-selected-text/milestones) track planned work. Release order is tentative.

## v2.1 · Personalization

Start with the settings page so the other features share the same preferences and reset behavior. Keep the keyboard shortcut independent of the menu so a shortcut failure never prevents a right-click search.

- [Add a settings page with local preferences (#4)](https://github.com/w431/chrome-extension-search-youtube-selected-text/issues/4)
- [Let searches open in a background tab (#5)](https://github.com/w431/chrome-extension-search-youtube-selected-text/issues/5)
- [Add a configurable shortcut for searching selected text (#6)](https://github.com/w431/chrome-extension-search-youtube-selected-text/issues/6)
- [Offer optional whitespace cleanup for selected text (#7)](https://github.com/w431/chrome-extension-search-youtube-selected-text/issues/7)
- [Adapt toolbar icons to light and dark themes (#8)](https://github.com/w431/chrome-extension-search-youtube-selected-text/issues/8)

## v2.2 · Smart searches

Someone reading about fingerstyle guitar could select the phrase and choose **Find tutorials** to search for “fingerstyle guitar tutorial”. The regular search stays first. Show a submenu only when someone enables extra actions.

- [Add optional search presets to the selection menu (#9)](https://github.com/w431/chrome-extension-search-youtube-selected-text/issues/9)
- [Let people create custom YouTube search templates (#10)](https://github.com/w431/chrome-extension-search-youtube-selected-text/issues/10)
- [Offer YouTube Music as an optional search destination (#11)](https://github.com/w431/chrome-extension-search-youtube-selected-text/issues/11)

Explore Shorts filtering before offering it as a destination. Adding “shorts” to a query alone does not guarantee Shorts-only results.

## v2.3 · Internationalization

Build on English and Arabic support. Each language can ship independently once its menu, settings, store copy and tests are ready.

- [Localize Text to Tube in Spanish (#12)](https://github.com/w431/chrome-extension-search-youtube-selected-text/issues/12)
- [Localize Text to Tube in French (#13)](https://github.com/w431/chrome-extension-search-youtube-selected-text/issues/13)
- [Localize Text to Tube in German (#14)](https://github.com/w431/chrome-extension-search-youtube-selected-text/issues/14)
- [Localize Text to Tube in Portuguese (#15)](https://github.com/w431/chrome-extension-search-youtube-selected-text/issues/15)
- [Localize Text to Tube in Japanese (#16)](https://github.com/w431/chrome-extension-search-youtube-selected-text/issues/16)

## How we ship

- Keep selections and search history out of storage. Send text to the chosen destination only after an explicit search.
- Explain any new permissions and update the [privacy policy](PRIVACY.md) alongside the feature that needs them.
- Use a separate branch and pull request for each issue. Link the issue, verify its acceptance criteria and run the relevant [browser tests](README.md#browser-testing-and-maintenance).
