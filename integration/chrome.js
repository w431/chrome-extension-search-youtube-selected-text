import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright-core';
import { unpack } from './archive.js';
import { verifySearch } from './navigation.js';

test('packaged extension registers its menu and opens a YouTube search in Chrome', async (t) => {
    const root = mkdtempSync(join(tmpdir(), 'youtube-extension-'));
    t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 3 }));
    const path = unpack(root);
    const context = await chromium.launchPersistentContext('', {
        channel: 'chrome',
        headless: true,
        ignoreDefaultArgs: ['--disable-extensions'],
        args: ['--enable-unsafe-extension-debugging', '--host-resolver-rules=MAP * ~NOTFOUND'],
    });
    try {
        context.setDefaultTimeout(10000);
        const session = await context.browser().newBrowserCDPSession();
        const { id } = await session.send('Extensions.loadUnpacked', { path });
        const matches = (worker) => worker.url() === `chrome-extension://${id}/background.js`;
        const worker =
            context.serviceWorkers().find(matches) ??
            (await context.waitForEvent('serviceworker', matches));

        // onInstalled can finish after Chrome reports the worker. A successful
        // update verifies that the selection menu already exists.
        const checkMenu = () =>
            worker.evaluate(async () => {
                if (!chrome.contextMenus.onClicked.hasListener(globalThis.searchYouTube))
                    return false;
                try {
                    await chrome.contextMenus.update('searchYouTube', {});
                    return true;
                } catch {
                    return false;
                }
            });
        let ready = await checkMenu();
        for (let attempt = 0; !ready && attempt < 50; attempt++) {
            await delay(100);
            ready = await checkMenu();
        }
        assert.ok(ready, 'Expected the registered menu and click listener');

        // Chrome's native menu is outside the page. Invoke its registered handler
        // and intercept the resulting navigation before it reaches YouTube.
        await context.route('**/*', (route) =>
            route.fulfill({ contentType: 'text/html', body: 'Test' }),
        );
        const query = 'تعلم C++ & Java 🎵';
        const [page] = await Promise.all([
            context.waitForEvent('page'),
            worker.evaluate(
                (selectionText) =>
                    globalThis.searchYouTube({ menuItemId: 'searchYouTube', selectionText }),
                query,
            ),
        ]);
        await verifySearch(page, query);
    } finally {
        await context.close();
    }
});
