/* Apply saved appearance before styles load, including direct file previews. */
(() => {
    try {
        const theme = localStorage.getItem('theme');
        if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
        if (localStorage.getItem('background-motion') === 'paused') document.documentElement.dataset.backgroundMotion = 'paused';
    } catch { /* The default dark theme works without storage. */ }
})();
