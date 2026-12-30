# 賽後檢討 (decided 30 December 2026, not built yet)

A page of its own, opened after a match: from 埋單, a match page or a person's page in 雀王榜. Nothing is judged or shown while people play.

- **On the page:** 本場心得 (one or two lessons in plain words), 重點時刻 (three to five moments), 運氣 (kept apart from how well someone played), 重溫 (step through a hand with all four hands open), 習慣 (over many hands). Also the best and worst moves, the best wins and statistics worth reading.
- **Labels:** 妙着, 好着, 失着, 大失着, with the points each cost. 緩着 and 走漏 wait until they prove reliable.
- **Who sees it:** everybody in the group, so only people who had their own 記錄每一步 on in that hand are reviewed. The one-time question says so.
- **How a throw is judged:** only by what that player could see. The strong computer's sums find the candidates (points the hand can expect to win, less the points the throw risks), and playing the hand on hundreds of times both ways, with the hidden tiles dealt again, confirms them. Only what holds up is shown. Decisions a computer made are left out.
- **First trial** (77 simulated hands): of the big mistakes the sums found, the better throw did better in 20 of 28 when played on; of the small ones in 37 of 60; of the dangerous throws in 39 of 80. So small ones are not shown, and a dangerous throw only when the danger was plain on the table.

## From the mock-up (30 December 2026, waiting for the owner's yes)
- **Costs** are the difference in average points when the hand is played on both ways. Limits: under 1 point 好着, 2 to 4 失着, over 4 大失着. The rest is "not decided" and says so on the page.
- **妙着:** the best throw, at least 1.5 better than any other by the sums, at least 3 better than what the easy computer would throw, and confirmed by playing on. In a second look with stronger players several first candidates fell away, so confirm with both levels before a label is shown.
- **準繩度:** the share of throws that are 好着 or 妙着.
- **摸牌運:** every draw is worth the value of the hand with that tile, less the average over every tile that could have come. Over 400 simulated hands it goes along with the points won (correlation 0.47).
- **The most useful habit to look for:** a hand that was already waiting to win and was broken up, or a wait on fewer tiles than possible. In twelve sample matches it was 7 of 9 confirmed mistakes.
- Chances of winning depend on how well the others are assumed to play. With the easy level they come out high; the verdicts were the same with the strong one.
- `tools/review/judge.mjs` has the trial: `judge`, `roll`, `drawLuck`, `waits`.
