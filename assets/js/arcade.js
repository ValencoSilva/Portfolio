/* Three visible games; shared records live in an optional native modal. */
(() => {
    'use strict';
    const arcade = document.querySelector('[data-arcade]');
    const dialog = document.getElementById('arcadeRecordsDialog');
    if (!arcade || !dialog || typeof dialog.showModal !== 'function') return;
    const triggers = [...document.querySelectorAll('[data-records-open]')];
    const selector = document.getElementById('rankGame');
    const games = ['snake', 'pong', 'dodge'];
    const text = key => (window.PortfolioLocales[document.documentElement.lang.split('-')[0]] || window.PortfolioLocales.en)[key];
    let opener = null, currentGame = selector.value;
    function openRecords(game, trigger) {
        if (!games.includes(game)) return;
        currentGame = game; opener = trigger;
        document.dispatchEvent(new CustomEvent('portfolio:arcadeselect', { detail: { game } }));
        if (!dialog.open) dialog.showModal();
    }
    function renderTrigger(button) {
        const game = button.dataset.recordsOpen;
        if (!games.includes(game)) return;
        const ready = button.dataset.recordReady === 'true';
        const label = button.querySelector('[data-i18n]');
        label.dataset.i18n = ready ? 'arcade_record_ready' : 'arcade_records';
        label.textContent = text(label.dataset.i18n);
        button.classList.toggle('has-record', ready);
        button.setAttribute('aria-label', text('arcade_open_game_records').replace('{game}', text('game_' + game)));
    }
    triggers.forEach(button => {
        button.hidden = false; renderTrigger(button);
        button.addEventListener('click', () => openRecords(button.dataset.recordsOpen === 'current' ? currentGame : button.dataset.recordsOpen, button));
    });
    document.querySelector('[data-records-close]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => { if (opener?.isConnected) opener.focus({ preventScroll: true }); });
    dialog.addEventListener('click', event => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    });
    selector.addEventListener('change', () => { currentGame = selector.value; });
    arcade.querySelectorAll('canvas.minigame').forEach(canvas => canvas.addEventListener('focus', () => { currentGame = canvas.id; }));
    document.addEventListener('portfolio:gameend', event => {
        currentGame = event.detail.game;
        triggers.filter(button => button.dataset.recordsOpen === currentGame).forEach(button => {
            button.dataset.recordReady = 'true'; renderTrigger(button);
        });
    });
    document.addEventListener('portfolio:scoresaved', event => {
        triggers.filter(button => button.dataset.recordsOpen === event.detail.game).forEach(button => {
            button.dataset.recordReady = 'false'; renderTrigger(button);
        });
    });
    document.addEventListener('portfolio:languagechange', () => triggers.forEach(renderTrigger));
})();
