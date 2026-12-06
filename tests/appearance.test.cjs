const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const rootPath = path.resolve(__dirname, '..');
const js = name => fs.readFileSync(path.join(rootPath, 'assets/js', name), 'utf8');
const localeContext = { window: {} };
vm.runInNewContext(js('locales.js'), localeContext);

test('saved light/dark appearance is restored before styles load, with safe storage fallback', () => {
    for (const theme of ['light', 'dark']) {
        const root = { dataset: {} };
        vm.runInNewContext(js('theme-init.js'), { document: { documentElement: root },
            localStorage: { getItem: key => key === 'theme' ? theme : 'paused' } });
        assert.equal(root.dataset.theme, theme);
        assert.equal(root.dataset.backgroundMotion, 'paused');
    }
    assert.doesNotThrow(() => vm.runInNewContext(js('theme-init.js'), {
        document: { documentElement: { dataset: { theme: 'dark' } } },
        localStorage: { getItem() { throw new Error('storage blocked'); } },
    }));
});

test('background pause persists and reduced motion disables animation and updates its label', () => {
    const storage = new Map(), handlers = {}, events = {};
    const root = { lang: 'pt-BR', dataset: {} };
    const button = { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(k, cb) { handlers[k] = cb; } };
    const reduced = { matches: false, addEventListener(k, cb) { this.change = cb; } };
    vm.runInNewContext(js('background.js'), {
        document: { documentElement: root, querySelector: () => ({ classList: { toggle() {} } }),
            getElementById: () => button, addEventListener(k, cb) { events[k] = cb; }, dispatchEvent() {} },
        CustomEvent: class { constructor(type) { this.type = type; } },
        window: localeContext.window, matchMedia: () => reduced,
        localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
    });
    assert.equal(root.dataset.backgroundMotion, 'running');
    handlers.click();
    assert.equal(root.dataset.backgroundMotion, 'paused');
    assert.equal(storage.get('background-motion'), 'paused');
    assert.equal(button.textContent, 'Animar fundo');
    handlers.click();
    reduced.matches = true; reduced.change();
    assert.equal(root.dataset.backgroundMotion, 'paused');
    assert.equal(button.disabled, true);
    root.lang = 'es'; events['portfolio:languagechange']();
    assert.equal(button.textContent, 'Movimiento reducido');
});

test('both theme palettes retain readable text and action contrast', () => {
    const css = fs.readFileSync(path.join(rootPath, 'assets/css/styles.css'), 'utf8');
    function luminance(hex) {
        const rgb = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255)
            .map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
        return rgb.reduce((sum, value, index) => sum + value * [.2126, .7152, .0722][index], 0);
    }
    function ratio(a, b) {
        const values = [luminance(a), luminance(b)].sort((x, y) => x - y);
        return (values[1] + .05) / (values[0] + .05);
    }
    for (const selector of [':root', '[data-theme="light"]']) {
        const start = css.indexOf(selector + ' {');
        const block = css.slice(start, css.indexOf('}', start));
        const tokens = Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6});/g)].map(match => [match[1], match[2]]));
        for (const [text, surface] of [['--text', '--bg'], ['--text-dim', '--card'], ['--text-muted', '--bg-soft'], ['--secondary', '--card'], ['--on-brand', '--brand']]) {
            assert.ok(ratio(tokens[text], tokens[surface]) >= 4.5, `${selector}: ${text} on ${surface}`);
        }
    }
});
