# Game runbook

## Check a release

1. Open [Actions](https://github.com/ElCapStudios/gridiron-smash/actions). Find **pages build and deployment** for the `main` commit you expect. Check that the run succeeded.
2. Open the [live game](https://elcapstudios.github.io/gridiron-smash/). Select **PLAY**, **FOOTBALL**, **1 PLAYER**, then a character.
3. Hold the up arrow. Look for a 3D field, a change in **YARD**, and a falling **TIME** value. Select **MENU**. The title screen should return.

With the GitHub CLI, you can read the source setting and the latest Pages build:

```sh
gh api repos/ElCapStudios/gridiron-smash/pages --jq '{html_url, source}'
gh api repos/ElCapStudios/gridiron-smash/pages/builds/latest --jq '{commit, status}'
```

Expect branch `main`, path `/`, and status `built` for the expected commit. A successful build does not test a match.

## Find the fault

| Symptom | What to check |
| --- | --- |
| Site not found or old game | Use the full live URL, including `/gridiron-smash/`. If the browser cannot find the host, try another connection. Compare the Pages commit with `main`. If the run failed, read the first failed step. If it succeeded, reload without the browser cache. |
| Stuck on **LOADING...** or **COULD NOT LOAD 3D** | In the browser developer tools, open **Network**, disable the cache, and reload. Expect HTTP 200 for the document and both scripts. For HTTP 404, restore the missing file or fix its path in [`index.html`](../index.html). Load `vendor/three.min.js` before `game.js`. Keep both paths relative. `/game.js` points outside the game directory on Pages. |
| Both scripts load but no field appears | In **Console**, read the first error. For a WebGL error, try a browser with WebGL enabled. For a script error, use its file and line number. See the [code map](ARCHITECTURE.md) for the part that starts the match. |

## Check a fix before publication

From the folder that contains `index.html`, run:

```sh
python3 -m unittest discover -s tests -p 'test_*.py' -v
git diff --check
```

[`tests/test_offline_assets.py`](../tests/test_offline_assets.py) checks local script paths, files, and load order. It does not run the game. [Start the local server](../README.md#run-locally) and play the affected sport. Submit the fix in a pull request.

## Undo a bad release

1. Find the change between the last version that played correctly and the first broken version. Open its merged pull request on GitHub.
2. Select [**Revert**](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/reverting-a-pull-request) to create a new pull request against `main`. If that is not possible, start a branch from current `main`. For a single non-merge commit, use `git revert` with the bad commit ID on that branch. Keep later fixes and open a pull request. Do not reset or force-push `main`.
3. Check the repair locally. Have the revert reviewed before merge. After the approved merge, repeat **Check a release** for the new commit.

## Keep the repository public

Public access at the existing game URL is a project requirement. Do not change repository visibility or the [Pages source](https://github.com/ElCapStudios/gridiron-smash/settings/pages) to fix a fault. Keep private information and credentials out of all files.
