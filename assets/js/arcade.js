/* One playable cabinet, with the matching records alongside it. */
(() => {
    'use strict';
    const arcade = document.querySelector('[data-arcade]');
    if (!arcade) return;
    const navigation = arcade.querySelector('[data-arcade-tabs]');
    if (!navigation) return;
    const tabs = [...navigation.querySelectorAll('[data-arcade-game]')];
    const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
    if (!tabs.length || panels.some(panel => !panel)) return;
    function select(index, focus = false, notify = true) {
        tabs.forEach((tab, position) => {
            const active = position === index;
            tab.setAttribute('aria-selected', String(active));
            tab.tabIndex = active ? 0 : -1;
            panels[position].hidden = !active;
        });
        if (focus) tabs[index].focus();
        if (notify) document.dispatchEvent(new CustomEvent('portfolio:arcadeselect', { detail: { game: tabs[index].dataset.arcadeGame } }));
    }
    navigation.setAttribute('role', 'tablist');
    tabs.forEach((tab, index) => {
        tab.setAttribute('role', 'tab');
        panels[index].setAttribute('role', 'tabpanel');
        panels[index].setAttribute('aria-labelledby', tab.id);
        tab.addEventListener('click', () => select(index));
        tab.addEventListener('keydown', event => {
            let next;
            switch (event.key) {
                case 'ArrowRight': next = (index + 1) % tabs.length; break;
                case 'ArrowLeft': next = (index - 1 + tabs.length) % tabs.length; break;
                case 'Home': next = 0; break;
                case 'End': next = tabs.length - 1; break;
                default: return;
            }
            event.preventDefault();
            select(next, true);
        });
    });
    document.addEventListener('portfolio:gameend', event => {
        const index = tabs.findIndex(tab => tab.dataset.arcadeGame === event.detail.game);
        if (index >= 0) select(index, false, false);
    });
    arcade.classList.add('arcade-enhanced');
    navigation.hidden = false;
    select(0);
})();
