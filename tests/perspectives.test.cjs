const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { transform, classifier, route, formatJSON } = require('../assets/js/perspective-models.js');
const root = path.resolve(__dirname, '..');

test('array pipeline composes filter, map and numeric sort without mutating input', () => {
    const input = [8, 3, 12, 5, 2, 9];
    assert.deepEqual(transform(input, { filter: true, map: true, sort: true }), [16, 18, 24]);
    assert.deepEqual(transform(input, { sort: true }), [2, 3, 5, 8, 9, 12]);
    assert.deepEqual(transform([1, 2], { filter: true }), []);
    assert.deepEqual(input, [8, 3, 12, 5, 2, 9]);
});

test('classifier learns from labels rather than returning a scripted accuracy', () => {
    const points = [-1, -.8, -.6, .6, .8, 1].map(x => ({ x, y: 0, label: Number(x > 0) }));
    const model = classifier();
    assert.equal(model.accuracy(points), .5);
    model.train(points);
    assert.equal(model.epochs, 40);
    assert.equal(model.accuracy(points), 1);
    assert.ok(model.predict(.7, 0) > .8);
    const reversed = points.map(point => ({ ...point, label: 1 - point.label }));
    model.train(reversed, 200);
    assert.equal(model.accuracy(reversed), 1);
    assert.ok(model.predict(.7, 0) < .2);
    model.train([]);
    assert.equal(model.epochs, 240);
    assert.equal(model.accuracy([]), null);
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

test('JSON tool reports real UTF-8 size and rejects invalid input without executing it', () => {
    const formatted = formatJSON('{"nome":"João","ativo":true}');
    assert.equal(formatted.ok, true);
    assert.equal(formatted.keys, 2);
    assert.equal(formatted.bytes, Buffer.byteLength(formatted.formatted, 'utf8'));
    assert.deepEqual(JSON.parse(formatted.formatted), { nome: 'João', ativo: true });
    for (const value of ['{"a":}', 'alert(1)', '{"a":1,}', '']) assert.equal(formatJSON(value).ok, false);
    assert.equal(formatJSON('null').keys, 0);
    assert.equal(formatJSON('[1,2]').keys, 2);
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
