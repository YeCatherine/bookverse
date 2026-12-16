'use client';
import React, { useState } from 'react';
import { Button } from '@forma/ui';

/**
 * Shares the page's canonical link: the system share sheet where there is
 * one, else the clipboard. If neither works the link is shown to copy by
 * hand.
 */
export function ShareLink({ url, title }: { url: string; title: string }) {
  const [message, setMessage] = useState('');
  const [manual, setManual] = useState(false);

  const share = async () => {
    setMessage('');
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        // The reader closed the share sheet: nothing to report.
        if ((error as Error).name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setMessage('Link copied.');
    } catch {
      setManual(true);
      setMessage('Copy the link below.');
    }
  };

  return (
    <div className="mt-6">
      <Button variant="secondary" onPress={share}>
        Share this book
      </Button>
      <p role="status" className="mt-2 text-forma-muted">
        {message}
      </p>
      {manual && (
        <label className="mt-2 block">
          <span className="block text-sm text-forma-muted">Link</span>
          <input
            readOnly
            value={url}
            onFocus={(event) => event.currentTarget.select()}
            className="mt-1 w-full rounded-control border border-forma-border-strong bg-forma-surface px-3 py-2"
          />
        </label>
      )}
    </div>
  );
}
