import { ErrorState } from '@forma/ui/native';
import type { ReactNode } from 'react';
import { Screen } from './Screen';
import { useStore } from './store';

/**
 * The app, or a way to try again while the device's storage cannot be read:
 * starting empty would hide the reader's unsent changes and then replace them.
 */
export function StorageGate({ children }: { children: ReactNode }) {
  const { unreadable, reload } = useStore();
  if (!unreadable) return children;
  return (
    <Screen>
      <ErrorState
        title="Your saved data could not be opened"
        description="Nothing was changed. Changes waiting to sync are still on this device."
        onRetry={() => void reload()}
        headingLevel={1}
      />
    </Screen>
  );
}
