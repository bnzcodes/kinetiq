import { session } from 'express-session';
import db from './db.js';

db.exec(`
  CREATE TABLE IF NOT EXISTS sessions (
    sid TEXT PRIMARY KEY,
    sess TEXT NOT NULL,
    expire INTEGER NOT NULL
  );
`);

class SQLiteStore extends session.Store {
  set(sid, sess, cb) {
    const expires =
      sess.cookie && sess.cookie.expires
        ? new Date(sess.cookie.expires).getTime()
        : Date.now() + 86400000;
    const data = JSON.stringify(sess);
    db.prepare(
      `INSERT INTO sessions (sid, sess, expire) VALUES (?, ?, ?)
       ON CONFLICT(sid) DO UPDATE SET sess = excluded.sess, expire = excluded.expire`
    ).run(sid, data, expires);
    if (cb) cb(null);
  }

  get(sid, cb) {
    const row = db
      .prepare(`SELECT sess FROM sessions WHERE sid = ? AND expire > ?`)
      .get(sid, Date.now());
    if (!row) return cb(null, null);
    try {
      cb(null, JSON.parse(row.sess));
    } catch {
      cb(null, null);
    }
  }

  destroy(sid, cb) {
    db.prepare(`DELETE FROM sessions WHERE sid = ?`).run(sid);
    if (cb) cb(null);
  }

  touch(sid, sess, cb) {
    const expires =
      sess.cookie && sess.cookie.expires
        ? new Date(sess.cookie.expires).getTime()
        : Date.now() + 86400000;
    db.prepare(`UPDATE sessions SET expire = ? WHERE sid = ?`).run(expires, sid);
    if (cb) cb(null);
  }
}

export default function createSessionStore() {
  return new SQLiteStore();
}
