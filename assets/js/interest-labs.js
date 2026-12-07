/* Spatial game AI, interface inspection and a Git DAG. Everything runs locally. */
(() => {
    'use strict';
    const models = window.PortfolioPerspectiveModels;
    const root = document.documentElement;
    if (!models || !document.querySelector('[data-npc-stage]')) return;
    const text = (key, values = {}) => Object.entries(values).reduce((s, [name, value]) => s.replaceAll(`{${name}}`, value),
        (window.PortfolioLocales[root.lang.split('-')[0]] || window.PortfolioLocales.en)[key] || key);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');

    // A deterministic state machine, not a trained language model or pathfinder.
    const stage = document.querySelector('[data-npc-stage]'), canvas = stage.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    const health = document.getElementById('npcHealth'), vision = document.getElementById('npcVision');
    const play = document.querySelector('[data-npc-play]');
    let npc = models.npc(), frame = null, previous = null, running = false, visible = true, dragging = false;
    let colors = {}, lastDecision = '';
    const rules = {
        patrol: 'else → patrol(nextWaypoint);',
        chase: 'if (distance <= vision) → chase(target);',
        retreat: 'if (health < 30 && threatNear) → retreat();',
    };
    function readColors() {
        const css = getComputedStyle(root);
        colors = Object.fromEntries([['bg','--bg-soft'],['grid','--border-soft'],['brand','--brand'],['target','--secondary'],['ink','--on-brand'],['text','--text-muted']]
            .map(([key, token]) => [key, css.getPropertyValue(token).trim()]));
    }
    function drawNPC() {
        if (!ctx) return;
        const a = npc.agent, state = npc.decision();
        ctx.fillStyle = colors.bg; ctx.fillRect(0, 0, 400, 190);
        ctx.fillStyle = colors.grid;
        for (let y = 10; y < 190; y += 20) for (let x = 10; x < 400; x += 20) ctx.fillRect(x, y, 1, 1);
        ctx.globalAlpha = .1; ctx.fillStyle = colors.brand;
        ctx.beginPath(); ctx.arc(a.x, a.y, a.vision, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = .4; ctx.strokeStyle = colors.brand; ctx.setLineDash([4, 5]);
        ctx.beginPath(); ctx.arc(a.x, a.y, a.vision, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(a.target.x, a.target.y); ctx.stroke(); ctx.setLineDash([]);
        ctx.globalAlpha = 1;
        ctx.fillStyle = colors.target; ctx.beginPath(); ctx.arc(a.target.x, a.target.y, 6, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = colors.target; ctx.beginPath(); ctx.arc(a.target.x, a.target.y, 10, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = colors.brand; ctx.beginPath(); ctx.moveTo(a.x, a.y - 9); ctx.lineTo(a.x + 8, a.y);
        ctx.lineTo(a.x, a.y + 9); ctx.lineTo(a.x - 8, a.y); ctx.closePath(); ctx.fill();
        ctx.fillStyle = colors.ink; ctx.fillRect(a.x - 2, a.y - 2, 4, 4);
        ctx.fillStyle = colors.text; ctx.font = '9px ui-monospace'; ctx.fillText('NPC', a.x - 9, a.y - 16);
        document.querySelector('[data-npc-distance]').textContent = Math.round(npc.distance()) + ' px';
        if (state !== lastDecision) {
            document.querySelectorAll('[data-npc-state]').forEach(node => node.classList.toggle('is-active', node.dataset.npcState === state));
            document.querySelector('[data-npc-rule]').textContent = rules[state]; lastDecision = state;
        }
        document.querySelector('[data-npc-decision]').textContent = text(`ai2_${state}`);
    }
    function resizeNPC() {
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = 400 * ratio; canvas.height = 190 * ratio;
        if (ctx) ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        readColors(); drawNPC();
    }
    function renderPlay() { play.textContent = text(running ? 'ai2_pause' : 'ai2_play'); play.disabled = reduced.matches || !ctx; }
    function stopNPC() {
        if (frame !== null) cancelAnimationFrame(frame);
        frame = null; previous = null; running = false; renderPlay();
    }
    function tick(now) {
        frame = null;
        if (!running || !visible || document.hidden || root.dataset.perspective !== 'ai') return stopNPC();
        if (previous === null) previous = now;
        if (now - previous >= 1000 / 30) {
            npc.step(Math.min((now - previous) / 1000, .1)); previous = now; drawNPC();
        }
        frame = requestAnimationFrame(tick);
    }
    play.addEventListener('click', () => {
        if (running) return stopNPC();
        if (reduced.matches || !ctx) return;
        running = true; previous = null; renderPlay(); frame = requestAnimationFrame(tick);
    });
    document.querySelector('[data-npc-step]').addEventListener('click', () => {
        stopNPC(); for (let i = 0; i < 6; i++) npc.step(1 / 30); drawNPC();
    });
    function tuneNPC() {
        npc.agent.health = Number(health.value); npc.agent.vision = Number(vision.value);
        document.querySelector('[data-npc-health-value]').textContent = health.value + '%';
        document.querySelector('[data-npc-vision-value]').textContent = vision.value + ' px'; drawNPC();
    }
    [health, vision].forEach(input => input.addEventListener('input', tuneNPC));
    document.querySelector('[data-npc-reset]').addEventListener('click', () => {
        stopNPC(); npc = models.npc(); health.value = 75; vision.value = 140; lastDecision = ''; tuneNPC();
    });
    function moveTarget(event) {
        const rect = canvas.getBoundingClientRect();
        npc.target((event.clientX - rect.left) * 400 / rect.width, (event.clientY - rect.top) * 190 / rect.height); drawNPC();
    }
    stage.addEventListener('pointerdown', event => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        event.preventDefault(); stage.focus({ preventScroll: true }); stage.setPointerCapture(event.pointerId); dragging = true; moveTarget(event);
    });
    stage.addEventListener('pointermove', event => { if (dragging) moveTarget(event); });
    for (const type of ['pointerup','pointercancel','lostpointercapture']) stage.addEventListener(type, () => { dragging = false; });
    stage.addEventListener('keydown', event => {
        const delta = { ArrowLeft: [-10,0], ArrowRight: [10,0], ArrowUp: [0,-10], ArrowDown: [0,10] }[event.key];
        if (!delta) return;
        event.preventDefault(); npc.target(npc.agent.target.x + delta[0], npc.agent.target.y + delta[1]); drawNPC();
    });
    if ('IntersectionObserver' in window) new IntersectionObserver(entries => {
        visible = entries[0].isIntersecting; if (!visible) stopNPC();
    }).observe(stage);
    document.addEventListener('portfolio:perspectivechange', () => { stopNPC(); resizeNPC(); });
    document.addEventListener('portfolio:themechange', resizeNPC);
    document.addEventListener('visibilitychange', () => { if (document.hidden) stopNPC(); });
    window.addEventListener('blur', stopNPC);
    window.addEventListener('resize', resizeNPC, { passive: true });
    reduced.addEventListener('change', stopNPC);

    // Independent component preview: hue, spacing, radius and alignment are real CSS.
    const component = document.querySelector('[data-studio-component]');
    const workspace = document.querySelector('[data-studio-workspace]');
    const sliders = [...document.querySelectorAll('[data-studio-slider]')];
    const wireframe = document.getElementById('studioWireframe');
    const nickname = document.getElementById('studioNickname');
    const feedback = document.querySelector('[data-studio-feedback]');
    const studio = { hue:255, space:20, radius:15, align:'left', view:'design' };
    let testedName = null;
    function toHex(color) {
        return '#' + color.match(/[\d.]+/g).slice(0, 3).map(value => Math.round(Number(value)).toString(16).padStart(2, '0')).join('');
    }
    function renderStudio() {
        const accent = `hsl(${studio.hue} 74% 38%)`;
        workspace.dataset.view = studio.view; component.dataset.align = studio.align;
        component.style.setProperty('--studio-accent', accent);
        component.style.setProperty('--studio-space', studio.space + 'px');
        component.style.setProperty('--studio-radius', studio.radius + 'px');
        const action = component.querySelector('.studio-action');
        const background = toHex(getComputedStyle(action).backgroundColor);
        const ink = models.contrast(background, '#ffffff') >= models.contrast(background, '#000000') ? '#ffffff' : '#000000';
        component.style.setProperty('--studio-ink', ink);
        const actionStyle = getComputedStyle(action);
        const ratio = models.contrast(toHex(actionStyle.color), background);
        document.querySelector('[data-studio-contrast]').textContent = ratio.toFixed(2) + ':1 · ' + (ratio >= 4.5 ? text('ui2_pass') : 'AA —');
        document.querySelector('[data-studio-code]').textContent = `.component {\n  padding: ${studio.space}px;\n  border-radius: ${studio.view === 'wireframe' ? 0 : studio.radius}px;\n  text-align: ${studio.align};\n}\n.button { background: ${studio.view === 'wireframe' ? 'var(--bg-soft)' : accent}; }`;
        sliders.forEach(input => {
            const key = input.dataset.studioSlider;
            document.querySelector(`[data-studio-value="${key}"]`).textContent = studio[key] + (key === 'hue' ? '°' : ' px');
            input.style.setProperty('--range-progress', ((studio[key] - Number(input.min)) / (Number(input.max) - Number(input.min)) * 100) + '%');
        });
        document.querySelectorAll('[data-studio-align]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.studioAlign === studio.align)));
        feedback.hidden = testedName === null;
        if (testedName !== null) feedback.textContent = text('ui3_tested', {name:testedName || text('ui3_visitor')});
    }
    sliders.forEach(input => input.addEventListener('input', () => { studio[input.dataset.studioSlider] = Number(input.value); renderStudio(); }));
    document.querySelectorAll('[data-studio-align]').forEach(button => button.addEventListener('click', () => { studio.align = button.dataset.studioAlign; renderStudio(); }));
    wireframe.addEventListener('change', () => { studio.view = wireframe.checked ? 'wireframe' : 'design'; renderStudio(); });
    component.addEventListener('submit', event => { event.preventDefault(); testedName = nickname.value.trim(); renderStudio(); });
    nickname.addEventListener('input', () => { testedName = null; renderStudio(); });
    document.addEventListener('portfolio:themechange', renderStudio);

    // Git: commits, branch pointers, ancestry and two-parent merges are modeled.
    let git = models.gitGraph(), gitResult = null;
    const branchInput = document.getElementById('gitBranch'), svg = document.querySelector('[data-git-graph]');
    const namespace = 'http://www.w3.org/2000/svg';
    function svgNode(tag, attributes, content) {
        const element = document.createElementNS(namespace, tag);
        Object.entries(attributes).forEach(([name, value]) => element.setAttribute(name, value));
        if (content !== undefined) element.textContent = content; return element;
    }
    function renderGit() {
        const state = git.state(), nodes = [], width = Math.max(400, state.commits.length * 43 + 35);
        svg.setAttribute('viewBox', `0 0 ${width} 190`); svg.style.minWidth = Math.max(320, state.commits.length * 43 + 35) + 'px';
        const point = commit => [28 + commit.id * 43, commit.branch === 'main' ? 65 : 132];
        state.commits.forEach(commit => commit.parents.forEach(parentId => {
            const [x,y] = point(state.commits[parentId]), [nx,ny] = point(commit);
            nodes.push(svgNode('path', { d: `M${x},${y} C${x+20},${y} ${nx-20},${ny} ${nx},${ny}`, class: 'git-edge' + (commit.branch === 'feature' ? ' git-edge-feature' : '') }));
        }));
        state.commits.forEach(commit => {
            const [x,y] = point(commit), head = state.heads[state.active] === commit.id;
            nodes.push(svgNode('circle', { cx:x, cy:y, r:head?7:5, class:'git-node' + (commit.branch==='feature'?' git-node-feature':'') + (head?' git-head':'') }));
            nodes.push(svgNode('text', { x, y:y+23, 'text-anchor':'middle' }, `c${commit.id}`));
        });
        Object.entries(state.heads).forEach(([branch,id]) => {
            const [x,y] = point(state.commits[id]);
            nodes.push(svgNode('text', { x:Math.max(8,x-12), y:y-(branch==='main'?20:34), class:'git-head-label' }, branch));
        });
        svg.replaceChildren(...nodes);
        branchInput.replaceChildren(...Object.keys(state.heads).map(branch => {
            const option = document.createElement('option'); option.value=branch; option.textContent=branch; return option;
        }));
        branchInput.value=state.active;
        document.querySelector('[data-git-head]').textContent='HEAD → '+state.active;
        document.querySelector('[data-git-create]').disabled=state.heads.feature!==undefined;
        document.querySelector('[data-git-merge]').disabled=state.heads.feature===undefined || state.active!=='main';
        document.querySelector('[data-git-commit]').disabled=state.commits.length>=12;
        document.querySelector('[data-git-history]').replaceChildren(...state.commits.map(commit => {
            const item=document.createElement('li');item.textContent=`c${commit.id}: ${commit.branch}; parents: ${commit.parents.map(id=>'c'+id).join(', ') || '—'}`;return item;
        }));
        document.querySelector('[data-git-command]').textContent=gitResult?.command || 'git init';
        const key=gitResult?.kind;
        document.querySelector('[data-git-status]').textContent=state.commits.length>=12?text('git2_limit'):key==='same'?text('git2_same'):key==='need_main'?text('git2_need_main'):gitResult?`${state.active} · c${state.heads[state.active]} · ${key}`:text('git2_ready');
    }
    document.querySelector('[data-git-commit]').addEventListener('click',()=>{gitResult=git.commit();renderGit();});
    document.querySelector('[data-git-create]').addEventListener('click',()=>{gitResult=git.branch();renderGit();});
    document.querySelector('[data-git-merge]').addEventListener('click',()=>{gitResult=git.merge();renderGit();});
    branchInput.addEventListener('change',()=>{gitResult=git.checkout(branchInput.value);renderGit();});
    document.querySelector('[data-git-reset]').addEventListener('click',()=>{git=models.gitGraph();gitResult=null;renderGit();});
    document.addEventListener('portfolio:languagechange',()=>{lastDecision='';drawNPC();renderPlay();renderStudio();renderGit();});
    resizeNPC(); tuneNPC(); renderPlay(); renderStudio(); renderGit();
})();
