/**
 * THE SYSTEM — the Gate.
 *
 * Source of truth: docs/design.md 15.8 (Gate). The biggest moment.
 * Anticipation is the product: press and hold to open for about 0.8
 * seconds. The odds and the pity counter are always visible because they are
 * the honest part of the design.
 *
 * The hold is the gate. A tap never opens the Gate: the pull only fires
 * when the hold has run its full length, and releasing early cancels it.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { Core } from '../src/components/core/Core';
import { useReducedMotion } from '../src/hooks/useReducedMotion';
import { Glyph } from '../src/components/Glyph';
import { Moment } from '../src/components/Moment';
import { Progress, ShapeCard } from '../src/components/Surfaces';
import { Text } from '../src/components/Text';
import { amountLine } from '../src/domain/currency';
import { GATE_ODDS, PITY_THRESHOLD } from '../src/engine/budgets';
import { pityProgress } from '../src/engine/gates';
import { haptics } from '../src/services/haptics';
import { leaveScreen } from '../src/services/navigation';
import { useStore } from '../src/state/store';
import { colors, opacity, radii, rarityColors, sizes, spacing } from '../src/theme/tokens';

/** How long the Gate has to be held. */
const HOLD_MS = 800;

/** How often the hold ticks while it is being held. */
const HOLD_TICK_MS = 160;

export default function GateScreen(): React.ReactElement {
  const { state, actions } = useStore();
  const { width } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const [revealed, setRevealed] = useState(false);
  const [showOdds, setShowOdds] = useState(false);
  const [holding, setHolding] = useState(false);
  const [failed, setFailed] = useState(false);
  const hold = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);

  const pull = state.lastPull;
  const rarityColor = pull ? rarityColors[pull.rarity] : colors.bone;
  const canPull = state.economy.keys >= 1;

  const holdStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - hold.value * 0.08 }],
  }));

  const clearTimer = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (tick.current) {
      clearInterval(tick.current);
      tick.current = null;
    }
  }, []);

  /**
   * Open the Gate.
   *
   * One function does the pull, so the hold and the assistive tap cannot
   * disagree about what a pull costs or what it gives.
   *
   * `source` says how the user opened it. A held open resolves with a
   * medium impact — the press was a light one at the start and this is the
   * release. An assistive activation is a single press, so it gets the
   * press impact and nothing after it.
   */
  const open = useCallback(
    (source: 'held' | 'assistive') => {
      const pulled = actions.pullGate();
      if (pulled) {
        setRevealed(true);
        setHolding(false);
        if (source === 'held') haptics.impact('medium');
        return;
      }
      // The pool was empty. Say so, rather than leaving the user holding a
      // pill that did nothing.
      setHolding(false);
      setFailed(true);
    },
    [actions],
  );

  const startHold = useCallback(() => {
    if (!canPull || revealed) return;
    setHolding(true);
    setFailed(false);
    hold.value = 0;
    // The reduced-motion setting is honoured: the pill does not travel.
    hold.value = reducedMotion ? 1 : withTiming(1, { duration: HOLD_MS });
    // The press itself is a light impact (design.md 9). The hold is a build,
    // and the build ticks.
    haptics.impact();
    clearTimer();
    // design.md 15.8 — "the hold haptic ticks". One impact at the start and
    // silence would be a press, not a build. The ticks are selection ticks:
    // they are quiet and they keep time, so the wait can be felt.
    tick.current = setInterval(() => haptics.selection(), HOLD_TICK_MS);
    timer.current = setTimeout(() => {
      timer.current = null;
      // The hold is over, so the ticks stop here — whatever the finger is
      // still doing. A tick under the reveal moment would be noise on top
      // of the moment's own beat.
      if (tick.current) {
        clearInterval(tick.current);
        tick.current = null;
      }
      open('held');
    }, HOLD_MS);
  }, [canPull, clearTimer, hold, open, reducedMotion, revealed]);

  const cancelHold = useCallback(() => {
    clearTimer();
    setHolding(false);
    // The reduced-motion setting is honoured: the pill snaps back.
    hold.value = reducedMotion ? 0 : withTiming(0, { duration: 160 });
  }, [clearTimer, hold, reducedMotion]);

  useEffect(() => clearTimer, [clearTimer]);

  const oddsRows = useMemo(
    () =>
      (Object.keys(GATE_ODDS) as Array<keyof typeof GATE_ODDS>).map((tier) => ({
        tier,
        chance: Math.round(GATE_ODDS[tier] * 100),
      })),
    [],
  );

  const progress = pityProgress(state.economy.pityCount);

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => leaveScreen()}
          hitSlop={12}
          style={styles.back}
        >
          <Glyph name="back" size={sizes.glyphGrid} color={colors['text-1']} />
        </Pressable>
        <Text variant="caption" color={colors['text-2']}>
          {state.plans[state.activePlanDate ?? '']?.gateTheme ?? 'Gate'}
        </Text>
      </View>

      <View style={styles.coreSlot}>
        <Animated.View style={holdStyle}>
          <Core
            state={revealed ? 'interrupt' : 'idle'}
            rank={state.economy.rank}
            size={Math.round(width * sizes.coreWidthRatio)}
            accessibilityLabel={`Gate, ${amountLine(state.economy.keys, 'key')}`}
            reducedMotion={reducedMotion}
          />
        </Animated.View>
      </View>

      <View style={styles.keyRow}>
        <Glyph name="key" size={sizes.glyphMedium} color={colors.ember} />
        <Text variant="display-l" color={colors.ember}>
          {state.economy.keys}
        </Text>
      </View>

      <View style={styles.footer}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={canPull ? 'Open the Gate' : 'No keys'}
          // The price is part of the name of the action: a screen reader
          // user has to be told what the pull costs.
          accessibilityHint={canPull ? 'Costs one key' : 'Clear a quest to earn a key'}
          accessibilityState={{ disabled: !canPull }}
          disabled={!canPull}
          onPressIn={startHold}
          onPressOut={cancelHold}
          // The Gate is the biggest moment and it cannot be opened by a
          // touch alone: a screen reader user activates the button, and the
          // Gate opens. The hold is the way in for everyone else.
          onAccessibilityTap={() => {
            if (!canPull || revealed) return;
            // A screen reader activation is a button press, and design.md 9
            // gives a button press a light impact. The hold's own press
            // impact is not felt here, so this path has to make it itself.
            haptics.impact();
            open('assistive');
          }}
          style={styles.holdTarget}
        >
          <View style={[styles.holdPill, !canPull && styles.holdPillDisabled]}>
            <Text variant="label" color={colors.ink}>
              {canPull ? (holding ? 'Keep holding' : 'Hold to open') : 'No keys'}
            </Text>
          </View>
        </Pressable>

        {failed ? (
          <Text variant="caption" color={colors['text-2']} align="center">
            The Gate had nothing to give.
          </Text>
        ) : null}

        <View style={styles.pityRow}>
          <Text variant="caption" color={colors['text-3']}>
            Pity {state.economy.pityCount} of {PITY_THRESHOLD}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Show the pull odds"
            // The text is small, the tap target is not (design.md 17).
            hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
            onPress={() => setShowOdds((value) => !value)}
          >
            <Text variant="caption" color={colors['text-2']}>
              Odds
            </Text>
          </Pressable>
        </View>

        {/*
          design.md 13.8 — progress is a thick pill track, at least 12dp
          tall, and never a hairline bar. The shared Progress is that track,
          and it carries the value for a screen reader as well (design.md
          17): the pity count is the line, the bar is how far along it is.
        */}
        <Progress
          value={progress}
          accessibilityLabel={`Pity ${state.economy.pityCount} of ${PITY_THRESHOLD}`}
        />

        {showOdds ? (
          <View style={styles.odds}>
            {oddsRows.map((row) => (
              <View key={row.tier} style={styles.oddsRow}>
                <Text variant="caption" color={rarityColors[row.tier]}>
                  {row.tier}
                </Text>
                <Text variant="caption" color={colors['text-2']}>
                  {row.chance}%
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>

      <Moment
        visible={revealed && Boolean(pull)}
        // design.md 15.8 — "Rarer pulls get longer anticipation and bigger
        // bursts", and 8.5 — the beat scales with importance. A common pull
        // gets the short one; a legendary gets the full one.
        importance={pull?.rarity === 'common' ? 'small' : pull?.rarity === 'rare' ? 'medium' : 'large'}
        bloom={rarityColor}
        // design.md 9 — a rare-or-better reveal is a heavy impact and then a
        // success. A common one is not a warning, it is just a thing that
        // happened, and it says nothing.
        haptic={pull && pull.rarity !== 'common' ? 'heavy-success' : 'none'}
        onDone={() => {
          setRevealed(false);
          leaveScreen();
        }}
      >
        <ShapeCard focal padding={spacing.x8} style={styles.revealCard}>
          <Text variant="title" color={colors.ink}>
            {pull?.item.name}
          </Text>
          <Text variant="body" color={colors.ink}>
            {pull?.item.description}
          </Text>
          <View style={styles.rarityPill}>
            <Text variant="label" color={rarityColor}>
              {pull?.rarity}
            </Text>
          </View>
          {pull?.duplicate ? (
            <Text variant="caption" color={colors.ink}>
              Duplicate. {amountLine(pull.shardsGained, 'shard')}.
            </Text>
          ) : null}
          <Text variant="caption" color={colors.ink}>
            Pity {state.economy.pityCount} of {PITY_THRESHOLD}
          </Text>
        </ShapeCard>
      </Moment>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: 'transparent',
    paddingTop: spacing.x12,
    paddingHorizontal: spacing.x6,
    paddingBottom: spacing.x12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.x3,
  },
  back: {
    width: sizes.touchMin,
    height: sizes.touchMin,
    justifyContent: 'center',
  },
  coreSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.x2,
    marginBottom: spacing.x6,
  },
  footer: {
    gap: spacing.x4,
  },
  holdTarget: {
    minHeight: sizes.gateHoldHeight,
    justifyContent: 'center',
  },
  holdPill: {
    height: sizes.gateHoldHeight,
    borderRadius: radii['r-full'],
    backgroundColor: colors.ember,
    alignItems: 'center',
    justifyContent: 'center',
  },
  holdPillDisabled: {
    opacity: opacity.disabled,
  },
  pityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  odds: {
    gap: spacing.x2,
  },
  oddsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  revealCard: {
    gap: spacing.x3,
    alignItems: 'flex-start',
  },
  rarityPill: {
    paddingHorizontal: spacing.x3,
    // design.md 21.10 — the rarity label scales with the system font size,
    // so the pill grows instead of cutting the word off.
    minHeight: sizes.rarityPillHeight,
    paddingVertical: spacing.x1,
    justifyContent: 'center',
    borderRadius: radii['r-full'],
    backgroundColor: colors['surface-1'],
  },
});
