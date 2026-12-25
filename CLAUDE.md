# 何家雀王大賽: working notes

Hong Kong mahjong for four people on four phones. The rules are agreed in `docs/RULES.md`: do not change them without asking.

## Shape of the code
- `public/js/rules.js`: tiles, faan and payment. `src/table.js`: one table as plain JSON (deal, claims, 包牌, dealer). `src/room.js`: seats, host, drops, nudge, clock. None of these has browser or Cloudflare code, so Node can test them.
- `src/worker.js`: the thin Cloudflare part. It saves the room after every change, then sends, and sleeps between messages (WebSocket hibernation).
- **A group's own table.** `#g.<key>` is a permanent table for one group: the first person in opens it, the rest join, no code. `#g.<key>.<number>` goes straight in as that person. J Games Library (`jjjsg999/j-games-library`) sends people here that way and asks the `Library` entrypoint in `src/worker.js` who is there; that entrypoint has no public address. The table is the object named `group:<hash of the key>` (`public/js/group.js`), and its room has the code `@`. New names come from the library through `sync`, with their numbers. **The library depends on this game, never the other way round:** nothing here may call it or wait for it, and this side guards itself (at most 40 names, none ever changed or removed). Test: `tests/phones.py` in the library's repository.
- `public/`: the page, served as it is, with no build step. `js/app.js` draws and sends; `js/net.js` is the connection; `js/sound.js` makes the pool-ball sound in code; every word is in `js/text.js` in both languages.
- **Only `view(table, seat)` may leave the server.** It hides the wall and the other hands.
- `src/record.js`: what is kept of a hand, in two tiers, and `replay()`. `src/family.js`: one family's names, settings and matches in SQL. It lives in the same Durable Object class as the tables, under the name `family:<key>`, and is never cleared.
- `src/standin.js` fills empty seats so one person can try the game. It is not meant to play well.

## Fixed
- Traditional Chinese is the default. Every new line needs both languages. After adding Chinese shown in the Kai font (titles, buttons, tags), rebuild `public/fonts/kai.woff2` from LXGW WenKai TC Bold.
- Own artwork only: nothing copied from other mahjong apps.
- The repository is public: no keys, tokens or private data. **Real family names and the family link never go in here**, not in code, tests, notes or commit messages. They live only in Cloudflare.
- Two tiers of record. Basic results are always kept. The move-by-move detail is collected only while someone at the table has turned on 教練紀錄 in their own settings; without that, no wall and no moves are stored. Thinking time is kept only for people who turned it on.
- If a rule change means old hands would no longer replay, raise `RECORD` in `src/record.js` and keep the old way of reading them.
- Layout must pass `python3 tests/browser/devices.py`: phones, foldables, Galaxy Tab, iPad and laptop.
- `main` is the live game: Cloudflare publishes every push. Run the tests first. Never change the Worker's name or the migrations in `wrangler.jsonc`.
- If messages between phone and server change shape, raise `VERSION` in both `src/room.js` and `public/js/net.js`; old pages then reload themselves.

## Later
See `docs/ROADMAP.md`.
- More voices for the calls (male, female, young, older): needs recorded or generated clips.

## Learned
- A publish restarts the server. Tables are saved and phones reconnect by themselves, but avoid publishing in the middle of family games.
- A hidden iPhone page is frozen, so the phone says "away" as it leaves; other silence is noticed after about 20 seconds.
