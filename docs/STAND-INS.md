# Computer players that fill in for people (agreed and built 25 December 2026)

## Seats
- A match can start with one person. Computers take the empty seats, and are gone when the match is over.
- Someone who joins takes over a computer's seat at once, with its tiles. With more than one computer they tap which seat. Someone who had left gets their old seat back if a computer still has it. The table is full only with four people in it.
- **Leaving for good:** a computer carries on. When the last person leaves, the match is put away for 10 days (`SAVED.md`).
- **A break (小休):** a computer plays until they tap 我回來了.
- **A dropped phone:** the table waits until the host lets a computer play. The person has the seat back the moment they return. If the host drops, the next person present is the host.
- Computers never play among themselves. If every person is on a break, the table waits.

## Points and places
- On a break the points stay the person's. After leaving for good they are the computer's, and the person keeps what they had when they left.
- Joining late starts from zero: the computer's wins and losses are not inherited.
- 雀王榜 counts matches with two or more real people, ranked among the people only (places only if the match was finished).
- A place needs at least half of the hands played in person. A hand is a person's if they made at least as many of its decisions as a computer. Anyone who left for good is placed after everyone who stayed. Equal points share a place. With fewer than two people who qualify there are no places. Points always count.

## The two levels (the host picks, 易 by default)
Both see only what a phone in that seat would be sent.
- **易** collects one suit and good honours, and avoids feeding a set that would make it pay alone.
- **強** adds up every way its hand could still reach 3 faan, how likely each is with the tiles still unseen, and what it pays, less the risk that a throw is wanted. The odds of a dangerous throw were counted from simulated matches.

| Simulated | Hands | Drawn | One seat of 強 | One seat of 易 |
|---|---|---|---|---|
| One 強, three 易 | 2,732 | 19% | wins 34.5%, +9.0 points a hand | wins 15.5%, -3.0 |
| Four 易 | 2,828 | 24% | | wins 18.9% |

## In the record
Every hand has `who` (the number of the person in each seat, -1 for a computer) and `cpu` (how many of the seat's decisions a computer made). In the move-by-move record a computer's decision ends in 2. Each match has a line for everyone who took part in the table `result`.
