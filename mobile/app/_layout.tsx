import { FormaProvider, ToastProvider } from '@forma/ui/native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StorageGate } from '../src/StorageGate';
import { StoreProvider } from '../src/store';

/** Native stack navigation: system back gesture and header back button. */
export default function RootLayout() {
  const scheme = useColorScheme();
  return (
    <SafeAreaProvider>
      <FormaProvider
        brand="bookverse"
        mode={scheme === 'dark' ? 'dark' : 'light'}
      >
        <ToastProvider>
          <StoreProvider>
            <StatusBar style="auto" />
            <StorageGate>
              <Stack>
                <Stack.Screen name="index" options={{ title: 'Library' }} />
                <Stack.Screen name="book/[id]" options={{ title: 'Book' }} />
                <Stack.Screen
                  name="read/[id]/[chapter]"
                  options={{ title: 'Reading' }}
                />
              </Stack>
            </StorageGate>
          </StoreProvider>
        </ToastProvider>
      </FormaProvider>
    </SafeAreaProvider>
  );
}
