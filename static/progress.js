import { $, $$, catalog, record, status, taskURL, element, refreshOnReturn, download, read, clear, update } from './site.js';

function render() {
    const complete = catalog.filter(t => status(t.id) === 'Complete');
    const recent = catalog.filter(t => status(t.id) !== 'Unstarted')
        .sort((a, b) => record(b.id).updated - record(a.id).updated);
    $('#total').textContent = complete.length;
    const resume = recent.find(t => status(t.id) === 'In progress')
        || catalog.find(t => status(t.id) === 'Unstarted');
    $('#resume span').textContent = !resume ? 'Browse scenarios' :
        recent.length ? 'Continue practice' : 'Start practicing';
    $('#resume').href = resume ? taskURL(resume.id) : '/';
    for (const category of $$('.category')) {
        const matches = t => t.kind === category.dataset.kind;
        const total = catalog.filter(matches).length;
        const count = complete.filter(matches).length;
        category.hidden = !total;
        category.querySelector('progress').max = total;
        category.querySelector('progress').value = count;
        category.querySelector(':scope > span:last-of-type').textContent = count + ' / ' + total;
    }

    $('#no-activity').hidden = recent.length > 0;
    $('#reset').hidden = !recent.length;
    $('#export').disabled = !complete.length;
    const history = $('#history');
    history.replaceChildren();
    for (const item of recent) {
        const { completed, history: turns } = record(item.id);
        const row = element('a', null, 'between');
        row.href = taskURL(item.id);
        const name = element('div');
        const progress = turns?.length ? 'Prompts sent · ' + turns.length / 2 : 'Draft saved';
        name.append(element('strong', item.title), element('p', completed?.note || progress));
        row.append(name, element('span', status(item.id), completed ? 'done' : ''));
        history.append(row);
    }
}

$('#export').onclick = () => {
    const prompts = JSON.parse($('#prompts').textContent);
    const lines = ['# AI Dojo reflections', '', $('#total').textContent + ' of ' + catalog.length + ' complete'];
    for (const task of catalog) {
        const { completed } = record(task.id);
        if (completed) lines.push('', '## ' + task.title, '', completed.note, '', '### Prompt to adapt', '', prompts[task.id]);
    }
    download('ai-dojo-reflections.md', lines.join('\n'));
};

const legacy = { original: read('ai-dojo-grades') };
try {
    for (const key of Object.keys(localStorage)) {
        if (key.startsWith('ai-dojo-v2:') && key !== 'ai-dojo-v2:preferences') legacy[key] = read(key);
    }
} catch { /* Browser storage is disabled. */ }
$('#legacy').hidden = !Object.keys(legacy.original).length && Object.keys(legacy).length === 1;
$('#archive').onclick = () => download('ai-dojo-previous.json', JSON.stringify(legacy, null, 2));
$('#reset').onclick = () => {
    if (!confirm('Delete all conversations, drafts, feedback and reflections for this edition? Saved bookmarks will stay.')) return;
    for (const { id } of catalog) {
        const { saved } = record(id);
        clear(id);
        if (saved) update(id, { saved });
    }
    location.reload();
};
refreshOnReturn(render);
