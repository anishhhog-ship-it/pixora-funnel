import { redirect } from 'next/navigation';

/** Old address: verification now happens on the log in page. */
export default function VerifyPage() {
  redirect('/login');
}
