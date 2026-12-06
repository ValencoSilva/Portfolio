/* Progressive category tabs: all projects remain available without JavaScript. */
(() => {
    'use strict';

    const collection = document.querySelector('[data-project-collection]');
    if (!collection) return;
    const navigation = collection.querySelector('[data-project-tabs]');
    const tabs = [...navigation.querySelectorAll('[data-project-tab]')];
    const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
    if (panels.some(panel => !panel)) return;

    function selectTab(index, moveFocus = false) {
        tabs.forEach((tab, position) => {
            const selected = position === index;
            tab.setAttribute('aria-selected', String(selected));
            tab.tabIndex = selected ? 0 : -1;
            panels[position].hidden = !selected;
        });
        if (moveFocus) tabs[index].focus();
    }

    navigation.setAttribute('role', 'tablist');
    tabs.forEach((tab, index) => {
        const panel = panels[index];
        tab.setAttribute('role', 'tab');
        tab.querySelector('[data-project-count]').textContent = panel.querySelectorAll('.projcard').length;
        panel.setAttribute('role', 'tabpanel');
        panel.setAttribute('aria-labelledby', tab.id);
        panel.tabIndex = 0;
        tab.addEventListener('click', () => selectTab(index));
        tab.addEventListener('keydown', event => {
            let next;
            if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
            else if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
            else if (event.key === 'Home') next = 0;
            else if (event.key === 'End') next = tabs.length - 1;
            else return;
            event.preventDefault();
            selectTab(next, true);
        });
    });
    collection.classList.add('projects-enhanced');
    selectTab(0);
    navigation.hidden = false;
})();
