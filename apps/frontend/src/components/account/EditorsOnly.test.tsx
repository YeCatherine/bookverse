import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EditorsOnly } from './EditorsOnly';

const account = vi.hoisted(() => ({
  current: { status: 'loading', account: null } as never,
}));
vi.mock('./AccountProvider', () => ({ useAccount: () => account.current }));
vi.mock('next/navigation', () => ({ usePathname: () => '/book/1/edit' }));

const form = <form aria-label="Edit book" />;

describe('EditorsOnly', () => {
  beforeEach(() => {
    account.current = { status: 'loading', account: null } as never;
  });

  it('shows the form to an editor', () => {
    account.current = {
      status: 'signed-in',
      account: { role: 'editor' },
    } as never;
    render(<EditorsOnly>{form}</EditorsOnly>);
    expect(screen.getByRole('form', { name: 'Edit book' })).toBeInTheDocument();
  });

  it('tells a reader that only editors change the catalog', () => {
    account.current = {
      status: 'signed-in',
      account: { role: 'reader' },
    } as never;
    render(<EditorsOnly>{form}</EditorsOnly>);
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
    expect(
      screen.getByText(/Only editors can add, change or delete/),
    ).toBeInTheDocument();
  });

  it('sends a signed-out visitor to sign in and back to this page', () => {
    account.current = { status: 'signed-out', account: null } as never;
    render(<EditorsOnly>{form}</EditorsOnly>);
    expect(
      screen.getByRole('link', {
        name: 'Sign in as an editor to change the catalog',
      }),
    ).toHaveAttribute('href', '/signin?next=%2Fbook%2F1%2Fedit');
  });

  it('never flashes the form while the sign-in is checked', () => {
    render(<EditorsOnly>{form}</EditorsOnly>);
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Checking your sign-in…',
    );
  });
});
