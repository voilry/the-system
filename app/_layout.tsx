/**
 * THE SYSTEM — the root layout.
 *
 * Fonts load before the first render and the splash screen is held, so there
 * is never a flash of fallback text (docs/design.md 17). The world is read
 * before the first render too, so there is never a flash of an empty world:
 * the app opens on the history that is on the device.
 */

import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ReduceMotion, ReducedMotionConfig } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Background } from '../src/components/Background';
import { useAppLifecycle } from '../src/hooks/useAppLifecycle';
import { notifyTouch } from '../src/services/touch';
import { StoreProvider } from '../src/state/store';
import { fontFiles } from '../src/theme/fontFiles';
import { markFontsReady } from '../src/theme/fonts';
import { colors } from '../src/theme/tokens';

// The background task has to be defined before the app goes to the
// background, so it is registered as the layout loads.
import '../src/services/scheduler';

void SplashScreen.preventAutoHideAsync();

/**
 * The stage.
 *
 * plan.md 5.4 — the stage runs constantly, offline, without any model call.
 *
 * The tick that expires the timers, the sealed events, the notices, the
 * auto-run worker and the delivery of the interrupts belong to the app and
 * not to one screen. The Space can be replaced — the plan reveal does
 * exactly that — and a stage that lives on one screen stops when the user
 * walks away from it.
 */
function Stage(): null {
  useAppLifecycle();
  return null;
}

export default function RootLayout(): React.ReactElement {
  const [loaded, error] = useFonts(fontFiles);

  // The splash is held until the fonts are loaded, so the first text on the
  // screen is the real face and not a flash of the system sans.
  //
  // A font that fails to load is a different case: the splash cannot be
  // held forever, or the app is a black screen with no way out. The app
  // opens with the system sans instead, which is what design.md 5.3 asks
  // for.
  const fontsReady = loaded || Boolean(error);

  // The text in the app has to know whether the web fonts are there. This
  // runs before the first text is drawn.
  if (fontsReady) markFontsReady(loaded);

  /**
   * The world is read before the app opens.
   *
   * The world is the user's history, and a screen that renders against an
   * empty world shows a line and a shape that are about to be replaced: the
   * Space says "Nothing scheduled." and the Core is in its resting form,
   * and then the real day arrives under the user's eyes. An action taken in
   * that window is made against the empty world and is thrown away.
   *
   * The two reads run side by side — the world from the ordinary store and
   * the provider settings from the keystore — and the app waits for the
   * world. The keystore is slower and is not needed to open the app.
   */
  const [worldReady, setWorldReady] = useState(false);
  const onWorldReady = useCallback(() => setWorldReady(true), []);
  const ready = fontsReady && worldReady;

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  const onLayout = useCallback(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  return (
    <GestureHandlerRootView
      style={styles.root}
      // Every touch in the app is a touch on the app.
      //
      // design.md 11.4 — the dock "fades to 30% after 3 seconds of no touch
      // and returns on touch". The dock has to hear a touch that happened
      // anywhere, not only one that landed on the dock itself, so the whole
      // app reports its touches here.
      onTouchStart={notifyTouch}
    >
      <SafeAreaProvider>
        <StoreProvider onWorldReady={onWorldReady}>
          {/* The stage runs for the whole life of the app, on every screen. */}
          <Stage />
          {/* Every animation in the app respects the system setting for
              reduced motion (docs/design.md 8). */}
          <ReducedMotionConfig mode={ReduceMotion.System} />
          {/*
            design.md 4.4 — "The background is a vertical gradient from
            space-lift (top) to space (bottom) ... and a faint film grain at
            3 to 4% opacity." The background belongs to the app, not to a
            screen, so it is drawn once behind every route.
          */}
          <Background />
          <StatusBar style="light" />
          {ready ? (
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: 'transparent' },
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
          ) : (
            // The app is not drawn yet. The splash is over it, and the
            // holder is the app's own background behind it.
            <View style={styles.holder} onLayout={onLayout} />
          )}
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
