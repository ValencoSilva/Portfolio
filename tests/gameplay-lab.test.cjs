const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createMovementModel } = require('../assets/js/gameplay-lab.js');

function advance(model, seconds, direction = 0) {
    for (let i = 0; i < Math.round(seconds * 120); i++) model.step(1 / 120, direction);
}

test('player rests on the floor and shows the idle rule', () => {
    const model = createMovementModel();
    advance(model, 1);
    assert.equal(model.player.y, 206);
    assert.equal(model.player.vy, 0);
    assert.equal(model.player.grounded, true);
    assert.equal(model.rule()[0], 'lab_state_idle');
});

test('jump moves through rise, fall, landing and idle without a midair extra jump', () => {
    const model = createMovementModel();
    assert.equal(model.step(1 / 120, 0, true), 'takeoff');
    assert.equal(model.player.state, 'Jump');
    const velocity = model.player.vy;
    model.step(1 / 120, 0, true);
    assert.ok(model.player.vy > velocity);
    advance(model, .45);
    assert.equal(model.player.state, 'Fall');
    advance(model, .25);
    assert.equal(model.player.y, 206);
    assert.equal(model.rule()[0], 'lab_state_landed');
    advance(model, .4);
    assert.equal(model.rule()[0], 'lab_state_idle');
});

test('jumping from below a platform lands on its top', () => {
    const model = createMovementModel();
    model.player.x = 180;
    model.step(1 / 120, 0, true);
    advance(model, 1);
    assert.equal(model.player.y, 156);
    assert.equal(model.player.grounded, true);
    assert.equal(model.player.vy, 0);
});

test('movement accelerates, decelerates and stops at scene bounds', () => {
    const model = createMovementModel();
    advance(model, .3, 1);
    assert.equal(model.player.vx, 240);
    assert.equal(model.player.state, 'Run');
    assert.equal(model.rule()[0], 'lab_state_run');
    advance(model, .5);
    assert.equal(model.player.vx, 0);
    advance(model, 5, 1);
    assert.equal(model.player.x, 640 - model.player.w);
    assert.equal(model.player.vx, 0);
});

test('gravity and jump-force controls change the jump height', () => {
    function apex(gravity, force) {
        const model = createMovementModel();
        model.config.gravity = gravity;
        model.config.jumpForce = force;
        model.step(1 / 120, 0, true);
        let top = model.player.y;
        for (let i = 0; i < 240; i++) { model.step(1 / 120); top = Math.min(top, model.player.y); }
        return 206 - top;
    }
    assert.ok(apex(700, 450) > apex(1400, 450) * 1.8);
    assert.ok(apex(1400, 600) > apex(1400, 450));
});

test('reset clears motion and landing feedback but keeps physics settings', () => {
    const model = createMovementModel();
    model.config.gravity = 900;
    model.step(1 / 120, 1, true);
    model.reset();
    assert.equal(model.player.x, 52);
    assert.equal(model.player.y, 206);
    assert.equal(model.player.vx, 0);
    assert.equal(model.player.grounded, true);
    assert.equal(model.landingTime, 0);
    assert.equal(model.config.gravity, 900);
});
