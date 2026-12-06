/* Apply saved appearance before styles load, including direct file previews. */
(() => {
    try {
        const perspective = localStorage.getItem('portfolio-perspective');
        if (['standard','game','ai','backend','ui','tools'].includes(perspective)) document.documentElement.dataset.perspective = perspective;
        const theme = localStorage.getItem('theme');
        if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
        if (localStorage.getItem('background-motion') === 'paused') document.documentElement.dataset.backgroundMotion = 'paused';
    } catch { /* The default dark theme works without storage. */ }
})();
