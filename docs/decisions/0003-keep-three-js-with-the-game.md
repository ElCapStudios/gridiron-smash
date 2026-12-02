# 0003: Keep Three.js with the game

[`index.html`](../../index.html) loads [`vendor/three.min.js`](../../vendor/three.min.js) before [`game.js`](../../game.js). The local copy of Three.js is revision 128 with an MIT license. The game can use it without contacting another script host.

An upgrade requires a change to the copy in `vendor/`. Keep its license notice. The [offline asset tests](../../tests/test_offline_assets.py) check the paths and order, not the graphics. Play a match after a library change.

History: [initial library and game](https://github.com/ElCapStudios/gridiron-smash/commit/50114cc15606), [addition of the offline checks](https://github.com/ElCapStudios/gridiron-smash/commit/cc52f6168a6a).
