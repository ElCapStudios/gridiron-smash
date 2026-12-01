# 0002: Run matches in the browser

Run the game rules, computer players, and 3D view on the player's device. [`game.js`](../../game.js) selects one sport in `startGame()` and updates it in `loop()`. [`index.html`](../../index.html) loads the game without a package install or game build.

Computer players do not need an online service to choose a move. Players need a browser that can draw the WebGL scene. Two players must share one device.

Source: [game files in the first commit](https://github.com/ElCapStudios/gridiron-smash/commit/50114cc15606) and the [maintenance guide](../../AGENTS.md).
