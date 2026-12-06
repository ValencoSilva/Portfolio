/* Optional background motion is separate from user-controlled gameplay. */
(() => {
    'use strict';
    const root = document.documentElement;
    const background = document.querySelector('.site-background');
    const button = document.getElementById('backgroundToggle');
    if (!background || !button) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let paused = false;
    try { paused = localStorage.getItem('background-motion') === 'paused'; } catch { /* Optional. */ }
    function update() {
        root.dataset.backgroundMotion = paused || reduced.matches ? 'paused' : 'running';
        const strings = window.PortfolioLocales[root.lang.split('-')[0]] || window.PortfolioLocales.en;
        button.textContent = strings[reduced.matches ? 'bg_reduced' : paused ? 'bg_resume' : 'bg_pause'];
        button.disabled = reduced.matches;
        button.setAttribute('aria-pressed', String(paused || reduced.matches));
        document.dispatchEvent(new CustomEvent('portfolio:backgroundchange'));
    }
    button.addEventListener('click', () => {
        paused = !paused;
        try { localStorage.setItem('background-motion', paused ? 'paused' : 'running'); } catch { /* Optional. */ }
        update();
    });
    reduced.addEventListener('change', update);
    document.addEventListener('portfolio:languagechange', update);
    document.addEventListener('visibilitychange', () => background.classList.toggle('is-suspended', document.hidden));
    update();
})();
