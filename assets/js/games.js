/* Canvas games with one active controller, scoped input and fixed time steps. */
(() => {
    'use strict';

    const controllers = [];
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    const directions = {
        arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
        arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
    };

    function createSurface(canvas, width, height) {
        const context = canvas.getContext('2d');
        if (!context) return null;
        const colors = {};
        function updateColors() {
            const style = typeof getComputedStyle === 'function' ? getComputedStyle(document.documentElement) : null;
            const token = (name, fallback) => style?.getPropertyValue(name).trim() || fallback;
            Object.assign(colors, {
                background: token('--bg-soft', '#141c2b'), grid: token('--border-soft', '#29374c'),
                player: token('--brand', '#87e5bd'), secondary: token('--secondary', '#bfa8f5'),
                ball: token('--text', '#f1f4f8'),
                food: document.documentElement.dataset?.theme === 'light' ? '#996000' : '#f3ce76',
            });
        }
        updateColors();
        function resize() {
            updateColors();
            const ratio = clamp(window.devicePixelRatio || 1, 1, 2);
            canvas.width = Math.round(width * ratio);
            canvas.height = Math.round(height * ratio);
            context.setTransform(ratio, 0, 0, ratio, 0, 0);
        }
        resize();
        return {
            canvas, context, width, height, resize, colors,
            clear() {
                context.fillStyle = colors.background; context.fillRect(0, 0, width, height);
                context.fillStyle = colors.grid;
                for(let y=10;y<height;y+=20)for(let x=10;x<width;x+=20)context.fillRect(x,y,1,1);
            },
            point(event) {
                const rect = canvas.getBoundingClientRect();
                return {
                    x: (event.clientX - rect.left) * width / rect.width,
                    y: (event.clientY - rect.top) * height / rect.height,
                };
            },
        };
    }

    function mountGame(id, prefix, width, height, createModel, statId) {
        const canvas = document.getElementById(id);
        if (!canvas) return;
        const surface = createSurface(canvas, width, height);
        if (!surface) return;
        const model = createModel(surface);
        const startButton = document.getElementById(`${prefix}Start`);
        const pauseButton = document.getElementById(`${prefix}Pause`);
        const resetButton = document.getElementById(`${prefix}Reset`);
        const status = document.getElementById(`${prefix}Status`);
        const stat = document.getElementById(statId);
        const fixedStep = 1 / 60;
        let frame = null;
        let running = false;
        let finished = false;
        let previousTime = null;
        let accumulator = 0;
        let pointerStart = null;
        let runId = null;

        function notify(type, detail) {
            if (typeof CustomEvent === 'function') document.dispatchEvent(new CustomEvent(type, { detail }));
        }

        function setStatus(key) {
            status.dataset.i18n = key;
            const language = document.documentElement.lang.split('-')[0];
            status.textContent = (window.PortfolioLocales[language] || window.PortfolioLocales.en)[key];
        }

        function render() {
            model.draw();
            const value = model.stat();
            if (stat.textContent !== value) stat.textContent = value;
        }

        function stop() {
            running = false;
            if (frame !== null) cancelAnimationFrame(frame);
            frame = null;
            previousTime = null;
            accumulator = 0;
            pointerStart = null;
            pauseButton.disabled = true;
            model.release?.();
        }

        function pause() {
            if (!running) return;
            stop();
            setStatus('game_paused');
        }

        function reset() {
            stop();
            finished = false;
            runId = null;
            model.reset();
            setStatus('game_ready');
            render();
        }

        function tick(now) {
            frame = null;
            if (!running) return;
            if (previousTime !== null) accumulator += Math.min((now - previousTime) / 1000, .25);
            previousTime = now;
            while (running && accumulator >= fixedStep) {
                accumulator -= fixedStep;
                const result = model.update(fixedStep);
                if (result) {
                    stop();
                    finished = true;
                    setStatus(result);
                    notify('portfolio:gameend', { game: id, runId, score: model.result() });
                }
            }
            render();
            if (running) frame = requestAnimationFrame(tick);
        }

        function start() {
            if (running) return;
            controllers.forEach(controller => controller.pause());
            if (finished) reset();
            if (!runId) {
                runId = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;
                notify('portfolio:gamestart', { game: id, runId });
            }
            running = true;
            previousTime = null;
            accumulator = 0;
            pauseButton.disabled = false;
            setStatus('game_running');
            canvas.focus({ preventScroll: true });
            frame = requestAnimationFrame(tick);
        }

        startButton.addEventListener('click', start);
        pauseButton.addEventListener('click', pause);
        resetButton.addEventListener('click', reset);
        canvas.addEventListener('blur', pause);
        canvas.addEventListener('keydown', event => {
            const key = event.key.toLowerCase();
            if (key === 'escape' && running) {
                event.preventDefault();
                pause();
                startButton.focus({ preventScroll: true });
            } else if (running && directions[key]) {
                event.preventDefault();
                model.key?.(key, true);
            }
        });
        canvas.addEventListener('keyup', event => model.key?.(event.key.toLowerCase(), false));
        canvas.addEventListener('pointerdown', event => {
            if (!running || (event.pointerType === 'mouse' && event.button !== 0)) return;
            pointerStart = surface.point(event);
            canvas.setPointerCapture(event.pointerId);
            model.pointer?.(pointerStart);
        });
        canvas.addEventListener('pointermove', event => {
            if (running && (event.pointerType === 'mouse' || pointerStart)) model.pointer?.(surface.point(event));
        });
        canvas.addEventListener('pointerup', event => {
            if (running && pointerStart && model.swipe) {
                const point = surface.point(event);
                model.swipe(point.x - pointerStart.x, point.y - pointerStart.y);
            }
            pointerStart = null;
        });
        canvas.addEventListener('pointercancel', () => { pointerStart = null; });
        window.addEventListener('resize', () => { surface.resize(); render(); }, { passive: true });
        document.addEventListener('portfolio:themechange', () => { surface.resize(); render(); });

        const controller = { canvas, pause };
        controllers.push(controller);
        reset();
    }

    function createSnake(surface) {
        const { context: ctx, width, height } = surface;
        const cell = 20;
        const columns = Math.floor(width / cell);
        const rows = Math.floor(height / cell);
        let snake, direction, nextDirection, food, score, elapsed, interval, turned;

        function placeFood() {
            // Choose a free cell so food never appears inside the snake.
            const occupied = new Set(snake.map(part => part.y * columns + part.x));
            const free = [];
            for (let index = 0; index < columns * rows; index++) {
                if (!occupied.has(index)) free.push(index);
            }
            if (!free.length) { food = null; return; }
            const index = free[Math.floor(Math.random() * free.length)];
            food = { x: index % columns, y: Math.floor(index / columns) };
        }

        function turn(dx, dy) {
            if (turned || (dx === -direction.x && dy === -direction.y)) return;
            nextDirection = { x: dx, y: dy };
            turned = true;
        }

        return {
            reset() {
                snake = [{ x: Math.floor(columns / 2), y: Math.floor(rows / 2) }];
                direction = { x: 1, y: 0 };
                nextDirection = direction;
                score = 0; elapsed = 0; interval = .1; turned = false;
                placeFood();
            },
            update(delta) {
                elapsed += delta;
                if (elapsed + 1e-9 < interval) return;
                elapsed -= interval;
                direction = nextDirection;
                turned = false;
                const head = { x: snake[0].x + direction.x, y: snake[0].y + direction.y };
                const eating = food && head.x === food.x && head.y === food.y;
                // Moving into the cell vacated by the tail is a legal move.
                const body = eating ? snake : snake.slice(0, -1);
                if (head.x < 0 || head.y < 0 || head.x >= columns || head.y >= rows ||
                    body.some(part => part.x === head.x && part.y === head.y)) return 'game_over';
                snake.unshift(head);
                if (eating) {
                    score++;
                    interval = Math.max(.055, interval - .003);
                    placeFood();
                    if (!food) return 'game_won';
                } else snake.pop();
            },
            draw() {
                surface.clear();
                if (food) { ctx.fillStyle = surface.colors.food; ctx.fillRect(food.x * cell + 3, food.y * cell + 3, cell - 6, cell - 6); }
                ctx.fillStyle = surface.colors.player;
                snake.forEach(part => ctx.fillRect(part.x * cell + 1, part.y * cell + 1, cell - 2, cell - 2));
            },
            key(key, pressed) { if (pressed && directions[key]) turn(...directions[key]); },
            swipe(dx, dy) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) < 10) return;
                if (Math.abs(dx) > Math.abs(dy)) turn(Math.sign(dx), 0);
                else turn(0, Math.sign(dy));
            },
            stat: () => String(score),
            result: () => score,
        };
    }

    function createPong(surface) {
        const { context: ctx, width, height } = surface;
        const player = { x: 10, y: 0, width: 8, height: 60 };
        const ai = { x: width - 18, y: 0, width: 8, height: 60 };
        const ball = { x: 0, y: 0, radius: 5, vx: 210, vy: 150 };
        const keys = new Set();
        let playerScore = 0;
        let aiScore = 0;

        function resetBall(direction = 1) {
            ball.x = width / 2; ball.y = height / 2;
            ball.vx = 210 * direction;
            ball.vy = (Math.random() > .5 ? 1 : -1) * (120 + Math.random() * 90);
        }

        function collides(paddle) {
            return ball.x + ball.radius >= paddle.x && ball.x - ball.radius <= paddle.x + paddle.width &&
                ball.y + ball.radius >= paddle.y && ball.y - ball.radius <= paddle.y + paddle.height;
        }

        return {
            reset() {
                playerScore = 0; aiScore = 0;
                player.y = ai.y = height / 2 - player.height / 2;
                keys.clear(); resetBall();
            },
            update(delta) {
                const up = keys.has('w') || keys.has('arrowup');
                const down = keys.has('s') || keys.has('arrowdown');
                player.y = clamp(player.y + (Number(down) - Number(up)) * 360 * delta, 0, height - player.height);
                const target = ball.y - ai.height / 2;
                ai.y = clamp(ai.y + clamp(target - ai.y, -270 * delta, 270 * delta), 0, height - ai.height);
                ball.x += ball.vx * delta; ball.y += ball.vy * delta;
                if (ball.y < ball.radius || ball.y > height - ball.radius) {
                    ball.y = clamp(ball.y, ball.radius, height - ball.radius);
                    ball.vy *= -1;
                }
                if (ball.vx < 0 && collides(player)) {
                    ball.x = player.x + player.width + ball.radius;
                    ball.vx = Math.min(540, Math.abs(ball.vx) * 1.05);
                    ball.vy = clamp(ball.vy + (ball.y - player.y - player.height / 2) * 1.8, -420, 420);
                }
                if (ball.vx > 0 && collides(ai)) {
                    ball.x = ai.x - ball.radius;
                    ball.vx = -Math.min(540, Math.abs(ball.vx) * 1.05);
                    ball.vy = clamp(ball.vy + (ball.y - ai.y - ai.height / 2) * 1.8, -420, 420);
                }
                if (ball.x < -ball.radius) { aiScore++; resetBall(1); }
                if (ball.x > width + ball.radius) { playerScore++; resetBall(-1); }
                if (playerScore >= 5) return 'game_won';
                if (aiScore >= 5) return 'game_over';
            },
            draw() {
                surface.clear(); ctx.fillStyle = surface.colors.grid;
                for (let y = 10; y < height; y += 20) ctx.fillRect(width / 2 - 1, y, 2, 10);
                ctx.fillStyle = surface.colors.player; ctx.fillRect(player.x, player.y, player.width, player.height);
                ctx.fillStyle = surface.colors.secondary; ctx.fillRect(ai.x, ai.y, ai.width, ai.height);
                ctx.fillStyle = surface.colors.ball; ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2); ctx.fill();
            },
            key(key, pressed) { if (pressed) keys.add(key); else keys.delete(key); },
            pointer(point) { player.y = clamp(point.y - player.height / 2, 0, height - player.height); },
            release: () => keys.clear(),
            stat: () => `${playerScore}–${aiScore}`,
            result: () => playerScore * 100 + (5 - aiScore),
        };
    }

    function createDodge(surface) {
        const { context: ctx, width, height } = surface;
        const player = { x: 70, y: height / 2, radius: 8 };
        const keys = new Set();
        let enemies = [];
        let elapsed = 0;
        let untilSpawn = 0;

        return {
            reset() {
                enemies = []; elapsed = 0; untilSpawn = .4;
                player.x = 70; player.y = height / 2; keys.clear();
            },
            update(delta) {
                let dx = Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft'));
                let dy = Number(keys.has('s') || keys.has('arrowdown')) - Number(keys.has('w') || keys.has('arrowup'));
                const length = Math.hypot(dx, dy) || 1;
                player.x = clamp(player.x + dx / length * 180 * delta, player.radius, width - player.radius);
                player.y = clamp(player.y + dy / length * 180 * delta, player.radius, height - player.radius);
                elapsed += delta; untilSpawn -= delta;
                if (untilSpawn <= 0) {
                    enemies.push({ x: width + 10, y: 20 + Math.random() * (height - 40), speed: 120 + Math.random() * 150 });
                    untilSpawn = .25 + Math.random() * .65;
                }
                enemies.forEach(enemy => { enemy.x -= enemy.speed * delta; });
                enemies = enemies.filter(enemy => enemy.x > -20);
                for (const enemy of enemies) {
                    const dx = player.x - clamp(player.x, enemy.x, enemy.x + 10);
                    const dy = player.y - clamp(player.y, enemy.y, enemy.y + 10);
                    if (dx * dx + dy * dy <= player.radius * player.radius) return 'game_over';
                }
            },
            draw() {
                surface.clear();
                ctx.fillStyle = surface.colors.player; ctx.beginPath(); ctx.arc(player.x, player.y, player.radius, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = surface.colors.secondary; enemies.forEach(enemy => ctx.fillRect(enemy.x, enemy.y, 10, 10));
            },
            key(key, pressed) { if (pressed) keys.add(key); else keys.delete(key); },
            pointer(point) {
                player.x = clamp(point.x, player.radius, width - player.radius);
                player.y = clamp(point.y, player.radius, height - player.radius);
            },
            release: () => keys.clear(),
            stat: () => `${elapsed.toFixed(1)}s`,
            result: () => Number(elapsed.toFixed(1)),
        };
    }

    mountGame('snake', 'sn', 400, 280, createSnake, 'snScore');
    mountGame('pong', 'pg', 420, 280, createPong, 'pgScore');
    mountGame('dodge', 'dg', 420, 280, createDodge, 'dgTime');

    document.addEventListener('portfolio:arcadeselect',event => {
        controllers.forEach(controller => {
            if(controller.canvas.id !== event.detail.game)controller.pause();
        });
    });

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) controllers.forEach(controller => controller.pause());
    });
    window.addEventListener('blur', () => controllers.forEach(controller => controller.pause()));
    if ('IntersectionObserver' in window) {
        const observer = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (!entry.isIntersecting) controllers.find(controller => controller.canvas === entry.target)?.pause();
            });
        });
        controllers.forEach(controller => observer.observe(controller.canvas));
    }
})();
