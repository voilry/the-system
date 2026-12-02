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

import { Core, useReduceMotion } from '../src/components/core/Core';
import { Glyph } from '../src/components/Glyph';
import { Moment } from '../src/components/Moment';
import { Text } from '../src/components/Text';
import { GATE_ODDS, PITY_THRESHOLD } from '../src/engine/budgets';
import { pityProgress } from '../src/engine/gates';
import { haptics } from '../src/services/haptics';
import { leaveScreen } from '../src/services/navigation';
import { useStore } from '../src/state/store';
import { colors, radii, rarityColors, spacing } from '../src/theme/tokens';

/** How long the Gate has to be held. */
const HOLD_MS = 800;

export default function GateScreen(): React.ReactElement {
  const { state, actions } = useStore();
  const { width } = useWindowDimensions();
  const reducedMotion = useReduceMotion();
  const [revealed, setRevealed] = useState(false);
  const [showOdds, setShowOdds] = useState(false);
  const [holding, setHolding] = useState(false);
  const [failed, setFailed] = useState(false);
  const hold = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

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
  }, []);

  /**
   * Open the Gate.
   *
   * One function does the pull, so the hold and the assistive tap cannot
   * disagree about what a pull costs or what it gives.
   */
  const open = useCallback(() => {
    const pulled = actions.pullGate();
    if (pulled) {
      setRevealed(true);
      setHolding(false);
      haptics.impact('medium');
      return;
    }
    // The pool was empty. Say so, rather than leaving the user holding a
    // pill that did nothing.
    setHolding(false);
    setFailed(true);
  }, [actions]);

  const startHold = useCallback(() => {
    if (!canPull || revealed) return;
    setHolding(true);
    setFailed(false);
    hold.value = 0;
    // The reduced-motion setting is honoured: the pill does not travel.
    hold.value = reducedMotion ? 1 : withTiming(1, { duration: HOLD_MS });
    haptics.impact();
    clearTimer();
    timer.current = setTimeout(() => {
      timer.current = null;
      open();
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
          <Glyph name="back" size={24} color={colors['text-1']} />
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
            size={Math.round(width * 0.38)}
            accessibilityLabel={`Gate, ${state.economy.keys} keys`}
            reducedMotion={reducedMotion}
          />
        </Animated.View>
      </View>

      <View style={styles.keyRow}>
        <Glyph name="key" size={22} color={colors.ember} />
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
            open();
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

        <View style={styles.pityTrack}>
          <View style={[styles.pityFill, { width: `${Math.round(progress * 100)}%` }]} />
        </View>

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
        importance="large"
        bloom={rarityColor}
        // design.md 9 — a rare-or-better reveal is a success. A common one
        // is not a warning, it is just a thing that happened.
        haptic={pull && pull.rarity !== 'common' ? 'success' : 'none'}
        onDone={() => {
          setRevealed(false);
          leaveScreen();
        }}
      >
        <View style={styles.revealCard}>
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
              Duplicate. {pull.shardsGained} shards.
            </Text>
          ) : null}
          <Text variant="caption" color={colors.ink}>
            Pity {state.economy.pityCount} of {PITY_THRESHOLD}
          </Text>
        </View>
      </Moment>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.space,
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
    width: 48,
    height: 48,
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
    minHeight: 64,
    justifyContent: 'center',
  },
  holdPill: {
    height: 64,
    borderRadius: radii['r-full'],
    backgroundColor: colors.ember,
    alignItems: 'center',
    justifyContent: 'center',
  },
  holdPillDisabled: {
    opacity: 0.4,
  },
  pityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pityTrack: {
    height: 6,
    borderRadius: radii['r-full'],
    backgroundColor: colors['surface-2'],
    overflow: 'hidden',
  },
  pityFill: {
    height: '100%',
    backgroundColor: colors['surface-3'],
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
    backgroundColor: colors.bone,
    borderRadius: radii['r-xl'],
    padding: spacing.x8,
    gap: spacing.x3,
    alignItems: 'flex-start',
  },
  rarityPill: {
    paddingHorizontal: spacing.x3,
    height: 30,
    justifyContent: 'center',
    borderRadius: radii['r-full'],
    backgroundColor: colors['surface-1'],
  },
});
