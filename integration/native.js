import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright-core';
import { unpack } from './archive.js';
import { verifySearch } from './navigation.js';

async function launch(profile, path, lang = 'en-US') {
    const context = await chromium.launchPersistentContext(profile, {
        ...(process.env.CHROME_PATH
            ? { executablePath: process.env.CHROME_PATH }
            : { channel: 'chromium' }),
        headless: false,
        viewport: null,
        ignoreDefaultArgs: ['--disable-extensions'],
        args: [
            '--enable-unsafe-extension-debugging',
            `--load-extension=${path}`,
            '--window-size=1200,900',
            '--force-device-scale-factor=1',
            '--force-light-mode',
            '--disable-gpu',
            '--host-resolver-rules=MAP * ~NOTFOUND',
            `--lang=${lang}`,
        ],
        env: { ...process.env, LANGUAGE: lang },
    });
    context.setDefaultTimeout(10000);
    await context.route('**/*', (route) =>
        route.request().url().startsWith('chrome-extension:')
            ? route.continue()
            : route.fulfill({
                  contentType: 'text/html; charset=utf-8',
                  body: '<title>Local fixture</title>',
              }),
    );
    return context;
}

async function extensionWorker(context) {
    const matches = (w) =>
        w.url().startsWith('chrome-extension://') && w.url().endsWith('/background.js');
    return context.serviceWorkers().find(matches) ?? context.waitForEvent('serviceworker', matches);
}

// Inspect the native popup on the isolated X display, outside the page DOM.
// Scale the screenshot for OCR and map word coordinates back to screen pixels.
function readMenu() {
    const image = execFileSync('import', ['-window', 'root', '-resize', '200%', 'png:-'], {
        maxBuffer: 8000000,
    });
    const tsv = execFileSync('tesseract', ['stdin', 'stdout', '--psm', '11', 'tsv'], {
        input: image,
        encoding: 'utf8',
    });
    return tsv
        .trim()
        .split('\n')
        .slice(1)
        .map((row) => {
            const fields = row.split('\t');
            const [x, y, w, h] = fields.slice(6, 10).map(Number);
            return {
                text: fields[11],
                x: Math.round((x + w / 2) / 2),
                y: Math.round((y + h / 2) / 2),
            };
        })
        .filter((word) => word.text);
}

async function openMenu(locator) {
    await locator.click({ button: 'right', position: { x: 20, y: 18 } });
    let labels;
    for (let attempt = 0; attempt < 3; attempt++) {
        await delay(300);
        const words = readMenu();
        labels = words.map((word) => word.text).join(' ');
        if (/Inspect|Copy|Reload/i.test(labels)) {
            return words.filter((word) => /youtube/i.test(word.text));
        }
    }
    assert.fail(`Native menu did not appear. Screen text: ${labels}`);
}

async function settings(context, worker, enabled, language) {
    const page = await context.newPage();
    await page.goto(new URL('options.html', worker.url()).href);
    await page.locator('kbd').filter({ hasText: /Y/i }).waitFor();
    const box = page.locator('#backgroundTab');
    const cleanup = page.locator('#cleanSelection');
    await box.waitFor();
    for (let i = 0; i < 50 && (await box.isDisabled()); i++) await delay(50);
    assert.equal(await box.isEnabled(), true);
    assert.equal(await box.isChecked(), enabled);
    assert.equal(await page.locator('html').getAttribute('dir'), language === 'ar' ? 'rtl' : 'ltr');
    assert.equal(
        await page.locator('h1').innerText(),
        language === 'ar' ? 'الإعدادات' : 'Settings',
    );
    assert.equal(await cleanup.isChecked(), !enabled);
    if (!enabled) {
        await cleanup.uncheck();
        await page.locator('[role=status]').filter({ hasText: /./ }).waitFor();
        assert.equal(await box.isChecked(), false);
    }
    if (enabled) await page.locator('#reset').click();
    else await box.check();
    await page.locator('[role=status]').filter({ hasText: /./ }).waitFor();
    assert.equal(await box.isChecked(), !enabled);
    assert.equal(await cleanup.isChecked(), enabled);
    await page.close();
}

async function search(context, page, query, editable = false, background = false) {
    await page.setContent(
        '<title>Local fixture</title><style>body{padding:80px} p,textarea{white-space:pre-wrap;font:24px sans-serif;width:650px;height:80px;margin:0}</style>' +
            (editable ? '<textarea></textarea>' : '<p></p>'),
    );
    const field = page.locator(editable ? 'textarea' : 'p');
    if (editable) await field.fill(query);
    else
        await field.evaluate((node, text) => {
            node.textContent = text;
        }, query);
    await field.click();
    await page.keyboard.press('Control+a');
    assert.equal(await page.evaluate(() => window.getSelection().toString()), query);
    const original = page.url();
    const matches = await openMenu(field);
    assert.equal(matches.length, 1, 'Expected exactly one YouTube menu entry');
    const [{ x, y }] = matches;
    const opened = context.waitForEvent('page');
    execFileSync('xdotool', ['mousemove', String(x), String(y), 'click', '1']);
    const result = await opened;
    await verifySearch(result, background ? query : query.replace(/\s+/gu, ' ').trim());
    assert.equal(context.pages().length, 2);
    // Playwright can mark multiple pages visible. Check Chrome's actual active tab.
    const worker = await extensionWorker(context);
    const activeIndex = await worker.evaluate(async () => {
        const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
        return tab.index;
    });
    assert.equal(activeIndex, background ? 0 : 1);
    assert.equal(page.url(), original);
    assert.equal(await (editable ? field.inputValue() : field.textContent()), query);
    await result.close();
    await page.bringToFront();
}

test('native selection menu through update and browser restart', async (t) => {
    const root = mkdtempSync(join(tmpdir(), 'native-menu-'));
    t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 3 }));
    const path = unpack(root);
    const profile = join(root, 'profile');
    const manifestPath = join(path, 'manifest.json');
    const manifest = JSON.parse(readFileSync(manifestPath));
    // Simulate an upgrade in place while keeping the unpacked extension ID stable.
    writeFileSync(manifestPath, JSON.stringify({ ...manifest, version: '1.0.0' }));
    let context = await launch(profile, path);
    try {
        const worker = await extensionWorker(context);
        assert.equal(await worker.evaluate(() => chrome.runtime.getManifest().version), '1.0.0');
        const page = context.pages()[0];
        await page.goto('https://fixture.test/');
        const icons = await worker.evaluate(() => chrome.runtime.getManifest().action.default_icon);
        await page.setContent('<p style="height:100px">No selection</p>');
        assert.equal((await openMenu(page.locator('p'))).length, 0);
        execFileSync('xdotool', ['key', 'Escape']);
        await search(context, page, 'First selection');
        console.log('Selection-only menu passed');

        writeFileSync(manifestPath, JSON.stringify(manifest));
        const next = context.waitForEvent('serviceworker', (w) => w.url() === worker.url());
        const browser = await context.browser().newBrowserCDPSession();
        await browser.send('Extensions.loadUnpacked', { path });
        await browser.detach();
        const updated = await next;
        assert.equal(
            await updated.evaluate(() => chrome.runtime.getManifest().version),
            manifest.version,
        );
        await search(context, page, 'Learn Arabic العربية 🎵');
        console.log('Update passed');
        await page.bringToFront();
        await page.setContent('<textarea>Find C++ & العربية</textarea>');
        await page.locator('textarea').selectText();
        const shortcutTab = context.waitForEvent('page');
        execFileSync('xdotool', ['key', 'alt+shift+y']);
        const results = await shortcutTab;
        await verifySearch(results, 'Find C++ & العربية');
        await results.close();
        await page.bringToFront();

        await settings(context, updated, false, 'en');
        await page.bringToFront();
        const session = await context.newCDPSession(page);
        let version;
        session.on('ServiceWorker.workerVersionUpdated', ({ versions }) => {
            for (const v of versions) if (v.scriptURL === updated.url()) version = v;
        });
        const waitForStatus = async (status) => {
            for (let i = 0; i < 100 && version?.runningStatus !== status; i++) await delay(50);
            assert.equal(version?.runningStatus, status);
        };
        const options = await context.newPage();
        await options.goto(new URL('options.html', updated.url()).href);
        await page.bringToFront();
        await session.send('ServiceWorker.enable');
        await waitForStatus('running');
        await session.send('ServiceWorker.stopWorker', { versionId: version.versionId });
        await waitForStatus('stopped');
        // Decode the declared assets without waking the stopped worker.
        for (const scheme of ['dark', 'light']) {
            await options.emulateMedia({ colorScheme: scheme });
            await options.evaluate(async (paths) => {
                for (const size of [16, 32]) {
                    const icon = new Image();
                    icon.src = paths[size];
                    await icon.decode();
                    if (icon.naturalWidth !== size) throw new Error('Incorrect toolbar icon size');
                }
            }, icons);
        }
        assert.equal(version.runningStatus, 'stopped');
        await options.close();
        await page.bringToFront();
        await search(context, page, 'Editable text C++ & Java', true, true);
        await waitForStatus('running');
        console.log('Worker restart passed');

        // Reopen the same profile and extension directory in a new process.
        await context.close();
        context = await launch(profile, path);
        const restored = context.pages()[0];
        await restored.goto('https://fixture.test/');
        assert.deepEqual(
            await (await extensionWorker(context)).evaluate(
                () => chrome.runtime.getManifest().action.default_icon,
            ),
            icons,
        );
        await search(context, restored, 'After    browser restart', true, true);
        await search(context, restored, 'Why ', false, true);
        await settings(context, updated, true, 'en');
        await restored.bringToFront();
        await search(context, restored, 'After    reset', true);
        await search(context, restored, 'Why ', false);
    } finally {
        await context.close();
    }
});

test('Arabic Chrome loads the Arabic menu title', async (t) => {
    const root = mkdtempSync(join(tmpdir(), 'arabic-menu-'));
    t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 3 }));
    const context = await launch(join(root, 'profile'), unpack(root), 'ar');
    try {
        const worker = await extensionWorker(context);
        await settings(context, worker, false, 'ar');
        await settings(context, worker, true, 'ar');
        assert.equal(
            await worker.evaluate(() => chrome.i18n.getMessage('contextMenuTitle')),
            "ابحث في يوتيوب عن '%s'",
        );
    } finally {
        await context.close();
    }
});
