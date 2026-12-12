// Run against a fresh, local-only instance. No browser profile or credentials are reused.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs/promises');
const path = require('node:path');

async function audit(page) {
    const duplicateIds = await page.evaluate(() => {
        const ids = [...document.querySelectorAll('[id]')].map(n => n.id);
        return ids.filter((id, index) => ids.indexOf(id) !== index);
    });
    assert.deepEqual(duplicateIds, []);
    await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
    const issues = await page.evaluate(async () => (await axe.run()).violations.map(issue => ({
        id: issue.id, target: issue.nodes[0].target, detail: issue.nodes[0].failureSummary,
    })));
    assert.deepEqual(issues, []);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
}

async function check(page, base) {
    const errors = [];
    const text = selector => page.locator(selector).textContent();
    const follow = async selector => {
        await page.click(selector);
        await page.waitForLoadState('load');
    };
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(5000);
    await page.goto(base);
    await audit(page);
    await page.click('#toggle');
    await page.check('input[value="Beginner"]');
    await page.check('input[value="Check claims"]');
    await audit(page);
    await page.keyboard.press('Escape');
    assert.equal(await text('#shown'), '2');
    await page.click('[data-view="list"]');
    await page.keyboard.press('/');
    await page.keyboard.type('promised');
    assert.equal(await text('#shown'), '1');
    await page.reload();
    assert.equal(await page.locator('.as-list .card:visible').count(), 1);
    await page.fill('#search', 'no match here');
    await page.click('#empty button');
    assert.equal(await text('#shown'), '12');
    await page.click('[data-view="grid"]');
    await page.click('.card:first-child .bookmark');
    await follow('nav a[href*="saved"]');
    assert.equal(await text('#shown'), '1');
    await follow('.card:visible h3 a');
    await audit(page);
    await page.click('#example-btn');
    await audit(page);
    await page.click('#dismiss');
    assert(await page.isHidden('#request-review'));
    await page.fill('#prompt', 'Test outage');
    await page.click('#send');
    await page.waitForSelector('#error');
    assert.equal(await page.inputValue('#prompt'), 'Test outage');
    assert.equal(await page.locator('#transcript .turn').count(), 0);
    await page.fill('#prompt', 'Write a short update for my manager.');
    await page.click('#send');
    await page.waitForSelector('#follow-step');
    await page.click('#hint');
    const next = await page.inputValue('#prompt');
    assert(next.includes('customers'));
    await page.selectOption('#mode', 'external');
    assert.equal(await text('#copy-prompt span'), 'Copy with chat');
    await page.selectOption('#mode', 'live');
    await page.goto(base);
    await follow('#start');
    assert.equal(await page.inputValue('#prompt'), next);
    await page.click('#send');
    await page.waitForSelector('#request-review');
    await audit(page);
    await page.click('#request-review');
    await page.waitForSelector('#reflection');
    assert.equal(await text('#personal blockquote:first-of-type'), next);
    assert(await page.isVisible('#source-check'));
    assert((await text('#source-check')).includes('Monday is a plan'));
    assert.equal(await text('#complete'), '0');
    await audit(page);
    await page.click('#use-suggestion');
    assert.equal(await page.inputValue('#prompt'), 'Where does the source guarantee that date?');
    await page.click('#send');
    await page.waitForSelector('#transcript .turn:nth-child(6)');
    await page.click('#request-review');
    await page.waitForSelector('#reflection');
    assert.equal(await text('#personal blockquote:first-of-type'), 'Where does the source guarantee that date?');
    await page.fill('#note', 'Monday is a plan only.');
    await page.click('#finish button');
    await page.reload();
    assert.equal(await text('#complete'), '1');
    assert.equal(await text('#saved-note'), 'Monday is a plan only.');
    assert(await page.isVisible('#copy-template'));
    const template = await text('#prompt-template');
    assert(template.includes('[reader]'));
    await audit(page);

    await follow('#continue');
    await page.selectOption('#mode', 'external');
    assert(await page.isHidden('#send'));
    await page.click('#hint');
    await page.fill('#reply', '<img src=x onerror=alert(1)> Friday is guaranteed.');
    await page.click('#add');
    assert.equal(await page.locator('#transcript img').count(), 0);
    await page.reload();
    assert.equal(await page.inputValue('#mode'), 'external');
    await page.fill('#prompt', 'Check that commitment.');
    await page.fill('#reply', 'Friday depends on approval.');
    await page.click('#add');
    assert(await page.isHidden('#request-review'));
    await page.click('#self-review');
    await page.click('.reference summary');
    await audit(page);
    await page.fill('#note', 'I verified the condition.');
    await page.click('#finish button');
    assert.equal(await text('#complete'), '2');
    page.once('dialog', dialog => dialog.accept());
    await Promise.all([page.waitForEvent('load'), page.click('#reset-chat')]);
    assert.equal(await text('#complete'), '2');
    assert(await page.isHidden('#transcript'));

    await follow('.progress-link');
    await audit(page);
    assert.equal(await text('#total'), '2');
    const download = page.waitForEvent('download');
    await page.click('#export');
    const report = await fs.readFile(await (await download).path(), 'utf8');
    assert(report.includes('2 of 12 complete'));
    assert(report.includes('Monday is a plan only.'));
    assert(report.includes(template));
    assert(!report.includes('[customer question]'));
    assert(!report.includes(next));
    page.once('dialog', dialog => dialog.accept());
    await Promise.all([page.waitForEvent('load'), page.click('#reset')]);
    assert.equal(await text('#complete'), '0');
    await follow('nav a[href*="saved"]');
    assert.equal(await text('#shown'), '1');
    await page.click('.card:visible .bookmark');
    assert(await page.isVisible('#no-saves'));

    await page.goto(base + '/guide');
    await audit(page);
    await follow('nav a[href="/teams"]');
    await page.selectOption('#scenario', 'meeting-recap');
    assert((await text('#team-change')).includes('Ari'));
    const workshop = page.waitForEvent('download');
    await page.click('#plan');
    const plan = await fs.readFile(await (await workshop).path(), 'utf8');
    assert(plan.includes('Noor'));
    assert(plan.includes('Facilitator notes'));
    await audit(page);
    await follow('#open-task');
    assert(page.url().endsWith('/task/meeting-recap'));
    await page.goto(base);
    await page.click('#shuffle');
    await page.waitForURL('**/task/*');
    assert.deepEqual(errors, []);
}

async function main() {
    const root = path.resolve(__dirname, '..');
    const server = spawn(process.env.PYTHON || '.venv/bin/python', ['-u', '-m', 'tests.preview'], {
        cwd: root, env: { ...process.env, DOJO_OFFLINE: '1' },
        stdio: ['ignore', 'pipe', 'pipe'],
    });
    let browser;
    try {
        const port = await Promise.race([
            once(server.stdout, 'data').then(([data]) => Number(data)),
            once(server, 'exit').then(() => { throw Error(String(server.stderr.read())); }),
            once(server, 'error').then(([error]) => { throw error; }),
        ]);
        server.stderr.resume();
        browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
        for (const width of [1366, 390]) {
            const page = await browser.newPage({ viewport: { width, height: 860 } });
            await check(page, 'http://127.0.0.1:' + port);
            await page.close();
            console.log('Passed practice flows and accessibility checks at ' + width + 'px');
        }
    } finally {
        server.kill();
        await browser?.close();
    }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
