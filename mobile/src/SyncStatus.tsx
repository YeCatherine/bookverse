import { Button, FormaText } from '@forma/ui/native';
import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import { describeRefused, refusedNote } from './model';
import { useStore } from './store';

/**
 * What has not reached the API yet, in words, with a way to retry now; and
 * what the API refused, which stays listed until the reader dismisses it.
 */
export function SyncStatus() {
  const { saved, sync, syncNow, dismiss } = useStore();
  const waiting = saved.outbox.length;
  const refused = saved.attention;
  const heading = `Needs attention: ${refused.length} ${
    refused.length === 1 ? 'change was' : 'changes were'
  } not saved`;
  // The alert role does not make iOS VoiceOver speak, and the live region is
  // Android-only, so on iOS say it when a refusal arrives (not when the list
  // is first shown, shrinks or just re-renders). Android already speaks it.
  const announced = useRef(refused.length);
  useEffect(() => {
    if (refused.length > announced.current && Platform.OS === 'ios')
      AccessibilityInfo.announceForAccessibility(heading);
    announced.current = refused.length;
  }, [refused.length, heading]);
  const text =
    sync === 'signed-out'
      ? 'Your session ended. Sign out and in again; your changes stay on this device.'
      : sync === 'offline'
        ? waiting > 0
          ? `Offline: ${waiting} ${
              waiting === 1 ? 'change' : 'changes'
            } will sync when you reconnect.`
          : 'Offline: showing what is saved on this device.'
        : waiting > 0
          ? `Syncing ${waiting} ${waiting === 1 ? 'change' : 'changes'}…`
          : refused.length > 0
            ? 'Everything else is synced.'
            : 'All changes synced.';
  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <FormaText
          variant="caption"
          accessibilityLiveRegion="polite"
          accessibilityRole={
            sync === 'offline' || sync === 'signed-out' ? 'alert' : undefined
          }
          style={styles.text}
        >
          {text}
        </FormaText>
        {(sync === 'offline' || waiting > 0) && (
          <Button variant="secondary" size="sm" onPress={() => void syncNow()}>
            Sync now
          </Button>
        )}
      </View>
      {refused.length > 0 && (
        // The container is not `accessible`: on iOS that would make it one
        // element and hide each change and its Dismiss button from VoiceOver.
        <View style={styles.box}>
          <FormaText
            variant="caption"
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
          >
            {heading}
          </FormaText>
          {refused.map((r) => (
            <View key={r.id} style={styles.row}>
              <View style={styles.text}>
                <FormaText variant="caption">
                  {describeRefused(r, saved.books)}
                </FormaText>
                {refusedNote(r) && (
                  <FormaText variant="caption">
                    {`Your note: ${refusedNote(r)}`}
                  </FormaText>
                )}
              </View>
              <Button
                variant="secondary"
                size="sm"
                accessibilityLabel={`Dismiss: ${describeRefused(
                  r,
                  saved.books
                )}`}
                onPress={() => dismiss(r.id)}
              >
                Dismiss
              </Button>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  text: { flexShrink: 1 },
});
