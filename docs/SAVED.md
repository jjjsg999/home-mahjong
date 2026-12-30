# 留局: a match that is put away (built 30 December 2026)

Decided with the owner on 30 December 2026.

- **When:** by itself, whenever everybody has left. That is an hour after the last phone went offline, or at once when the last person taps 離枱. The host can also do it for the whole table with 留局 in the ☰ menu. 結束牌局 still ends a match for good.
- **How long:** 10 days (`SAVED_DAYS` in `public/js/group.js`), counted again each time it is put away. The table itself is free as before, and several matches can be put away at the same time.
- **What comes back:** everything, in the middle of a hand if need be: tiles, seats, points, settings, 包牌, and the moves recorded so far. Breaks end. Whoever was host is host again.
- **Coming back:** 未完的牌局 on the front page and at the top of the waiting room. A person sees only the matches they played in. From the waiting room the host chooses. The seats of people who are not back yet wait for them, and the host can let a computer play for them. A friend gets the same seat back through the new QR code if it is the same phone.
- **Not kept:** a match in which no tile was thrown, one that nobody from the group's list played in, and matches at a table without a group. If everybody leaves at the last result, the match is finished, not put away.

## What unfinished matches count for
- The hands that were finished count for 雀王榜 points (總輸贏, 大贏家), for the numbers on a person's page, and for 賽後檢討 and 習慣. Right away, also while the match is put away.
- **No places** until 埋單, so nobody becomes 冠軍 by stopping while ahead, and nobody is 雀王 before a match has been finished.
- The same goes for a match that the host ended early or that nobody continued in time. At least two real people, as always, and at least one finished hand.
- Unfinished matches from before this rule still do not count.
- While a match is being continued, its 賽後檢討 is closed. Afterwards it is worked out again, because there are more hands.

## Where things are
- `src/room.js`: `store()` hands the whole match to the record, `restore()` brings it back into a waiting room. Neither knows about Cloudflare.
- `src/family.js`: the table `stopped`, one line for each match that stopped early. `lend()` gives a match to one table only; it stays here until that table reports `resumed`, and can be lent again after a minute if it never does. Every stop has a number, so a message that arrives twice changes nothing.
- **`stopped.data` holds hidden tiles.** It leaves the record only through `lend()`, to a table on the server, never through `read()`.
- A match may come back after up to 10 days, under a newer version: a table saved by the version before must stay readable (add fields, don't change them).

Tests: `tests/unit/saved.test.mjs`, `tests/browser/savedlive.py` (a real server, with an "hour" of 12 seconds).
