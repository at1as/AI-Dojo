import { $, $$, catalog, record, update, refreshProgress, status, taskURL, element, copy, download } from './site.js';

const { task: id, kind, field } = $('.practice').dataset;
const form = $('#work');
const editor = $('#editor');
const inputs = $$('#work input');
const submit = $('#submit');
const submitText = $('#submit span').textContent;
const feedback = $('.feedback');
const index = catalog.findIndex(t => t.id === id);
const state = record(id);
const isReview = kind === 'review';
let checking = false;

$('#position').textContent = (index + 1) + ' / ' + catalog.length;
function link(button, task) {
    if (!task) return;
    button.hidden = false;
    button.href = taskURL(task.id);
    button.title = task.title;
}
link($('#prev'), catalog[index - 1]);
link($('#next'), catalog[index + 1]);
if (document.referrer) {
    const from = new URL(document.referrer);
    if (from.origin === location.origin && from.pathname === '/') {
        $('#return').href = from.pathname + from.search + '#library';
        if (from.searchParams.has('saved')) $('#return span').textContent = 'Saved challenges';
    }
}

function answer() {
    if (editor) return editor.value;
    const selected = inputs.filter(input => input.checked);
    return isReview ? selected.map(input => Number(input.value)) : selected[0]?.value;
}

function setAnswer(value) {
    if (editor) editor.value = value ?? editor.defaultValue;
    for (const input of inputs) {
        input.checked = isReview ? value?.includes(Number(input.value)) : value === input.value;
    }
    refreshForm();
}

function refreshForm() {
    const value = answer();
    submit.disabled = checking || !(editor ? value.trim() : value?.length);
    if (editor) {
        const lines = editor.value.split('\n').length;
        $('#lines').textContent = Array.from({ length: lines }, (_, i) => i + 1).join('\n');
        $('#lines').scrollTop = editor.scrollTop;
        $('#restore').disabled = editor.readOnly || editor.value === editor.defaultValue;
        $('#draft-info').textContent = record(id).draft != null ? 'Draft saved on this device' : '';
    }
}

function saveDraft() {
    $('#error').hidden = true;
    const value = answer();
    update(id, { draft: value ?? null, updated: Date.now() });
    refreshForm();
}
form.oninput = saveDraft;

function lock(locked) {
    inputs.forEach(input => { input.disabled = locked; });
    if (editor) editor.readOnly = locked;
    refreshForm();
}

$('#hint-btn').onclick = () => {
    const hint = $('#hint-text');
    hint.hidden = !hint.hidden;
    $('#hint-btn').setAttribute('aria-expanded', !hint.hidden);
    $('#hint-btn span').textContent = hint.hidden ? 'Show hint' : 'Hide hint';
    if (!hint.hidden) hint.scrollIntoView({ block: 'nearest' });
};

if (editor) {
    editor.onscroll = () => { $('#lines').scrollTop = editor.scrollTop; };
    editor.onkeydown = event => {
        if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !editor.readOnly) {
            event.preventDefault();
            form.requestSubmit();
        }
    };
    $('#restore').onclick = () => {
        if (confirm('Replace your draft with the starter code?')) {
            editor.value = editor.defaultValue;
            saveDraft();
            editor.focus();
        }
    };
    $('#copy-code').onclick = () => copy(editor.value);
    for (const button of $$('[data-copy]')) {
        button.onclick = async () => {
            try {
                const response = await fetch('/api/file/' + button.dataset.copy);
                if (!response.ok) throw new Error();
                await copy((await response.json()).content);
            } catch {
                showError($('#error'), 'Could not load the file. Please try again.');
            }
        };
    }
}

function table(title, columns, rows, unmatched = [], issue = '') {
    const wrapper = element('div', null, 'table-wrap');
    const output = element('table');
    output.createCaption().textContent = title;
    const header = output.createTHead().insertRow();
    for (const column of columns) header.append(element('th', column));
    const body = output.createTBody();
    for (const [i, row] of rows.entries()) {
        const tr = body.insertRow();
        for (const cell of row) tr.insertCell().textContent = cell ?? 'NULL';
        if (unmatched.includes(i)) {
            tr.classList.add('mismatch');
            tr.cells[0].append(element('span', issue));
        }
    }
    wrapper.append(output);
    if (!rows.length) wrapper.append(element('p', 'No rows returned'));
    return wrapper;
}

function assessChoices(result) {
    inputs.forEach((input, i) => {
        const label = input.closest('label');
        const note = label.querySelector('.assessment');
        const check = result.checks?.[i];
        const correct = isReview ? check.flag === input.checked : input.value === result.correct;
        label.classList.toggle('right', correct);
        label.classList.toggle('wrong', !correct && (isReview || input.checked));
        note.hidden = !isReview && !correct && !input.checked;
        if (isReview) {
            const verdict = check.flag ? (input.checked ? 'Correctly flagged' : 'Missed') :
                (input.checked ? 'Supported by the source' : 'Correctly kept');
            note.textContent = verdict + ' · ' + check.reason;
        } else {
            note.textContent = correct ? 'Stronger prompt' : 'Your choice';
        }
    });
}

function showResult(result, focus = true) {
    const passed = result.score === 5;
    lock(true);
    $('.submit-row').hidden = true;
    $('#hint-text').hidden = true;
    $('#hint-btn').setAttribute('aria-expanded', false);
    $('#hint-btn span').textContent = 'Show hint';
    assessChoices(result);
    feedback.hidden = false;
    feedback.classList.toggle('passed', passed);
    $('#verdict').textContent = passed ? 'Challenge solved' : 'Worth another look';
    $('#score').textContent = result.score + ' / 5';
    $('#explanation').textContent = result.feedback;
    const details = $('#details');
    details.replaceChildren();
    if (result.examples) {
        const comparison = element('details', null, 'worked');
        comparison.append(element('summary', 'Compare example responses'));
        comparison.append(element('p', 'Illustrative excerpts written for this exercise.'));
        for (const [i, text] of result.examples.entries()) {
            const sample = element('p');
            sample.append(element('strong', i ? 'Prompt B  ' : 'Prompt A  '), text);
            comparison.append(sample);
        }
        details.append(comparison);
    }
    if (result.preview) {
        const { columns, rows } = result.preview;
        const title = rows.length === 10 ? 'Your output (first 10)' : 'Your output';
        details.append(table(title, columns, rows, result.extra, 'Extra'));
        if (result.expected) {
            details.append(table('Expected output', columns, result.expected, result.missing, 'Missing'));
        }
    }
    if (kind === 'yaml' && result.checks) {
        const list = element('ul');
        for (const check of result.checks) {
            list.append(element('li', (check.ok ? 'Passed · ' : 'Check · ') + check.reason,
                check.ok ? 'done' : 'issue'));
        }
        details.append(list);
    }
    if (result.solution) {
        const solution = element('details', null, 'worked');
        solution.append(element('summary', 'See a working query'), element('pre', result.solution));
        details.append(solution);
    }
    $('.lesson span').textContent = result.takeaway;
    $('#retry span').textContent = editor ? 'Edit answer' : 'Try again';
    $('#retry').className = passed ? 'btn outline' : 'btn primary';
    const next = $('#continue');
    next.className = passed ? 'btn primary' : 'btn outline';
    const remaining = catalog.slice(index + 1).concat(catalog.slice(0, index))
        .find(t => status(t.id) !== 'Solved');
    if (remaining) link(next, remaining);
    else {
        next.href = '/progress';
        $('#continue span').textContent = 'View progress';
    }
    if (focus) {
        feedback.focus({ preventScroll: true });
        feedback.scrollIntoView({ block: 'nearest' });
    }
}

$('#retry').onclick = () => {
    feedback.hidden = true;
    $('.submit-row').hidden = false;
    for (const label of $$('.choice')) {
        label.classList.remove('right', 'wrong');
        label.querySelector('.assessment').hidden = true;
    }
    if (!editor && !isReview) setAnswer(null);
    update(id, { draft: answer() ?? '', updated: Date.now() });
    lock(false);
    (editor || inputs[0]).focus({ preventScroll: true });
    form.scrollIntoView({ block: 'nearest' });
};

function showError(node, message) {
    node.hidden = false;
    node.textContent = message;
}

async function post(route, data) {
    const response = await fetch('/api/' + route + '/' + id, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
    });
    if (!response.headers.get('content-type')?.includes('application/json')) {
        throw new Error('Could not reach AI Dojo. Check the local server and try again.');
    }
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Please try again.');
    return result;
}

form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled || !feedback.hidden) return;
    checking = true;
    const value = answer();
    lock(true);
    $('#error').hidden = true;
    $('#submit span').textContent = 'Checking…';
    try {
        const result = await post('grade', { [field]: value });
        const previous = record(id);
        update(id, {
            result, value, draft: null, attempts: (previous.attempts || 0) + 1,
            best: Math.max(previous.best || 0, result.score), updated: Date.now(),
        });
        refreshProgress();
        showResult(result);
    } catch (error) {
        showError($('#error'), error.message);
    } finally {
        checking = false;
        lock(!feedback.hidden);
        $('#submit span').textContent = submitText;
    }
};

setAnswer(state.draft ?? state.value);
if (state.result && state.draft == null) showResult(state.result, false);

if ($('#coach')) {
    const chat = $('#chat');
    const input = $('#chat textarea');
    const transcript = $('#transcript');
    const history = [];
    $('#coach-btn').onclick = () => { $('#coach').showModal(); input.focus(); };
    $('#dismiss').onclick = () => $('#coach').close();
    $('#export-chat').onclick = () => download(id + '-chat.txt',
        history.map(m => m.role + '\n' + m.content).join('\n\n'));
    function appendMessage(role, content) {
        history.push({ role, content });
        const item = element('div');
        item.append(element('strong', role === 'user' ? 'You' : 'Coach'));
        // Keep provider text inert. Only fenced blocks receive special formatting.
        const parts = role === 'user' ? [content] : content.split(/```[\w-]*\n([\s\S]*?)```/);
        parts.forEach((part, index) => {
            if (part.trim()) item.append(element(index % 2 ? 'pre' : 'p', part.trim()));
        });
        transcript.append(item);
        transcript.scrollTop = transcript.scrollHeight;
    }
    input.onkeydown = event => {
        if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
            event.preventDefault();
            chat.requestSubmit();
        }
    };
    chat.onsubmit = async event => {
        event.preventDefault();
        if (!input.value.trim() || input.disabled) return;
        const question = input.value.trim();
        input.disabled = true;
        $('#chat .primary').disabled = true;
        $('#chat-error').hidden = true;
        const waiting = element('p', 'Thinking…');
        transcript.append(waiting);
        try {
            const response = await post('chat', {
                conversation: [...history.slice(-18), { role: 'user', content: question }],
                draft: $('#attach').checked ? editor.value : '',
            });
            appendMessage('user', question);
            appendMessage('assistant', response.reply);
            input.value = '';
            $('#export-chat').disabled = false;
        } catch (error) {
            showError($('#chat-error'), error.message);
        } finally {
            waiting.remove();
            input.disabled = false;
            $('#chat .primary').disabled = false;
            if ($('#coach').open) input.focus();
        }
    };
}
