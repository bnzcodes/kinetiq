import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = process.env.DB_PATH || path.join(__dirname, 'data.db');

const db = new DatabaseSync(dbPath);
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    verified INTEGER NOT NULL DEFAULT 0,
    verification_token TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

export function createUser(username, email, passwordHash) {
  const token = crypto.randomBytes(32).toString('hex');
  const info = db
    .prepare(
      `INSERT INTO users (username, email, password_hash, verification_token)
       VALUES (?, ?, ?, ?)`
    )
    .run(username, email, passwordHash, token);
  return { id: Number(info.lastInsertRowid), verificationToken: token };
}

export function getUserByUsername(username) {
  return db.prepare(`SELECT * FROM users WHERE username = ?`).get(username);
}

export function getUserByEmail(email) {
  return db.prepare(`SELECT * FROM users WHERE email = ?`).get(email);
}

export function getUserById(id) {
  return db.prepare(`SELECT * FROM users WHERE id = ?`).get(id);
}

export function getUserByVerificationToken(token) {
  return db.prepare(`SELECT * FROM users WHERE verification_token = ?`).get(token);
}

export function markVerified(token) {
  db.prepare(
    `UPDATE users SET verified = 1, verification_token = NULL WHERE verification_token = ?`
  ).run(token);
}

export function updateUser(id, fields) {
  const allowed = ['username', 'email'];
  const keys = Object.keys(fields).filter((k) => allowed.includes(k) && fields[k] != null);
  if (keys.length === 0) return;
  const sets = keys.map((k) => `${k} = ?`).join(', ');
  const values = keys.map((k) => fields[k]);
  values.push(id);
  db.prepare(`UPDATE users SET ${sets} WHERE id = ?`).run(...values);
}

db.exec(`
  CREATE TABLE IF NOT EXISTS questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL,
    prompt TEXT NOT NULL,
    answer TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS results (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id),
    score INTEGER NOT NULL,
    total INTEGER NOT NULL,
    duration_ms INTEGER NOT NULL,
    timed_out INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

const SEED_QUESTIONS = [
  ['Math', 'What is 7 × 8?', '56'],
  ['Math', 'What is the value of 2^5?', '32'],
  ['Math', 'Solve for x: 3x = 21', '7'],
  ['Math', 'What is 15% of 200?', '30'],
  ['Physics', 'What is the SI unit of force?', 'newton'],
  ['Physics', 'Which subatomic particle carries a negative charge?', 'electron'],
  ['Physics', 'Approximately how fast is light in a vacuum, in km/s?', '300000'],
  ['Science', 'What is the chemical formula for water?', 'h2o'],
  ['Science', 'What gas do plants absorb for photosynthesis?', 'carbon dioxide'],
  ['Science', 'How many planets are in the Solar System?', '8'],
];

export function seedQuestions() {
  const count = db.prepare(`SELECT COUNT(*) AS c FROM questions`).get().c;
  if (count > 0) return;
  const insert = db.prepare(
    `INSERT INTO questions (category, prompt, answer) VALUES (?, ?, ?)`
  );
  for (const q of SEED_QUESTIONS) insert.run(...q);
}

export function getQuestions() {
  return db.prepare(`SELECT id, category, prompt FROM questions ORDER BY id`).all();
}

export function getQuestionsWithAnswers() {
  return db.prepare(`SELECT id, category, prompt, answer FROM questions ORDER BY id`).all();
}

export function insertResult(userId, score, total, durationMs, timedOut) {
  db.prepare(
    `INSERT INTO results (user_id, score, total, duration_ms, timed_out)
     VALUES (?, ?, ?, ?, ?)`
  ).run(userId, score, total, durationMs, timedOut ? 1 : 0);
}

export function getLeaderboard() {
  const rows = db
    .prepare(
      `SELECT u.username, r.score, r.duration_ms, r.timed_out
       FROM results r JOIN users u ON u.id = r.user_id
       ORDER BY r.score DESC, r.duration_ms ASC`
    )
    .all();

  const seen = new Set();
  const board = [];
  for (const row of rows) {
    if (seen.has(row.username)) continue;
    seen.add(row.username);
    board.push(row);
  }
  return board;
}

function ensureTestUser() {
  const username = 'test';
  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (existing) return;
  const passwordHash = bcrypt.hashSync('test', 10);
  db.prepare(
    `INSERT INTO users (username, email, password_hash, verified, verification_token)
     VALUES (?, ?, ?, 1, NULL)`
  ).run(username, 'test@kinetiq.local', passwordHash);
  console.log('Ensured test account exists (username: test, password: test).');
}

seedQuestions();
ensureTestUser();

export function getResultsByUser(userId) {
  return db
    .prepare(
      `SELECT score, total, duration_ms, timed_out, created_at
       FROM results WHERE user_id = ? ORDER BY created_at DESC`
    )
    .all(userId);
}

export default db;
