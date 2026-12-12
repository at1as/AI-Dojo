export const $ = selector => document.querySelector(selector);
export const $$ = selector => [...document.querySelectorAll(selector)];
export const catalog = JSON.parse($('#catalog').textContent);
export const taskURL = id => '/task/' + encodeURIComponent(id);
const prefix = 'ai-dojo-v3:';
const memory = new Map();

export function read(key) {
    try {
        const value = JSON.parse(localStorage.getItem(key));
        return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    } catch {
        return {};
    }
}

export function record(id) {
    return memory.get(id) || read(prefix + id);
}

export function update(id, changes) {
    const value = { ...record(id), ...changes };
    try {
        localStorage.setItem(prefix + id, JSON.stringify(value));
        memory.delete(id);
    } catch {
        memory.set(id, value);
        $('#storage-warning').hidden = false;
    }
    return value;
}

export function clear(id) {
    memory.delete(id);
    try {
        localStorage.removeItem(prefix + id);
    } catch {
        $('#storage-warning').hidden = false;
    }
}

export function status(id) {
    const item = record(id);
    if (item.completed) return 'Complete';
    return item.history?.length || item.prompt || item.reply ? 'In progress' : 'Unstarted';
}

export function refreshProgress() {
    const complete = catalog.filter(t => status(t.id) === 'Complete').length;
    $('#complete').textContent = complete;
    $('#ring').setAttribute('stroke-dasharray', (complete * 100 / catalog.length) + ' 100');
    return complete;
}

function syncBookmarks() {
    for (const button of $$('[data-bookmark]')) {
        const saved = Boolean(record(button.dataset.bookmark).saved);
        button.setAttribute('aria-pressed', saved);
        button.title = saved ? 'Remove from saved' : 'Save scenario';
    }
}

for (const button of $$('[data-bookmark]')) {
    button.onclick = () => {
        const id = button.dataset.bookmark;
        const saved = !record(id).saved;
        update(id, { saved });
        syncBookmarks();
        document.dispatchEvent(new Event('bookmarks'));
        notify(saved ? 'Scenario saved' : 'Removed from saved');
    };
}

let toastTimeout;
export function notify(text) {
    clearTimeout(toastTimeout);
    $('#toast').textContent = text;
    toastTimeout = setTimeout(() => { $('#toast').textContent = ''; }, 2300);
}

export function download(filename, content) {
    const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.download = filename;
    link.href = url;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copy(text) {
    try {
        await navigator.clipboard.writeText(text);
        notify('Copied to clipboard');
    } catch {
        notify('Clipboard unavailable. Select the text to copy it.');
    }
}

export function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
}

export function refreshOnReturn(render) {
    window.addEventListener('pageshow', event => {
        if (event.persisted) render();
    });
    window.addEventListener('storage', render);
    render();
}

refreshOnReturn(() => {
    syncBookmarks();
    refreshProgress();
});
