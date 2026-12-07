# Valenco Silva — Portfolio

Portfolio in English, Portuguese and Spanish, built with HTML, CSS and JavaScript.
The static site works directly in a browser. Semantic AI search and shared arcade
records run through the included Node.js service with a persistent SQLite database.

## Preview

For the complete experience, install Node.js 24 or later, then run in this folder:

```sh
npm ci
npm start
```

Visit `http://localhost:8787`. The first launch downloads the multilingual search
model. It runs on the server without a paid API key. See `server/README.md` for
hosting, data storage, model caching and the limits of the casual leaderboard.

For the static experience (technology search and games, without online records):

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
| `assets/css/services.css` | Search and arcade records, both themes and responsive layout |
| `assets/js/services.js` | Search, service availability and score submission interface |
| `assets/js/project-data.js` | Multilingual project catalogue for search and indexing |
| `assets/js/search-core.js` | Technology-based fallback, explicitly separate from AI search |
| `assets/js/service-config.js` | Optional hosted API address; same origin by default |
| `server/index.js` | Local semantic model, SQLite persistence and HTTP API |
| `assets/css/profile.css` | Profile, technology modules, interests and shared SVG icons |
| `assets/css/background.css` | Decorative scene layer and background controls |
| `assets/js/locales.js` | All UI copy in English, Portuguese and Spanish |
| `assets/js/app.js` | Language, theme preferences and section navigation |
| `assets/js/background.js` | Background pause, storage and motion preferences |
| `assets/js/engine-scene.js` | Theme-aware perspective cubes, grid, pointer depth and animation lifecycle |
| `assets/js/theme-init.js` | Apply stored appearance before the first paint |
| `assets/js/gameplay-lab.js` | Movement physics model, live rules and hero controls |
| `assets/js/games.js` | Snake, Pong and Dodge with scoped input and pause controls |
| `assets/js/arcade.js` | Records dialog, focus restoration and completed-round feedback |
| `assets/css/arcade.css` | Three-game grid and records dialog |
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
the chosen game. Three game cards stay visible side by side on desktop and
stack on phones. Records open in a native modal dialog from the section heading
or a game's footer. The dialog selects the matching leaderboard, supports Escape
and backdrop dismissal, and restores focus to its opener. Completing a round
marks its records button as ready without opening a modal automatically.
Canvas colors follow the light/dark theme. Without JavaScript, the game panels
remain visible and records triggers stay hidden. Escape, moving focus away,
leaving the viewport or hiding the tab pauses it. Pointer coordinates account
for the displayed canvas size. The
decorative background respects reduced-motion preferences.

The hero contains a separate movement lab. Click its scene to use A/D, the arrow
keys, Space or W. Buttons support touch and keyboard input. The scene and active
rule remain visible together. Physics settings expand in place. Animation stops
when the player is idle; hidden/offscreen labs suspend their animation loop.

The site uses the Caderno noturno palette (mint, lavender and blue graphite) with
Plus Jakarta Sans and JetBrains Mono. Both light and dark themes use shared
tokens, including the lab canvas. The decorative engine scene can be paused
from the footer and automatically respects reduced-motion preferences.

## Visual perspectives

The About interest cards select Game dev, AI, Backend, UI/UX and Developer
tools. A compact Standard control in the same panel restores the default.
Only the five interactive interest cards remain. Selection
focuses the hero heading and scrolls to its interactive lab; reduced motion
uses an immediate scroll. The hero has no separate selector bar. A first visit starts in Standard;
the chosen perspective is saved locally. Language and light/dark are independent.

Visual worlds: pixel typography and neon edges for Game dev, a green terminal
for Backend, cyan nodes for AI, a pink/violet editorial canvas for UI/UX, and
a blue drafting grid with yellow annotations for Developer tools. Text and
project order remain intact; each mode includes both light and dark palettes.

- Standard composes real array filter/map/sort operations.
- Game dev retains the movement lab with visible physics rules.
- AI is a local NPC state machine: move its target, adjust health/vision and
  inspect patrol, chase and retreat decisions. It is rule-based game AI.
- Backend retains the explicit local request simulation.
- UI/UX previews an independent form component with hue, spacing and radius
  sliders, alignment controls and an optional wireframe checkbox. The submit
  action only shows local feedback; it never opens projects or sends data.
  Button text color adapts to the hue; contrast uses the rendered button colors.
- Developer tools models a Git DAG with branch pointers, fast-forward merges,
  two-parent merges, checkout and a 12-commit bound. It never runs repository commands.

These labs make no network calls or database writes. The existing Cloudflare
project search and public arcade records remain separate. The NPC runs only
after Play, pauses when hidden/offscreen or on a mode change, and offers manual
steps under reduced motion. Backgrounds respect pause and reduced motion.

`assets/css/perspectives.css` contains the variants; `perspectives.js` handles
selection, Standard and Backend; `interest-labs.js` handles the three other labs;
`perspective-models.js` contains the testable computations.

## Tests

With Node.js installed, run the built-in test runner:

```sh
npm test
```

The tests cover translation coverage, links and accessibility references, game
focus, pause and reset behavior, scaled pointer input and frame-rate independence.
They do not submit the contact form or replace visual browser checks.

## Contact and deployment

The contact form retains the existing Formspree endpoint. Deliveries require
that endpoint to remain active. The resume uses a direct local PDF link.

Publish `index.html` and `assets/` to a static host for the basic site. To make
semantic AI search and shared records available publicly, host the Node.js
service on a server with HTTPS and persistent storage. GitHub Pages alone does
not execute this service. Publishing or account creation is a separate step.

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

## Free public hosting

The `cloudflare/` directory includes a Workers AI + D1 deployment that keeps
the frontend on GitHub Pages. It is designed for the Workers Free plan with
daily limits, semantic query caching and an honest technology-search fallback.
See `cloudflare/README.md` for account setup, migrations and connecting the
public API address. No paid plan is required or activated by these files.
Publishing still requires a Cloudflare account and explicit account access.
