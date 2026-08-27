import { Router } from 'express';
import bcrypt from 'bcryptjs';
import {
  createUser,
  getUserByUsername,
  getUserByEmail,
  getUserByVerificationToken,
  markVerified,
} from './db.js';
import { sendVerificationEmail } from './mailer.js';

const router = Router();

function validateSignup({ username, email, password }) {
  const errors = [];
  if (!username || username.length < 3) errors.push('Username must be at least 3 characters.');
  if (!/^[a-zA-Z0-9_]+$/.test(username || ''))
    errors.push('Username may only contain letters, numbers, and underscores.');
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    errors.push('A valid email is required.');
  if (!password || password.length < 8) errors.push('Password must be at least 8 characters.');
  return errors;
}

router.post('/signup', async (req, res) => {
  const { username, email, password } = req.body || {};
  const errors = validateSignup({ username, email, password });
  if (errors.length) return res.status(400).render('signup', { errors, values: { username, email } });

  if (getUserByUsername(username)) return res.status(400).render('signup', { errors: ['Username is taken.'], values: { username, email } });
  if (getUserByEmail(email)) return res.status(400).render('signup', { errors: ['Email is already registered.'], values: { username, email } });

  const passwordHash = await bcrypt.hash(password, 10);
  const { verificationToken } = createUser(username, email, passwordHash);
  const origin = `${req.protocol}://${req.get('host')}`;
  await sendVerificationEmail(email, verificationToken, origin);

  res.render('message', {
    title: 'Check your inbox',
    message: `We sent a verification link to ${email}. Click it to activate your account. (In dev mode the link is also printed in the server console.)`,
  });
});

router.get('/verify', async (req, res) => {
  const { token } = req.query;
  if (!token) return res.status(400).render('message', { title: 'Invalid link', message: 'Missing verification token.' });

  const user = getUserByVerificationToken(token);
  if (!user) return res.status(400).render('message', { title: 'Invalid link', message: 'This verification link is invalid or already used.' });

  markVerified(token);
  res.render('message', {
    title: 'Email verified',
    message: 'Your email is verified. You can now log in.',
    cta: { href: '/login', label: 'Go to login' },
  });
});

router.post('/login', async (req, res) => {
  const { username, password } = req.body || {};
  const user = getUserByUsername(username);
  if (!user || !(await bcrypt.compare(password || '', user.password_hash)))
    return res.status(401).render('login', { error: 'Invalid username or password.', values: { username } });

  if (!user.verified)
    return res.status(403).render('login', { error: 'Please verify your email before logging in.', values: { username } });

  req.session.userId = user.id;
  res.redirect('/dashboard');
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/'));
});

export default router;
