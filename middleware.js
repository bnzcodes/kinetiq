import { getUserById } from './db.js';

export function requireAuth(req, res, next) {
  if (!req.session.userId) return res.redirect('/login');
  const user = getUserById(req.session.userId);
  if (!user) {
    req.session.destroy(() => res.redirect('/login'));
    return;
  }
  req.user = user;
  next();
}
