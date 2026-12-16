'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { Button, Card, Input } from '@forma/ui';
import { apiResponseMessage } from '@/lib/api';
import { safeNextPath } from '@/lib/account';
import { useAccount } from './AccountProvider';

const FALLBACK_ERROR =
  'Could not reach BookVerse. Check your connection and try again.';

/** The sign-in form, or with `mode="signup"` the create-account form. */
export function AuthForm({ mode }: { mode: 'signin' | 'signup' }) {
  const { signIn, signUp } = useAccount();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const signingUp = mode === 'signup';

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (signingUp) {
        await signUp(email, displayName, password);
      } else {
        await signIn(email, password);
      }
      const next = new URLSearchParams(window.location.search).get('next');
      router.push(safeNextPath(next));
    } catch (err) {
      setError(apiResponseMessage(err) ?? FALLBACK_ERROR);
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-8">
      <h1 className="mb-6 font-heading text-3xl text-forma-text">
        {signingUp ? 'Create your account' : 'Sign in'}
      </h1>
      {error && (
        <p role="alert" className="mb-4 text-forma-danger">
          {error}
        </p>
      )}
      <Card>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Email"
            type="email"
            name="email"
            autoComplete="email"
            required
            value={email}
            onChangeText={setEmail}
          />
          {signingUp && (
            <Input
              label="Display name"
              name="displayName"
              autoComplete="nickname"
              required
              maxLength={80}
              value={displayName}
              onChangeText={setDisplayName}
            />
          )}
          <Input
            label="Password"
            type="password"
            name="password"
            autoComplete={signingUp ? 'new-password' : 'current-password'}
            required
            minLength={signingUp ? 12 : undefined}
            maxLength={128}
            hint={signingUp ? 'At least 12 characters.' : undefined}
            value={password}
            onChangeText={setPassword}
          />
          <Button type="submit" className="w-full" loading={busy}>
            {signingUp ? 'Create account' : 'Sign in'}
          </Button>
        </form>
      </Card>
      <p className="mt-6">
        {signingUp ? 'Already have an account? ' : 'New to BookVerse? '}
        <Link
          href={signingUp ? '/signin' : '/signup'}
          className="inline-flex min-h-11 items-center text-forma-accent-text underline underline-offset-4"
        >
          {signingUp ? 'Sign in' : 'Create an account'}
        </Link>
      </p>
    </div>
  );
}
