import type { Metadata } from 'next';
import { AuthForm } from '@/components/account/AuthForm';

export const metadata: Metadata = { title: 'Create your account · BookVerse' };

export default function SignUpPage() {
  return <AuthForm mode="signup" />;
}
