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

const toggles = [control('input', '#backgroundTab'), control('input', '#cleanSelection')];
const keys = toggles.map((toggle) => toggle.id);
const resetButton = control('button', '#reset');
const feedback = control('p');
const preferences = chrome.storage.local;

function busy(value: boolean) {
    for (const toggle of toggles) toggle.disabled = value;
    resetButton.disabled = value;
}

async function save(changed?: HTMLInputElement) {
    busy(true);
    feedback.textContent = '';
    try {
        if (changed) {
            await preferences.set({ [changed.id]: changed.checked });
        } else {
            await preferences.remove(keys);
            for (const toggle of toggles) toggle.checked = toggle.defaultChecked;
        }
        feedback.textContent = chrome.i18n.getMessage('savedSettings');
    } catch {
        if (changed) changed.checked = !changed.checked;
        feedback.textContent = chrome.i18n.getMessage('saveError');
    } finally {
        busy(false);
    }
}

for (const toggle of toggles) toggle.addEventListener('change', () => save(toggle));
resetButton.addEventListener('click', () => save());
preferences
    .get(keys)
    .then((settings) => {
        for (const toggle of toggles) {
            const value = settings[toggle.id];
            toggle.checked = typeof value === 'boolean' ? value : toggle.defaultChecked;
        }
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
