# Next phases (agreed 25 December 2026)

- [x] **Computer players that fill in for people**, two levels: `STAND-INS.md`. Built 25 December 2026; to be adjusted after the family playtest.

1. **Family playtest** on real phones, then fixes, above all to the computer players.
2. **雀王榜.** Recording is done, with everyone's points and places (`result` in `src/family.js`). Mock-up made 29 December 2026, waiting for the owner's yes; then build.
   - Two rankings, both shown. Olympic style (number of 1st, 2nd and 3rd places) decides the 雀王. The most points won in total is the 大贏家.
   - Finished matches with two or more real people count, ranked among the people only (see `STAND-INS.md`). Others are kept but do not count.
   - Also: a page for each person, past matches hand by hand, and the current match's earlier hands from the ☰ menu.
3. **Coaching**, from the move-by-move record. Judge each decision only by what that player could see at the time, and leave out the ones a computer made.
4. **TV screen.**
5. **More voices** for the calls.
6. **Other payment tables.** Families count differently. The table in the game (3 faan 16/8 up to 13 faan 512/256, in `PAY`) is the one the owner chose as the most common in casual Hong Kong games. Later, let the host pick another at the start of a match. Each match already keeps its own rules, so the payment table has to go in there too, or old hands would replay with the wrong amounts.

Parked on 29 December 2026, by choice: a rounder tile sound. Six versions were tried and none was liked, so the sound stays as it is.

## Before the game is shared beyond the family

The family list has no password, by choice: whoever holds the family link can pick any name, change that person's coaching setting and read the record. Before publishing more widely:

- [x] QR codes and shared links no longer hold the family's key
- [ ] Give each circle of friends its own group key, never the family's: the key also opens the record
- [ ] A real sign-in, or at least a PIN for each name, and a way to replace the family link
- [ ] Limits on how many families and tables one visitor can create
- [ ] A way to edit names, and to download or delete one's own record
- [ ] A short privacy note
- [ ] Longer table codes, and a check of the free plan's daily limits
