/* Six visual perspectives. Content, language and light/dark remain independent. */
(() => {
    'use strict';
    const root = document.documentElement;
    const selector = document.querySelector('[data-perspective-selector]');
    if (!selector || !window.PortfolioPerspectiveModels) return;
    const models = window.PortfolioPerspectiveModels;
    const modes = ['standard', 'game', 'ai', 'backend', 'ui', 'tools'];
    const buttons = [...document.querySelectorAll('[data-perspective]')].filter(node => node.tagName === 'BUTTON');
    const panels = [...document.querySelectorAll('[data-demo]')];
    const note = document.querySelector('[data-perspective-note]');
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
        note.hidden = false; note.textContent = text(`mode_${mode}_note`);
        if (announce) status.textContent = text('mode_changed', { mode: text(`mode_${mode}`) });
        try { localStorage.setItem('portfolio-perspective', mode); } catch { /* Optional preference. */ }
        document.dispatchEvent(new CustomEvent('portfolio:perspectivechange', { detail: { mode } }));
        // Existing canvas consumers also need the new palette, independently of theme.
        document.dispatchEvent(new CustomEvent('portfolio:themechange'));
    }
    buttons.forEach(button => button.addEventListener('click', () => {
        select(button.dataset.perspective);
        if (!selector.contains(button)) {
            selector.querySelector(`[data-perspective="${button.dataset.perspective}"]`).focus({ preventScroll: true });
            document.getElementById('home').scrollIntoView({ behavior: reduced.matches ? 'instant' : 'smooth' });
        }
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

    // AI: batch gradient descent for logistic regression. Labels come from visitors.
    let model, samples;
    const plot = document.querySelector('[data-ai-plot]');
    const classInput = document.getElementById('aiClass');
    const cells = Array.from({ length: 30 }, (_, index) => {
        const button = document.createElement('button'); button.type = 'button';
        button.dataset.x = (index % 6) / 5 * 2 - 1;
        button.dataset.y = 1 - Math.floor(index / 6) / 4 * 2;
        button.addEventListener('click', () => {
            const label = Number(classInput.value);
            if (samples.get(index) === label) samples.delete(index); else samples.set(index, label);
            renderAI();
        });
        return button;
    });
    plot.replaceChildren(...cells);
    function resetAI() {
        model = models.classifier();
        samples = new Map([[0, 0], [1, 0], [6, 0], [12, 0], [18, 0], [24, 0], [5, 1], [11, 1], [17, 1], [23, 1], [28, 1], [29, 1]]);
        renderAI();
    }
    const points = () => [...samples].map(([index, label]) => ({ x: Number(cells[index].dataset.x), y: Number(cells[index].dataset.y), label }));
    function renderAI() {
        cells.forEach((cell, index) => {
            const label = samples.get(index), predicted = model.predict(Number(cell.dataset.x), Number(cell.dataset.y));
            cell.textContent = label === undefined ? '' : label ? 'B' : 'A';
            cell.dataset.label = label === undefined ? '' : String(label);
            cell.style.setProperty('--prediction', `${Math.round(predicted * 100)}%`);
            cell.setAttribute('aria-label', text('demo_ai_cell', { x: index % 6 + 1, y: Math.floor(index / 6) + 1, label: label === undefined ? text('demo_ai_empty') : label ? 'B' : 'A' }));
        });
        document.querySelector('[data-ai-epochs]').textContent = model.epochs;
        const accuracy = model.accuracy(points());
        document.querySelector('[data-ai-accuracy]').textContent = accuracy === null ? '—' : Math.round(accuracy * 100) + '%';
        document.querySelector('[data-ai-train]').disabled = samples.size === 0;
    }
    document.querySelector('[data-ai-train]').addEventListener('click', () => { model.train(points()); renderAI(); });
    document.querySelector('[data-ai-reset]').addEventListener('click', resetAI);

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

    // UI/UX: values directly control the rendered component and generated CSS.
    const radius = document.getElementById('demoRadius'), space = document.getElementById('demoSpace');
    const preview = document.querySelector('[data-ui-preview]');
    let arrangement = 'grid', clicked = false;
    function renderUI() {
        preview.style.setProperty('--component-radius', `${radius.value}px`);
        preview.style.setProperty('--component-space', `${space.value}px`);
        preview.dataset.arrangement = arrangement;
        document.getElementById('radiusValue').textContent = `${radius.value}px`;
        document.getElementById('spaceValue').textContent = `${space.value}px`;
        document.querySelector('[data-ui-code]').textContent = `.card {\n  border-radius: ${radius.value}px;\n  padding: ${space.value}px;\n  display: ${arrangement === 'grid' ? 'grid' : 'flex'};\n}`;
        document.querySelector('[data-ui-try]').textContent = text(clicked ? 'demo_ui_clicked' : 'demo_ui_button');
    }
    [radius, space].forEach(input => input.addEventListener('input', renderUI));
    document.querySelectorAll('[data-ui-layout]').forEach(button => button.addEventListener('click', () => {
        arrangement = button.dataset.uiLayout;
        document.querySelectorAll('[data-ui-layout]').forEach(node => node.setAttribute('aria-pressed', String(node === button)));
        renderUI();
    }));
    document.querySelector('[data-ui-try]').addEventListener('click', () => { clicked = !clicked; renderUI(); });

    // Developer tools: JSON.parse and JSON.stringify, never eval or execution.
    const source = document.getElementById('jsonSource');
    const originalJSON = models.formatJSON(source.value).formatted || source.value;
    source.value = originalJSON;
    let jsonResult = null;
    function renderJSON() {
        const message = document.querySelector('[data-json-status]');
        message.textContent = jsonResult ? text(jsonResult.ok ? 'demo_tools_valid' : 'demo_tools_invalid', jsonResult) : text('demo_tools_ready');
        message.dataset.error = String(jsonResult?.ok === false);
        document.querySelectorAll('[data-check]').forEach(node => { node.dataset.state = jsonResult ? jsonResult.ok ? 'done' : 'error' : ''; });
    }
    function runJSON() {
        jsonResult = models.formatJSON(source.value);
        if (jsonResult.ok) source.value = jsonResult.formatted;
        renderJSON();
    }
    document.querySelector('[data-json-run]').addEventListener('click', runJSON);
    document.querySelector('[data-json-break]').addEventListener('click', () => { source.value = originalJSON.slice(0, -1); runJSON(); });
    document.querySelector('[data-json-reset]').addEventListener('click', () => { source.value = originalJSON; jsonResult = null; renderJSON(); });
    source.addEventListener('input', () => { jsonResult = null; renderJSON(); });
    source.addEventListener('keydown', event => {
        if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); runJSON(); }
    });

    document.addEventListener('portfolio:languagechange', () => {
        note.textContent = text(`mode_${mode}_note`);
        renderAI(); renderUI(); renderJSON(); renderRequestStatus();
        if (status.textContent) status.textContent = text('mode_changed', { mode: text(`mode_${mode}`) });
    });
    selector.hidden = false;
    renderPipeline(); resetAI(); renderUI(); renderJSON(); renderRequestStatus();
    select(mode, false);
})();
