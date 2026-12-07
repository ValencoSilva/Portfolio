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
        if (mode === 'ai') {
            const count = width < 700 ? 13 : 30;
            const points = Array.from({ length: count }, (_, i) => [
                ((i * .6180339) % 1) * width + Math.sin(time * .12 + i) * 10,
                ((i * .381966 + .13) % 1) * height + Math.cos(time * .1 + i) * 8,
            ]);
            points.forEach(([x,y], i) => {
                for (let j=i+1; j<count; j++) {
                    const [nx,ny]=points[j], distance=(x-nx)**2+(y-ny)**2;
                    if(distance<180**2)path([[x,y],[nx,ny]],colors.mint,.12*(1-distance/180**2));
                }
                path([[x-2,y],[x+2,y]],colors.mint,.45);
                path([[x,y-2],[x,y+2]],colors.mint,.45);
            });
        } else if (mode === 'backend') {
            const columns=width<700?8:22;
            context.font='12px ui-monospace';
            for(let col=0;col<columns;col++) {
                const x=(col+.5)*width/columns;
                path([[x,0],[x,height]],colors.line,.045);
                for(let row=0;row<7;row++) {
                    const y=(time*13+col*39+row*height/7)%height;
                    context.globalAlpha=.1+(row%3)*.035;context.fillStyle=colors.mint;
                    context.fillText('01{}<>/'[(col*7+row*3)%7],x,y);
                }
            }
        } else if (mode === 'game') {
            const count=width<700?7:18;
            for(let i=0;i<count;i++) {
                const x=Math.round(((i*.618+.03)%1)*width);
                const y=Math.round(((i*.383+.09)%1)*height+Math.sin(time*.25+i)*3);
                const size=i%3===0?5:2, color=i%2?colors.mint:colors.lavender;
                path([[x-size,y],[x+size,y],[x+size,y+size*2],[x-size,y+size*2]],color,.19,true,true);
            }
        } else if (mode === 'tools') {
            const edge=width<700?8:24;
            for(let y=40;y<height;y+=80) {
                path([[edge,y],[edge+9,y]],colors.mint,.26);
                path([[edge+4,y-5],[edge+4,y+5]],colors.mint,.26);
                path([[width-edge-9,y],[width-edge,y]],colors.lavender,.3);
            }
            const y=height*.88;
            path([[width*.3,y],[width*.3+65+Math.sin(time*.2)*10,y]],colors.mint,.12);
        } else {
            const edge=Math.max(15,Math.min(100,(width-1180)*.2));
            for(let side=0;side<2;side++)for(let i=0;i<(width<700?2:4);i++) {
                const x=side?width-edge-24:edge,y=height*(.16+i*.23);
                if(mode==='ui') {
                    path([[x,y],[x+22,y],[x+22,y+22],[x,y+22]],colors.lavender,.12,true);
                } else {
                    const shift=Math.sin(time*.2+i)*3;
                    path([[x+8,y+shift],[x,y+8+shift],[x+8,y+16+shift]],colors.lavender,.25);
                    path([[x+24,y+shift],[x+32,y+8+shift],[x+24,y+16+shift]],colors.lavender,.25);
                }
            }
        }
        context.globalAlpha=1;
    }

    function draw() {
        if (!width || !height) return;
        context.setTransform(density, 0, 0, density, 0, 0);
        context.clearRect(0, 0, width, height);
        context.lineWidth = 1;
        context.lineJoin = 'round';
        const mode = root.dataset.perspective;
        if (mode) { perspectiveScene(mode); return; }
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
