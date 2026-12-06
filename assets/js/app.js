/* Language preferences, theme and section navigation. No build step required. */
(() => {
    'use strict';

    const root = document.documentElement;
    const locales = window.PortfolioLocales;
    const languages = Object.keys(locales);
    const themeToggle = document.getElementById('themeToggle');

    // Storage may be unavailable in private browsing or for local file previews.
    function readPreference(key) {
        try { return localStorage.getItem(key); } catch { return null; }
    }

    function savePreference(key, value) {
        try { localStorage.setItem(key, value); } catch { /* Preferences are optional. */ }
    }

    function applyTheme(theme) {
        root.dataset.theme = theme;
        themeToggle.setAttribute('aria-pressed', String(theme === 'light'));
        document.dispatchEvent(new CustomEvent('portfolio:themechange'));
    }

    function applyLanguage(language) {
        const strings = locales[language];
        root.lang = language === 'pt' ? 'pt-BR' : language;
        document.title = strings.page_title;

        document.querySelectorAll('[data-i18n]').forEach(element => {
            const value = strings[element.dataset.i18n];
            if (value !== undefined) element.textContent = value;
        });

        for (const attribute of ['placeholder', 'aria-label', 'alt', 'title']) {
            document.querySelectorAll(`[data-i18n-${attribute}]`).forEach(element => {
                const key = element.getAttribute(`data-i18n-${attribute}`);
                if (strings[key] !== undefined) element.setAttribute(attribute, strings[key]);
            });
        }

        for (const [selector, value] of [
            ['meta[name="description"]', strings.page_description],
            ['meta[property="og:title"]', strings.page_title],
            ['meta[property="og:description"]', strings.page_description],
        ]) {
            document.querySelector(selector)?.setAttribute('content', value);
        }

        document.querySelectorAll('[data-lang]').forEach(button => {
            button.setAttribute('aria-pressed', String(button.dataset.lang === language));
        });
        document.dispatchEvent(new CustomEvent('portfolio:languagechange', { detail: language }));
    }

    const savedTheme = readPreference('theme');
    applyTheme(savedTheme === 'light' || savedTheme === 'dark' ? savedTheme : 'dark');
    themeToggle.addEventListener('click', () => {
        const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
        applyTheme(theme);
        savePreference('theme', theme);
    });

    const preferredLanguage = (navigator.language || 'en').split('-')[0].toLowerCase();
    const savedLanguage = readPreference('lang');
    applyLanguage(languages.includes(savedLanguage) ? savedLanguage :
        languages.includes(preferredLanguage) ? preferredLanguage : 'en');

    document.getElementById('langSwitch').addEventListener('click', event => {
        const button = event.target.closest('button[data-lang]');
        if (!button || !languages.includes(button.dataset.lang)) return;
        applyLanguage(button.dataset.lang);
        savePreference('lang', button.dataset.lang);
    });

    document.getElementById('year').textContent = new Date().getFullYear();

    const header = document.querySelector('.site-header');
    const links = [...document.querySelectorAll('.nav-links a[href^="#"]')];
    const sections = links.map(link => document.querySelector(link.hash));
    let navigationFrame = null;

    // Resolve the active section from all section positions, not only the latest
    // IntersectionObserver entries, which can omit previously visible sections.
    function updateNavigation() {
        navigationFrame = null;
        const offset = header.getBoundingClientRect().height + 32;
        let activeIndex = 0;
        sections.forEach((section, index) => {
            if (section && section.getBoundingClientRect().top <= offset) activeIndex = index;
        });
        if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4) {
            activeIndex = links.length - 1;
        }
        links.forEach((link, index) => {
            const active = index === activeIndex;
            link.classList.toggle('active', active);
            if (active) link.setAttribute('aria-current', 'location');
            else link.removeAttribute('aria-current');
        });
    }

    function queueNavigationUpdate() {
        if (navigationFrame === null) navigationFrame = requestAnimationFrame(updateNavigation);
    }

    function updateHeaderHeight() {
        root.style.setProperty('--header-height', `${Math.ceil(header.getBoundingClientRect().height)}px`);
        queueNavigationUpdate();
    }

    window.addEventListener('scroll', queueNavigationUpdate, { passive: true });
    window.addEventListener('resize', updateHeaderHeight, { passive: true });
    document.addEventListener('portfolio:languagechange', updateHeaderHeight);
    if ('ResizeObserver' in window) new ResizeObserver(updateHeaderHeight).observe(header);
    document.fonts?.ready.then(updateHeaderHeight);
    updateHeaderHeight();
})();
