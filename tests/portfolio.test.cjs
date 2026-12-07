const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const script = name => fs.readFileSync(path.join(root, 'assets/js', name), 'utf8');
const localeContext = { window: {} };
vm.runInNewContext(script('locales.js'), localeContext);
const locales = localeContext.window.PortfolioLocales;

test('every UI translation is present in all three languages', () => {
    const used = [...html.matchAll(/data-i18n(?:-[\w-]+)?="([^"]+)"/g)].map(match => match[1]);
    const reference = Object.keys(locales.en).sort();
    for (const [language, strings] of Object.entries(locales)) {
        assert.deepEqual(Object.keys(strings).sort(), reference, language);
        for (const key of used) {
            assert.ok(typeof strings[key] === 'string' && strings[key].trim(), `${language}: ${key}`);
            assert.ok(!strings[key].includes('\ufffd'), `${language}: invalid Unicode in ${key}`);
        }
    }
    assert.equal(locales.pt.hero_greeting, 'Olá, sou');
    assert.equal(locales.es.about_title, 'Sobre mí');
});

test('section order, anchors, accessibility references and local assets are valid', () => {
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
    assert.equal(new Set(ids).size, ids.length, 'duplicate IDs');
    assert.deepEqual([...html.matchAll(/<section id="([^"]+)"/g)].map(match => match[1]),
        ['home', 'about', 'background', 'projects', 'minigames', 'experience', 'resume', 'contact']);
    for (const [, anchor] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(anchor), anchor);
    for (const [, references] of html.matchAll(/aria-(?:labelledby|describedby)="([^"]+)"/g)) {
        references.split(' ').forEach(id => assert.ok(ids.includes(id), id));
    }
    for (const [, asset] of html.matchAll(/(?:src|href)="(assets\/[^"?#]+)"/g)) {
        assert.ok(fs.existsSync(path.join(root, asset)), asset);
    }
    assert.equal(html.includes('<style'), false);
    assert.equal(/\sstyle="/.test(html), false);
    for (const field of ['name', 'email', 'message']) {
        assert.ok(html.includes(`for="contact-${field}"`));
        assert.ok(html.includes(`id="contact-${field}"`));
    }
});

// Browser-independent harness: execute the actual game controllers with a fake
// canvas and a controlled animation clock. No production functions are replaced.
function gamesHarness() {
    const elements = new Map();
    const frames = new Map();
    const documentListeners = new Map();
    const windowListeners = new Map();
    const emitted = [];
    let frameId = 0;
    let now = 0;
    let focused = null;

    function element(id) {
        if (elements.has(id)) return elements.get(id);
        const listeners = new Map();
        const drawing = { rectangles: [], arcs: [] };
        const context = {
            setTransform() {}, beginPath() {}, fill() {},
            fillRect(...args) {
                if (args[0] === 0 && args[1] === 0) { drawing.rectangles = []; drawing.arcs = []; }
                drawing.rectangles.push(args);
            },
            arc(...args) { drawing.arcs.push(args); },
        };
        const value = {
            id, dataset: {}, textContent: '', disabled: false, drawing,
            addEventListener(type, callback) {
                if (!listeners.has(type)) listeners.set(type, []);
                listeners.get(type).push(callback);
            },
            fire(type, args = {}) {
                const event = { preventDefault() {}, ...args };
                (listeners.get(type) || []).forEach(callback => callback(event));
            },
            focus() {
                if (focused === value) return;
                const previous = focused; focused = value;
                previous?.fire('blur');
            },
            setPointerCapture() {},
            getContext: () => context,
            getBoundingClientRect: () => ({ left: 0, top: 0, width: 210, height: 140 }),
        };
        elements.set(id, value);
        return value;
    }
    const document = {
        dispatchEvent(event) { emitted.push(event); },
        hidden: false, documentElement: { lang: 'en' }, getElementById: element,
        addEventListener(type, callback) { documentListeners.set(type, callback); },
    };
    const window = {
        PortfolioLocales: locales, devicePixelRatio: 2,
        addEventListener(type, callback) { windowListeners.set(type, callback); },
    };
    const deterministicMath = Object.create(Math);
    deterministicMath.random = () => .5;
    vm.runInNewContext(script('games.js'), {
        CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } },
        document, window, Math: deterministicMath,
        requestAnimationFrame(callback) { frames.set(++frameId, callback); return frameId; },
        cancelAnimationFrame(id) { frames.delete(id); },
    });

    function advance(milliseconds, hz = 60) {
        const end = now + milliseconds;
        while (now < end - 1e-6) {
            now = Math.min(end, now + 1000 / hz);
            const callbacks = [...frames.values()]; frames.clear();
            callbacks.forEach(callback => callback(now));
        }
    }
    return { element, document, documentListeners, windowListeners, frames, advance, emitted, get focused() { return focused; } };
}

test('only the selected game runs, and reset cancels its animation', () => {
    const h = gamesHarness();
    h.element('snStart').fire('click');
    assert.equal(h.element('snStatus').dataset.i18n, 'game_running');
    assert.equal(h.focused.id, 'snake');
    h.element('pgStart').fire('click');
    assert.equal(h.element('snStatus').dataset.i18n, 'game_paused');
    assert.equal(h.element('pgStatus').dataset.i18n, 'game_running');
    assert.equal(h.frames.size, 1);
    h.element('pgReset').fire('click');
    assert.equal(h.frames.size, 0);
    assert.equal(h.element('pgScore').textContent, '0–0');
    assert.equal(h.windowListeners.has('keydown'), false);
    assert.equal(h.documentListeners.has('keydown'), false);
});

test('pointer coordinates reach the bottom of a canvas displayed at half size', () => {
    const h = gamesHarness();
    h.element('pgStart').fire('click');
    h.element('pong').fire('pointermove', { clientX: 105, clientY: 140, pointerType: 'mouse' });
    h.advance(17);
    const paddle = h.element('pong').drawing.rectangles.find(rect => rect[0] === 10 && rect[2] === 8);
    assert.equal(paddle[1], 220, 'logical y must use the 280px game height');
});

test('pause preserves the timer, visibility pauses, and Escape returns focus', () => {
    const h = gamesHarness();
    h.element('dgStart').fire('click'); h.advance(400);
    h.element('dgPause').fire('click');
    const paused = h.element('dgTime').textContent;
    h.advance(2000);
    assert.equal(h.element('dgTime').textContent, paused);
    h.element('dgStart').fire('click'); h.advance(200);
    assert.ok(parseFloat(h.element('dgTime').textContent) > parseFloat(paused));
    h.document.hidden = true; h.documentListeners.get('visibilitychange')();
    assert.equal(h.frames.size, 0);
    h.document.hidden = false;
    h.element('dgStart').fire('click');
    h.element('dodge').fire('keydown', { key: 'Escape' });
    assert.equal(h.focused.id, 'dgStart');
    assert.equal(h.element('dgStatus').dataset.i18n, 'game_paused');
});

test('Snake accepts at most one turn per tick and retains the end state', () => {
    const h = gamesHarness();
    h.element('snStart').fire('click');
    h.element('snake').fire('keydown', { key: 'ArrowUp' });
    h.element('snake').fire('keydown', { key: 'ArrowLeft' });
    h.advance(120);
    const head = h.element('snake').drawing.rectangles.find(rect => rect[2] === 18);
    assert.equal(head[0], 201);
    assert.equal(head[1], 121);
    h.advance(1000);
    assert.equal(h.element('snStatus').dataset.i18n, 'game_over');
    assert.equal(h.frames.size, 0);
    h.element('snStart').fire('click');
    assert.equal(h.element('snStatus').dataset.i18n, 'game_running');
    assert.equal(h.frames.size, 1);
});

test('Pong simulation is consistent across 30Hz and 120Hz render rates', () => {
    function simulate(hz) {
        const h = gamesHarness(); h.element('pgStart').fire('click');
        h.advance(1000 / hz, hz); // Establish the first animation timestamp.
        h.advance(200, hz);
        return h.element('pong').drawing.arcs.at(-1);
    }
    const slow = simulate(30);
    const fast = simulate(120);
    assert.ok(Math.abs(slow[0] - fast[0]) < .01, `${slow[0]} vs ${fast[0]}`);
    assert.ok(Math.abs(slow[1] - fast[1]) < .01, `${slow[1]} vs ${fast[1]}`);
});

test('record events belong to completed rounds and pause/resume does not start duplicate runs', () => {
    const h = gamesHarness();
    h.element('snStart').fire('click');
    h.advance(150);
    h.element('snPause').fire('click');
    h.element('snStart').fire('click');
    assert.equal(h.emitted.filter(e => e.type === 'portfolio:gamestart').length, 1);
    assert.equal(h.emitted.filter(e => e.type === 'portfolio:gameend').length, 0);
    h.advance(3000);
    const ended = h.emitted.filter(e => e.type === 'portfolio:gameend');
    assert.equal(ended.length, 1);
    assert.equal(ended[0].detail.game, 'snake');
    assert.equal(ended[0].detail.runId, h.emitted[0].detail.runId);
    assert.equal(ended[0].detail.score, Number(h.element('snScore').textContent));
    h.advance(3000);
    assert.equal(h.emitted.filter(e => e.type === 'portfolio:gameend').length, 1);
});

test('choosing another game leaderboard pauses the old game and preserves its round', () => {
    const h = gamesHarness();
    h.element('dgStart').fire('click'); h.advance(400);
    const time = h.element('dgTime').textContent;
    h.documentListeners.get('portfolio:arcadeselect')({ detail: { game: 'pong' } });
    assert.equal(h.element('dgStatus').dataset.i18n, 'game_paused');
    assert.equal(h.frames.size, 0);
    h.advance(2000);
    assert.equal(h.element('dgTime').textContent, time);
    h.element('dgStart').fire('click'); h.advance(200);
    assert.ok(parseFloat(h.element('dgTime').textContent) > parseFloat(time));
    assert.equal(h.emitted.filter(event => event.type === 'portfolio:gamestart').length, 1);
});

test('Pong has a first-to-five finish for submitting a complete match', () => {
    const h = gamesHarness(); h.element('pgStart').fire('click'); h.advance(180000);
    const result = h.emitted.find(e => e.type === 'portfolio:gameend');
    assert.ok(result, 'match must finish');
    assert.equal(result.detail.game, 'pong');
    const [player, ai] = h.element('pgScore').textContent.split('–').map(Number);
    assert.equal(Math.max(player, ai), 5);
    assert.equal(result.detail.score, player * 100 + 5 - ai);
    assert.equal(h.frames.size, 0);
});
