import {
  Button,
  Card,
  ErrorState,
  FormaText,
  LoadingState,
} from '@forma/ui/native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { describePlace, notesOf } from '../../src/model';
import { Screen } from '../../src/Screen';
import { useStore } from '../../src/store';
import { SyncStatus } from '../../src/SyncStatus';

const readHref = (bookId: number, chapter: number, paragraph = 0) =>
  `/read/${bookId}/${chapter}?p=${paragraph}` as const;

/** One book: continue where you stopped (here or on the web), chapters, notes. */
export default function BookScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const bookId = Number(id);
  const { saved, ready, openBook } = useStore();
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(!(await openBook(bookId)));
  }, [bookId, openBook]);

  // Reload when the queued changes are sent, to pick up the API's place.
  const synced = saved.outbox.length === 0;
  useEffect(() => {
    if (ready && saved.account && synced) void load();
  }, [ready, saved.account, synced, load]);

  const book = saved.books.find((b) => b.id === bookId);
  const chapters = saved.chapters[bookId];
  const place = saved.places[bookId];
  const notes = notesOf(saved, bookId);

  if (!chapters) {
    if (failed)
      return (
        <Screen>
          <ErrorState
            title="This book is not on this device yet"
            description="Connect once to open it; after that it opens offline."
            onRetry={load}
            headingLevel={1}
          />
        </Screen>
      );
    return <LoadingState label="Opening the book" />;
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: book?.title ?? 'Book' }} />
      <FormaText variant="heading" accessibilityRole="header">
        {book?.title ?? `Book ${bookId}`}
      </FormaText>
      <SyncStatus />
      {chapters.length === 0 ? (
        <FormaText>This book has no chapters to read yet.</FormaText>
      ) : place ? (
        <Button
          onPress={() =>
            router.push(readHref(bookId, place.chapter, place.paragraph))
          }
        >
          {`Continue reading: ${describePlace(place)}`}
        </Button>
      ) : (
        <Button
          onPress={() =>
            router.push(readHref(bookId, chapters[0]?.position ?? 1))
          }
        >
          Start reading
        </Button>
      )}
      <FormaText variant="heading" accessibilityRole="header">
        Chapters
      </FormaText>
      <View style={styles.list}>
        {chapters.map((c) => (
          <Button
            key={c.position}
            variant="secondary"
            onPress={() => router.push(readHref(bookId, c.position))}
          >
            {`Chapter ${c.position}: ${c.title}`}
          </Button>
        ))}
      </View>
      <FormaText variant="heading" accessibilityRole="header">
        {`Notes (${notes.length})`}
      </FormaText>
      {notes.length === 0 ? (
        <FormaText variant="caption">
          Tap a paragraph while reading to add a note.
        </FormaText>
      ) : (
        notes.map((n) => (
          <Card key={n.clientId}>
            <FormaText variant="caption">
              {`Chapter ${n.chapter}${
                'pending' in n ? ' · waiting to sync' : ''
              }`}
            </FormaText>
            <FormaText>{`“${n.quote}”`}</FormaText>
            {n.note && <FormaText variant="label">{n.note}</FormaText>}
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ list: { gap: 8 } });
