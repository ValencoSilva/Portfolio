const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function scene({ paused = false, reducedMotion = false } = {}) {
    const frames = new Map(), events = {}, windowEvents = {}, points = [];
    let id = 0, now = 0;
    const context = {
        setTransform(...args) { this.transform = args; },
        clearRect() { points.length = 0; },
        beginPath() {}, lineTo(x, y) { points.push([x, y]); },
        moveTo(x, y) { points.push([x, y]); },
        closePath() {}, fill() {}, stroke() {}, fillRect() {}, fillText() {},
        save() {}, restore() {}, translate() {},
    };
    const canvas = { getContext: () => context };
    const root = { dataset: { backgroundMotion: paused ? 'paused' : 'running', theme: 'dark' } };
    const reduced = { matches: reducedMotion, addEventListener(type, callback) { this.change = callback; } };
    const document = {
        documentElement: root, hidden: false, querySelector: () => canvas,
        addEventListener(type, callback) { events[type] = callback; },
    };
    const window = {
        innerWidth: 1440, innerHeight: 900, devicePixelRatio: 3,
        addEventListener(type, callback) { windowEvents[type] = callback; },
    };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../assets/js/engine-scene.js'), 'utf8'), {
        window, document, matchMedia: query => query.includes('reduced-motion') ? reduced : { matches: true },
        getComputedStyle: () => ({ getPropertyValue: () => root.dataset.theme === 'light' ? '#09674b' : '#87e5bd' }),
        requestAnimationFrame(callback) { frames.set(++id, callback); return id; },
        cancelAnimationFrame(key) { frames.delete(key); },
    });
    return {
        root, document, events, window, windowEvents, frames, reduced, canvas, context, points,
        advance(count = 10) {
            for (let i = 0; i < count; i++) {
                now += 34;
                const pending = [...frames.values()]; frames.clear();
                pending.forEach(callback => callback(now));
            }
        },
    };
}

test('scene moves while running and keeps a static composition without animation frames when paused or hidden', () => {
    const h = scene({ paused: true });
    assert.ok(h.points.length > 0, 'paused visits still have a visible background');
    assert.equal(h.frames.size, 0);
    h.root.dataset.backgroundMotion = 'running'; h.events['portfolio:backgroundchange']();
    const initial = JSON.stringify(h.points);
    h.advance(25);
    assert.notEqual(JSON.stringify(h.points), initial, 'cube geometry must visibly move');
    h.root.dataset.backgroundMotion = 'paused'; h.events['portfolio:backgroundchange']();
    const stopped = JSON.stringify(h.points);
    h.advance();
    assert.equal(h.frames.size, 0);
    assert.equal(JSON.stringify(h.points), stopped);
    h.root.dataset.backgroundMotion = 'running'; h.events['portfolio:backgroundchange']();
    h.document.hidden = true; h.events.visibilitychange();
    assert.equal(h.frames.size, 0);
    h.document.hidden = false; h.events.visibilitychange();
    assert.equal(h.frames.size, 1);
});

test('reduced motion stays static, theme changes redraw colors, and mobile resize caps pixel density and reduces geometry', () => {
    const h = scene({ reducedMotion: true });
    assert.equal(h.frames.size, 0);
    const desktopCount = h.points.length;
    h.root.dataset.theme = 'light'; h.events['portfolio:themechange']();
    assert.equal(h.context.strokeStyle, '#09674b');
    h.window.innerWidth = 390; h.window.innerHeight = 844; h.windowEvents.resize();
    assert.equal(h.canvas.width, 585);
    assert.equal(h.canvas.height, 1266);
    assert.ok(h.points.length < desktopCount);
    assert.equal(h.frames.size, 0);
    h.reduced.matches = false; h.reduced.change();
    assert.equal(h.frames.size, 1);
});

test('perspectives redraw distinct geometry without waking a paused background', () => {
    const h = scene({ paused: true });
    const drawings = new Set();
    for (const mode of ['standard', 'game', 'ai', 'backend', 'ui', 'tools']) {
        h.root.dataset.perspective = mode;
        h.events['portfolio:perspectivechange']();
        drawings.add(JSON.stringify(h.points));
        assert.equal(h.frames.size, 0);
        assert.ok(h.points.length > 0);
    }
    assert.equal(drawings.size, 6);
});
