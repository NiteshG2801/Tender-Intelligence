import { PrismaClient, Role } from '@prisma/client';
import bcrypt from 'bcryptjs';

const db = new PrismaClient();

const DEMO_USERS: { email: string; name: string; role: Role; password: string }[] = [
  { email: 'info@goodwilladvance.com', name: 'GACC', role: 'ADMIN', password: 'admin123' },
  { email: 'bidmanager@demo.test', name: 'Bilal Bid Manager', role: 'BID_MANAGER', password: 'bidmanager123' },
  { email: 'reviewer@demo.test', name: 'Reva Reviewer', role: 'REVIEWER', password: 'reviewer123' },
  { email: 'viewer@demo.test', name: 'Vik Viewer', role: 'VIEWER', password: 'viewer123' }
];

async function main() {
  for (const u of DEMO_USERS) {
    const passwordHash = await bcrypt.hash(u.password, 10);
    await db.user.upsert({
      where: { email: u.email },
      update: { name: u.name, role: u.role },
      create: { email: u.email, name: u.name, role: u.role, passwordHash }
    });
  }
  // eslint-disable-next-line no-console
  console.log('Seeded demo users:', DEMO_USERS.map((u) => `${u.email} / ${u.password}`).join(', '));
}

main()
  .catch((e) => {
    // eslint-disable-next-line no-console
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
