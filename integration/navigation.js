import assert from 'node:assert/strict';

export async function verifySearch(result, query) {
    // Extension-created tabs can navigate before Playwright attaches. DNS is
    // blocked, so inspect the original destination even on Chrome's offline page.
    const tab = await result.context().newCDPSession(result);
    const history = await tab.send('Page.getNavigationHistory');
    const url = new URL(history.entries[history.currentIndex].url);
    assert.equal(url.origin + url.pathname, 'https://www.youtube.com/results');
    assert.deepEqual([...url.searchParams], [['search_query', query]]);
    assert.equal(url.hash, '');
    await tab.detach();
}
