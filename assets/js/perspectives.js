/* Six visual perspectives. Content, language and light/dark remain independent. */
(() => {
    'use strict';
    const root = document.documentElement;
    const selector = document.querySelector('[data-perspective-selector]');
    if (!selector || !window.PortfolioPerspectiveModels) return;
    const models = window.PortfolioPerspectiveModels;
    const modes = ['standard', 'game', 'ai', 'backend', 'ui', 'tools'];
    const buttons = [...selector.querySelectorAll('button[data-perspective]')];
    const panels = [...document.querySelectorAll('[data-demo]')];
    const status = document.getElementById('perspectiveStatus');
    const text = (key, values = {}) => Object.entries(values).reduce((value, [name, replacement]) => value.replaceAll(`{${name}}`, replacement),
        (window.PortfolioLocales[root.lang.split('-')[0]] || window.PortfolioLocales.en)[key] || key);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let mode = modes.includes(root.dataset.perspective) ? root.dataset.perspective : 'standard';
    let requestTimer = null, requestVersion = 0;

    function stopRequest() {
        requestVersion++;
        const pending = requestTimer !== null;
        clearTimeout(requestTimer); requestTimer = null;
        document.querySelector('[data-request-send]').disabled = false;
        if (pending) {
            stageNodes.forEach(node => { node.dataset.state = 'waiting'; });
            document.querySelector('[data-response-body]').textContent = '{ "ready": true }';
            document.querySelector('[data-response-code]').textContent = '—';
        }
    }
    function select(next, announce = true) {
        if (!modes.includes(next)) return;
        stopRequest();
        mode = next;
        root.dataset.perspective = mode;
        panels.forEach(panel => { panel.hidden = panel.dataset.demo !== mode; });
        if (mode === 'backend') {
            document.querySelector('[data-response-body]').textContent = JSON.stringify(response?.body || { ready: true }, null, 2);
            document.querySelector('[data-response-code]').textContent = response?.code || '—';
        }
        buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.perspective === mode)));
        if (announce) status.textContent = text('mode_changed', { mode: text(`mode_${mode}`) });
        try { localStorage.setItem('portfolio-perspective', mode); } catch { /* Optional preference. */ }
        document.dispatchEvent(new CustomEvent('portfolio:perspectivechange', { detail: { mode } }));
        // Existing canvas consumers also need the new palette, independently of theme.
        document.dispatchEvent(new CustomEvent('portfolio:themechange'));
    }
    buttons.forEach(button => button.addEventListener('click', () => {
        select(button.dataset.perspective);
        document.getElementById('heroTitle').focus({ preventScroll: true });
        document.getElementById('home').scrollIntoView({ behavior: reduced.matches ? 'auto' : 'smooth', block: 'start' });
    }));

    // Standard: compose actual array operations, in the order shown by the code.
    let values = [8, 3, 12, 5, 2, 9];
    const operations = { filter: false, map: false, sort: false };
    function chips(container, items) {
        container.replaceChildren(...items.map(value => {
            const chip = document.createElement('span'); chip.textContent = value; return chip;
        }));
        if (!items.length) container.textContent = '[]';
    }
    function renderPipeline() {
        chips(document.querySelector('[data-pipeline-input]'), values);
        chips(document.querySelector('[data-pipeline-output]'), models.transform(values, operations));
        document.querySelector('[data-pipeline-code]').textContent = 'const result = input' +
            (operations.filter ? '\n  .filter(n => n > 5)' : '') +
            (operations.map ? '\n  .map(n => n * 2)' : '') +
            (operations.sort ? '\n  .toSorted((a, b) => a - b)' : '') + ';';
    }
    document.querySelectorAll('[data-operation]').forEach(button => button.addEventListener('click', () => {
        const key = button.dataset.operation;
        operations[key] = !operations[key];
        button.setAttribute('aria-pressed', String(operations[key])); renderPipeline();
    }));
    document.querySelector('[data-pipeline-shuffle]').addEventListener('click', () => {
        values = Array.from({ length: 6 }, () => Math.floor(Math.random() * 19) + 1); renderPipeline();
    });

    // Backend: route, controller and repository execute locally; stages explain the trace.
    const routeInput = document.getElementById('demoRoute');
    const stageNodes = [...document.querySelectorAll('.request-stages li')];
    let response = null;
    function renderRequestStatus() {
        document.querySelector('[data-request-status]').textContent = response ? text('demo_backend_done', { code: response.code }) : text('demo_backend_ready');
    }
    function sendRequest() {
        stopRequest(); const version = requestVersion;
        const result = models.route(routeInput.value, window.PortfolioProjects || []);
        response = null; renderRequestStatus();
        document.querySelector('[data-request-send]').disabled = true;
        document.querySelector('[data-response-body]').textContent = '{ … }';
        document.querySelector('[data-response-code]').textContent = '…';
        stageNodes.forEach(node => { node.dataset.state = 'waiting'; });
        let step = 0;
        function advance() {
            if (version !== requestVersion || mode !== 'backend' || document.hidden) return;
            if (step > 0) stageNodes[result.trace[step - 1]].dataset.state = 'done';
            if (step < result.trace.length) {
                stageNodes[result.trace[step++]].dataset.state = 'active';
                if (reduced.matches) advance(); else requestTimer = setTimeout(advance, 180);
            } else {
                response = result;
                document.querySelector('[data-response-body]').textContent = JSON.stringify(result.body, null, 2);
                document.querySelector('[data-response-code]').textContent = result.code;
                document.querySelector('[data-response-code]').dataset.error = String(result.code >= 400);
                document.querySelector('[data-request-send]').disabled = false;
                renderRequestStatus(); requestTimer = null;
            }
        }
        advance();
    }
    document.querySelector('[data-request-send]').addEventListener('click', sendRequest);
    routeInput.addEventListener('change', () => {
        stopRequest(); response = null; renderRequestStatus();
        stageNodes.forEach(node => { node.dataset.state = 'waiting'; });
        document.querySelector('[data-response-body]').textContent = '{ "ready": true }';
        document.querySelector('[data-response-code]').textContent = '—';
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden) stopRequest(); });

    document.addEventListener('portfolio:languagechange', () => {
        renderRequestStatus();
        if (status.textContent) status.textContent = text('mode_changed', { mode: text(`mode_${mode}`) });
    });
    buttons.forEach(button => { button.disabled = false; button.hidden = false; });
    selector.hidden = false;
    renderPipeline(); renderRequestStatus();
    select(mode, false);
})();
