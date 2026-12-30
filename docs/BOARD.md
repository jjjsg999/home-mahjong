# 雀王榜 (agreed and built 29 December 2026)

The players read these rules in the guide on the page (`guide` in `public/js/text.js`, both languages). Change the guide and the code together.

- **What counts:** matches with two or more real people. Finished ones count for places, points and numbers. Unfinished ones count for points and numbers, without places, since the end of 2026 (`SAVED.md`). The rest is kept, and shown apart as not counting.
- **雀王:** Olympic style: most 1st places, then 2nd, then 3rd, then points. **All time** is the main one: it is what the front page shows and what opens first. 今年 and 本月 start again every 1 January and on the 1st of every month, by the clock of the phone that is looking and by when the match began.
- **大贏家:** the most points added up. It can be somebody else.
- **Who competes:** the people on the group's list. Anyone else is a guest: listed apart, never 雀王, but with a place in the matches they play.
- **The winner of one match is 冠軍,** not 雀王, so that the two are not mixed up.
- **Everybody in the group sees everybody's numbers,** 出銃 included (the owner's choice). They count only hands without a single decision made by a computer.

## Where things are
- `public/js/board.js`: the rankings, and what one match changed. No page or server code, so Node tests it.
- `public/js/pages.js`: every page. The same pieces are drawn upright on the front pages and sideways at the table.
- `src/family.js`: `board()` (every match in short), `people()` (how each person plays), `game(id)` (one match hand by hand, never with the coaching detail). All need the group's key, so a friend who came by the QR code sees no board.
- `src/room.js`: `log` (how each hand of this match ended, for the menu, at every table) and `last` (the match that has just ended, so that the final scores can show what it changed).
- The pages are steps in the browser's history, so a phone's own back button goes back one page.
- Names on the big tiles use `public/fonts/names/`: LXGW WenKai TC Bold in 89 pieces, of which a phone fetches only those it needs. So no real name ever has to be put into a font file here.
