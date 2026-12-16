import { ScrollView, StyleSheet } from 'react-native';
import type { ReactNode } from 'react';

/** A scrolling page that clears the iOS header (also for empty and error states). */
export function Screen({ children }: { children: ReactNode }) {
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps="handled"
      // iOS: the focused field scrolls clear of the keyboard, also at the
      // largest text sizes where the form is taller than the screen.
      automaticallyAdjustKeyboardInsets
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({ page: { padding: 16, gap: 12 } });
