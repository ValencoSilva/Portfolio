const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function harness() {
    let focused;
    const events = [], listeners = new Map();
    const panels = ['snake', 'pong', 'dodge'].map(() => ({
        hidden: false, attributes: {},
        setAttribute(key, value) { this.attributes[key] = value; },
    }));
    const tabs = ['snake', 'pong', 'dodge'].map((game, index) => ({
        id: `arcade-tab-${game}`, dataset: { arcadeGame: game }, attributes: {}, listeners: {},
        getAttribute() { return String(index); },
        setAttribute(key, value) { this.attributes[key] = value; },
        addEventListener(type, callback) { this.listeners[type] = callback; },
        focus() { focused = index; },
    }));
    const navigation = { hidden: true, querySelectorAll: () => tabs, setAttribute() {} };
    const arcade = { querySelector: () => navigation, classList: { add() {} } };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../assets/js/arcade.js'), 'utf8'), {
        CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } },
        document: {
            querySelector: () => arcade, getElementById: id => panels[Number(id)],
            dispatchEvent: event => events.push(event),
            addEventListener: (type, callback) => listeners.set(type, callback),
        },
    });
    return { tabs, panels, navigation, events, listeners, get focused() { return focused; } };
}

test('arcade selection exposes one game and notifies the matching ranking', () => {
    const h = harness();
    assert.equal(h.navigation.hidden, false);
    assert.deepEqual(h.panels.map(panel => panel.hidden), [false, true, true]);
    h.tabs[1].listeners.click();
    assert.deepEqual(h.panels.map(panel => panel.hidden), [true, false, true]);
    assert.deepEqual(h.tabs.map(tab => tab.tabIndex), [-1, 0, -1]);
    assert.equal(h.tabs[1].attributes['aria-selected'], 'true');
    assert.equal(h.events.at(-1).type, 'portfolio:arcadeselect');
    assert.equal(h.events.at(-1).detail.game, 'pong');
    assert.equal(h.panels[1].attributes['aria-labelledby'], 'arcade-tab-pong');
});

test('arcade keyboard wraps, retains native Tab and selects a completed game without loops', () => {
    const h = harness();
    let prevented = 0;
    const press = (index, key) => h.tabs[index].listeners.keydown({ key, preventDefault() { prevented++; } });
    press(0, 'ArrowLeft'); assert.equal(h.focused, 2);
    press(2, 'ArrowRight'); assert.equal(h.focused, 0);
    press(0, 'End'); assert.equal(h.focused, 2);
    press(2, 'Home'); assert.equal(h.focused, 0);
    press(0, 'Tab'); assert.equal(prevented, 4);
    const before = h.events.length;
    h.listeners.get('portfolio:gameend')({ detail: { game: 'dodge' } });
    assert.equal(h.panels[2].hidden, false);
    assert.equal(h.events.length, before, 'game end must not trigger recursive selection');
});
