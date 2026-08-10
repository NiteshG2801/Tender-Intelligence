import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { verifyPassword } from '@/lib/auth/hash';
import { createSession, SESSION_COOKIE } from '@/lib/auth/session';

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid email or password.' }, { status: 400 });
  }

  const { email, password } = parsed.data;
  const user = await db.user.findUnique({ where: { email: email.toLowerCase() } });
  if (!user) {
    return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
  }

  const session = await createSession(user.id);

  const res = NextResponse.json({
    user: { id: user.id, email: user.email, name: user.name, role: user.role }
  });
  res.cookies.set(SESSION_COOKIE, session.id, {
    httpOnly: true,
    sameSite: 'lax',
    // Deliberately NOT tied to NODE_ENV: this app is commonly self-hosted
    // behind plain HTTP (e.g. straight `docker compose up`, or a bare VPS
    // port) even in a "production" build. A `Secure` cookie is silently
    // dropped by every browser over HTTP, which breaks login with no visible
    // error. Opt in explicitly once this is actually served over HTTPS.
    secure: process.env.COOKIE_SECURE === 'true',
    path: '/',
    expires: session.expiresAt
  });
  return res;
}
