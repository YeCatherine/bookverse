import {
  Button,
  ErrorState,
  FormaText,
  Input,
  LoadingState,
} from '@forma/ui/native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { resolveAnchor } from '../../../../apps/frontend/src/lib/annotations';
import { notesOf, paragraphsOf } from '../../../src/model';
import type { Chapter } from '../../../src/model';
import { Screen } from '../../../src/Screen';
import { useStore } from '../../../src/store';

/** What FlatList reports about a row on screen. */
type Seen = { index?: number | null; isViewable: boolean };

/**
 * A chapter, one paragraph per row. The first paragraph on screen is your
 * place: kept on the device at once and sent to the API when it settles.
 * Tap a paragraph to add a note. Text follows the system text size.
 * Deep link: bookverse://read/<book>/<chapter>?p=<paragraph>
 */
export default function Reader() {
  const params = useLocalSearchParams<{
    id: string;
    chapter: string;
    p?: string;
  }>();
  const bookId = Number(params.id);
  const position = Number(params.chapter);
  const startAt = /^\d{1,5}$/.test(params.p ?? '') ? Number(params.p) : 0;
  const { saved, ready, loadChapter, setPlace, addNote } = useStore();
  const [chapter, setChapter] = useState<Chapter | null | undefined>(undefined);
  const [selected, setSelected] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const list = useRef<FlatList<string>>(null);
  // Until the first scroll lands, the rows on screen are not the reader's place.
  const settled = useRef(false);
  // Only the reader's own scrolling moves the place; a programmatic scroll
  // or a late layout pass must not (a short chapter cannot bring its last
  // paragraph to the top, so "first visible" would be the one before it).
  const dragged = useRef(false);

  const load = useCallback(async () => {
    setChapter(undefined);
    setChapter(await loadChapter(bookId, position));
  }, [bookId, position, loadChapter]);

  useEffect(() => {
    if (ready) void load();
  }, [ready, load]);

  const paragraphs = useMemo(
    () => (chapter ? paragraphsOf(chapter.body) : []),
    [chapter]
  );
  const notesByParagraph = useMemo(() => {
    const map = new Map<number, string[]>();
    for (const n of notesOf(saved, bookId)) {
      if (n.chapter !== position) continue;
      const at = resolveAnchor(n, paragraphs);
      if (at.kind === 'orphan') continue;
      map.set(at.paragraph, [
        ...(map.get(at.paragraph) ?? []),
        n.note ?? 'Highlighted',
      ]);
    }
    return map;
  }, [saved, bookId, position, paragraphs]);
  const place = saved.places[bookId];
  const here = place?.chapter === position ? place.paragraph : undefined;
  const next = saved.chapters[bookId]?.find((c) => c.position === position + 1);

  // FlatList keeps the first onViewableItemsChanged it gets; it calls
  // through this ref so the handler always sees the current screen.
  const onViewable = useRef((_: Seen[]) => {});
  useEffect(() => {
    onViewable.current = (seen) => {
      const first = seen.find((v) => v.isViewable)?.index;
      if (first == null) return;
      if (settled.current && dragged.current)
        setPlace(bookId, { chapter: position, paragraph: first, offset: 0 });
    };
  }, [bookId, position, setPlace]);
  const viewability = useRef({ itemVisiblePercentThreshold: 50 });
  const onViewableItemsChanged = useRef((info: { viewableItems: Seen[] }) =>
    onViewable.current(info.viewableItems)
  );

  // Opening a chapter at a place (also a new place on this same screen,
  // as a deep link does) scrolls there and makes it the reader's place.
  useEffect(() => {
    if (paragraphs.length === 0) return;
    settled.current = false;
    dragged.current = false;
    const index = Math.min(startAt, paragraphs.length - 1);
    // The start of a chapter keeps its title and place line in view.
    const scroll = setTimeout(
      () =>
        index === 0
          ? list.current?.scrollToOffset({ offset: 0, animated: false })
          : list.current?.scrollToIndex({ index, animated: false }),
      50
    );
    const settle = setTimeout(() => {
      settled.current = true;
      setPlace(bookId, { chapter: position, paragraph: index, offset: 0 });
    }, 450);
    return () => {
      clearTimeout(scroll);
      clearTimeout(settle);
    };
  }, [paragraphs, startAt, bookId, position, setPlace]);

  if (chapter === undefined)
    return <LoadingState label="Opening the chapter" />;
  if (chapter === null)
    return (
      <Screen>
        <ErrorState
          title="This chapter is not on this device"
          description="Connect once to read it; after that it opens offline."
          onRetry={load}
          headingLevel={1}
        />
      </Screen>
    );

  return (
    <FlatList
      ref={list}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      data={paragraphs}
      keyExtractor={(_, i) => String(i)}
      contentContainerStyle={styles.page}
      onScrollToIndexFailed={({ index, averageItemLength }) => {
        list.current?.scrollToOffset({
          offset: index * averageItemLength,
          animated: false,
        });
        setTimeout(
          () => list.current?.scrollToIndex({ index, animated: false }),
          100
        );
      }}
      onScrollBeginDrag={() => {
        dragged.current = true;
      }}
      viewabilityConfig={viewability.current}
      onViewableItemsChanged={onViewableItemsChanged.current}
      ListHeaderComponent={
        <View style={styles.header}>
          <Stack.Screen options={{ title: `Chapter ${chapter.position}` }} />
          <FormaText variant="heading" accessibilityRole="header">
            {`Chapter ${chapter.position}: ${chapter.title}`}
          </FormaText>
          <FormaText variant="caption" accessibilityLiveRegion="polite">
            {`Your place: paragraph ${(here ?? 0) + 1} of ${paragraphs.length}`}
          </FormaText>
        </View>
      }
      renderItem={({ item, index }) => {
        const notes = notesByParagraph.get(index);
        const open = selected === index;
        return (
          <View style={styles.block}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Paragraph ${index + 1}${
                notes ? ', has a note' : ''
              }`}
              accessibilityHint="Adds a note to this paragraph"
              accessibilityState={{ expanded: open }}
              onPress={() => {
                setSelected(open ? null : index);
                setDraft('');
              }}
              style={[styles.paragraph, notes && styles.noted]}
            >
              <FormaText style={styles.text}>{item.trim()}</FormaText>
            </Pressable>
            {notes?.map((n, i) => (
              <FormaText key={i} variant="caption">{`Note: ${n}`}</FormaText>
            ))}
            {open && (
              <View style={styles.editor}>
                <Input
                  label={`Note on paragraph ${index + 1}`}
                  value={draft}
                  onChangeText={setDraft}
                  multiline
                  autoFocus
                />
                <View style={styles.row}>
                  <Button
                    size="sm"
                    disabled={!draft.trim()}
                    onPress={() => {
                      if (addNote(bookId, position, index, item, draft))
                        setSelected(null);
                    }}
                  >
                    Save note
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onPress={() => setSelected(null)}
                  >
                    Cancel
                  </Button>
                </View>
              </View>
            )}
          </View>
        );
      }}
      ListFooterComponent={
        <View style={styles.footer}>
          <FormaText variant="caption">End of chapter</FormaText>
          {next ? (
            <Button
              onPress={() =>
                router.replace(`/read/${bookId}/${next.position}?p=0`)
              }
            >
              {`Next: Chapter ${next.position}`}
            </Button>
          ) : (
            <Button variant="secondary" onPress={() => router.back()}>
              Back to the book
            </Button>
          )}
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  page: { padding: 16 },
  header: { gap: 4, marginBottom: 12 },
  block: { marginBottom: 14, gap: 4 },
  paragraph: { borderRadius: 6, padding: 4, minHeight: 44 },
  noted: { borderLeftWidth: 4, borderLeftColor: '#741529', paddingLeft: 8 },
  text: { lineHeight: undefined },
  editor: { gap: 8, marginTop: 4 },
  row: { flexDirection: 'row', gap: 8 },
  footer: { gap: 8, marginTop: 8, marginBottom: 32 },
});
