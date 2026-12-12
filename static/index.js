import { $, $$, catalog, record, status, taskURL, element, refreshOnReturn, update } from './site.js';

const savedOnly = $('#library').dataset.saved === 'yes';
const cards = $$('.card');
const panel = $('#filter-panel');
const toggle = $('#toggle');
const search = $('#search');
const params = new URLSearchParams(location.search);
const fields = $$('#filter-panel input, #filter-panel select');
search.value = params.get('q') || '';
for (const field of fields) {
    const values = params.getAll(field.name);
    if (field.type === 'checkbox') field.checked = values.includes(field.value);
    else if ([...field.options].some(o => o.value === values[0])) field.value = values[0];
}

function setView(view) {
    $('#cards').classList.toggle('as-list', view === 'list');
    for (const button of $$('[data-view]')) {
        button.setAttribute('aria-pressed', button.dataset.view === view);
    }
}

for (const button of $$('[data-view]')) {
    button.onclick = () => {
        setView(button.dataset.view);
        update('preferences', { view: button.dataset.view });
    };
}

function showFilters(show) {
    panel.hidden = !show;
    toggle.setAttribute('aria-expanded', show);
}
toggle.onclick = () => showFilters(panel.hidden);
document.addEventListener('click', event => {
    if (!event.target.closest('.filter-wrap')) showFilters(false);
});
document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !panel.hidden) {
        showFilters(false);
        toggle.focus();
    }
    if (event.key === '/' && !event.ctrlKey && !event.metaKey && event.target !== search) {
        event.preventDefault();
        showFilters(false);
        search.focus();
    }
});
panel.onsubmit = event => {
    event.preventDefault();
    showFilters(false);
    toggle.focus();
};

function filter() {
    const query = search.value.trim().toLowerCase();
    const filters = new URLSearchParams(new FormData(panel));
    if (!filters.get('tag')) filters.delete('tag');
    const active = $('#filters-active');
    active.replaceChildren();
    for (const [key, value] of filters) {
        const button = element('button', value + ' ×', 'pill');
        button.setAttribute('aria-label', 'Remove ' + value + ' filter');
        button.onclick = () => {
            if (key === 'tag') panel.elements.tag.value = '';
            else fields.find(f => f.name === key && f.value === value).checked = false;
            filter();
            toggle.focus();
        };
        active.append(button);
    }
    active.hidden = !active.childElementCount;
    $('#filter-count').textContent = active.childElementCount;
    $('#filter-count').hidden = active.hidden;
    let total = 0;
    let available = 0;
    for (const card of cards) {
        const { id, type, tags, difficulty } = card.dataset;
        const progress = status(id);
        const mark = card.querySelector('.result-mark');
        mark.hidden = progress === 'Unstarted';
        mark.textContent = progress;
        mark.classList.toggle('done', progress === 'Complete');
        const eligible = !savedOnly || record(id).saved;
        if (eligible) available++;
        const matches = (name, value) => !filters.has(name) || filters.getAll(name).includes(value);
        const text = [card.querySelector('.card-copy').textContent, type, tags, difficulty].join(' ').toLowerCase();
        card.hidden = !(eligible && matches('type', type) && matches('difficulty', difficulty)
            && matches('status', progress) && (!filters.has('tag') || tags.split(',').includes(filters.get('tag')))
            && query.split(/\s+/).every(word => text.includes(word)));
        if (!card.hidden) total++;
    }
    $('#shown').textContent = total;
    $('#empty').hidden = total > 0 || !available;
    if (savedOnly) {
        $('#no-saves').hidden = available > 0;
        filters.set('saved', '1');
    }
    if (query) filters.set('q', search.value);
    const path = filters.toString() ? '/?' + filters : '/';
    if (path !== location.pathname + location.search) history.replaceState(null, '', path + location.hash);
}

for (const button of $$('[data-reset]')) {
    button.onclick = () => {
        panel.reset();
        search.value = '';
        filter();
    };
}
panel.onchange = filter;
search.oninput = filter;
document.addEventListener('bookmarks', filter);

function nextScenario() {
    const remaining = catalog.filter(t => status(t.id) !== 'Complete');
    const ongoing = remaining.filter(t => status(t.id) === 'In progress')
        .sort((a, b) => record(b.id).updated - record(a.id).updated);
    const next = ongoing[0] || remaining[0];
    const start = $('#start');
    start.href = next ? taskURL(next.id) : '/progress';
    start.title = next?.title || 'All scenarios complete';
    $('#start span').textContent = !next ? 'View progress' :
        next === catalog[0] && !ongoing.length && remaining.length === catalog.length
            ? 'Start practicing' : 'Continue practice';
    $('#shuffle').onclick = () => {
        const pool = remaining.length ? remaining : catalog;
        location.assign(taskURL(pool[Math.floor(Math.random() * pool.length)].id));
    };
}

refreshOnReturn(() => {
    setView(record('preferences').view || 'grid');
    if (!savedOnly) nextScenario();
    filter();
});
