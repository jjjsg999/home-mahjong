# 何家雀王大賽: working notes

Hong Kong mahjong for four people on four phones. The rules are agreed in `docs/RULES.md`: do not change them without asking.

## Shape of the code
- `public/js/rules.js`: tiles, faan and payment. `public/js/table.js`: one table as plain JSON (deal, claims, 包牌, dealer). `src/room.js`: seats, host, drops, nudge, clock. None of these has browser or Cloudflare code, so Node can test them.
- `src/worker.js`: the thin Cloudflare part. It saves the room after every change, then sends, and sleeps between messages (WebSocket hibernation).
- **A group's own table.** `#g.<key>` is a permanent table for one group: the first person in opens it, the rest join, no code. `#g.<key>.<number>` goes straight in as that person. J Games Library (`jjjsg999/j-games-library`) sends people here that way and asks the `Library` entrypoint in `src/worker.js` who is there; that entrypoint has no public address. The table is the object named `group:<hash of the key>` (`public/js/group.js`), and its room has the code `@`. New names come from the library through `sync`, with their numbers. **The library depends on this game, never the other way round:** nothing here may call it or wait for it, and this side guards itself (at most 40 names, none ever changed or removed). Test: `tests/phones.py` in the library's repository.
- **Friends at that table.** Its QR code and shared link are `#j.<room>.<pass>`: a way in for this sitting only, never the key. The pass is made when the table is opened and dies when it empties. The server checks a key against the table's own address (`belongs` in `src/worker.js`), so only the real key opens the table or counts as one of the group. No QR code or shared link may ever hold a group's key: the key opens the record. Test: `tests/browser/release.py`.
- **Letting a table go.** When every person has been offline for an hour (`RELEASE` in `src/room.js`), counted from the last to go, the table is cleared, whatever it was doing. A match that was on is put away (next point). A phone that wakes later goes to the front page. `gone` is saved, so the hour runs on while the server sleeps. `tidy` clears a group's own table sooner in the waiting room and after the final scores.
- **留局** (`docs/SAVED.md`): a match that everybody left goes to the group's record whole (`store()` in `src/room.js`, the table `stopped` in `src/family.js`) and can be continued for 10 days. Unfinished matches count for points and numbers, never for places. `stopped.data` holds hidden tiles: it may only go to a table through `lend()`, never into anything a phone can read. Tests: `tests/unit/saved.test.mjs`, `tests/browser/savedlive.py`.
- **Room for the record** (`docs/SPACE.md`): `short()` in `src/family.js` is what 雀王榜, 習慣 and 個人設定 read, never the whole history (Cloudflare counts rows read); `tidy()` clears the moves of the least used matches between 80% and 70% of 1 GB, never results or finished reviews. Anything about storage must be tested in Cloudflare's runtime (`wrangler dev`), not only in Node. Tests: `tests/unit/space.test.mjs`, `tests/browser/spacepages.py`, `tests/browser/spacelive.py`.
- **The spreadsheet**: `public/js/sheet.js`. No tiles and no moves may go into it.
- `public/`: the page, served as it is, with no build step. `js/app.js` draws and sends; `js/net.js` is the connection; `js/sound.js` makes the pool-ball sound in code; every word is in `js/text.js` in both languages.
- **Only `view(table, seat)` may leave the server.** It hides the wall and the other hands.
- `public/js/table.js`, `record.js` and `standin.js` are shared: the server runs them (through the small files of the same name in `src/`) and so do the phones, for 賽後檢討. A phone still never gets a hidden tile during a hand.
- `public/js/record.js`: what is kept of a hand, in two tiers, and `replay()`. `src/family.js`: one family's names, settings and matches in SQL. It lives in the same Durable Object class as the tables, under the name `family:<key>`, and is never cleared.
- **Computers fill in for people** (`docs/STAND-INS.md`). `public/js/standin.js` has the two levels; both get only `view()`. In `src/room.js` a seat has `bot` (a computer's own) or `rest` ('self': a break they asked for, 'host': the host let a computer play for someone who dropped). `people`, `enter`, `exit`, `tally` and `results` keep whose points are whose. Computers never play without a person at the table (`alone`). Tests: `tests/unit/standin.test.mjs`, the stress test in `room.test.mjs`, `tests/browser/standins.py`.
- **雀王榜** (`docs/BOARD.md`): `public/js/board.js` has the rules, `public/js/pages.js` the pages. The guide on the page explains the rules to the players: change it together with them. Tests: `tests/unit/board.test.mjs`, `tests/browser/boardpages.py` (every screen size), `tests/browser/boardlive.py` (real matches).
- **賽後檢討** (`docs/REVIEW.md`): `public/js/judge.js` judges a recorded match on a phone, `judge-worker.js` runs it in the background, `public/js/review.js` has the pages and `T.*.r` in `text.js` the words. Phones hand finished reviews in; `sound()` checks them on the server and the first one stays. Changed how it judges? Raise `JUDGE`, and run `tools/review/study.mjs` before believing it. Nothing may be judged or shown during a match. Tests: `tests/unit/judge.test.mjs`, `tests/browser/reviewpages.py`, `tests/browser/reviewlive.py`.
- New pages share one style sheet with the table: a short class name that is already in use changes the old screens (it has happened several times). Search `style.css` before naming one.
- Changing how the strong level judges? Play it against the easy one over thousands of hands before believing it is better: single matches are mostly luck.

## Fixed
- Traditional Chinese is the default. Every new line needs both languages. After adding Chinese shown in the Kai font (titles, buttons, tags), run `tools/kai.py`, which adds the missing characters to `public/fonts/kai.woff2`.
- Own artwork only: nothing copied from other mahjong apps.
- The repository is public: no keys, tokens or private data. **Real family names and the family link never go in here**, not in code, tests, notes or commit messages. They live only in Cloudflare.
- Two tiers of record. Basic results are always kept. The move-by-move detail is collected only while someone at the table has turned on 記錄每一步 (the waiting room, the ☰ menu or 個人設定; each person is asked once, in the waiting room); without that, no wall and no moves are stored. Thinking time is kept only for people who turned it on. Because one switch keeps all four people's tiles, everyone at the table is told who has it on and whether this hand is being recorded (`live` in the room message). Test: `tests/browser/recording.py`.
- 包牌 is only about a self-draw (corrected by the family after their first playtest). Off a throw, the thrower pays, always.
- If a rule change means old hands would no longer replay, raise `RECORD` in `public/js/record.js` and keep the old way of reading them.
- Layout must pass `python3 tests/browser/devices.py`: phones, foldables, Galaxy Tab, iPad and laptop.
- `main` is the live game: Cloudflare publishes every push. Run the tests first. Never change the Worker's name or the migrations in `wrangler.jsonc`.
- **Backups** are branches named `backup-<date>-...`; never move or delete one. Make a new one of `main` before each bigger update. Saved rooms, matches put away (up to 10 days old) and the record must stay readable by the newest backup and by the next version, so add fields, don't change them.
- If messages between phone and server change shape, raise `VERSION` in both `src/room.js` and `public/js/net.js`; old pages then reload themselves.

## Later
See `docs/ROADMAP.md`.
- More voices for the calls (male, female, young, older): needs recorded or generated clips.

## Learned
- A publish restarts the server. Tables are saved and phones reconnect by themselves, but avoid publishing in the middle of family games.
- A hidden iPhone page is frozen, so the phone says "away" as it leaves; other silence is noticed after about 20 seconds.
