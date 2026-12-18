import {
  Button,
  EmptyState,
  FormaText,
  Input,
  LoadingState,
} from '@forma/ui/native';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { describePlace } from '../src/model';
import { RequestError } from '../src/model';
import { Screen } from '../src/Screen';
import { useStore } from '../src/store';
import { SyncStatus } from '../src/SyncStatus';
import { APP_VERSION } from '../src/version';

function SignIn() {
  const { signIn } = useStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await signIn(email, password);
    } catch (e) {
      setError(
        e instanceof RequestError && e.status === 401
          ? 'That email and password do not match an account.'
          : (e as Error).message
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen>
      <FormaText variant="heading" accessibilityRole="header">
        Sign in to read
      </FormaText>
      <FormaText>
        Your place and notes follow you between this app and the web.
      </FormaText>
      <Input
        label="Email"
        type="email"
        autoCapitalize="none"
        autoComplete="email"
        value={email}
        onChangeText={setEmail}
      />
      <Input
        label="Password"
        secureTextEntry
        autoComplete="password"
        value={password}
        onChangeText={setPassword}
        onSubmitEditing={submit}
      />
      {error && <FormaText accessibilityRole="alert">{error}</FormaText>}
      <Button onPress={submit} disabled={busy || !email || !password}>
        {busy ? 'Signing in…' : 'Sign in'}
      </Button>
    </Screen>
  );
}

/** The library: every book, with where you are in each. Deep link: bookverse:// */
export default function Library() {
  const { saved, ready, refreshBooks, signOut } = useStore();
  const [state, setState] = useState<'loading' | 'done'>('loading');

  useEffect(() => {
    if (!ready || !saved.account) return;
    void refreshBooks().finally(() => setState('done'));
  }, [ready, saved.account, refreshBooks]);

  if (!ready) return <LoadingState label="Opening your library" />;
  if (!saved.account) return <SignIn />;
  if (state === 'loading' && saved.books.length === 0)
    return <LoadingState label="Loading books" />;

  return (
    <FlatList
      contentInsetAdjustmentBehavior="automatic"
      data={saved.books}
      keyExtractor={(b) => String(b.id)}
      contentContainerStyle={styles.page}
      ListHeaderComponent={
        <View style={styles.header}>
          <FormaText variant="caption">{`Signed in as ${saved.account.displayName}`}</FormaText>
          <SyncStatus />
        </View>
      }
      ListEmptyComponent={
        <EmptyState
          title="No books yet"
          description="Connect once to load the library."
          headingLevel={2}
        />
      }
      renderItem={({ item }) => {
        const place = saved.places[item.id];
        return (
          <Pressable
            style={styles.item}
            accessibilityRole="button"
            accessibilityLabel={`${item.title}${
              place ? `, at ${describePlace(place)}` : ''
            }`}
            accessibilityHint="Opens the book"
            onPress={() => router.push(`/book/${item.id}`)}
          >
            <FormaText variant="label">{item.title}</FormaText>
            {place && (
              <FormaText variant="caption">{`At ${describePlace(
                place
              )}`}</FormaText>
            )}
          </Pressable>
        );
      }}
      ListFooterComponent={
        <View style={styles.footer}>
          <Button variant="ghost" onPress={() => void signOut()}>
            Sign out
          </Button>
          <FormaText variant="caption">{`Version ${APP_VERSION}`}</FormaText>
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  page: { padding: 16 },
  header: { gap: 8, marginBottom: 8 },
  item: {
    minHeight: 48,
    paddingVertical: 10,
    justifyContent: 'center',
    gap: 2,
  },
  footer: { marginTop: 16, alignItems: 'flex-start' },
});
