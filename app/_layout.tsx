/**
 * THE SYSTEM — the root layout.
 *
 * Fonts load before the first render and the splash screen is held, so there
 * is never a flash of fallback text (docs/design.md 17).
 */

import {
  BricolageGrotesque_600SemiBold,
  BricolageGrotesque_700Bold,
  useFonts as useBricolage,
} from '@expo-google-fonts/bricolage-grotesque';
import {
  Figtree_400Regular,
  Figtree_500Medium,
  Figtree_600SemiBold,
  useFonts as useFigtree,
} from '@expo-google-fonts/figtree';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ReduceMotion, ReducedMotionConfig } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { StoreProvider } from '../src/state/store';
import { colors } from '../src/theme/tokens';

// The background task has to be defined before the app goes to the
// background, so it is registered as the layout loads.
import '../src/services/scheduler';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout(): React.ReactElement {
  const [bricolageLoaded] = useBricolage({
    BricolageGrotesque_600SemiBold,
    BricolageGrotesque_700Bold,
  });
  const [figtreeLoaded] = useFigtree({
    Figtree_400Regular,
    Figtree_500Medium,
    Figtree_600SemiBold,
  });

  const ready = bricolageLoaded && figtreeLoaded;

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  const onLayout = useCallback(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return <View style={styles.holder} onLayout={onLayout} />;

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <StoreProvider>
          {/* Every animation in the app respects the system setting for
              reduced motion (docs/design.md 8). */}
          <ReducedMotionConfig mode={ReduceMotion.System} />
          <StatusBar style="light" />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.space },
              animation: 'fade',
            }}
          >
            <Stack.Screen name="index" />
            <Stack.Screen name="awakening" options={{ animation: 'slide_from_bottom' }} />
            <Stack.Screen name="quest" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
            <Stack.Screen name="interrupt" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
            <Stack.Screen name="complete-day" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
            <Stack.Screen name="return" options={{ presentation: 'fullScreenModal' }} />
            <Stack.Screen name="plan-reveal" options={{ presentation: 'fullScreenModal' }} />
            <Stack.Screen name="gate" options={{ presentation: 'fullScreenModal' }} />
            <Stack.Screen name="question" options={{ presentation: 'fullScreenModal' }} />
            <Stack.Screen name="today" />
            <Stack.Screen name="vault" />
            <Stack.Screen name="you" />
            <Stack.Screen name="codex" options={{ presentation: 'fullScreenModal' }} />
            <Stack.Screen name="market" options={{ presentation: 'fullScreenModal' }} />
            <Stack.Screen name="settings" options={{ presentation: 'fullScreenModal' }} />
            <Stack.Screen name="stat" options={{ presentation: 'fullScreenModal' }} />
          </Stack>
        </StoreProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.space,
  },
  holder: {
    flex: 1,
    backgroundColor: colors.space,
  },
});
