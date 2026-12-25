// One family's private list of names and every match its members have played. It lives in a Durable Object of its own, found only by the
// family's long random key. `sql` is Cloudflare's SQL storage; the tests hand in the same thing made from Node's SQLite.
export const KEY = /^[a-z0-9]{12}$/, LIMIT = 5e9; // what Cloudflare's free plan stores for the whole account
const NAMES_MAX = 12, SYNC_MAX = 40, clean = t => [...String(t ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').trim()].slice(0, 12).join('');
export class Family {
  constructor(sql) { this.sql = sql; }
  all(q, ...a) { return this.sql.exec(q, ...a).toArray(); }
  get exists() { return this.all("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'member'").length > 0; }
  create(names) {
    const list = [...new Set((Array.isArray(names) ? names : []).map(clean).filter(Boolean))].slice(0, NAMES_MAX); if (!list.length || this.exists) return false;
    this.tables(); for (const n of list) this.sql.exec('INSERT INTO member (name) VALUES (?)', n); return true;
  }
  tables() {
    this.sql.exec('CREATE TABLE member (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, coach INTEGER NOT NULL DEFAULT 0)');
    this.sql.exec('CREATE TABLE match (id TEXT PRIMARY KEY, at INTEGER NOT NULL, ended INTEGER, finished INTEGER NOT NULL DEFAULT 0, people INTEGER NOT NULL, seats TEXT NOT NULL, rules TEXT NOT NULL, scores TEXT)');
    this.sql.exec('CREATE TABLE hand (match TEXT NOT NULL, n INTEGER NOT NULL, at INTEGER NOT NULL, basic TEXT NOT NULL, full TEXT, PRIMARY KEY (match, n))');
  }
  // The group's names as J Games Library has them. New ones are added; nobody is renamed or removed, because matches point to them.
  // Whatever the library sends, the list stops at SYNC_MAX people for good: a fault there must not spoil this game.
  sync(members) {
    const list = (Array.isArray(members) ? members : []).filter(m => Number.isInteger(m?.id) && m.id > 0 && m.id < 1000 && clean(m.name)).slice(0, SYNC_MAX); if (!list.length) return false;
    if (!this.exists) this.tables(); let room = SYNC_MAX - this.names().length; const had = new Set(this.names().map(m => m.id));
    for (const m of list) if (room > 0 && !had.has(m.id)) { this.sql.exec('INSERT OR IGNORE INTO member (id, name) VALUES (?, ?)', m.id, clean(m.name)); room--; } return true;
  }
  names() { return this.exists ? this.all('SELECT id, name, coach FROM member ORDER BY id').map(m => ({ ...m, coach: !!m.coach })) : null; }
  // A person's own settings, kept with their name so that they follow them to another device.
  setCoach(id, on) { if (!this.exists) return null; this.sql.exec('UPDATE member SET coach = ? WHERE id = ?', on ? 1 : 0, id); return this.names(); }
  // Entries from a table, in order. Sending one twice changes nothing, so the table can safely try again.
  keep(entries) {
    if (!this.exists) return false; const members = this.names();
    for (const e of entries) {
      if (e.k === 'start') { const m = e.match, seats = m.seats.map(s => ({ ...s, m: s.bot ? null : members.find(x => x.id === s.m)?.id ?? members.find(x => x.name === s.name)?.id ?? null })); this.sql.exec('INSERT OR IGNORE INTO match (id, at, people, seats, rules) VALUES (?, ?, ?, ?, ?)', m.id, m.at, seats.filter(s => !s.bot).length, JSON.stringify(seats), JSON.stringify(m.set)); }
      if (e.k === 'hand') this.sql.exec('INSERT OR REPLACE INTO hand (match, n, at, basic, full) VALUES (?, ?, ?, ?, ?)', e.match, e.basic.n, e.basic.at, JSON.stringify(e.basic), e.full && JSON.stringify(e.full));
      if (e.k === 'end') this.sql.exec('UPDATE match SET ended = ?, finished = ?, scores = ? WHERE id = ?', e.at, e.finished ? 1 : 0, JSON.stringify(e.scores), e.match);
    }
    return true;
  }
  shape(m) { const four = m.people === 4; return { id: m.id, at: m.at, ended: m.ended, finished: !!m.finished, people: m.people, counts: four && !!m.finished, hands: m.hands, seats: JSON.parse(m.seats), rules: JSON.parse(m.rules), scores: m.scores && JSON.parse(m.scores) }; }
  // counts: a finished match by four real people. Only these go towards 雀王榜.
  matches() { return this.all('SELECT match.*, (SELECT COUNT(*) FROM hand WHERE hand.match = match.id) AS hands FROM match ORDER BY at DESC').map(m => this.shape(m)); }
  match(id) { const m = this.all('SELECT match.*, (SELECT COUNT(*) FROM hand WHERE hand.match = match.id) AS hands FROM match WHERE id = ?', String(id))[0]; return m ? { ...this.shape(m), list: this.all('SELECT basic, full FROM hand WHERE match = ? ORDER BY n', m.id).map(h => ({ ...JSON.parse(h.basic), full: h.full && JSON.parse(h.full) })) } : null; }
  // How much room the record takes. bytes is the whole database as Cloudflare counts it; full is the coaching part of the text in it.
  size() { const s = this.all('SELECT (SELECT COUNT(*) FROM match) AS matches, COUNT(*) AS hands, COUNT(full) AS coached, COALESCE(SUM(LENGTH(full)), 0) AS full FROM hand')[0]; return { bytes: this.sql.databaseSize, limit: LIMIT, ...s }; }
  everything() { return { names: this.names(), matches: this.matches().map(m => this.match(m.id)) }; }
}
