# 記帳簿: the ledger for games with real tiles

Agreed with the owner on 2 January 2027. The game is played on a real table; this page only writes down who pays whom. It is **entirely separate from the game**: its own address (`/ledger/`), its own look, its own storage. The game has no link to it and 雀王榜 knows nothing of it.

## What was agreed
- **One device writes**, a phone or an iPad. The others do not see it live.
- **番:** tap the number. The 番數表 is there to help: tick the patterns and they add up. The values are the game's own (`F` in `public/js/text.js`).
- **Money:** the payment table of the game (`PAY` in `public/js/rules.js`) times a rate for each point, chosen at the start.
- **Also recorded:** 包牌, 詐糊, 一炮多響 and 和局 (one tap; no money moves, but it counts as a hand). No free transfers.
- **番數表** to read at any time in a game: what each number of 番 pays at this game's rate, and what every pattern counts. Beside 誰食糊？ and in the ☰ menu.
- **Names** come from the group, and guests can be typed in. Past games and running totals are kept for the group.

## The sums (`public/ledger/book.js`, all in points and whole cents)
- 出銃: the thrower alone pays 出. 自摸: each of the three pays 自. Cap 3, 10 (default) or 13.
- 包牌: only after 自摸. One person pays all three.
- 一炮多響: the thrower pays each winner 出 in full, each by their own 番. (In the app's own game only the next in turn wins: 截糊.)
- 詐糊: pays all three, each the 自 price of a number of 番 set at the start. The default is the cap. There is no usual price, so this was our choice; the owner may want another default.
- 埋單: who hands what to whom, in as few payments as possible. A settled game is closed until somebody taps 未打完，繼續記.
- Changing the rate, the cap or the 詐糊 price works the whole game out again.

## Where it is kept
- On the device first (`localStorage`, `hjl-...`), so it works without internet. A service worker with the scope `/ledger/` keeps the page itself; the game never passes through it.
- Then, when there is a connection, in the group's own object on the server, `ledger:<key>` (`src/ledger.js`): one row for each game, about 100 characters for each hand.
- The phone today and the iPad tomorrow is fine, and so is both at once: every entry carries the time it was last changed, and `merge()` keeps the later one of each. Deleted games and entries stay as marks, so an old copy cannot bring them back.
- Without a group it still works, with typed names, on that device only.
- The group is found from `#g.<key>` or `#f.<key>` in the address, or from what this device used last, here or in the game.

Tests: `tests/unit/ledger.test.mjs`, `tests/browser/ledgerpages.py` (every screen size), `tests/browser/ledgerlive.py` (a real server).
