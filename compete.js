import { Router } from 'express';
import { requireAuth } from './middleware.js';
import { getQuestions, getQuestionsWithAnswers, insertResult, getLeaderboard } from './db.js';

const router = Router();
const TIME_LIMIT_MS = 120000;

function normalize(str) {
  return String(str || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

router.get('/compete', requireAuth, (req, res) => {
  res.render('compete', { title: 'Compete', limitSeconds: TIME_LIMIT_MS / 1000 });
});

router.post('/compete/start', requireAuth, (req, res) => {
  req.session.competition = { start: Date.now() };
  res.redirect('/compete/quiz');
});

router.get('/compete/quiz', requireAuth, (req, res) => {
  if (!req.session.competition) return res.redirect('/compete');
  res.render('quiz', {
    title: 'Timed Competition',
    questions: getQuestions(),
    limitSeconds: TIME_LIMIT_MS / 1000,
  });
});

router.post('/compete/submit', requireAuth, (req, res) => {
  if (!req.session.competition) return res.redirect('/compete');

  const elapsed = Date.now() - req.session.competition.start;
  const timedOut = elapsed > TIME_LIMIT_MS;
  const questions = getQuestionsWithAnswers();

  let score = 0;
  for (const q of questions) {
    const given = req.body[`q_${q.id}`];
    if (given && normalize(given) === normalize(q.answer)) score += 1;
  }

  const durationMs = timedOut ? TIME_LIMIT_MS : elapsed;
  insertResult(req.session.userId, score, questions.length, durationMs, timedOut);
  delete req.session.competition;

  res.render('result', {
    title: 'Results',
    score,
    total: questions.length,
    durationMs,
    timedOut,
  });
});

router.get('/leaderboard', requireAuth, (req, res) => {
  res.render('leaderboard', {
    title: 'Leaderboard',
    board: getLeaderboard(),
    currentUser: req.user.username,
  });
});

export default router;
