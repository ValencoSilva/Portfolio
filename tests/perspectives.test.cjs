const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { transform, npc, route, contrast, gitGraph } = require('../assets/js/perspective-models.js');
const root = path.resolve(__dirname, '..');

test('array pipeline composes filter, map and numeric sort without mutating input', () => {
    const input = [8, 3, 12, 5, 2, 9];
    assert.deepEqual(transform(input, { filter: true, map: true, sort: true }), [16, 18, 24]);
    assert.deepEqual(transform(input, { sort: true }), [2, 3, 5, 8, 9, 12]);
    assert.deepEqual(transform([1, 2], { filter: true }), []);
    assert.deepEqual(input, [8, 3, 12, 5, 2, 9]);
});

test('NPC decisions respond to visibility and health with retreat taking priority', () => {
    const model = npc();
    assert.equal(model.decision(), 'patrol');
    model.target(140, 105);
    assert.equal(model.decision(), 'chase');
    model.agent.health = 20;
    assert.equal(model.decision(), 'retreat');
    model.target(388, 178); model.agent.vision = 60;
    assert.equal(model.decision(), 'patrol');
});

test('NPC movement chases or retreats, clamps time and stays inside the arena', () => {
    const model = npc(); model.target(150, 105);
    let before = model.distance(); model.step(.1);
    assert.ok(model.distance() < before);
    model.agent.health = 10;
    before = model.distance(); model.step(.1);
    assert.ok(model.distance() > before);
    model.target(-400, 999);
    assert.deepEqual(model.agent.target, { x:12, y:178 });
    for (let i=0;i<3000;i++) model.step(10);
    assert.ok(model.agent.x>=12 && model.agent.x<=388 && model.agent.y>=12 && model.agent.y<=178);
});

test('API simulation distinguishes repository, health and missing routes', () => {
    const projects = [{ id: 'maze', secret: 'not in response' }, { id: 'chat' }];
    const result = route('GET /projects', projects);
    assert.equal(result.code, 200);
    assert.equal(result.body.count, 2);
    assert.deepEqual(result.body.projects, [{ id: 'maze' }, { id: 'chat' }]);
    assert.deepEqual(result.trace, [0, 1, 2, 3]);
    assert.deepEqual(route('GET /health', projects).trace, [0, 1, 3]);
    assert.equal(route('GET /missing', projects).code, 404);
    assert.deepEqual(route('GET /missing', projects).trace, [0, 3]);
});

test('Git models a divergent branch and a two-parent merge into main', () => {
    const git = gitGraph();
    git.branch(); git.commit();
    assert.equal(git.merge().kind, 'need_main');
    git.checkout('main'); git.commit();
    assert.equal(git.merge().kind, 'merge');
    const state=git.state();
    assert.equal(state.heads.main,3);
    assert.equal(state.heads.feature,1);
    assert.deepEqual(state.commits[3].parents,[2,1]);
    assert.equal(state.active,'main');
    assert.equal(git.merge().kind,'same');
    state.commits[0].parents.push(999);
    assert.deepEqual(git.state().commits[0].parents,[], 'snapshots must not mutate the model');
});

test('Git handles fast-forward, rejects unknown branches, and bounds commit growth', () => {
    const git=gitGraph();
    assert.equal(git.checkout('missing').ok,false);
    git.branch();git.commit();git.checkout('main');
    assert.equal(git.merge().kind,'fast-forward');
    assert.equal(git.state().commits.length,2);
    for(let i=0;i<20;i++)git.commit();
    assert.equal(git.state().commits.length,12);
    assert.equal(git.commit().kind,'limit');
    assert.equal(gitGraph().state().commits.length,1);
});

test('interface contrast measures actual colors and the supplied palettes pass AA', () => {
    assert.equal(contrast('#000000','#ffffff'),21);
    assert.equal(contrast('#333333','#333333'),1);
    for(const color of ['#6530d6','#a43754','#006579']) assert.ok(contrast(color,'#ffffff')>=4.5);
});

test('saved perspectives restore before paint, invalid values keep the Standard default', () => {
    const source = fs.readFileSync(path.join(root, 'assets/js/theme-init.js'), 'utf8');
    for (const mode of ['standard', 'game', 'ai', 'backend', 'ui', 'tools', 'invalid']) {
        const element = { dataset: { perspective: 'standard' } };
        vm.runInNewContext(source, { document: { documentElement: element }, localStorage: { getItem: key => key === 'portfolio-perspective' ? mode : null } });
        assert.equal(element.dataset.perspective, mode === 'invalid' ? 'standard' : mode);
    }
});

test('every perspective preserves text and action contrast in light and dark themes', () => {
    const baseCSS = fs.readFileSync(path.join(root, 'assets/css/styles.css'), 'utf8');
    const css = fs.readFileSync(path.join(root, 'assets/css/perspectives.css'), 'utf8');
    function tokens(source, selector) {
        const start = source.indexOf(selector + ' {');
        assert.ok(start >= 0, selector);
        const block = source.slice(start, source.indexOf('}', start));
        return Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6});/g)].map(match => [match[1], match[2]]));
    }
    function lum(hex) {
        return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
            .map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
            .reduce((total, v, i) => total + v * [.2126, .7152, .0722][i], 0);
    }
    for (const theme of ['dark', 'light']) {
        const base = { ...tokens(baseCSS, theme === 'dark' ? ':root' : '[data-theme="light"]'),
            ...(theme === 'light' ? tokens(css, '[data-theme="light"]:root[data-perspective]') : {}) };
        for (const mode of ['game', 'ai', 'backend', 'ui', 'tools']) {
            const colors = { ...base, ...tokens(css, `${theme === 'light' ? '[data-theme="light"]' : ''}:root[data-perspective="${mode}"]`) };
            for (const [ink, bg] of [['--text', '--bg'], ['--text-dim', '--card'], ['--text-muted', '--bg-soft'], ['--brand', '--card'], ['--secondary', '--card'], ['--on-brand', '--brand']]) {
                const values = [lum(colors[ink]), lum(colors[bg])].sort((a, b) => a - b);
                assert.ok((values[1] + .05) / (values[0] + .05) >= 4.5, `${theme}/${mode}: ${ink} on ${bg}`);
            }
        }
    }
});
