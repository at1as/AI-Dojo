import { $, $$, copy, download, taskURL } from './site.js';

const scenarios = JSON.parse($('#sessions').textContent);
const select = $('#scenario');
function render() {
    const task = scenarios[select.selectedIndex];
    for (const field of ['brief', 'guide', 'change', 'check', 'reference', 'takeaway']) {
        $('#team-' + field).textContent = task[field];
    }
    $('#open-task').href = taskURL(task.id);
    const brief = [
        task.title, task.brief, task.source_label, task.source.trim(),
        'Start a new chat in your approved AI tool. Give it the source and your own request. Keep the reply for our follow-up. Use only fictional information.',
    ].join('\n\n');
    $('#copy-brief').onclick = () => copy(brief);
    $('#plan').onclick = () => {
        const agenda = $$('.agenda li').map(item =>
            [item.querySelector('span').textContent, item.querySelector('h3').textContent].join(' · ') +
            '\n\n' + [...item.querySelectorAll('p, blockquote')].map(p => p.textContent).join('\n\n'));
        download(task.id + '-workshop.txt', ['AI Dojo · 20-minute workshop', 'Participant brief', brief,
            'Facilitator notes', ...agenda].join('\n\n'));
    };
}
select.onchange = render;
render();
