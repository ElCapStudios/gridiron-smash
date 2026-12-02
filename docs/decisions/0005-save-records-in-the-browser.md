# 0005: Save records in the browser

Use the browser's `localStorage` instead of a score service. [`game.js`](../../game.js) stores the best football score (`gs_best`) and solo scores for soccer (`gs_soccer_best`) and basketball (`gs_basket_best`). `saveBelt()` stores the highest number of belt fights won in a run (`gs_belt`). A new belt run starts at the first fight.

Players do not need an account. The game does not copy records between browsers or devices. The local server and the live site have separate storage. Clearing site data can erase these records.

Source: [the four sports and their storage keys in `game.js`](https://github.com/ElCapStudios/gridiron-smash/blob/80ec0ba52ee9/game.js).
