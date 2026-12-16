'use client';
import React, { useState } from 'react';
import { Button } from '@forma/ui';
import type { Progress } from '@/lib/reading';

/**
 * Shown when the reader is behind the furthest place they reached (here or
 * on another device): go there, or make where they are now their place.
 */
export function FurtherNotice({
  furthest,
  onGoThere,
  onMakeThisMyPlace,
}: {
  furthest: Progress;
  onGoThere: () => void;
  onMakeThisMyPlace: () => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <section
      aria-label="Your reading place"
      className="border-t border-forma-border bg-forma-subtle"
    >
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2">
        <p role="status" className="text-forma-text">
          You’ve read further: chapter {furthest.chapter}, paragraph{' '}
          {furthest.paragraph + 1}.
          {failed && ' Could not save your place. Try again.'}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onPress={onGoThere}>
            Go there
          </Button>
          <Button
            variant="ghost"
            size="sm"
            loading={saving}
            onPress={async () => {
              setSaving(true);
              setFailed(false);
              try {
                await onMakeThisMyPlace();
              } catch {
                setFailed(true);
              } finally {
                setSaving(false);
              }
            }}
          >
            Make this my place
          </Button>
        </div>
      </div>
    </section>
  );
}
