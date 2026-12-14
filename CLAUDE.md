# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

"Mapa Mental Bíblico": a browser-only mind-map editor and presenter for Bible study. `index.html` holds the markup; styles are in `css/styles.css` and the code in `js/`. No dependencies, build step, linter, or test suite.

`prototipo.html` is the original single-file proof of concept. Features go into the main app.

## Running

Open `index.html` directly, or serve it:

```bash
python3 -m http.server 8000
```

`localStorage` is per origin, so maps saved under `file://` and under `localhost` are separate. Changes are verified by hand in a browser.

## Conventions

- The CSS and JS links in `index.html` carry `?v=YYYYMMDD`; change it on every publish, or browsers mix cached files with the new page. The site is GitHub Pages served from `main`.
- UI text, toasts and commit messages are in Portuguese (commit messages are written without accents).
- The scripts are classic `<script>` tags sharing one global scope, not ES modules, so the app keeps working from `file://`. Shared variables are declared in `js/config.js`; `js/main.js` wires most listeners and boots, so it loads last.
- The code is ES5-style: `'use strict'`, `var`, `function` expressions. `Promise`, `Map`/`WeakMap` and `DecompressionStream` are used where needed.
- ZIP writing (`makeZip`, `crc32`) and reading (`extractZipEntries`) are hand-written; there are no libraries to import.
- The only network call is the dictionary lookup (`api.dicionario-aberto.net`).

## Architecture

### Presentation and visibility

`el.hidden` and `el.order` are saved with the map (`visibility.js`). While editing, hidden cards stay on screen faded; presentation mode (`present.js`) shows only `presentation.visible`. Use `isShown` for what is on screen, and `el.hidden` for what exports leave out. The presentation camera is never saved: `saveNow` writes `persistableState()`. A capture-phase `keydown` listener on `window` swallows all keys while presenting.

### Collapse and close branch

`collapse.js`: `el.collapsed` shrinks a card to one line (lines then attach to the card edge); `el.branchClosed` hides everything reachable from the card through `from` → `to` connections. Read them through `isCollapsed` / `isBranchClosed`, which return temporary copies while presenting, and use `isExported` for PNG/PDF. `css/theme.css` overrides `styles.css`.

### Touch

`touch.js` handles coarse pointers: the selection bar is driven by `selectionchange` (not `mouseup`) and docked above the virtual keyboard, and pan/pinch on the background call `preventDefault` on touch events (not `touch-action` on `#viewport`, which would block scrolling inside cards).

### Mind-map look

`mindmap.js` derives branch colors and central topics from the connections (nothing is stored) and applies them to card borders; `redrawConnections` and `drawExportConnections` use the same colors. `.element-head` floats above the card and is not part of its box, so it is not drawn in PNG/PDF.

### Undo/redo

`history.js` keeps per-tab JSON snapshots of elements and connections, in memory only, recorded from `saveNow`. Saving is debounced, so call `checkpointHistory()` before a destructive action.

### State and DOM

`state = { elements, connections, view }` holds the active tab only. `domById` maps each element id to its DOM record (`wrap`, `head`, `body`).

There is no general re-render: handlers mutate `state` and the DOM together, then call whichever of `scheduleSave`, `redrawConnections` and `refreshConnList` apply. A full rebuild happens only through `applyMapData` (load, import, tab switch, clear).

Card bodies are `contentEditable`, so the DOM is the source of truth while typing. `syncTextNow` / `syncAllTexts` copy it back into `el.text` (plain `textContent`) and `el.html`. Call `syncAllTexts` before anything that saves, exports or leaves the tab. Stored or imported HTML passes through `sanitizeHtml` in `createElementEl`.

### Coordinates

Elements are positioned in world coordinates inside `#world`, which gets the pan/zoom CSS transform. `#overlay` (the SVG with connection lines) is a fixed, screen-space layer, so lines are computed from `getBoundingClientRect` and must be redrawn after anything moves, resizes, zooms or reflows.

### Text anchors

A connection endpoint is `{ elementId }` (whole card) or `{ elementId, start, end, text }`, where the offsets index into the body's `textContent`. After edits, `validateAnchor` marks each endpoint `ok`, `shifted` (the text occurs exactly once elsewhere, so offsets are moved) or `broken` (shown as "revisar", dashed orange). Anything that changes what counts as `textContent` affects every saved anchor; this is why Enter and paste insert plain `\n` text nodes instead of letting the browser create blocks.

Anchored words are also wrapped in a styled `<span data-ref-mark>` inside the card HTML (`ensureReferenceStyle`).

### Persistence

All in `localStorage`:

- `bm:tabs:v1`: tab registry and active tab (up to `MAX_TABS`)
- `bm:tab:<id>`: one map per tab
- `bm:poc:state`: the prototype's key, still used by the tab flagged `legacy`, so always resolve keys with `mapKeyForTab` / `currentMapKey`
- `bm:ui:v1`: panel and line visibility

Pasted images are downscaled and stored as data URLs inside card HTML, so the storage quota is a real limit.

### Export

PNG and PDF do not screenshot the DOM: `renderMapToCanvas` redraws the map on a canvas (`drawExportElement`, `drawExportRichText`, `drawExportImages`, `drawExportConnections`). A visual change to cards or lines has to be made there too. PDF goes through the browser print dialog in a popup.

JSON export is the active tab's `state`. ZIP export is `manifest.json` plus one JSON per tab; ZIP import adds tabs, while JSON import replaces the current one.
