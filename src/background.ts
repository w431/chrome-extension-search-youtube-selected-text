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

async function searchYouTube({ menuItemId, selectionText }: chrome.contextMenus.OnClickData) {
    if (menuItemId !== menuId || !selectionText?.trim()) return;

    const url = new URL('https://www.youtube.com/results');
    url.searchParams.set('search_query', selectionText);
    try {
        const preference = await chrome.storage.local.get('backgroundTab').catch(() => ({}));
        const active = !('backgroundTab' in preference && preference.backgroundTab === true);
        await chrome.tabs.create({ url: url.href, active });
    } catch (error) {
        console.error('Error creating tab:', error);
    }
}

chrome.contextMenus.onClicked.addListener(searchYouTube);
