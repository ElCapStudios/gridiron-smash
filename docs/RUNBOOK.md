# Game runbook

## Check a release

1. Open [Actions](https://github.com/ElCapStudios/gridiron-smash/actions). Find **pages build and deployment** for the `main` commit you expect. Check that the run succeeded.
2. Open the [live game](https://elcapstudios.github.io/gridiron-smash/). Select **PLAY**, **FOOTBALL**, **1 PLAYER**, then a character.
3. Hold the up arrow. Look for a 3D field, a change in **YARD**, and a falling **TIME** value. Select **MENU**. The match should pause with **RESUME** and **QUIT**. Select **QUIT**. The title screen should return.

With the GitHub CLI, you can read the source setting and recent Pages builds:

```sh
gh api repos/ElCapStudios/gridiron-smash/pages --jq '{html_url, source}'
gh api 'repos/ElCapStudios/gridiron-smash/pages/builds?per_page=5' --jq '.[] | [.created_at, .commit, .status] | @tsv'
```

Expect branch `main` and path `/`. The latest build should show `built` for the expected commit. A successful build does not test a match.

## Find the fault

**Site not found or old game.** Use the full URL, including `/gridiron-smash/`. If the host name does not resolve, try another connection. In [Settings > Pages](https://github.com/ElCapStudios/gridiron-smash/settings/pages), expect **Deploy from a branch**, `main`, `/(root)`. If the source is off or wrong, ask an administrator to restore it. If the run failed, read its first failed step. If it succeeded for the right commit, reload without the browser cache.

**Stuck on LOADING... or COULD NOT LOAD 3D.** Open **Network** in the browser developer tools. Disable the cache and reload. Expect HTTP 200 for the page and both scripts. For HTTP 404, restore the missing file or fix its path in [`index.html`](../index.html). Check the scripts in this order:

1. `vendor/three.min.js`. The library belongs in `vendor/`, not beside `index.html`.
2. `game.js`. Keep both paths relative. `/game.js` points outside the game directory on Pages.

**Scripts load but no field appears, or 3D DID NOT START ON THIS DEVICE.** Read the first error in **Console**. For a WebGL error, try a browser with WebGL enabled. For a script error, follow its file and line number. Use the [code map](ARCHITECTURE.md) to find the match code.

## Check a fix before publication

On the branch with the fix, run these checks from the folder that contains `index.html`:

```sh
python3 -B -m unittest discover -s tests -p 'test_*.py' -v
git diff --check
```

[`tests/test_offline_assets.py`](../tests/test_offline_assets.py) checks script paths, files, and load order. It does not play a match. [`tests/test_game_guards.py`](../tests/test_game_guards.py) keeps known fixes in place.

[`tests/browser/match-checks.cjs`](../tests/browser/match-checks.cjs) starts real matches in headless Chromium. It needs Node and Playwright. Playwright is not part of the game, so install it outside this folder and give its path:

```sh
PLAYWRIGHT_MODULE=/path/to/node_modules/playwright node tests/browser/match-checks.cjs
```

If the checks pass, run `python3 -m http.server 8777 --bind 127.0.0.1` in the same folder. Open <http://127.0.0.1:8777/> and play the affected sport. Stop the server with Ctrl+C. Submit the fix in a pull request.

## Undo a bad release

1. Find the last working commit (`GOOD`) and the first broken commit (`BAD`) in the build history above. Use their IDs in `git log --first-parent --oneline GOOD..BAD`. Find the change to the broken file.
2. Open that change's merged pull request. Select [**Revert**](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/reverting-a-pull-request) to create a new pull request against `main`. If this works, go to step 4.
3. If **Revert** is not available, start a branch from current `main`. Use the bad commit ID for `ID` in the table below. Open a repair pull request. Do not reset or force-push `main`.
4. Check the repair locally. Make sure it keeps later fixes. After review and merge, repeat [Check a release](#check-a-release) for the new commit.

| Commit to undo on the repair branch | Command |
| --- | --- |
| One non-merge commit | `git revert ID` |
| Merge commit | List its parents with `git show -s --format=%P ID`. Use `git revert -m 1 ID` only if the first parent was the previous `main`. If unsure, stop and get a review. |

## Keep the repository public

Anyone should be able to play at the existing link and read the source without signing in. On GitHub Free, making a repository private also [takes its Pages site offline](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility#making-a-repository-private). Do not change visibility to fix a fault. Keep private information and credentials out of all files.
