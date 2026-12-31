# Room for the record

Decided with the owner on 31 December 2026: nobody should have to watch the storage. Records are cleared by how full it is, never by their age, the least used first; results can be downloaded. (留局 is the exception he kept: a stopped match can be continued for 10 days.)

## The limits (Cloudflare's free plan, read on 31 December 2026)
| What | Limit | One recorded match of about 6 hands |
|---|---|---|
| One group's record | 1 GB (Cloudflare's pages say 1 GB in one place and only 10 GB elsewhere; we plan for 1 GB) | 25 KB |
| All games of the account together | 5 GB | the same 25 KB |
| Rows written in a day, whole account | 100,000 | about 1,000: a table saves itself about 166 times a hand |
| Rows read in a day, whole account | 5 million | see below |

Over a daily limit, objects may not start until 00:00 UTC (8 in the morning in Singapore and Hong Kong). A record that is full takes no new rows; reading and deleting still work.

## Reading: the short list
Cloudflare counts every row that a query passes, so counting the whole history each time 雀王榜 opens would have reached the daily limit long before the storage did. `short()` in `src/family.js` keeps one line for each match, 30 days to a row (`digest`). Triggers in the database put the matches that changed in `stale`, and only those lines are made again. Because the triggers live in the database, this stays right even if an older version of the game writes to it for a while. With 3,000 matches in Cloudflare's own runtime:

| Page | Before | Now |
|---|---|---|
| 雀王榜 | 63,012 rows | 135 |
| How people play | 83,996 | 106 |
| 習慣 | 36,327 | 428 |
| Storage in 個人設定 | 21,000 | 102 |

Raise `DIGEST` when `line()` changes: the list is then made again from the record.

## Clearing: `tidy()`
- Looked at after every match. From 80% (`HIGH`) on it clears, at most 40 matches at a time, until 70% (`LOW`).
- Only the move-by-move part (`hand.full`) goes. Results, 雀王榜, the statistics and finished reviews are never cleared. 習慣 still counts the hands.
- The matches that nobody has opened for the longest time go first (`used`: a match page or a review was opened, noted once a day).
- Never cleared: a match that is being played, one that can still be continued, and one that ended or was opened within the last day (phones may still be working its review out).
- What is cleared cannot be brought back. So if eight matches have been cleared and the record is not clearly smaller, that is a fault, and it stops for good (`note`: tidy = stuck) rather than clear everything.
- The rows are written again, not just shortened: SQLite leaves a shortened row where it is, and no room comes free. (The first try did exactly that. It was found only in Cloudflare's runtime, so test there.)
- A match whose moves are gone has `was` in place of `full` for each hand: the seats that had been recorded. Its review opens without the picture of the table and without the replay. If nobody had made the review, it says so.
- The app says so from 70% on, on 雀王榜 and in 個人設定.
- `RECORD_LIMIT` (a variable of the Worker, in bytes) changes the limit, for the paid plan (10 GB for each group) or for a test.

## The spreadsheet
下載成績（Excel） at the end of 雀王榜 and in 個人設定: a real `.xlsx` with 雀王榜, 對局 (one line for each person in each match) and 每鋪, made on the phone by `public/js/sheet.js`. The server hands over a month at a time (`/api/family/sheet`). It holds what the pages of 雀王榜 show and no tiles, so a match that is being played or kept can be in it. Every match adds up to nothing, and the totals agree with 雀王榜. The owner did not want a full backup file (moves included) for now.

Tests: `tests/unit/space.test.mjs`, `tests/browser/spacepages.py` (every screen size), `tests/browser/spacelive.py` (real matches, a nearly full record).
