const menuId = 'searchYouTube';

chrome.runtime.onInstalled.addListener(() => {
    chrome.contextMenus.create(
        {
            id: menuId,
            title: chrome.i18n.getMessage('contextMenuTitle'),
            contexts: ['selection'],
        },
        () => {
            if (chrome.runtime.lastError) {
                console.error('Error creating context menu:', chrome.runtime.lastError);
            }
        },
    );
});

async function searchYouTube(
    { menuItemId, selectionText, frameId }: chrome.contextMenus.OnClickData,
    tab?: chrome.tabs.Tab,
) {
    if (menuItemId !== menuId || !selectionText?.trim()) return;
    // Chrome can strip trailing spaces before delivering the menu click.
    // Reject a changed selection if the user moved on while the menu was open.
    const original = await readSelection(tab, frameId);
    await openResults(original?.trim() === selectionText.trim() ? original : selectionText);
}

async function openResults(selectionText?: string) {
    if (!selectionText?.trim()) return;

    const url = new URL('https://www.youtube.com/results');
    try {
        const preferences = await chrome.storage.local
            .get(['backgroundTab', 'cleanSelection'])
            .catch((): Record<string, unknown> => ({}));
        const query =
            preferences.cleanSelection !== false
                ? selectionText.trim().replace(/\s+/gu, ' ')
                : selectionText;
        url.searchParams.set('search_query', query);
        const active = preferences.backgroundTab !== true;
        await chrome.tabs.create({ url: url.href, active });
    } catch (error) {
        console.error('Error creating tab:', error);
    }
}

chrome.contextMenus.onClicked.addListener(searchYouTube);

// Chrome serializes this function into the main frame's isolated world.
function selectedText() {
    let field = document.activeElement;
    while (field?.shadowRoot?.activeElement) field = field.shadowRoot.activeElement;
    if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
        if (field.type === 'password') return '';
        const { selectionStart, selectionEnd } = field;
        if (selectionStart === null || selectionEnd === null) return '';
        return field.value.slice(selectionStart, selectionEnd);
    }
    return window.getSelection()?.toString() ?? '';
}

async function readSelection(tab?: chrome.tabs.Tab, frameId = 0) {
    if (tab?.id === undefined) return;
    try {
        const [selection] = await chrome.scripting.executeScript({
            target: { tabId: tab.id, frameIds: [frameId] },
            func: selectedText,
        });
        return selection?.result;
    } catch {
        // Chrome blocks script execution on protected pages and closed tabs.
        return;
    }
}

async function searchSelection(tab?: chrome.tabs.Tab) {
    await openResults(await readSelection(tab));
}

chrome.action.onClicked.addListener(searchSelection);
chrome.commands.onCommand.addListener((command, tab) => {
    if (command === menuId) return searchSelection(tab);
});
