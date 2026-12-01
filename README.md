# Gridiron Smash

[Play Gridiron Smash](https://elcapstudios.github.io/gridiron-smash/). Choose one of four 3D sports. Play alone or share a keyboard or touch screen with a second player.

## How to play

Select **PLAY**, a sport, and the number of players. Pick a character for each player. In solo wrestling, first choose **BELT RUN** for five fights in order or **PICK A RIVAL** for one fight.

| Sport | Goal | Space | E |
| --- | --- | --- | --- |
| Football | Carry the ball to the blue end zone. | Spin. After a touchdown, press Space when the white line reaches the green part of the kick meter. | Throw to a teammate. |
| Wrestling | Knock out your rival. | Punch. | Slam. |
| Soccer | Run to the ball and shoot past the goalkeeper. | Shoot. | Big kick. |
| Basketball | Dunk for two points or make a long shot for three. | Shoot, or dunk from the gold ring. | Big shot. |

Player 1 moves with the arrow keys or W A S D. Player 2 moves with I J K L and uses G and H in place of Space and E. In football, player 2 tackles with G and has no special move. To sprint in football, soccer, or basketball, hold Shift (player 1) or U (player 2).

On a touch screen, turn the device sideways. Drag to steer and tap the buttons to act. Tap **RUN** to switch sprint on or off. See **HOW TO PLAY** on the title screen. The controls are in [`index.html`](index.html) and [`game.js`](game.js).

## Run locally

Use Python 3 and a browser with WebGL support for 3D graphics. There is no game build or package install. If you do not have the files, get a copy with Git:

```sh
git clone https://github.com/ElCapStudios/gridiron-smash.git
cd gridiron-smash
```

In the folder that contains `index.html`, start the server:

```sh
python3 -m http.server 8777 --bind 127.0.0.1
```

Open <http://127.0.0.1:8777/>. Press Ctrl+C in the terminal to stop the server.

## Publish and check the live game

[GitHub Pages](https://github.com/ElCapStudios/gridiron-smash/settings/pages) publishes from the root of `main`, not from `docs/`. A merge to `main` starts the Pages site build. GitHub then publishes the files. No manual upload is needed.

On the [live page](https://elcapstudios.github.io/gridiron-smash/), select **PLAY**, **FOOTBALL**, **1 PLAYER**, then a character. Hold the up arrow. The player should move and **TIME** should count down.

Use the [architecture and decision records](docs/ARCHITECTURE.md) to find the code. Use the [runbook](docs/RUNBOOK.md) to check a release, fix a fault, or undo a change.
