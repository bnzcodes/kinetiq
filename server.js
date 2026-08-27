import 'dotenv/config';
import express from 'express';
import session from 'express-session';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import authRouter from './auth.js';
import competeRouter from './compete.js';
import { requireAuth } from './middleware.js';
import { getUserById, getUserByUsername, getUserByEmail, updateUser, getResultsByUser, getLeaderboard } from './db.js';
import createSessionStore from './session-store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
const PORT = process.env.PORT || 3000;
app.set('trust proxy', true);

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: false }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(
  session({
    secret: process.env.SESSION_SECRET || 'dev-secret-change-me',
    resave: false,
    saveUninitialized: false,
    store: createSessionStore(),
    cookie: { httpOnly: true, sameSite: 'lax', maxAge: 1000 * 60 * 60 * 24 },
  })
);

app.use((req, res, next) => {
  res.locals.user = req.session.userId ? getUserById(req.session.userId) : null;
  next();
});

app.use('/', authRouter);
app.use('/', competeRouter);

app.get('/', (req, res) => {
  res.render('landing', { title: 'KinetiQ' });
});

app.get('/signup', (req, res) => {
  if (res.locals.user) return res.redirect('/dashboard');
  res.render('signup', { errors: [], values: {} });
});

app.get('/login', (req, res) => {
  if (res.locals.user) return res.redirect('/dashboard');
  res.render('login', { error: null, values: {} });
});

app.get('/home', requireAuth, (req, res) => {
  const results = getResultsByUser(req.user.id);
  const best = results.reduce((m, r) => Math.max(m, r.score), 0);
  const board = getLeaderboard();
  const rankIdx = board.findIndex((r) => r.username === req.user.username);
  const rank = rankIdx >= 0 ? rankIdx + 1 : '-';
  res.render('home', {
    title: 'Home',
    user: req.user,
    stat: { rank, best, played: results.length },
  });
});

app.get('/dashboard', requireAuth, (req, res) => res.redirect('/home'));

app.get('/profile', requireAuth, (req, res) => {
  res.render('profile', { title: 'Profile', user: req.user, errors: [], message: null, values: {} });
});

app.post('/profile', requireAuth, (req, res) => {
  const { username, email } = req.body || {};
  const errors = [];
  if (!username || username.length < 3) errors.push('Username must be at least 3 characters.');
  if (!/^[a-zA-Z0-9_]+$/.test(username || '')) errors.push('Username may only contain letters, numbers, and underscores.');
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('A valid email is required.');

  const existing = getUserById(req.user.id);
  if (errors.length === 0 && username !== existing.username && getUserByUsername(username))
    errors.push('Username is taken.');
  if (errors.length === 0 && email !== existing.email && getUserByEmail(email))
    errors.push('Email is already registered.');

  if (errors.length) return res.status(400).render('profile', { title: 'Profile', user: req.user, errors, message: null, values: { username, email } });

  updateUser(req.user.id, { username, email });
  res.render('profile', { title: 'Profile', user: getUserById(req.user.id), errors: [], message: 'Profile updated.', values: {} });
});

app.listen(PORT, () => {
  console.log(`KinetiQ running at http://localhost:${PORT}`);
});
