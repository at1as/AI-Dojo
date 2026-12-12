import { $, $$, catalog, record, status, taskURL, element, refreshOnReturn, download, read, clear, update } from './site.js';

function render() {
    const solved = catalog.filter(t => status(t.id) === 'Solved');
    const recent = catalog.filter(t => status(t.id) !== 'Unstarted')
        .sort((a, b) => record(b.id).updated - record(a.id).updated);
    $('#total').textContent = solved.length;
    const resume = recent.find(t => status(t.id) === 'In progress')
        || catalog.find(t => status(t.id) === 'Unstarted');
    $('#resume span').textContent = !resume ? 'Browse challenges' :
        recent.length ? 'Continue practice' : 'Start practicing';
    $('#resume').href = resume ? taskURL(resume.id) : '/';
    for (const category of $$('.category')) {
        const matches = t => t.kind === category.dataset.kind;
        const total = catalog.filter(matches).length;
        const count = solved.filter(matches).length;
        category.hidden = !total;
        category.querySelector('progress').max = total;
        category.querySelector('progress').value = count;
        category.querySelector(':scope > span:last-of-type').textContent = count + ' / ' + total;
    }

    $('#no-activity').hidden = recent.length > 0;
    $('#reset').hidden = $('#export').disabled = !recent.length;
    const history = $('#history');
    history.replaceChildren();
    for (const item of recent) {
        const { best, attempts = 0, draft } = record(item.id);
        const row = element('a', null, 'between');
        row.href = taskURL(item.id);
        const name = element('div');
        name.append(element('strong', item.title), element('p',
            attempts + (attempts === 1 ? ' attempt' : ' attempts') + (draft != null ? ' · Draft saved' : '')));
        row.append(name, element('span', best ? 'Best ' + best + '/5' : 'In progress', best === 5 ? 'done' : ''));
        history.append(row);
    }
}

$('#export').onclick = () => {
    const lines = ['# AI Dojo practice report', '', $('#total').textContent + ' of ' + catalog.length + ' solved'];
    for (const task of catalog) {
        const { attempts = 0, best, result } = record(task.id);
        lines.push('', '## ' + task.title, '', status(task.id) + ' · Attempts ' + attempts);
        if (best) lines.push('Best ' + best + '/5 · Last ' + result.score + '/5', '', result.feedback, '', result.takeaway);
    }
    download('ai-dojo-report.md', lines.join('\n'));
};

const legacy = read('ai-dojo-grades');
$('#legacy').hidden = !Object.keys(legacy).length;
$('#archive').onclick = () => download('ai-dojo-previous.json', JSON.stringify(legacy, null, 2));
$('#reset').onclick = () => {
    if (!confirm('Delete all attempts, scores and drafts for this edition on this device? Saved bookmarks will stay.')) return;
    for (const { id } of catalog) {
        const { saved } = record(id);
        clear(id);
        if (saved) update(id, { saved });
    }
    location.reload();
};
refreshOnReturn(render);
