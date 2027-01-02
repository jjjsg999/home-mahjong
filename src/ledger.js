// One group's 記帳簿: games with real tiles, written down by hand. It lives in an object of its own (ledger:<key>), apart from the tables and from the
// group's record, and has nothing to do with 雀王榜. The page is public/ledger/, the sums are in public/ledger/book.js.
import { clean, merge, stamp, sum, BIG } from '../public/ledger/book.js';
import { cleanTab } from '../public/ledger/tables.js';
const GAMES = 5000, TABLES = 200;
export class Ledger {
  constructor(sql) { this.sql = sql; }
  all(q, ...a) { return this.sql.exec(q, ...a).toArray(); }
  get exists() { return this.all("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'game'").length > 0; }
  // Every game in short, the latest first. The ones that were deleted are kept, so that an old copy on a phone cannot bring them back, but not shown.
  list() { return this.exists ? this.all('SELECT info FROM game WHERE gone = 0 ORDER BY at DESC').map(r => JSON.parse(r.info)) : []; }
  get(id) { const r = this.exists && this.all('SELECT data FROM game WHERE id = ?', id)[0]; return r ? JSON.parse(r.data) : null; }
  // The 番數表 that the group has saved. Of two copies the later one counts; a deleted one stays as a mark.
  ready() { this.sql.exec('CREATE TABLE IF NOT EXISTS tab (id TEXT PRIMARY KEY, t INTEGER NOT NULL, gone INTEGER NOT NULL, data TEXT NOT NULL)'); }
  tables() { this.ready(); return this.all('SELECT data FROM tab WHERE gone = 0 ORDER BY id').map(r => JSON.parse(r.data)); }
  putTable(raw) {
    const t = cleanTab(raw); if (!t || t.id.length < 8 || !t.name) return null; this.ready(); const old = this.all('SELECT t, data FROM tab WHERE id = ?', t.id)[0]; if (old && old.t >= t.t) return JSON.parse(old.data);
    if (!old && this.all('SELECT COUNT(*) AS n FROM tab')[0].n >= TABLES) return null; this.sql.exec('INSERT OR REPLACE INTO tab (id, t, gone, data) VALUES (?, ?, ?, ?)', t.id, t.t, t.gone ? 1 : 0, JSON.stringify(t)); return t;
  }
  // Takes in a copy of a game and answers with what it is now. null: not a game.
  put(raw) {
    const g = clean(raw); if (!g) return null; this.sql.exec('CREATE TABLE IF NOT EXISTS game (id TEXT PRIMARY KEY, at INTEGER NOT NULL, gone INTEGER NOT NULL, v TEXT NOT NULL, info TEXT NOT NULL, data TEXT NOT NULL)');
    const old = this.get(g.id); if (!old && this.all('SELECT COUNT(*) AS n FROM game')[0].n >= GAMES) return null; const now = clean(merge(old, g)), data = now && JSON.stringify(now); if (!now || data.length > BIG) return null;
    if (!old || data !== JSON.stringify(old)) this.sql.exec('INSERT OR REPLACE INTO game (id, at, gone, v, info, data) VALUES (?, ?, ?, ?, ?, ?)', now.id, now.at, now.gone ? 1 : 0, stamp(now), JSON.stringify(sum(now)), data); return now;
  }
}
