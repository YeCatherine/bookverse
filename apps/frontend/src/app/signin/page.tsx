import type { Metadata } from 'next';
import { AuthForm } from '@/components/account/AuthForm';

export const metadata: Metadata = { title: 'Sign in · BookVerse' };

export default function SignInPage() {
  return <AuthForm mode="signin" />;
}
