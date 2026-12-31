# Diddlerrr Arcade · Every Repo

One installable launcher for every game, app and repo in the workinmanstrokes and Scofather accounts.
Live once merged into gh-pages: https://workinmanstrokes.github.io/test-builds/play/

- **Play** tab: games and apps open inside the arcade in a full-screen player (Arcade, Restart,
  Favorite and Own tab buttons under the handle at the top). Landscape games turn sideways in full screen.
- **Library** tab: everything A to Z, newest, recently played or most played, by genre, plus settings.
- **Repos** tab: every repo with how it runs today: plays here, Android install, runs on your PC,
  needs a build, code only or empty. Private repos carry a lock and only a short generic note.

## Files
- `catalog.json` is built by `tools/build_catalog.py` (run it from the site root). It joins
  `../arcade/games.json` with the repo list in that script. The app also reads `../arcade/games.json`
  when it opens, so games added to the classic arcade later appear here too.
- `covers/` holds screenshots of each game taken at 412x915.
- `sw.js` is scoped to this folder and only clears caches that start with `diddlerrr-play-`, so it
  never touches another game's cache.
