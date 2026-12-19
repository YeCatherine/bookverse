import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { FurtherNotice } from './FurtherNotice';

const furthest = { chapter: 3, paragraph: 4 } as never;

describe('FurtherNotice', () => {
  it('names the furthest place in reader terms (paragraphs count from 1)', () => {
    render(
      <FurtherNotice
        furthest={furthest}
        onGoThere={vi.fn()}
        onMakeThisMyPlace={vi.fn()}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      'You’ve read further: chapter 3, paragraph 5.',
    );
  });

  it('goes to the furthest place', async () => {
    const onGoThere = vi.fn();
    render(
      <FurtherNotice
        furthest={furthest}
        onGoThere={onGoThere}
        onMakeThisMyPlace={vi.fn()}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Go there' }));
    expect(onGoThere).toHaveBeenCalledOnce();
  });

  it('says so when the place could not be saved, and clears it on retry', async () => {
    const onMakeThisMyPlace = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(undefined);
    render(
      <FurtherNotice
        furthest={furthest}
        onGoThere={vi.fn()}
        onMakeThisMyPlace={onMakeThisMyPlace}
      />,
    );
    const button = screen.getByRole('button', { name: /Make this my place/ });
    await userEvent.click(button);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Could not save your place. Try again.',
    );
    await userEvent.click(button);
    expect(screen.getByRole('status')).not.toHaveTextContent('Could not save');
    expect(onMakeThisMyPlace).toHaveBeenCalledTimes(2);
  });
});
