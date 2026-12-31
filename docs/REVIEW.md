# 賽後檢討 (built 30 December 2026)

Pages that open after a match: from the card at 埋單, a match in 雀王榜, or a person's page. Nothing is judged or shown while people play. The owner decided what is here on 30 December 2026 and approved the mock-up first.

## What people see
- **個人:** 本場心得 (one or two lessons), 準繩度 and how many of each label, 最佳着手 and 最差着手, 最佳食糊, 分數走勢, 摸牌運, numbers.
- **全枱:** the three best wins, best and worst moves of everybody, 本場之最, and everybody side by side.
- **One move:** the table as it was, both throws with their chances, the reason, and how the hand ended. A lucky ending never makes a mistake good, and the page says so.
- **重溫:** any recorded hand, step by step, with all four hands open.
- **習慣:** the last 12 matches of one person. It opens after 50 recorded hands, because fewer do not show a habit.
- **Who is reviewed:** only people who had their own 記錄每一步 on in that hand. Everybody in the group can read every review, and the one-time question says so. Friends who came in by QR code are not reviewed and cannot open it, but their tiles are in 重溫 when somebody recorded the hand.
- Only throws are judged. 上, 碰 and 槓 are not. 緩着 and 走漏 wait until they prove reliable.

## How a throw is judged (`public/js/judge.js`)
1. Only by what that person could see. The strong computer's sums give each possible throw a value: the points the hand can expect to win, less the points the throw risks. Within 1 point of the best is 好着.
2. More than 2 points short makes it a candidate for a mistake. A candidate for 妙着 is the best throw, at least 1.5 ahead of any other and 3 ahead of what the easy computer would have thrown.
3. Candidates are played on: the hidden tiles are dealt again, the same way for both throws, and the hand is finished by easy computers (up to 400 times) and by strong ones (up to 120). Both must agree, clearly. At most 8 a match, plus one for each hand, are tried, the largest first.
4. **Labels**, by the average cost: 失着 from 2 points, 大失着 over 8, 妙着 from 3 gained. Whatever does not hold up is "未能判定", never a mistake. A dangerous throw counts only if the danger was plain on the table.
- Decisions made by a computer or by the clock are left out.
- **摸牌運:** the value of the hand with the tile that came, less the average over every tile still in the wall. Over all the *unseen* tiles it would not be fair: the others hold on to good tiles, so everybody would seem unlucky (measured: 40 points a match).
- The dealing is seeded with the match, the hand and the step, so every phone finds the same.

## Where it runs
- On the phone, in a worker (`judge-worker.js`), or in small slices on the page where there are no workers. About 1 second a hand on a slow computer.
- After a match each phone reviews its own person and hands it in: `POST /api/family/review/<match>`. The server checks every field (`sound()`), only takes it for people who were recorded, and keeps the first one, so that everybody reads the same. It lies in a table of its own (`review`), so the version before can still read the record.
- Reviews that nobody has worked out yet are worked out by whichever phone opens the page.
- When the storage is nearly full, the moves of the least used matches are cleared (`SPACE.md`). Their finished reviews stay, without the picture of the table and the replay.
- **Changed how it judges?** Raise `JUDGE`. Old reviews are then worked out again when they are opened.

## How far to trust it
`node tools/review/study.mjs 5101 5150` plays sample matches with computers of mixed skill, reviews them, and checks every label by playing on far more often with other dealings.
On 30 December 2026, over 50 matches and 100 reviews: 104 labels (52 妙着, 12 失着, 40 大失着). Played on about 1,800 more times each, all 104 came out on the side the label says, 101 of them beyond doubt. The points shown were close to the later ones (大失着 −20.6 shown, −20.1 found; 妙着 +26.7 and +25.2). 摸牌運 averaged about 0 and goes along with the points won (correlation 0.46). A computer that plays well got 95%, one that plays loosely 88%. This says the arithmetic is right. It does not say that people win as often as the computers do after the same throw, so the chances are best read against each other.

Tests: `tests/unit/judge.test.mjs`, `tests/browser/reviewpages.py` (every screen size), `tests/browser/reviewlive.py` (a real match).
