import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import metadata from '../package.json' with { type: 'json' };

const output = process.env.TT_TEST_BUILD ?? 'dist';
const manifest = JSON.parse(readFileSync(join(output, 'manifest.json'), 'utf8'));
const filename = `${output}/${manifest.background.service_worker}`;
const worker = readFileSync(filename, 'utf8');

test('release metadata, permissions and icon dimensions', () => {
    assert.equal(manifest.manifest_version, 3);
    assert.equal(manifest.version, metadata.version);
    assert.deepEqual(manifest.permissions, ['contextMenus', 'storage', 'activeTab', 'scripting']);
    assert.equal(manifest.host_permissions, undefined);
    assert.equal(manifest.default_locale, 'en');
    for (const icons of [manifest.icons, manifest.action.default_icon]) {
        for (const [size, path] of Object.entries(icons)) {
            const png = readFileSync(`${output}/${path}`);
            assert.equal(png.readUInt32BE(16), Number(size));
            assert.equal(png.readUInt32BE(20), Number(size));
        }
    }
});

function load(locale = 'en') {
    const messages = JSON.parse(readFileSync(`${output}/_locales/${locale}/messages.json`, 'utf8'));
    const menus = [];
    const tabs = [];
    const errors = [];
    const chrome = {
        i18n: { getMessage: (key) => messages[key].message },
        runtime: {
            onInstalled: {
                addListener: (fn) => {
                    chrome.install = fn;
                },
            },
        },
        contextMenus: {
            create(menu, done) {
                menus.push(menu);
                done();
            },
            onClicked: {
                addListener: (fn) => {
                    chrome.click = fn;
                },
            },
        },
        action: {
            onClicked: {
                addListener: (fn) => {
                    chrome.toolbar = fn;
                },
            },
        },
        commands: {
            onCommand: {
                addListener: (fn) => {
                    chrome.command = fn;
                },
            },
        },
        scripting: { executeScript: async ({ func }) => [{ result: func() }] },
        storage: { local: { get: async () => ({}) } },
        tabs: { create: async ({ url }) => tabs.push(url) },
    };
    chrome.document = { activeElement: null };
    chrome.window = {};
    chrome.Input = class Input {};
    chrome.Area = class Area {};
    runInNewContext(
        worker,
        {
            chrome,
            URL,
            document: chrome.document,
            window: chrome.window,
            HTMLInputElement: chrome.Input,
            HTMLTextAreaElement: chrome.Area,
            console: { error: (...args) => errors.push(args) },
        },
        { filename: pathToFileURL(filename).href },
    );
    return { chrome, messages, menus, tabs, errors };
}

for (const locale of ['en', 'ar']) {
    test(`creates a localized selection menu on installation (${locale})`, () => {
        const { chrome, messages, menus, errors } = load(locale);
        for (const [key, max] of [
            ['name', 75],
            ['description', 132],
        ]) {
            const message = chrome.i18n.getMessage(manifest[key].slice(6, -2));
            assert.ok(message.length > 0 && message.length <= max);
        }
        assert.equal(menus.length, 0);
        chrome.install();
        assert.equal(menus.length, 1);
        assert.equal(menus[0].id, 'searchYouTube');
        assert.equal(menus[0].title, messages.contextMenuTitle.message);
        assert.match(menus[0].title, /%s/);
        assert.deepEqual([...menus[0].contexts], ['selection']);
        assert.deepEqual(errors, []);
    });
}

test('searches after worker restart with the entire selection as a single query', async () => {
    const { chrome, tabs } = load();
    const selectionText = 'تعلم C++ & 100% #1? 🎵 + a=b';
    await chrome.click({ menuItemId: 'searchYouTube', selectionText });
    assert.equal(tabs.length, 1);
    const url = new URL(tabs[0]);
    assert.equal(url.origin + url.pathname, 'https://www.youtube.com/results');
    assert.deepEqual([...url.searchParams], [['search_query', selectionText]]);
    assert.equal(url.hash, '');
});

test('ignores unrelated clicks and missing or blank selections', async () => {
    const { chrome, tabs } = load();
    await chrome.click({ menuItemId: 'other', selectionText: 'text' });
    for (const selectionText of [undefined, '', '  \n']) {
        await chrome.click({ menuItemId: 'searchYouTube', selectionText });
    }
    assert.deepEqual(tabs, []);
});

test('reports Chrome menu and tab errors', async () => {
    const { chrome, errors } = load();
    chrome.runtime.lastError = { message: 'menu failed' };
    chrome.install();
    const failure = new Error('tab failed');
    chrome.tabs.create = async () => {
        throw failure;
    };
    await chrome.click({ menuItemId: 'searchYouTube', selectionText: 'text' });
    assert.deepEqual(errors, [
        ['Error creating context menu:', chrome.runtime.lastError],
        ['Error creating tab:', failure],
    ]);
});

for (const [name, selectionText] of [
    ['multiline', 'first line\nsecond line\r\nthird & final'],
    ['long', 'تجربة C++ & 🎵 '.repeat(1000)],
]) {
    test(`preserves a ${name} selection in one query`, async () => {
        const { chrome, tabs } = load();
        chrome.storage.local.get = async () => ({ cleanSelection: false });
        await chrome.click({ menuItemId: 'searchYouTube', selectionText });
        assert.equal(tabs.length, 1);
        assert.deepEqual([...new URL(tabs[0]).searchParams], [['search_query', selectionText]]);
    });
}

test('only an explicit local opt-in opens background tabs', async () => {
    const { chrome } = load();
    const modes = [];
    chrome.tabs.create = async ({ active }) => modes.push(active);
    for (const value of [undefined, true, false, 'true', null]) {
        chrome.storage.local.get = async () => ({ backgroundTab: value });
        await chrome.click({ menuItemId: 'searchYouTube', selectionText: 'test' });
    }
    chrome.storage.local.get = async () => {
        throw new Error('unavailable');
    };
    await chrome.click({ menuItemId: 'searchYouTube', selectionText: 'test' });
    assert.deepEqual(modes, [true, false, true, true, true, true]);
});

test('shortcut reads the selection only on invocation and honors background mode', async () => {
    const { chrome } = load();
    const calls = [];
    chrome.tabs.create = async (tab) => calls.push(tab);
    chrome.storage.local.get = async () => ({ backgroundTab: true });
    chrome.window.getSelection = () => 'العربية & C++';
    await chrome.command('other', { id: 1 });
    await chrome.command('searchYouTube', {});
    assert.equal(calls.length, 0);
    await chrome.command('searchYouTube', { id: 1 });
    assert.equal(calls[0].active, false);
    assert.equal(new URL(calls[0].url).searchParams.get('search_query'), 'العربية & C++');
    for (const selection of [null, '  ']) {
        chrome.window.getSelection = () => selection;
        await chrome.command('searchYouTube', { id: 1 });
    }
    chrome.scripting.executeScript = async () => [];
    await chrome.command('searchYouTube', { id: 1 });
    chrome.scripting.executeScript = async () => {
        throw new Error('restricted');
    };
    await chrome.command('searchYouTube', { id: 1 });
    assert.equal(calls.length, 1);
});

test('shortcut uses only selected field text and skips passwords and unsupported fields', async () => {
    const { chrome, tabs } = load();
    chrome.window.getSelection = () => 'stale selection';
    chrome.document.activeElement = {
        shadowRoot: { activeElement: Object.assign(new chrome.Input(), { type: 'password' }) },
    };
    await chrome.command('searchYouTube', { id: 7 });
    for (const [type, field] of [
        ['password', new chrome.Input()],
        ['email', new chrome.Input()],
        ['text', new chrome.Input()],
        ['textarea', new chrome.Area()],
    ]) {
        chrome.document.activeElement = Object.assign(field, {
            type,
            value: 'before target after',
            selectionStart: type === 'email' ? null : 7,
            selectionEnd: 13,
        });
        await chrome.command('searchYouTube', { id: 7 });
    }
    assert.deepEqual(
        tabs.map((url) => new URL(url).searchParams.get('search_query')),
        ['target', 'target'],
    );
});

test('toolbar searches once for selected text and ignores empty selections', async () => {
    const { chrome, tabs } = load();
    chrome.window.getSelection = () => '  ';
    await chrome.toolbar({ id: 2 });
    assert.equal(tabs.length, 0);
    chrome.window.getSelection = () => 'solar eclipse';
    await chrome.toolbar({ id: 2 });
    assert.equal(tabs.length, 1);
    assert.equal(new URL(tabs[0]).searchParams.get('search_query'), 'solar eclipse');
});

for (const cleanSelection of [false, true]) {
    test(`selection cleanup ${cleanSelection ? 'enabled' : 'disabled'} across all search actions`, async () => {
        const { chrome, tabs } = load();
        chrome.storage.local.get = async () => ({ cleanSelection });
        for (const [input, expected] of [
            [' \tC++  &\r\nالعربية، 🎵\u00a0 + ?!  ', 'C++ & العربية، 🎵 + ?!'],
            ['abc   '.repeat(2000), 'abc '.repeat(2000).trim()],
            [' \t\n  ', ''],
        ]) {
            chrome.window.getSelection = () => input;
            await chrome.click({ menuItemId: 'searchYouTube', selectionText: input });
            await chrome.command('searchYouTube', { id: 1 });
            await chrome.toolbar({ id: 1 });
            const urls = tabs.splice(0);
            assert.equal(urls.length, expected ? 3 : 0);
            for (const url of urls)
                assert.deepEqual(
                    [...new URL(url).searchParams],
                    [['search_query', cleanSelection ? expected : input]],
                );
        }
    });
}

test('menu restores only matching selection whitespace from the clicked frame', async () => {
    const { chrome, tabs } = load();
    chrome.storage.local.get = async () => ({ cleanSelection: false });
    const info = { menuItemId: 'searchYouTube', selectionText: 'Why', frameId: 5 };
    for (const result of ['Why ', 'different', undefined]) {
        chrome.scripting.executeScript = async ({ target }) => {
            assert.equal(target.frameIds[0], 5);
            return [{ result }];
        };
        await chrome.click(info, { id: 7 });
    }
    assert.deepEqual(
        tabs.map((url) => new URL(url).searchParams.get('search_query')),
        ['Why ', 'Why', 'Why'],
    );
});

test('an unset cleanup preference trims selections by default', async () => {
    const { chrome, tabs } = load();
    await chrome.click({ menuItemId: 'searchYouTube', selectionText: '  Why   now? ' });
    assert.equal(new URL(tabs[0]).searchParams.get('search_query'), 'Why now?');
});
