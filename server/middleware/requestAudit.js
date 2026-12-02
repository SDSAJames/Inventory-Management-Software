import { logAudit } from '../db/database.js';

/** Record API access after the response is complete, including denied requests. */
export function requestAudit(req, res, next) {
  if (!req.path.startsWith('/api/')) return next();
  const startedAt = performance.now();
  res.once('finish', () => {
    const failedLogin = req.path === '/api/auth/login' && res.statusCode >= 400;
    const attemptedLogin = failedLogin
      ? String(req.body?.knoxId || req.body?.username || '').trim().slice(0, 120)
      : '';
    const actor = req.user || (attemptedLogin ? { username: attemptedLogin } : null);
    const path = req.path.slice(0, 500);
    const details = {
      method: req.method,
      path,
      statusCode: res.statusCode,
      durationMs: Math.max(0, Math.round(performance.now() - startedAt)),
      clientIp: req.ip || req.socket?.remoteAddress || 'unknown',
      remoteAddress: req.socket?.remoteAddress || '',
      forwardedFor: String(req.get('x-forwarded-for') || '').slice(0, 300),
      userAgent: String(req.get('user-agent') || '').slice(0, 500),
      access: req.user ? 'authenticated' : failedLogin ? 'failed-login' : 'anonymous',
      ...(attemptedLogin ? { attemptedLogin } : {}),
    };
    logAudit('API_REQUEST', 'http', `${req.method} ${path}`, details, actor);
  });
  next();
}
