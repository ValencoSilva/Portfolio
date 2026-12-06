# Valenco Silva — Portfolio

Static portfolio in English, Portuguese and Spanish, built with HTML, CSS and
JavaScript. No package installation or build step is required.

## Preview

Open `index.html` directly in a browser, or serve this directory with any static
HTTP server. For example, with Python installed:

```sh
python -m http.server 8000
```

Then visit `http://localhost:8000`.

## Files

| File | Responsibility |
| --- | --- |
| `index.html` | Semantic page structure and English fallback content |
| `assets/css/styles.css` | Design tokens, components, themes and responsive layouts |
| `assets/css/gameplay-lab.css` | Compact notebook layout with simultaneous scene and live code |
| `assets/css/projects.css` | Project cards, category tabs and motion preferences |
| `assets/js/projects.js` | Accessible category switching with keyboard navigation |
| `assets/css/profile.css` | Profile, technology modules, interests and shared SVG icons |
| `assets/css/background.css` | Decorative scene layer and background controls |
| `assets/js/locales.js` | All UI copy in English, Portuguese and Spanish |
| `assets/js/app.js` | Language, theme preferences and section navigation |
| `assets/js/background.js` | Background pause, storage and motion preferences |
| `assets/js/engine-scene.js` | Theme-aware perspective cubes, grid, pointer depth and animation lifecycle |
| `assets/js/theme-init.js` | Apply stored appearance before the first paint |
| `assets/js/gameplay-lab.js` | Movement physics model, live rules and hero controls |
| `assets/js/games.js` | Snake, Pong and Dodge with scoped input and pause controls |
| `assets/projects/` | Project screenshots |
| `assets/ValencoGuelereESilvaResume.pdf` | Downloadable resume |

## Editing content

- Keep translation keys present in all three dictionaries in `locales.js`.
- Use `data-i18n="key"` for text. Translate only a dedicated text element when
  the surrounding element contains icons or other markup.
- Attributes use `data-i18n-placeholder`, `data-i18n-aria-label`,
  `data-i18n-alt` or `data-i18n-title`.
- Keep the English HTML fallback synchronized with the English dictionary.
- Update project links, images and section order in `index.html`. Match the
  navigation order to the section order.
- Change shared colors and typography in the CSS tokens at the top of the file.

## Behavior and accessibility

Language and theme preferences are stored locally when browser storage is
available. The page works without storage; English content and all project,
contact and resume links remain available without JavaScript.

The navigation stays at the top and reflects the current section. A skip link,
visible keyboard focus, explicit form labels and keyboard-accessible language
buttons are included.

Games receive keyboard input only while their canvas has focus. Start focuses
the chosen game. Escape, moving focus away, leaving the viewport or hiding the
tab pauses it. Pointer coordinates account for the displayed canvas size. The
decorative background respects reduced-motion preferences.

The hero contains a separate movement lab. Click its scene to use A/D, the arrow
keys, Space or W. Buttons support touch and keyboard input. The scene and active
rule remain visible together. Physics settings expand in place. Animation stops
when the player is idle; hidden/offscreen labs suspend their animation loop.

The site uses the Caderno noturno palette (mint, lavender and blue graphite) with
Plus Jakarta Sans and JetBrains Mono. Both light and dark themes use shared
tokens, including the lab canvas. The decorative engine scene can be paused
from the footer and automatically respects reduced-motion preferences.

## Tests

With Node.js installed, run the built-in test runner:

```sh
node --test tests/*.test.cjs
```

The tests cover translation coverage, links and accessibility references, game
focus, pause and reset behavior, scaled pointer input and frame-rate independence.
They do not submit the contact form or replace visual browser checks.

## Contact and deployment

The contact form retains the existing Formspree endpoint. Deliveries require
that endpoint to remain active. The resume uses a direct local PDF link.

Publish the entire directory, including `assets/`, to a static host. No
framework, bundler or server-side application is required.

## Adding other projects

In `index.html`, find `id="project-panel-other"`. Replace the `.project-empty`
block with a `.projgrid` containing `.projcard` articles, using an existing card
as a template. Use real project titles, descriptions, images and links; keep
translated text in all three dictionaries in `assets/js/locales.js`. The tab's
count is calculated from its articles automatically. There is no upload form or
admin login; this portfolio is edited in its source files.

Category tabs support Left/Right, Home and End. Without JavaScript, every
category remains visible. Category transitions respect reduced-motion settings.

The engine background uses a canvas behind the page, with perspective cubes at
its margins and a faint floor grid. Animation draws at most 30 frames per second,
uses a capped pixel density, and stops its animation loop while paused, hidden
or under reduced-motion preferences. Fine pointers add a small depth offset;
touch input remains available to the page. Narrow screens show fewer objects.
Existing background pause preferences remain saved across visits.
