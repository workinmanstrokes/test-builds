# Diddlerrr Arcade · Every Repo

One installable launcher for every game, app and repo in the workinmanstrokes and Scofather accounts.
Live once merged into gh-pages: https://workinmanstrokes.github.io/test-builds/play/

Built for one thumb: the nav, the search bar and every Play button sit in the bottom half of the screen.

- **Play** tab: a swipeable spotlight (jump back in, just updated, a favorite, today's pick), type shortcuts,
  Continue playing, Favorites, New and updated, then a shelf per type. Every cover has its own Play button.
  Games open inside the arcade in a full-screen player (Arcade, Restart, Favorite and Own tab buttons under
  the handle at the top). Landscape games turn sideways in full screen.
- **Library** tab: everything by type (Action, Sports, Fishing, Strategy & RPG, Casual, Casino, Apps), favorites
  or Android APKs, sorted A to Z, newest, recent or top played, as a grid or a list.
- **Search** tab: the search bar sits above the nav and rides above the keyboard; recent searches are kept.
- **Long-press** any game for quick actions: Play, Favorite, Details, Own tab, Source.
- **Spin** (dice button): a slot reel picks a random game for you.
- **Your arcade**: play time (counted only while a game is on screen), streaks and 14 badges, on the Play tab and in its own sheet.
- In a game, the handle at the top shows the menu plus your recent games, so you can switch without going back.
- Search by voice where the browser supports it, and a top hit with its own Play button.
- Settings (gear, top right): full screen, vibration, accent color, stats, clear history.
- **Repos** tab: every repo with how it runs today: plays here, Android install, runs on your PC,
  needs a build, code only or empty. Private repos carry a lock and only a short generic note.

## Files
- `catalog.json` is built by `tools/build_catalog.py` (run it from the site root). It joins
  `../arcade/games.json` with the repo list in that script. The app also reads `../arcade/games.json`
  when it opens, so games added to the classic arcade later appear here too.
- `covers/` holds 480x640 screenshots of each game, taken at 412x915.
- The genre to type mapping lives in `catOf()` in `app.js`; `FIX` there fills in a genre the catalog lacks.
- `sw.js` is scoped to this folder and only clears caches that start with `diddlerrr-play-`, so it
  never touches another game's cache.
