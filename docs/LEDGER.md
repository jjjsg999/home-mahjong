# 記帳簿: the ledger for games with real tiles

Agreed with the owner on 2 January 2027. The game is played on a real table; this page only writes down who pays whom. It is **entirely separate from the game**: its own address (`/ledger/`), its own look, its own storage. The game has no link to it and 雀王榜 knows nothing of it.

## What was agreed
- **One device writes**, a phone or an iPad. The others do not see it live.
- **番:** tap the number. The 番數表 is there to help: tick the patterns and they add up. What they count comes from the 番數表 that was chosen for the game.
- **Money:** what the 番數表 pays, in points, times a rate for each point, chosen at the start: a slider that stops at 0.1, 1/8, 1/4, 1/2, 1, 2, 5 and 10 dollars, or any amount typed in (0.3, or 1/8), to a tenth of a cent.
- **Also recorded:** 包牌, 詐糊, 一炮多響 and 和局 (one tap; no money moves, but it counts as a hand). No free transfers.
- **番數表** to read at any time in a game: what each number of 番 pays at this game's rate, and what every pattern counts. Beside 誰食糊？ and in the ☰ menu.
- **Names** come from the group, and guests can be typed in. Past games and running totals are kept for the group.

## The 番數表 (`public/ledger/tables.js`, asked for on 2 January 2027, in this page only)
One fixed table was too rigid: families differ. A table now holds everything that can differ:
- what each number of 番 pays, 出 and 自 (the editor lets 自 follow at half until it gets an amount of its own);
- 起糊 (雞糊 to 5 番) and 封頂 (up to 13); 全銃 or 半銃 (the thrower pays half, the other two a quarter each; 一炮多響 and 包牌 stay as they are);
- what each pattern counts: a number of 番, 爆棚 or nothing. 七對子, 花糊 and 大花糊 are there but not counted unless a table says so. Up to eight patterns of the group's own;
- what a 詐糊 costs: the 自 or the 出 price of a number of 番.

Three come with the page: 我們的 (the main game's `PAY` and patterns), 半辣上 and 辣辣上, all starting at 16 points for 3 番. A group changes a copy and saves it under a name (`tab` in `src/ledger.js`, the later change counts), or uses it for one game only. **A game keeps its own copy** (`game.tab`), so changing a saved table never changes an old game. The first games have only `cap` and `fine`; `tabOf()` gives them 我們的, and they pay exactly what they did (compared for 62,000 hands). Where patterns were ticked, the 番 are counted again by the game's table, so choosing another table for a game changes them too.

The main game still has its one table. There the computers and 賽後檢討 judge by it, so that is a bigger step.

## The sums (`public/ledger/book.js`, in hundredths of a point and tenths of a cent)
- 出銃: the thrower alone pays 出. 自摸: each of the three pays 自.
- 包牌: only after 自摸. One person pays all three.
- 一炮多響: the thrower pays each winner 出 in full, each by their own 番. (In the app's own game only the next in turn wins: 截糊.)
- 詐糊: pays all three, each the price set in the table. The default is the 自 price at the cap. There is no usual price, so this was our choice.
- 埋單: who hands what to whom, in as few payments as possible. A settled game is closed until somebody taps 未打完，繼續記.
- Changing the rate, the cap or the table of a game works all of it out again.

## Where it is kept
- On the device first (`localStorage`, `hjl-...`), so it works without internet. A service worker with the scope `/ledger/` keeps the page itself; the game never passes through it.
- Then, when there is a connection, in the group's own object on the server, `ledger:<key>` (`src/ledger.js`): one row for each game, about 100 characters for each hand.
- The phone today and the iPad tomorrow is fine, and so is both at once: every entry carries the time it was last changed, and `merge()` keeps the later one of each. Deleted games and entries stay as marks, so an old copy cannot bring them back.
- Without a group it still works, with typed names, on that device only.
- The group is found from `#g.<key>` or `#f.<key>` in the address, or from what this device used last, here or in the game.

Tests: `tests/unit/ledger.test.mjs`, `tests/browser/ledgerpages.py` (every screen size), `tests/browser/ledgerlive.py` (a real server).

## The dice
`public/ledger/dice.js`: three dice in a bowl, from the front page and from the top of a game. They lie over the page that is open and change nothing: no throw is saved or sent, and they work without internet. The numbers come from `crypto.getRandomValues`, with the values thrown away that would favour a side. The total is shown only when the dice lie still. Tests: the last one in `tests/unit/ledger.test.mjs` (60,000 throws), `tests/browser/ledgerdice.py` (what lies on top is what the total says).
