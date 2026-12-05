import { redirect } from 'next/navigation';

/** One log in page for everyone: admins are sent on to /admin after signing in. */
export default function AdminLoginPage() {
  redirect('/login?redirect=/admin');
}
