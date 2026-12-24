# 何家雀王大賽: working notes

Hong Kong mahjong for four people on four phones. The rules are agreed in `docs/RULES.md`: do not change them without asking.

## Shape of the code
- `public/js/rules.js`: tiles, faan and payment. `src/table.js`: one table as plain JSON (deal, claims, 包牌, dealer). `src/room.js`: seats, host, drops, nudge, clock. None of these has browser or Cloudflare code, so Node can test them.
- `src/worker.js`: the thin Cloudflare part. It saves the room after every change, then sends, and sleeps between messages (WebSocket hibernation).
- `public/`: the page, served as it is, with no build step. `js/app.js` draws and sends; `js/net.js` is the connection; `js/sound.js` makes the pool-ball sound in code; every word is in `js/text.js` in both languages.
- **Only `view(table, seat)` may leave the server.** It hides the wall and the other hands.
- `src/standin.js` fills empty seats so one person can try the game. It is not meant to play well.

## Fixed
- Traditional Chinese is the default. Every new line needs both languages. After adding Chinese shown in the Kai font (titles, buttons, tags), rebuild `public/fonts/kai.woff2` from LXGW WenKai TC Bold.
- Own artwork only: nothing copied from other mahjong apps.
- The repository is public: no keys, tokens or private data.
- `main` is the live game: Cloudflare publishes every push. Run the tests first. Never change the Worker's name or the migrations in `wrangler.jsonc`.
- If messages between phone and server change shape, raise `VERSION` in both `src/room.js` and `public/js/net.js`; old pages then reload themselves.

## Later
- More voices for the calls (male, female, young, older): needs recorded or generated clips.

## Learned
- A publish restarts the server. Tables are saved and phones reconnect by themselves, but avoid publishing in the middle of family games.
- A hidden iPhone page is frozen, so the phone says "away" as it leaves; other silence is noticed after about 20 seconds.
