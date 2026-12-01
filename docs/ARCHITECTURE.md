# How the game works

GitHub Pages sends files to the browser. The browser runs the match. There is no game server or game build step. For release checks, use the [runbook](RUNBOOK.md).

```mermaid
flowchart TD
    M["main: repository root"] -->|GitHub Pages publishes| P["Public site: /gridiron-smash/"]
    P --> H["Browser opens index.html"]
    H -->|1. Load graphics library| T["vendor/three.min.js"]
    H -->|2. Load game| G["game.js"]
    T -->|Provides THREE| G
    G -->|Draw each frame| V["3D view"]
    G -->|Save scores and belt record| S["Browser storage"]
```

## Where to make a change

| Change | Start here |
| --- | --- |
| Menus, buttons, or layout | [`index.html`](../index.html) defines the screens and styles. `wire()` in [`game.js`](../game.js) connects the buttons to the game. |
| Movement or touch controls | In `game.js`, `axisP1()` and `axisP2()` read movement. `initTouch()` maps touch buttons to the same actions as the keyboard. |
| Rules, scoring, or computer players | Find the sport in `game.js`: `Football()`, `Wrestle()`, `Soccer()`, or `Basket()`. `startGame()` selects one. |
| A blank field or a match that stops | `boot()` in `game.js` sets up the 3D view and menus. `loop()` updates the active match and draws its scene. `toMenu()` and `finish()` release the match. |
| A missing record | `game.js` uses `localStorage` for best scores and the best belt run. It does not save a match in progress. |

## Why it works this way

- [0001: Record architecture decisions](decisions/0001-record-architecture-decisions.md)
- [0002: Run matches in the browser](decisions/0002-run-matches-in-the-browser.md)
- [0003: Keep Three.js with the game](decisions/0003-keep-three-js-with-the-game.md)
- [0004: Publish the root of main](decisions/0004-publish-the-root-of-main.md)
- [0005: Save records in the browser](decisions/0005-save-records-in-the-browser.md)
