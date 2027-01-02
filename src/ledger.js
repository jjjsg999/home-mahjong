// One group's 記帳簿: games with real tiles, written down by hand. It lives in an object of its own (ledger:<key>), apart from the tables and from the
// group's record, and has nothing to do with 雀王榜. The page is public/ledger/, the sums are in public/ledger/book.js.
import { clean, merge, stamp, sum, BIG } from '../public/ledger/book.js';
const GAMES = 5000;
export class Ledger {
  constructor(sql) { this.sql = sql; }
  all(q, ...a) { return this.sql.exec(q, ...a).toArray(); }
  get exists() { return this.all("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'game'").length > 0; }
  // Every game in short, the latest first. The ones that were deleted are kept, so that an old copy on a phone cannot bring them back, but not shown.
  list() { return this.exists ? this.all('SELECT info FROM game WHERE gone = 0 ORDER BY at DESC').map(r => JSON.parse(r.info)) : []; }
  get(id) { const r = this.exists && this.all('SELECT data FROM game WHERE id = ?', id)[0]; return r ? JSON.parse(r.data) : null; }
  // Takes in a copy of a game and answers with what it is now. null: not a game.
  put(raw) {
    const g = clean(raw); if (!g) return null; this.sql.exec('CREATE TABLE IF NOT EXISTS game (id TEXT PRIMARY KEY, at INTEGER NOT NULL, gone INTEGER NOT NULL, v TEXT NOT NULL, info TEXT NOT NULL, data TEXT NOT NULL)');
    const old = this.get(g.id); if (!old && this.all('SELECT COUNT(*) AS n FROM game')[0].n >= GAMES) return null; const now = clean(merge(old, g)), data = now && JSON.stringify(now); if (!now || data.length > BIG) return null;
    if (!old || data !== JSON.stringify(old)) this.sql.exec('INSERT OR REPLACE INTO game (id, at, gone, v, info, data) VALUES (?, ?, ?, ?, ?, ?)', now.id, now.at, now.gone ? 1 : 0, stamp(now), JSON.stringify(sum(now)), data); return now;
  }
}
