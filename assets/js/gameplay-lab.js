/* Player controller model + compact, keyboard-accessible live demonstration. */
(() => {
    'use strict';

    function approach(value, target, amount) {
        return value < target ? Math.min(target, value + amount) : Math.max(target, value - amount);
    }

    function createMovementModel() {
        const platforms = [
            { x: 0, y: 238, w: 640, h: 42 },
            { x: 140, y: 188, w: 105, h: 12 },
            { x: 310, y: 136, w: 105, h: 12 },
            { x: 470, y: 84, w: 115, h: 12 },
        ];
        const config = { speed: 240, accel: 1700, gravity: 1400, jumpForce: 450 };
        const player = { x: 52, y: 206, w: 25, h: 32, vx: 0, vy: 0, grounded: true, state: 'Idle' };
        let landingTime = 0;
        let elapsed = 0;

        function reset() {
            Object.assign(player, { x: 52, y: 206, vx: 0, vy: 0, grounded: true, state: 'Idle' });
            landingTime = 0;
            elapsed = 0;
        }

        // Platforms are one-way: the player can jump through them from below.
        function step(dt, direction = 0, jump = false) {
            elapsed += dt;
            landingTime = Math.max(0, landingTime - dt);
            const previousFeet = player.y + player.h;
            let event = null;
            player.vx = approach(player.vx, direction * config.speed, config.accel * dt);
            if (jump && player.grounded) {
                player.vy = -config.jumpForce;
                player.grounded = false;
                event = 'takeoff';
            }
            player.vy += config.gravity * dt;
            player.x += player.vx * dt;
            player.y += player.vy * dt;
            if (player.x < 0 || player.x > 640 - player.w) {
                player.x = Math.max(0, Math.min(640 - player.w, player.x));
                player.vx = 0;
            }
            const wasGrounded = player.grounded;
            player.grounded = false;
            if (player.vy >= 0) {
                for (const platform of platforms) {
                    if (player.x + player.w > platform.x && player.x < platform.x + platform.w &&
                        previousFeet <= platform.y + .1 && player.y + player.h >= platform.y) {
                        player.y = platform.y - player.h;
                        player.vy = 0;
                        player.grounded = true;
                        if (!wasGrounded) { landingTime = .35; event = 'landed'; }
                        break;
                    }
                }
            }
            player.state = player.grounded ? (Math.abs(player.vx) > 1 ? 'Run' : 'Idle') :
                (player.vy < 0 ? 'Jump' : 'Fall');
            return event;
        }

        function rule() {
            if (landingTime > 0) return ['lab_state_landed', 'vy = 0; grounded = true;'];
            if (player.state === 'Run') return ['lab_state_run', 'vx = approach(vx, input * speed, accel * dt);\nx += vx * dt;'];
            if (player.state === 'Jump') return ['lab_state_jump', 'vy += gravity * dt;\ny += vy * dt; // vy < 0'];
            if (player.state === 'Fall') return ['lab_state_fall', 'vy += gravity * dt;\ny += vy * dt; // vy > 0'];
            return ['lab_state_idle', 'vx = approach(vx, 0, accel * dt);'];
        }

        return { platforms, config, player, reset, step, rule,
            get elapsed() { return elapsed; }, get landingTime() { return landingTime; } };
    }

    // The same physics model is exercised by Node's built-in test runner.
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { createMovementModel, approach };
        return;
    }

    const root = document.getElementById('movementLab');
    const stage = root?.querySelector('[data-lab-stage]');
    const canvas = stage?.querySelector('canvas');
    const context = canvas?.getContext('2d');
    if (!context) return;

    const model = createMovementModel();
    const keys = new Set();
    const pointers = new Map();
    const nodes = {
        vx: root.querySelector('[data-lab-vx]'), vy: root.querySelector('[data-lab-vy]'),
        grounded: root.querySelector('[data-lab-grounded]'),
        rule: root.querySelector('[data-lab-rule]'), code: root.querySelector('[data-lab-code]'),
        status: root.querySelector('[data-lab-status]'),
        gravity: root.querySelector('[data-lab-gravity]'), force: root.querySelector('[data-lab-force]'),
        gravityValue: root.querySelector('[data-lab-gravity-value]'), forceValue: root.querySelector('[data-lab-force-value]'),
    };
    const stateLabels = [...root.querySelectorAll('[data-lab-state]')];
    const codeLines = [...root.querySelectorAll('[data-lab-line]')];
    let frame = null;
    let lastTime = null;
    let accumulator = 0;
    let jumpQueued = false;
    let visible = true;
    let palette = {};
    let lastStatus = 'lab_ready';
    let currentKey = '';

    function strings() {
        return window.PortfolioLocales[document.documentElement.lang.split('-')[0]] || window.PortfolioLocales.en;
    }

    function setStatus(key) {
        lastStatus = key;
        nodes.status.textContent = strings()[key];
    }

    function resizeCanvas() {
        const ratio = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
        canvas.width = 640 * ratio;
        canvas.height = 280 * ratio;
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        draw();
    }

    function updateColors() {
        const css = getComputedStyle(document.documentElement);
        const token = name => css.getPropertyValue(name).trim();
        palette = { bg: token('--bg-soft'), grid: token('--border'), platform: token('--lab-platform'),
            mint: token('--brand'), purple: token('--secondary'), ink: token('--on-brand') };
        draw();
    }

    function draw() {
        const ctx = context, player = model.player;
        ctx.fillStyle = palette.bg; ctx.fillRect(0, 0, 640, 280);
        ctx.globalAlpha = .35; ctx.fillStyle = palette.grid;
        for (let x = 16; x < 640; x += 24) for (let y = 16; y < 238; y += 24) ctx.fillRect(x, y, 2, 2);
        ctx.globalAlpha = 1;
        model.platforms.forEach(platform => {
            ctx.fillStyle = palette.platform; ctx.fillRect(platform.x, platform.y, platform.w, platform.h);
            ctx.fillStyle = palette.purple; ctx.fillRect(platform.x, platform.y, platform.w, 3);
        });
        const x = Math.round(player.x), y = Math.round(player.y);
        const foot = player.state === 'Run' ? Math.sin(model.elapsed * 22) * 3 : 0;
        ctx.globalAlpha = .18; ctx.fillStyle = palette.mint; ctx.fillRect(x - 3, 238, 31, 3); ctx.globalAlpha = 1;
        ctx.fillRect(x + 3, y, 19, 5); ctx.fillRect(x, y + 5, 25, 21);
        ctx.fillRect(x + 3, y + 26, 7, 6 + Math.max(0, foot));
        ctx.fillRect(x + 15, y + 26, 7, 6 + Math.max(0, -foot));
        ctx.fillStyle = palette.ink;
        const eye = player.vx < 0 ? -2 : player.vx > 0 ? 2 : 0;
        ctx.fillRect(x + 6 + eye, y + 10, 3, 4); ctx.fillRect(x + 16 + eye, y + 10, 3, 4); ctx.fillRect(x + 10, y + 19, 5, 2);
        ctx.globalAlpha = .45; ctx.strokeStyle = palette.mint;
        ctx.setLineDash([3, 4]); ctx.strokeRect(x - 1, y - 1, 27, 34); ctx.setLineDash([]); ctx.globalAlpha = 1;

        stateLabels.forEach(element => element.classList.toggle('is-active', element.dataset.labState === player.state));
        const active = { move: Math.abs(player.vx) > 1, jump: player.state === 'Jump' && player.vy < -model.config.jumpForce * .65,
            gravity: !player.grounded, position: Math.abs(player.vx) > 1 || !player.grounded, collision: model.landingTime > 0 };
        codeLines.forEach(element => element.classList.toggle('is-executing', active[element.dataset.labLine]));
        const values = [Math.round(player.vx) + ' px/s', Math.round(player.vy) + ' px/s', String(player.grounded)];
        [nodes.vx, nodes.vy, nodes.grounded].forEach((element, index) => {
            if (element.textContent !== values[index]) element.textContent = values[index];
        });
        const [key, code] = model.rule();
        if (currentKey !== key) { nodes.rule.textContent = strings()[key]; nodes.code.textContent = code; currentKey = key; }
    }

    function direction() {
        const held = [...pointers.values()];
        return Number(keys.has('d') || keys.has('arrowright') || held.includes(1)) -
            Number(keys.has('a') || keys.has('arrowleft') || held.includes(-1));
    }

    function tick(now) {
        frame = null;
        if (!visible || document.hidden) return;
        if (lastTime !== null) accumulator += Math.min((now - lastTime) / 1000, .1);
        lastTime = now;
        while (accumulator >= 1 / 120) {
            const event = model.step(1 / 120, direction(), jumpQueued);
            jumpQueued = false;
            if (event) setStatus(event === 'takeoff' ? 'lab_takeoff' : 'lab_landed');
            accumulator -= 1 / 120;
        }
        draw();
        if (direction() || jumpQueued || !model.player.grounded || Math.abs(model.player.vx) > .01 || model.landingTime > 0) {
            frame = requestAnimationFrame(tick);
        } else { lastTime = null; accumulator = 0; }
    }

    function wake() {
        if (visible && !document.hidden && frame === null) { lastTime = null; frame = requestAnimationFrame(tick); }
    }

    function jump() { jumpQueued = true; wake(); }
    function clearInput() { keys.clear(); pointers.clear(); jumpQueued = false; }
    function suspend() {
        clearInput();
        if (frame !== null) cancelAnimationFrame(frame);
        frame = null; lastTime = null; accumulator = 0;
    }

    function resumeMotion() {
        if (jumpQueued || !model.player.grounded || Math.abs(model.player.vx) > .01 || model.landingTime > 0) wake();
    }

    stage.addEventListener('click', () => { stage.focus({ preventScroll: true }); setStatus('lab_keyboard'); });
    stage.addEventListener('keydown', event => {
        const key = event.key.toLowerCase();
        if (!['a', 'd', 'arrowleft', 'arrowright', 'w', 'arrowup', ' '].includes(key)) return;
        event.preventDefault();
        if (['w', 'arrowup', ' '].includes(key)) { if (!event.repeat) jump(); }
        else { keys.add(key); wake(); }
    });
    stage.addEventListener('keyup', event => keys.delete(event.key.toLowerCase()));
    stage.addEventListener('blur', () => keys.clear());
    root.querySelectorAll('[data-lab-move]').forEach(button => {
        button.addEventListener('pointerdown', event => {
            if (event.pointerType === 'mouse' && event.button !== 0) return;
            event.preventDefault(); button.setPointerCapture(event.pointerId);
            pointers.set(event.pointerId, Number(button.dataset.labMove)); wake();
        });
        for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
            button.addEventListener(type, event => pointers.delete(event.pointerId));
        }
        button.addEventListener('keydown', event => {
            if (event.key === ' ' || event.key === 'Enter') {
                event.preventDefault(); pointers.set(button, Number(button.dataset.labMove)); wake();
            }
        });
        button.addEventListener('keyup', () => pointers.delete(button));
        button.addEventListener('blur', () => pointers.delete(button));
    });
    root.querySelector('[data-lab-jump]').addEventListener('click', jump);
    root.querySelector('[data-lab-reset]').addEventListener('click', () => {
        suspend(); model.reset(); currentKey = ''; setStatus('lab_reset_event'); draw();
    });

    function tune() {
        model.config.gravity = 1400 * Number(nodes.gravity.value);
        model.config.jumpForce = 450 * Number(nodes.force.value);
        const locale = document.documentElement.lang;
        nodes.gravityValue.textContent = Number(nodes.gravity.value).toLocaleString(locale, { minimumFractionDigits: 1 }) + '×';
        nodes.forceValue.textContent = Number(nodes.force.value).toLocaleString(locale, { minimumFractionDigits: 1 }) + '×';
        if (!model.player.grounded) wake();
    }
    nodes.gravity.addEventListener('input', tune);
    nodes.force.addEventListener('input', tune);
    const physicsToggle = root.querySelector('[data-lab-settings]');
    const settings = root.querySelector('[data-lab-tuning]');
    physicsToggle.addEventListener('click', () => {
        settings.hidden = !settings.hidden;
        physicsToggle.setAttribute('aria-expanded', String(!settings.hidden));
    });

    document.addEventListener('portfolio:themechange', updateColors);
    document.addEventListener('portfolio:perspectivechange', event => {
        visible = event.detail.mode === 'game';
        if (!visible) suspend(); else { updateColors(); resizeCanvas(); resumeMotion(); }
    });
    document.addEventListener('portfolio:languagechange', () => { currentKey = ''; setStatus(lastStatus); tune(); draw(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); else resumeMotion(); });
    window.addEventListener('blur', clearInput);
    window.addEventListener('resize', resizeCanvas, { passive: true });
    if ('IntersectionObserver' in window) new IntersectionObserver(entries => {
        visible = entries[0].isIntersecting;
        if (!visible) suspend(); else resumeMotion();
    }).observe(root);
    updateColors(); resizeCanvas(); tune(); setStatus('lab_ready');
})();
