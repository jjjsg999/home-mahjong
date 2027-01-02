# 何家雀王大賽 · Family Mahjong Championship

Hong Kong 13-tile mahjong for four people, each on their own phone. One person opens a table, the others scan the code or open the link.
Traditional Chinese by default, English as an option. Live at https://home-mahjong.jjjsg999.workers.dev

J Games Library can send a group straight to its own table, with no code: see `CLAUDE.md`.

- Rules as built: [docs/RULES.md](docs/RULES.md)
- What to try on real phones: [docs/PLAYTEST.md](docs/PLAYTEST.md)
- What comes next: [docs/ROADMAP.md](docs/ROADMAP.md)
- Working notes: [CLAUDE.md](CLAUDE.md)

Every push to `main` is published by Cloudflare. The game is one Worker: it serves `public/` and keeps one Durable Object for each table.

    npm install
    npm run dev        # http://localhost:8787
    npm test           # the rules and the room
    python3 tests/browser/devices.py # every screen at phone, tablet and laptop sizes (needs npm run dev)
    python3 tests/browser/roundend.py # between hands: who is ready and who is still looking
    python3 tests/browser/recording.py  # 記錄每一步: the one-time question, the ☰ switch, and what a friend at the table is told
    python3 tests/browser/boardpages.py # 雀王榜 and its pages at every screen size (needs npm run dev)
    python3 tests/browser/boardlive.py  # 雀王榜 from the first match to the second, by four phones
    python3 tests/browser/reviewpages.py # 賽後檢討 and its pages at every screen size (needs npm run dev)
    python3 tests/browser/reviewlive.py # 賽後檢討 after a real match: worked out by one phone, read by another
    python3 tests/browser/spacepages.py # storage, download and cleared matches at every screen size (needs npm run dev)
    python3 tests/browser/spacelive.py # a nearly full record clears itself, and the spreadsheet, on a real server (needs pip install openpyxl)
    python3 tests/browser/ledgerpages.py # 記帳簿 at every screen size (needs npm run dev)
    python3 tests/browser/ledgerlive.py # 記帳簿 on a real server: two devices, no internet
    python3 tests/browser/savedlive.py # 留局: a match put away and continued, on a real server
    python3 tests/browser/match.py   # a whole match by four phones, with reloads, drops and server restarts

Tile characters: LXGW WenKai TC. Other lettering: Hanken Grotesk, Rozha One. All under the SIL Open Font License 1.1. QR codes: qrcode-generator (MIT). Everything else, including the tiles and the sounds, was made for this game.
