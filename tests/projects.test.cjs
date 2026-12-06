const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');

function harness() {
    let focused;
    const panels = [3, 3, 0, 2].map(count => ({
        hidden: false, attributes: {},
        setAttribute(key, value) { this.attributes[key] = value; },
        querySelectorAll: () => Array(count).fill({}),
    }));
    const tabs = panels.map((panel, index) => ({
        id: `tab-${index}`, attributes: {}, listeners: {}, counter: {},
        getAttribute: () => String(index),
        setAttribute(key, value) { this.attributes[key] = value; },
        querySelector() { return this.counter; },
        addEventListener(key, callback) { this.listeners[key] = callback; },
        focus() { focused = index; },
    }));
    const navigation = { hidden: true, setAttribute() {}, querySelectorAll: () => tabs };
    const collection = { querySelector: () => navigation, classList: { add() {} } };
    vm.runInNewContext(fs.readFileSync(path.join(root, 'assets/js/projects.js'), 'utf8'), {
        document: { querySelector: () => collection, getElementById: id => panels[Number(id)] },
    });
    return { tabs, panels, navigation, get focused() { return focused; } };
}

test('category tabs show the chosen group, retain one tab stop, and count actual projects', () => {
    const h = harness();
    assert.equal(h.navigation.hidden, false);
    assert.deepEqual(h.tabs.map(tab => tab.counter.textContent), [3, 3, 0, 2]);
    assert.deepEqual(h.panels.map(panel => panel.hidden), [false, true, true, true]);
    h.tabs[2].listeners.click();
    assert.deepEqual(h.panels.map(panel => panel.hidden), [true, true, false, true]);
    assert.deepEqual(h.tabs.map(tab => tab.tabIndex), [-1, -1, 0, -1]);
    h.tabs[0].listeners.click();
    assert.equal(h.panels[0].hidden, false);
    assert.equal(h.tabs[0].attributes['aria-selected'], 'true');
});

test('keyboard selection wraps and Home/End move both the active panel and focus', () => {
    const h = harness();
    let prevented = 0;
    const press = (index, key) => h.tabs[index].listeners.keydown({ key, preventDefault() { prevented++; } });
    press(0, 'ArrowLeft');
    assert.equal(h.focused, 3);
    assert.equal(h.panels[3].hidden, false);
    press(3, 'ArrowRight');
    assert.equal(h.focused, 0);
    press(0, 'End');
    assert.equal(h.focused, 3);
    press(3, 'Home');
    assert.equal(h.focused, 0);
    press(0, 'Tab');
    assert.equal(prevented, 4, 'Tab must retain native browser behavior');
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    assert.equal(/class="project-panel"[^>]*\bhidden\b/.test(html), false,
        'project content must stay visible without JavaScript');
});
