import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import type { Role, User } from '@prisma/client';
import { SESSION_COOKIE } from './constants';

export { SESSION_COOKIE };
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export type SessionUser = Pick<User, 'id' | 'email' | 'name' | 'role'>;

export async function createSession(userId: string): Promise<{ id: string; expiresAt: Date }> {
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  const session = await db.session.create({
    data: { userId, expiresAt }
  });
  return session;
}

export async function destroySessionById(sessionId: string): Promise<void> {
  await db.session.delete({ where: { id: sessionId } }).catch(() => undefined);
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const cookieStore = cookies();
  const sessionId = cookieStore.get(SESSION_COOKIE)?.value;
  if (!sessionId) return null;

  const session = await db.session.findUnique({
    where: { id: sessionId },
    include: { user: true }
  });

  if (!session || session.expiresAt < new Date()) {
    if (session) await destroySessionById(session.id);
    return null;
  }

  return {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
    role: session.user.role
  };
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error('UNAUTHENTICATED');
  }
  return user;
}

export function roleAtLeast(role: Role, minimum: Role): boolean {
  const order: Role[] = ['VIEWER', 'REVIEWER', 'BID_MANAGER', 'ADMIN'];
  return order.indexOf(role) >= order.indexOf(minimum);
}

/**
 * Combines the "authenticated, and at least this role" check every mutating
 * route needs into one call. Returns the user on success, or a ready-to-return
 * NextResponse on failure — callers do `if ('response' in auth) return
 * auth.response;` instead of hand-rolling the try/catch + role check.
 */
export async function requireRoleOrResponse(
  minimum: Role,
  forbiddenMessage = 'You do not have permission to perform this action.'
): Promise<{ user: SessionUser; response?: undefined } | { user?: undefined; response: NextResponse }> {
  let user: SessionUser;
  try {
    user = await requireUser();
  } catch {
    return { response: NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 }) };
  }
  if (!roleAtLeast(user.role, minimum)) {
    return { response: NextResponse.json({ error: forbiddenMessage }, { status: 403 }) };
  }
  return { user };
}
