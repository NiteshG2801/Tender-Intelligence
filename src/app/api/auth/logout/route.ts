import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { destroySessionById, SESSION_COOKIE } from '@/lib/auth/session';

export async function POST(_req: NextRequest) {
  const sessionId = cookies().get(SESSION_COOKIE)?.value;
  if (sessionId) await destroySessionById(sessionId);

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, '', { path: '/', expires: new Date(0) });
  return res;
}
