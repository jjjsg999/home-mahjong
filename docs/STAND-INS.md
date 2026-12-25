# Computer players that fill in for people (plan, not built)

## Agreed on 25 December 2026
- A match can start with one person. Computers take the empty seats.
- Someone who joins takes over a computer's seat at once, with its tiles.
- Someone can leave in the middle of a match, and a computer carries on for them.
- Someone can ask a computer to play for them during a short break, and take over again when they are back.
- A phone that drops by accident: the table waits, as now, until the host lets a computer play. The person gets the seat back as soon as they return.
- Points: on a break they stay the person's. After leaving for good they are the computer's, and the person keeps what they had when they left.
- 雀王榜 counts finished matches with two or more real people, with places among the people only.
- The host picks how well the computers play.

## Suggested, to be confirmed
- A person's result is what was won or lost while the seat was theirs, breaks included. Someone who joins late starts from zero, and does not inherit the computer's wins or losses.
- To get a place, a person must have played at least half of the hands themselves. Anyone who left for good is placed below everyone who stayed. Points always count towards the total.
- Two levels, easy and strong, chosen in the table rules. The same level plays during a break.

## Follows from the above
- A drop counts as a break. If the host drops, the next person present is the host, as now. If nobody is left, nobody decides: the table waits, and is let go after an hour.
- Computers never play on without a person. If the last person leaves for good, the match ends as unfinished.
- Someone who comes back after leaving gets their old seat if a computer still has it. Otherwise, with more than one computer at the table, they tap which seat to take.
- The table is full only with four people in it. A fifth person is told so, as now.
- Practising alone needs no table of its own any more, and the rule that a solo match gives way after 30 seconds goes: the next person simply takes a seat.
- A computer sees only what a phone in its seat would be sent.
- The record says for each hand who had each seat and whether a computer played it. New fields only, so that the newest backup can still read it. Coaching looks only at a person's own decisions.
- `table(key)` keeps its shape for J Games Library. Someone on a break is still seated; someone who left for good is not.

## Order
1. Seats: start with one, join, leave, break, the host's button, and whose points they are. With an easy level that at least avoids 包牌.
2. The strong level. Proven by thousands of simulated matches against the easy one.
3. Then the 雀王榜 mock-up.

## Today
`src/standin.js` is the only computer player. It chases one suit and never looks at danger. With four of them, 1,748 hands: 23% drawn, and 23% of the wins were paid by one person through 包牌, nearly all for 十二張落地.
