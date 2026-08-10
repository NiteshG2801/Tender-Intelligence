// Kept separate from session.ts so that files which only need the cookie name
// (notably middleware.ts, which runs in the Edge Runtime) don't transitively
// pull in session.ts's `db` import — Prisma Client cannot run in the Edge
// Runtime, and that import chain previously bundled it into middleware.js.
export const SESSION_COOKIE = 'tender_session';
