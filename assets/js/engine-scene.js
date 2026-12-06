/* Decorative engine scene. Hidden, paused and reduced-motion pages do not loop. */
(() => {
    'use strict';
    const canvas = document.querySelector('.engine-scene');
    const context = canvas?.getContext('2d');
    if (!context) return;
    const root = document.documentElement;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const finePointer = matchMedia('(pointer: fine)');
    const frameInterval = 1000 / 30;
    let width = 0, height = 0, density = 1, colors = {};
    let frame = null, previous = null, time = 0;
    let targetX = 0, targetY = 0, pointerX = 0, pointerY = 0;

    function canAnimate() {
        return !document.hidden && !reduced.matches && root.dataset.backgroundMotion !== 'paused';
    }

    function readColors() {
        const style = getComputedStyle(root);
        colors = Object.fromEntries([
            ['mint', '--brand'], ['lavender', '--secondary'],
            ['line', '--border'], ['text', '--text-muted'],
        ].map(([key, token]) => [key, style.getPropertyValue(token).trim()]));
    }

    function resize() {
        width = window.innerWidth;
        height = window.innerHeight;
        density = Math.min(window.devicePixelRatio || 1, 1.5);
        canvas.width = Math.round(width * density);
        canvas.height = Math.round(height * density);
        draw();
    }

    function path(points, color, opacity, close = false, fill = false) {
        context.beginPath();
        points.forEach(([x, y], index) => index ? context.lineTo(x, y) : context.moveTo(x, y));
        if (close) context.closePath();
        context.globalAlpha = opacity;
        if (fill) { context.fillStyle = color; context.fill(); }
        else { context.strokeStyle = color; context.stroke(); }
    }

    function cube(x, y, size, phase, color, opacity) {
        const angle = time * .085 + phase;
        const cosine = Math.cos(angle), sine = Math.sin(angle);
        const vertices = [
            [-1,-1,-1], [1,-1,-1], [1,-1,1], [-1,-1,1],
            [-1,1,-1], [1,1,-1], [1,1,1], [-1,1,1],
        ].map(([vx, vy, vz]) => {
            const rx = vx * cosine - vz * sine;
            const rz = vx * sine + vz * cosine;
            return [x + (rx - rz) * size * .66, y + (rx + rz) * size * .28 + vy * size * .7];
        });
        path(vertices.slice(0, 4), color, opacity * .13, true, true);
        for (const [a, b] of [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]]) {
            path([vertices[a], vertices[b]], color, opacity * (a > 3 ? .65 : 1));
        }
        context.globalAlpha = opacity;
        context.fillStyle = color;
        context.fillRect(vertices[0][0] - 1.5, vertices[0][1] - 1.5, 3, 3);
    }

    function perspectiveScene(mode) {
        const edge = Math.max(18, Math.min(130, (width - 1180) * .2));
        const count = width < 700 ? 2 : 4;
        for (let side = 0; side < 2; side++) {
            for (let index = 0; index < count; index++) {
                const x = side ? width - edge - 22 : edge;
                const y = height * (.18 + index * .21) + Math.sin(time * .3 + index) * 7;
                const color = index % 2 ? colors.mint : colors.lavender;
                if (mode === 'ai') {
                    const vertices = [[x, y], [x + 23, y - 16], [x + 34, y + 17], [x + 7, y + 30]];
                    path(vertices, color, .17, true);
                    path([vertices[0], vertices[2]], color, .14);
                    context.globalAlpha = .38; context.fillStyle = color;
                    vertices.forEach(([vx, vy]) => context.fillRect(vx - 2, vy - 2, 4, 4));
                } else if (mode === 'ui') {
                    path([[x, y], [x + 28, y], [x + 28, y + 33], [x, y + 33]], color, .16, true);
                    path([[x - 5, y + 8], [x + 34, y + 8]], color, .25);
                    for (const [vx, vy] of [[x,y],[x+28,y+33]]) path([[vx-3,vy-3],[vx+3,vy-3],[vx+3,vy+3],[vx-3,vy+3]], color, .35, true);
                } else if (mode === 'backend') {
                    path([[x, y], [x + 26, y], [x + 26, y + 19], [x + 8, y + 19], [x + 8, y + 40]], color, .2);
                    const offset = (time * 13 + index * 9) % 26;
                    context.globalAlpha = .5; context.fillStyle = color; context.fillRect(x + offset, y - 1.5, 3, 3);
                } else {
                    path([[x + 9, y], [x, y + 8], [x + 9, y + 16]], color, .3);
                    path([[x + 24, y], [x + 33, y + 8], [x + 24, y + 16]], color, .3);
                    if (mode === 'tools') path([[x, y + 31], [x + 14 + 8 * Math.sin(time), y + 31]], color, .3);
                    else path([[x + 13, y + 21], [x + 20, y - 5]], color, .23);
                }
            }
        }
        context.globalAlpha = 1;
    }

    function draw() {
        if (!width || !height) return;
        context.setTransform(density, 0, 0, density, 0, 0);
        context.clearRect(0, 0, width, height);
        context.lineWidth = 1;
        context.lineJoin = 'round';
        const mode = root.dataset.perspective || 'game';
        if (mode !== 'game') { perspectiveScene(mode); return; }
        const horizon = height * .76;
        for (let i = -9; i <= 9; i++) {
            path([[width / 2 + i * 23, horizon], [width / 2 + i * 145, height + 20]], colors.line, .19);
        }
        for (let i = 1; i <= 7; i++) {
            const y = horizon + i * i * height * .005;
            path([[0, y], [width, y]], colors.line, .17);
        }
        const narrow = width < 1280;
        const margin = Math.max(22, Math.min(155, (width - 1180) * .22));
        const opacity = narrow ? .22 : .43;
        const size = narrow ? 14 : Math.min(34, Math.max(20, margin * .28));
        context.save();
        context.translate(pointerX * 10, pointerY * 7);
        const objects = narrow ? [
            [5, height * .16, size, .4, colors.lavender],
            [width - 5, height * .61, size, 2, colors.mint],
        ] : [
            [margin, height * .23, size, .4, colors.lavender],
            [margin * 1.15, height * .55, size * .7, 1.8, colors.mint],
            [margin * .85, height * .84, size * .9, 3.2, colors.lavender],
            [width - margin, height * .18, size * 1.12, 2.3, colors.mint],
            [width - margin * 1.2, height * .51, size * .75, 4.4, colors.lavender],
            [width - margin * .9, height * .81, size, 5.8, colors.mint],
        ];
        objects.forEach(([x, y, scale, phase, color]) => {
            cube(x, y + Math.sin(time * .4 + phase) * 9, scale, phase, color, opacity);
        });
        if (!narrow) {
            const x = margin, y = height - 42;
            path([[x, y], [x + 32, y - 11]], colors.mint, .48);
            path([[x, y], [x, y - 32]], colors.lavender, .48);
            path([[x, y], [x - 22, y - 12]], colors.line, .6);
            context.font = '11px ui-monospace, monospace';
            context.globalAlpha = .48;
            context.fillStyle = colors.text;
            context.fillText('x', x + 36, y - 10);
            context.fillText('y', x - 3, y - 38);
            context.fillText('z', x - 34, y - 14);
            const length = 18 + (Math.sin(time * .5) + 1) * 23;
            path([[width - margin - 70, y], [width - margin - 70 + length, y]], colors.mint, .38);
        }
        context.restore();
        context.globalAlpha = 1;
    }

    function tick(now) {
        frame = null;
        if (!canAnimate()) return;
        if (previous === null) previous = now;
        const elapsed = now - previous;
        if (elapsed >= frameInterval) {
            const dt = Math.min(elapsed / 1000, .08);
            previous = now;
            time += dt;
            const easing = 1 - Math.exp(-4 * dt);
            pointerX += (targetX - pointerX) * easing;
            pointerY += (targetY - pointerY) * easing;
            draw();
        }
        frame = requestAnimationFrame(tick);
    }

    function syncMotion() {
        if (frame !== null) cancelAnimationFrame(frame);
        frame = null;
        previous = null;
        draw();
        if (canAnimate()) frame = requestAnimationFrame(tick);
    }

    document.addEventListener('pointermove', event => {
        if (!canAnimate() || !finePointer.matches || event.pointerType === 'touch') return;
        targetX = event.clientX / width - .5;
        targetY = event.clientY / height - .5;
    }, { passive: true });
    document.addEventListener('pointerout', event => {
        if (!event.relatedTarget) { targetX = 0; targetY = 0; }
    }, { passive: true });
    window.addEventListener('blur', () => { targetX = 0; targetY = 0; });
    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('portfolio:themechange', () => { readColors(); draw(); });
    document.addEventListener('portfolio:perspectivechange', () => { readColors(); draw(); });
    document.addEventListener('portfolio:backgroundchange', syncMotion);
    document.addEventListener('visibilitychange', syncMotion);
    reduced.addEventListener('change', syncMotion);
    readColors();
    resize();
    syncMotion();
})();
