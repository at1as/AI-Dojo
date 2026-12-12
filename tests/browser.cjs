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
    const grade = async expected => {
        await page.click('#submit');
        await page.waitForSelector('#score');
        assert.equal(await text('#score'), expected + ' / 5');
    };
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(5000);
    await page.goto(base);
    await audit(page);
    await page.click('#toggle');
    await page.check('input[value="Medium"]');
    await page.check('input[value="SQL lab"]');
    await audit(page);
    await page.keyboard.press('Escape');
    assert.equal(await text('#shown'), '2');
    await page.click('[data-view="list"]');
    await page.keyboard.press('/');
    await page.keyboard.type('refund');
    assert.equal(await text('#shown'), '1');
    await page.reload();
    assert.equal(await page.locator('.as-list .card:visible').count(), 1);
    await page.fill('#search', 'no match here');
    await page.click('#empty button');
    assert.equal(await text('#shown'), '18');
    await page.click('[data-view="grid"]');
    await page.click('.card:first-child .bookmark');
    await follow('nav a[href*="saved"]');
    assert.equal(await text('#shown'), '1');
    await follow('.card:visible h3 a');

    await audit(page);
    await page.click('#hint-btn');
    assert(await page.isVisible('#hint-text'));
    await page.check('input[value="a"]');
    await grade(1);
    assert.equal(await text('#solved'), '0');
    await page.click('summary');
    await audit(page);
    await page.click('#retry');
    await page.check('input[value="b"]');
    await grade(5);
    await page.reload();
    assert.equal(await text('#solved'), '1');
    assert(await page.isChecked('input[value="b"]'));
    await follow('#continue');

    await audit(page);
    await page.check('input[value="1"]');
    await grade(4);
    assert.equal(await page.locator('.wrong').count(), 1);
    await page.click('#retry');
    await page.check('input[value="2"]');
    await grade(5);
    await audit(page);
    await follow('#continue');

    await audit(page);
    await grade(3);
    assert.equal(await page.locator('#details table').count(), 2);
    await page.click('#retry');
    const solution = 'SELECT name, IFNULL(SUM(total),0) total_spend FROM users LEFT JOIN orders ON id=user_id GROUP BY id';
    await page.fill('#editor', solution);
    await page.goto(base);
    await follow('#start');
    assert.equal(await page.inputValue('#editor'), solution);
    await grade(5);
    await page.click('summary');
    await audit(page);

    await page.goto(base + '/task/openapi-validate');
    await audit(page);
    await grade(2);
    await page.click('#retry');
    const starter = await page.inputValue('#editor');
    await page.fill('#editor', starter.replace('type: array', 'type: array\n                items: {type: string}')
        .replace('required: false', 'required: true').replace('text/plain', 'application/json')
        .replace("'200':\n          description: User created", "'201':\n          description: User created"));
    await grade(5);
    assert.equal(await text('#solved'), '4');
    await audit(page);

    await follow('.progress-link');
    await audit(page);
    assert.equal(await text('#total'), '4');
    const download = page.waitForEvent('download');
    await page.click('#export');
    const report = await fs.readFile(await (await download).path(), 'utf8');
    assert(report.includes('4 of 18 solved'));
    assert(report.includes('Attempts 2'));
    page.once('dialog', dialog => dialog.accept());
    await Promise.all([page.waitForEvent('load'), page.click('#reset')]);
    await page.waitForSelector('#no-activity');
    assert.equal(await text('#solved'), '0');
    await follow('nav a[href*="saved"]');
    assert.equal(await text('#shown'), '1');
    await page.click('.card:visible .bookmark');
    assert(await page.isVisible('#no-saves'));
    await page.goto(base + '/guide');
    await audit(page);
    await page.goto(base);
    await page.click('#shuffle');
    await page.waitForURL('**/task/*');
    assert.deepEqual(errors, []);
}

async function main() {
    const root = path.resolve(__dirname, '..');
    const server = spawn(process.env.PYTHON || '.venv/bin/python', ['-u', '-c', [
        'from app import app',
        'from werkzeug.serving import make_server',
        'server = make_server("127.0.0.1", 0, app)',
        'print(server.server_port)',
        'server.serve_forever()',
    ].join('\n')], {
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
            console.log('Passed challenge flows and accessibility checks at ' + width + 'px');
        }
    } finally {
        server.kill();
        await browser?.close();
    }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
