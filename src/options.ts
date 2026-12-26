const root = document.documentElement;
root.lang = chrome.i18n.getUILanguage();
root.dir = chrome.i18n.getMessage('@@bidi_dir');
for (const node of document.querySelectorAll<HTMLElement>('[data-msg]')) {
    node.textContent = chrome.i18n.getMessage(node.getAttribute('data-msg') ?? '');
}
document.title = `${chrome.i18n.getMessage('settingsTitle')} — Text to Tube`;

function control<K extends keyof HTMLElementTagNameMap>(tag: K, selector: string = tag) {
    const element = document.querySelector<HTMLElementTagNameMap[K]>(selector);
    if (!element) throw new Error(`Missing settings control: ${tag}`);
    return element;
}

const toggle = control('input');
const resetButton = control('button', '#reset');
const feedback = control('p');
const preferences = chrome.storage.local;

function busy(value: boolean) {
    toggle.disabled = value;
    resetButton.disabled = value;
}

async function save(reset: boolean) {
    busy(true);
    const requested = toggle.checked;
    try {
        if (reset) await preferences.remove('backgroundTab');
        else await preferences.set({ backgroundTab: requested });
        toggle.checked = !reset && requested;
        feedback.textContent = chrome.i18n.getMessage('savedSettings');
    } catch {
        if (!reset) toggle.checked = !requested;
        feedback.textContent = chrome.i18n.getMessage('saveError');
    } finally {
        busy(false);
    }
}

toggle.addEventListener('change', () => save(false));
resetButton.addEventListener('click', () => save(true));
preferences
    .get('backgroundTab')
    .then(({ backgroundTab }) => {
        toggle.checked = backgroundTab === true;
        busy(false);
    })
    .catch(() => {
        feedback.textContent = chrome.i18n.getMessage('loadError');
    });

async function refreshShortcut() {
    const commands = await chrome.commands.getAll();
    const shortcut = commands.find((command) => command.name === 'searchYouTube')?.shortcut;
    control('kbd').textContent = shortcut || chrome.i18n.getMessage('unassigned');
}

document.getElementById('shortcut')?.addEventListener('click', () => {
    chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
});
window.addEventListener('focus', refreshShortcut);
refreshShortcut();
