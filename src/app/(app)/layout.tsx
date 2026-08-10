import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/session';
import { TopNav } from '@/components/layout/TopNav';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  return (
    <div className="min-h-screen">
      <TopNav userName={user.name} userRole={user.role} />
      {children}
    </div>
  );
}
