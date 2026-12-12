import { $, $$, catalog, record, update, refreshProgress, status, taskURL, element, copy, download, notify } from './site.js';

const { task: id, provider } = $('.practice').dataset;
const index = catalog.findIndex(t => t.id === id);
const state = record(id);
const form = $('#compose');
const prompt = $('#prompt');
const reply = $('#reply');
const note = $('#note');
const transcript = $('#transcript');
const reflection = $('#reflection');
const history = state.history || [];
let external = !provider || state.external;
let bringContext = !!state.bringContext || (!provider && !state.external && history.length > 0);
let review = state.review;
let completed = state.completed;
let pending = false;
let editingNote = false;

function link(button, task) {
    if (!task) return;
    button.hidden = false;
    button.href = taskURL(task.id);
    button.title = task.title;
}
$('#position').textContent = (index + 1) + ' / ' + catalog.length;
link($('#prev'), catalog[index - 1]);
link($('#next'), catalog[index + 1]);
if (document.referrer) {
    const from = new URL(document.referrer);
    if (from.origin === location.origin && from.pathname === '/') {
        $('#return').href = from.pathname + from.search + '#library';
        if (from.searchParams.has('saved')) $('#return span').textContent = 'Saved scenarios';
    }
}

function persist() {
    update(id, {
        history, review, external: !!external, bringContext, completed, note: note.value,
        prompt: prompt.value, reply: reply.value, updated: Date.now(),
    });
    if (!$('#storage-warning').hidden) $('#storage-note').textContent = 'Not saved';
}

function buttons() {
    const empty = !prompt.value.trim();
    $('#send').disabled = $('#copy-prompt').disabled = pending || empty;
    $('#add').disabled = pending || empty || !reply.value.trim();
    $('#finish button').disabled = !note.value.trim();
    $('#reset-chat').hidden = !(history.length || prompt.value || reply.value);
}

// Treat all conversation text as untrusted, including saved and pasted replies.
function addTurn({ role, content }) {
    const row = element('div', null, 'turn ' + role);
    row.append(element('strong', role === 'user' ? 'You' : 'AI assistant'));
    content.split(/```[\w-]*\n([\s\S]*?)```/).forEach((part, i) => {
        if (!part.trim()) return;
        if (i % 2 || role === 'user') {
            row.append(element(i % 2 ? 'pre' : 'p', part.trim()));
            return;
        }
        const paragraph = element('p');
        const text = part.trim().replace(/^#{1,5} (.+)$/gm, '**$1**').replace(/^[ \t]*[-*] /gm, '• ');
        text.split(/\*\*([^*\n]+)\*\*/).forEach((chunk, j) => {
            paragraph.append(j % 2 ? element('b', chunk) : chunk);
        });
        row.append(paragraph);
    });
    transcript.append(row);
}

function render() {
    const count = history.length / 2;
    const step = Math.min(count, 2);
    const finished = completed?.at === history.length && !!review;
    $$('.steps li').forEach((li, i) => {
        li.classList.toggle('past', i < step || finished);
        if (i === step && !finished) li.setAttribute('aria-current', 'step');
        else li.removeAttribute('aria-current');
    });
    transcript.hidden = !count;
    $('#new-context').hidden = count < 2;
    $('#first-step').hidden = count !== 0;
    $('#follow-step').hidden = count !== 1;
    $('#review-step').hidden = count < 2;
    $('#coaching').hidden = !!review;
    form.hidden = !!review || count >= 10;
    $('#limit').hidden = !!review || count < 10;
    $('#export-chat').hidden = !count;
    if (provider) $('#mode').value = external ? 'external' : 'live';
    $('#chat-title span').textContent = external ? 'Use your AI tool' : 'AI conversation';
    $('#paste').hidden = $('#copy-prompt').hidden = !external;
    $('#send').hidden = $('#request-review').hidden = $('#review-info').hidden = external;
    $('#self-review').className = external ? 'btn primary' : 'btn outline';
    $('#copy-prompt span').textContent = bringContext ? 'Copy with chat' : count ? 'Copy follow-up' : 'Copy with notes';
    $('#hint').hidden = count >= 2;
    $('#hint span').textContent = count ? 'Try a follow-up' : 'Try a starter';
    $('#send span').textContent = count ? 'Send follow-up' : 'Send prompt';
    prompt.placeholder = count ? 'Ask for a change or a check…' : 'Write your first prompt…';
    $('#context-info').textContent = external
        ? bringContext ? 'Copy the source, earlier conversation and follow-up into your new AI tool. Check what you share before pasting.'
            : count ? 'Send the follow-up in the same chat, then paste the new reply below.'
            : 'Copy your prompt with the source into a new chat in your AI tool. Only the source and your words go into the prompt.'
        : 'The assistant sees only the source and your chat. Use fictional details.';
    reflection.hidden = !review;
    if (review) showReview();
    buttons();
}

function focusSection(node) {
    node.focus({ preventScroll: true });
    node.scrollIntoView({ block: 'nearest' });
}

function recordExchange(answer) {
    const turns = [{ role: 'user', content: prompt.value.trim() }, { role: 'assistant', content: answer.trim() }];
    history.push(...turns);
    bringContext = false;
    turns.forEach(addTurn);
    prompt.value = reply.value = '';
    $('#manual-copy').hidden = true;
    review = null;
    $('#error').hidden = true;
    persist();
    render();
    // Show the start of the new answer, even when it is longer than the chat window.
    transcript.scrollTop = transcript.lastElementChild.offsetTop;
    $('#coaching').scrollIntoView({ block: 'nearest' });
}

async function requestAI(route, conversation) {
    if (pending) return;
    pending = true;
    $('#error').hidden = true;
    $('#error').textContent = '';
    $('#busy').textContent = route === 'review' ? 'Reviewing your prompts…' : 'Waiting for a reply…';
    const label = $(route === 'review' ? '#request-review span' : '#send span');
    const action = label.textContent;
    label.textContent = route === 'review' ? 'Reviewing…' : 'Sending…';
    for (const control of $$('.conversation :is(button, textarea, select)')) control.disabled = true;
    try {
        const response = await fetch('/api/' + route + '/' + id, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ conversation }),
        });
        const data = await response.json();
        if (!response.ok) {
            $('#error').textContent = data.error || 'Request failed. Try again.';
            return;
        }
        return data;
    } catch {
        $('#error').textContent = 'Could not reach AI Dojo. Your draft is still here.';
    } finally {
        pending = false;
        label.textContent = action;
        $('#busy').textContent = '';
        $('#error').hidden = !$('#error').textContent;
        if (!$('#error').hidden) $('#error').scrollIntoView({ block: 'nearest' });
        for (const control of $$('.conversation :is(button, textarea, select)')) control.disabled = false;
        buttons();
    }
}

form.onsubmit = async event => {
    event.preventDefault();
    if (pending || form.hidden || !prompt.value.trim()) return;
    if (external) {
        if (reply.value.trim()) recordExchange(reply.value);
        return;
    }
    const data = await requestAI('chat', [...history, { role: 'user', content: prompt.value.trim() }]);
    if (data) recordExchange(data.reply);
};
prompt.onkeydown = event => {
    if (!external && event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        form.requestSubmit();
    }
};
form.oninput = () => {
    $('#manual-copy').hidden = true;
    buttons();
    persist();
};
$('#hint').onclick = () => {
    if (prompt.value && !confirm('Replace your draft with the suggested prompt?')) return;
    prompt.value = $$('.sample-prompt')[history.length ? 1 : 0].textContent;
    form.oninput();
    prompt.focus();
};
if (provider) $('#mode').onchange = () => {
    external = $('#mode').value === 'external';
    bringContext = external && history.length > 0;
    $('#manual-copy').hidden = true;
    $('#error').hidden = true;
    persist();
    render();
};

$('#copy-source').onclick = () => copy($('#source').textContent);
$('#copy-template').onclick = () => copy($('#prompt-template').textContent);
function conversationText() {
    return history.map(m => (m.role === 'user' ? 'You' : 'AI assistant') + '\n' + m.content).join('\n\n');
}
$('#copy-prompt').onclick = async () => {
    const parts = [];
    if (!history.length || bringContext) parts.push('Source material\n' + $('#source').textContent);
    if (bringContext) parts.push('Prior conversation\n' + conversationText(), 'My new request');
    const text = [...parts, prompt.value].join('\n\n');
    try {
        await navigator.clipboard.writeText(text);
        notify(bringContext ? 'Prompt, source and chat copied' : history.length ? 'Follow-up copied' : 'Prompt and source copied');
        reply.focus();
    } catch {
        $('#manual-copy').hidden = false;
        $('#manual-copy').open = true;
        const box = $('#manual-copy textarea');
        box.value = text;
        box.select();
    }
};
$('#example-btn').onclick = () => $('#example').showModal();
$('#dismiss').onclick = $('#back-to-practice').onclick = () => $('#example').close();
$('#export-chat').onclick = () => download(id + '-chat.txt', conversationText());
$('#reset-chat').onclick = () => {
    if (!confirm('Clear this conversation, drafts and feedback? Your saved reflection and completion will stay.')) return;
    update(id, { history: [], prompt: '', reply: '', review: null, note: '', bringContext: false,
        completed: completed ? { note: completed.note } : null });
    location.reload();
};

function showReview() {
    const body = $('#personal');
    body.replaceChildren();
    const ai = review.type === 'ai';
    $('#source-check').hidden = !ai;
    $('.reference').hidden = ai;
    if (ai) {
        body.append(element('h3', 'AI feedback on prompt ' + review.turn),
            element('blockquote', history[(review.turn - 1) * 2].content),
            element('p', review.observation),
            element('h3', 'What to check next'), element('p', review.improvement),
            element('blockquote', review.suggestion));
    } else {
        body.append(element('h3', 'Your first prompt'), element('blockquote', history[0].content),
            element('h3', 'Your latest prompt'), element('blockquote', history[history.length - 2].content),
            element('p', 'Which instruction changed the answer? What did the assistant assume, even after your follow-up?'));
    }
    const done = completed && !editingNote && completed.at === history.length;
    $('#use-suggestion').hidden = !ai;
    $('#try-more').hidden = history.length >= 20 || !!done;
    $('#finish').hidden = !!done;
    $('#finished').hidden = !done;
    if (done) {
        $('#saved-note').textContent = completed.note;
        const next = catalog.slice(index + 1).concat(catalog.slice(0, index))
            .find(t => status(t.id) !== 'Complete');
        if (next) link($('#continue'), next);
        else {
            $('#continue').href = '/progress';
            $('#continue span').textContent = 'View progress';
        }
    }
}

function beginReview(data) {
    review = data;
    $('#error').hidden = true;
    persist();
    render();
    focusSection(reflection);
}

$('#request-review').onclick = async () => {
    const data = await requestAI('review', history);
    if (data) beginReview({ type: 'ai', ...data });
};
$('#self-review').onclick = () => beginReview({ type: 'self' });
function resume(suggestion) {
    if (suggestion && prompt.value && !confirm('Replace your draft with this suggested prompt?')) return;
    if (suggestion) prompt.value = suggestion;
    review = null;
    persist();
    render();
    focusSection(prompt);
}
$('#use-suggestion').onclick = () => resume(review.suggestion);
$('#revise').onclick = () => resume();
$('#edit-note').onclick = () => {
    editingNote = true;
    render();
    focusSection(note);
};
note.oninput = () => { persist(); buttons(); };
$('#finish').onsubmit = event => {
    event.preventDefault();
    if (!note.value.trim() || !review) return;
    completed = { note: note.value.trim(), at: history.length };
    editingNote = false;
    persist();
    refreshProgress();
    render();
    focusSection($('#continue'));
};

prompt.value = state.prompt || '';
reply.value = state.reply || '';
note.value = state.note || '';
history.forEach(addTurn);
render();
transcript.scrollTop = transcript.scrollHeight;
