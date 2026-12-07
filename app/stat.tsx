/**
 * THE SYSTEM — one stat.
 *
 * Source of truth: docs/design.md 15.11 (You). Tapping a stat opens a sheet
 * with the evidence line and a simple soft trend line.
 */

import { useLocalSearchParams } from 'expo-router';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Sheet } from '../src/components/Forms';
import { Numeral } from '../src/components/Surfaces';
import { Text } from '../src/components/Text';
import { leaveScreen } from '../src/services/navigation';
import { useStore } from '../src/state/store';
import { colors, sizes, spacing } from '../src/theme/tokens';

export default function StatScreen(): React.ReactElement {
  const { statId } = useLocalSearchParams<{ statId: string }>();
  const { state } = useStore();
  const stat = useMemo(() => state.stats.find((entry) => entry.id === statId), [state.stats, statId]);

  const trend = useMemo(() => {
    if (!stat || stat.history.length < 2) return '';
    const min = Math.min(...stat.history);
    const max = Math.max(...stat.history);
    const range = max - min || 1;
    return stat.history
      .map((value, index) => {
        const x = (index / (stat.history.length - 1)) * 100;
        const y = 30 - ((value - min) / range) * 26;
        return `${index === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`;
      })
      .join(' ');
  }, [stat]);

  /**
   * What the line says, in words.
   *
   * The shape is a picture. A screen reader cannot read a picture, so the
   * trend is described instead: the direction it has been going and the
   * range it covers.
   */
  const trendLabel = useMemo(() => {
    if (!stat || stat.history.length < 2) return '';
    const first = stat.history[0] ?? 0;
    const last = stat.history[stat.history.length - 1] ?? 0;
    const low = Math.min(...stat.history);
    const high = Math.max(...stat.history);
    const direction = last > first ? 'rising' : last < first ? 'falling' : 'steady';
    return `${direction}, from ${first} to ${last}, between ${low} and ${high}`;
  }, [stat]);

  return (
    <View style={styles.screen}>
      <Sheet visible onClose={() => leaveScreen('/you')} title={stat?.name ?? 'Stat'}>
        {stat ? (
          <View style={styles.body}>
            <Numeral
              value={stat.value}
              size="display-l"
              tone={stat.delta > 0 ? 'reward' : stat.delta < 0 ? 'stakes' : 'neutral'}
            />
            {stat.delta !== 0 ? (
              <Text variant="label" color={stat.delta > 0 ? colors.ember : colors.clay}>
                {stat.delta > 0 ? `+${stat.delta}` : stat.delta}
              </Text>
            ) : null}
            {stat.evidence ? (
              // design.md 15.11 — the sheet shows the evidence line. A stat
              // with no evidence has none, so the line is not shown at all
              // rather than filled with a made-up source.
              <Text variant="body-l" color={colors['text-2']}>
                Moved by: {stat.evidence}
              </Text>
            ) : null}
            {trend ? (
              <Svg
                width="100%"
                height={sizes.trendHeight}
                viewBox="0 0 100 40"
                // The line is a picture of the trend, and the words say what
                // it means. The words are for the screen reader: the shape
                // already says it to the eye, and a caption under it would
                // only say it twice.
                accessible
                accessibilityLabel={`Trend: ${trendLabel}`}
              >
                <Path
                  d={trend}
                  stroke={colors.ember}
                  strokeWidth={sizes.trendStroke}
                  fill="none"
                  strokeLinecap="round"
                />
              </Svg>
            ) : null}
          </View>
        ) : (
          <View style={styles.body}>
            <Text variant="body-l" color={colors['text-2']}>
              This stat is gone. The System rewrites its stats as it learns.
            </Text>
          </View>
        )}
        <View style={styles.spacer} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  body: {
    gap: spacing.x4,
  },
  spacer: {
    height: spacing.x6,
  },
});
