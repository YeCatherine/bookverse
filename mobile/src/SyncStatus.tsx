import { Button, FormaText } from '@forma/ui/native';
import { StyleSheet, View } from 'react-native';
import { useStore } from './store';

/** What has not reached the API yet, in words, with a way to retry now. */
export function SyncStatus() {
  const { saved, sync, syncNow } = useStore();
  const waiting = saved.outbox.length;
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
          : 'All changes synced.';
  return (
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
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  text: { flexShrink: 1 },
});
