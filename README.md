![Text to Tube](branding/banner.png)

# Text to Tube

Highlight text on a webpage and click the Text to Tube toolbar icon, or right-click and choose **Search YouTube for**. The extension opens the results in a new tab. The menu is available in English and Arabic.

[Install from the Chrome Web Store](https://chromewebstore.google.com/detail/search-youtube-for-select/ljcefbidblfpfiheimehfaibcelaboln)

![Text to Tube in the right-click menu](branding/screenshot.png)

## Keyboard shortcut

Select text and press **Alt+Shift+Y** (**Option+Shift+Y** on Mac). Open `chrome://extensions/shortcuts` and find **Text to Tube** to assign or change the keys with the pencil, or clear them with ×. Options shows the current shortcut. Chrome may leave it unassigned if another command uses those keys.

The toolbar button and shortcut read the main frame on supported pages. Use the right-click menu for selections inside embedded frames.

## Search settings

Right-click the extension icon and choose **Options** to open searches in the background. By default, Chrome switches to the results. **Clean up selected text** is on by default. It turns a selection like “solar” and “eclipse” on separate lines into one search for “solar eclipse”. Chrome formats the right-click preview before you click. Check the results URL to see the exact query. If Chrome blocks selection access, the menu uses the text Chrome provides. Turn cleanup off to preserve the original spacing. Reset restores both defaults and leaves Chrome’s shortcut assignment in place.

## Privacy and permissions

The extension uses `contextMenus` for the search command and `storage` to remember your tab and whitespace preferences locally. The toolbar button and shortcut use `activeTab` and `scripting` for temporary access when invoked. When you choose the menu item, click the icon or use the shortcut, Chrome opens a YouTube search URL containing the selected text. The extension has no analytics, stores no searches, and requests no persistent site access. Searches may appear in your browser or YouTube history. See the [privacy policy](PRIVACY.md).

## Development

See the [product roadmap](ROADMAP.md) for planned releases and individual feature issues.

Use Node.js 24 or newer and npm. Run these commands from the repository root to install the locked dependencies and build the extension.

```sh
npm ci
npm run build
```

Open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select `dist/`. To verify the search, select text such as `C++ & Java` on a webpage and check that YouTube receives the full phrase in a new tab.

The Manifest V3 service worker lives in `src/background.ts`. The build compiles it with strict TypeScript checks and copies the manifest, icons and translations from `src/static/` and `src/_locales/`.

| Command            | Purpose                                                                                        |
| ------------------ | ---------------------------------------------------------------------------------------------- |
| `npm run watch`    | Rebuild on source changes. Reload the extension in Chrome after each build.                    |
| `npm run lint`     | Check formatting and lint rules with Biome.                                                    |
| `npm test`         | Build and test the compiled worker with simulated Chrome APIs, then check the packaged assets. |
| `npm run coverage` | Require 100% line, branch and function coverage for the compiled worker.                       |
| `npm run check`    | Run lint, build and tests. The pre-commit hook runs this command too.                          |

## Browser testing and maintenance

With Google Chrome installed, run `npm run test:browser`. This runs the regular checks, packages the extension, and loads the ZIP contents in a temporary Chrome profile. Playwright verifies menu registration and invokes the registered handler directly. The test intercepts the new tab’s request locally so the sample query stays on your machine.

### Native menu tests on Linux

After `npm run package`, run the following on Ubuntu. The suite uses the ZIP and compares each file with the current build. Set `CHROME_PATH` to a compatible Chromium executable with extension loading and Arabic language support to skip the browser download.

```sh
sudo apt-get install -y xvfb xauth xdotool imagemagick tesseract-ocr tesseract-ocr-eng fonts-noto-color-emoji
npx playwright-core install --no-shell chromium
npm run test:e2e
```

Xvfb isolates mouse input and screenshots from the desktop. The test selects text on a local page, opens the native menu, locates the YouTube entry with Tesseract and clicks it with xdotool. It checks the new tab’s search URL and the original tab’s contents. DNS is blocked in the test browser, so the test does not depend on live YouTube results.

The suite also checks that the menu stays hidden without a selection, appears once after a simulated version upgrade, and works in an editable field after the service worker stops. It reopens the same profile with the unpacked extension and checks Arabic translations in a separate browser session.

GitHub Actions runs these checks on pull requests and pushes to `develop` and `master`. Dependabot checks npm dependencies and GitHub Actions weekly. It groups minor and patch updates for development dependencies.

## Packaging and releases

For local testing, use `dist/` directly. You only need the ZIP when preparing a Chrome Web Store update.

1. Choose a version higher than the published version. Keep `package.json`, `package-lock.json`, and `src/static/manifest.json` in sync. Date the entry in the [changelog](CHANGELOG.md).
2. Run `npm run package` to check the project and create `text-to-tube-<version>.zip` locally, or use `npm run test:browser` to also test it in Chrome.
3. After merging, push a tag in the form `v<version>` on the release commit. GitHub Actions verifies the tag against the package version, reruns the browser checks, and publishes a GitHub release with the tested ZIP attached.
4. To publish to Chrome users, upload that ZIP to the existing extension in the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole). This step is manual.

## Brand assets

The [branding kit](branding/README.md) includes the original SVG logo, extension icons, and Chrome Web Store graphics and screenshots.

## License

[MIT](LICENSE)
