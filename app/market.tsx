/**
 * THE SYSTEM — the Market.
 *
 * Source of truth: docs/design.md 15.10 (Market). Two pills switch between
 * Gates and Shop. Items are tonal shapes in a two-column grid. Unaffordable
 * items drop to fifty percent opacity with no locked messaging.
 */

import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '../src/components/Button';
import { Glyph, type GlyphName } from '../src/components/Glyph';
import { Sheet } from '../src/components/Forms';
import { Rise } from '../src/components/motion';
import { Notice } from '../src/components/Surfaces';
import { Text } from '../src/components/Text';
import type { MarketStockItem, Plan } from '../src/engine/types';
import { amountLine, pluralWord, unitOf, type CurrencyUnit } from '../src/domain/currency';
import { countNoun } from '../src/engine/copy';
import { formatDayKey } from '../src/engine/timers';
import { findQuest, marketItemSupported, marketPurchaseReady } from '../src/engine/world';
import { leaveScreen } from '../src/services/navigation';
import { useStore } from '../src/state/store';
import { colors, opacity, radii, sizes, spacing } from '../src/theme/tokens';
import { staggerDelay } from '../src/theme/motion';
import { leave } from '../src/theme/transitions';

/**
 * The shape that stands for each item.
 *
 * design.md 15.10 — "Each shows its glyph". A row of identical shards says
 * nothing about what is on the shelf.
 */
function itemGlyph(item: MarketStockItem): GlyphName {
  switch (item.type) {
    case 'streak-shield':
      return 'flame';
    case 'quest-reroll':
      return 'grip';
    case 'rest-day-pass':
      return 'close';
    case 'xp-boost':
      return 'xp';
    case 'cooldown-lift':
      return 'check';
    case 'shard-exchange':
      return 'shard';
    case 'access-unlock':
    default:
      return 'lock';
  }
}

/** The currency, in words. The glyph alone is not a word. */
function currencyWord(currency: MarketStockItem['currency']): CurrencyUnit {
  return unitOf(currency);
}

/**
 * What the user gets, in one line, after the purchase.
 *
 * A purchase that closes the sheet and changes nothing on screen reads as
 * a broken button. The line says what the coin did.
 */
function boughtLine(item: MarketStockItem): string {
  switch (item.type) {
    case 'streak-shield':
      return '1 shield. The next missed day is absorbed.';
    case 'quest-reroll':
      return 'The quest is now its two-minute version.';
    case 'rest-day-pass':
      return 'The unfinished quests are withdrawn. No stakes.';
    case 'xp-boost':
      return 'The boost is running.';
    case 'cooldown-lift':
      return 'The cooldown is lifted.';
    case 'shard-exchange':
      return '1 collectible added to the Codex.';
    case 'access-unlock':
    default:
      // The shelf never offers this one: the code has nothing to deliver.
      // The line says so rather than pretending a purchase happened.
      return 'The app cannot deliver this one.';
  }
}

export default function MarketScreen(): React.ReactElement {
  const { state, actions } = useStore();
  const [tab, setTab] = useState<'gates' | 'shop'>('shop');
  const [buying, setBuying] = useState<MarketStockItem | undefined>(undefined);
  // design.md 4 — clay means a loss. A purchase that worked is not a loss,
  // so the confirmation is neutral and only a refusal is clay.
  const [notice, setNotice] = useState<{ text: string; failed: boolean } | undefined>(undefined);

  const stock = useMemo(
    // The shelf only shows what the code can deliver. An item the code
    // cannot hand over is not a product, and a product the user cannot buy
    // is a lie.
    //
    // An item that has been bought is gone: the shelf is a shelf, not a
    // catalogue, and the coins are never taken for the same thing twice.
    () => state.marketStock.filter((item) => marketItemSupported(item) && !item.sold),
    [state.marketStock],
  );

  const canAfford = (item: MarketStockItem): boolean => {
    if (item.currency === 'gold') return state.economy.gold >= item.price;
    if (item.currency === 'keys') return state.economy.keys >= item.price;
    return state.economy.shards >= item.price;
  };

  // The plan on the stage: it is where a reroll's target quest lives.
  const plan = state.activePlanDate ? state.plans[state.activePlanDate] : undefined;

  /**
   * What the code can deliver right now.
   *
   * The shelf shows the stock, but a stock item can point at something that
   * is gone: a reroll for a quest the day no longer has, a pass for a day
   * that is not in the book, a lift for a cooldown that has ended. The
   * engine refuses those purchases, and a Buy button that is offered and
   * then refused reads as a broken shop. The sheet says why instead, and
   * the button waits.
   */
  const ready = useMemo(
    () => (buying ? marketPurchaseReady(state, buying, Date.now()) : { ok: false as const }),
    [state, buying],
  );

  const buy = () => {
    if (!buying) return;
    const result = actions.buyMarketItem(buying.id);
    const bought = buying;
    setBuying(undefined);
    if (!result.ok) {
      // The engine always says why it refused. The line here is the last
      // resort, and it still says what happened.
      setNotice({ text: result.error ?? 'The purchase was refused.', failed: true });
      return;
    }
    setNotice({ text: boughtLine(bought), failed: false });
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => leaveScreen('/vault')}
          hitSlop={12}
          style={styles.back}
        >
          <Glyph name="back" size={sizes.glyphGrid} color={colors['text-1']} />
        </Pressable>
        <Text variant="title">Market</Text>
      </View>

      <View style={styles.tabs} accessibilityRole="tablist">
        <Tab label="Gates" selected={tab === 'gates'} onPress={() => setTab('gates')} />
        <Tab label="Shop" selected={tab === 'shop'} onPress={() => setTab('shop')} />
      </View>

      {/*
        design.md 13.9 — the notice is a small floating pill at the top: it
        rises in, holds for two and a half seconds and leaves. It never
        blocks the shelf.
      */}
      <Notice
        message={notice?.text ?? ''}
        tone={notice?.failed ? 'stakes' : 'reward'}
        visible={Boolean(notice)}
        onGone={() => setNotice(undefined)}
      />

      {tab === 'shop' && stock.length === 0 ? (
        <Text variant="body" color={colors['text-2']} style={styles.notice}>
          The shelf is empty. The market restocks with the next plan.
        </Text>
      ) : null}

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {tab === 'gates' ? (
          <Pressable
            accessibilityRole="button"
            // design.md 17 — the row is named and its state is given with
            // it: the Gate and how many keys are on the shelf.
            accessibilityLabel={`Gate, ${amountLine(state.economy.keys, 'key')}`}
            onPress={() => router.push('/gate')}
            style={styles.gateRow}
          >
            <Glyph name="key" size={sizes.glyphGrid} color={colors.ember} />
            <View style={styles.rowText}>
              <Text variant="title">Gate</Text>
              <Text variant="caption" color={colors['text-2']}>
                {amountLine(state.economy.keys, 'key')}
              </Text>
            </View>
          </Pressable>
        ) : (
          <View style={styles.grid}>
            {stock.map((item, index) => (
              <Rise
                key={item.id}
                delayMs={staggerDelay(index, 40)}
                exiting={leave()}
                style={styles.item}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${item.name}, ${amountLine(item.price, currencyWord(item.currency))}`}
                  onPress={() => setBuying(item)}
                  style={[styles.itemShape, !canAfford(item) && styles.dimmed]}
                >
                  <Glyph name={itemGlyph(item)} size={sizes.glyphLarge} color={colors['text-1']} />
                  <Text variant="label" numberOfLines={2}>
                    {item.name}
                  </Text>
                  <View style={styles.price}>
                    <Glyph
                      name={item.currency === 'gold' ? 'gold' : item.currency === 'keys' ? 'key' : 'shard'}
                      size={sizes.glyphMicro}
                      color={colors.ember}
                    />
                    <Text variant="label" color={colors.ember}>
                      {item.price}
                    </Text>
                  </View>
                </Pressable>
              </Rise>
            ))}
          </View>
        )}
      </ScrollView>

      <Sheet visible={Boolean(buying)} onClose={() => setBuying(undefined)} title={buying?.name}>
        <Text variant="body-l">{buying?.description}</Text>
        {buying ? <Text variant="caption" color={colors['text-2']}>{effectLine(buying, plan)}</Text> : null}
        <View
          style={styles.sheetPrice}
          // The price is a figure and a glyph, and the glyph says nothing to
          // a screen reader. The label gives the price its unit back.
          accessible
          accessibilityLabel={
            buying ? amountLine(buying.price, currencyWord(buying.currency)) : undefined
          }
        >
          <Glyph
            name={buying?.currency === 'gold' ? 'gold' : buying?.currency === 'keys' ? 'key' : 'shard'}
            size={sizes.glyphSmall}
            color={colors.ember}
          />
          <Text variant="display-l" color={colors.ember}>
            {buying?.price}
          </Text>
        </View>
        {buying && !canAfford(buying) ? (
          <Text variant="caption" color={colors['text-2']}>
            Not enough {pluralWord(currencyWord(buying.currency))}.
          </Text>
        ) : null}
        {/*
          The reason the engine gives for refusing the purchase. It is the
          same line the refusal would have shown, said before the money is
          offered instead of after.
        */}
        {buying && canAfford(buying) && !ready.ok && ready.error ? (
          <Text variant="caption" color={colors['text-2']}>
            {ready.error}
          </Text>
        ) : null}
        <Button
          label="Buy"
          onPress={buy}
          disabled={buying ? !canAfford(buying) || !ready.ok : true}
          variant="primary"
        />
        <View style={styles.sheetSpacer} />
      </Sheet>
    </View>
  );
}

/**
 * What the item does, in one line. The user buys an effect, not a name, so
 * the sheet says exactly what changes — including what it costs the user.
 *
 * An effect that points at one quest names it. "One open quest" is not
 * enough to spend money on: the user has to know which quest is about to
 * become the smaller one.
 */
function effectLine(item: MarketStockItem, plan: Plan | undefined): string {
  switch (item.type) {
    case 'streak-shield':
      return 'Absorbs one missed day. The streak survives.';
    case 'quest-reroll': {
      const questId = item.effect?.type === 'reroll-quest' ? item.effect.questId : undefined;
      const target = questId ? findQuest(plan, questId) : undefined;
      return target
        ? `Swaps ${target.title} for its two-minute version, at a quarter of the reward.`
        : 'Swaps one open quest for its two-minute version, at a quarter of the reward.';
    }
    case 'rest-day-pass': {
      const date = item.effect?.type === 'rest-day' ? item.effect.date : undefined;
      return date
        ? `Withdraws the quests of ${formatDayKey(date)}. No stakes.`
        : 'Withdraws the unfinished quests. No stakes.';
    }
    case 'xp-boost': {
      const effect = item.effect?.type === 'xp-boost' ? item.effect : undefined;
      if (!effect) return 'Multiplies xp for a while.';
      return `Multiplies xp by ${effect.multiplier} for ${countNoun(effect.minutes, 'minute')}.`;
    }
    case 'cooldown-lift': {
      const effect = item.effect?.type === 'lift-cooldown' ? item.effect : undefined;
      if (!effect) return 'Lifts the interrupt cooldown.';
      return `Lifts the interrupt cooldown by ${countNoun(effect.minutes, 'minute')}.`;
    }
    case 'shard-exchange':
      return 'Trades shards for one rare or better collectible.';
    case 'access-unlock':
    default:
      // The shelf never offers this one: the code has nothing to deliver.
      // The line says so rather than promising an effect it cannot keep.
      return 'The app cannot deliver this one.';
  }
}

function Tab({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}): React.ReactElement {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.tab, selected && styles.tabSelected]}
    >
      <Text variant="label" color={selected ? colors.ink : colors['text-2']}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: 'transparent',
    paddingTop: spacing.x12,
    paddingHorizontal: spacing.x6,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.x3,
    marginBottom: spacing.x6,
  },
  back: {
    width: sizes.touchMin,
    height: sizes.touchMin,
    justifyContent: 'center',
  },
  tabs: {
    flexDirection: 'row',
    gap: spacing.x2,
    marginBottom: spacing.x6,
  },
  notice: {
    marginBottom: spacing.x4,
  },
  tab: {
    paddingHorizontal: spacing.x4,
    // design.md 17 — every touch target is at least 48dp.
    minHeight: sizes.touchMin,
    borderRadius: radii['r-full'],
    backgroundColor: colors['surface-2'],
    justifyContent: 'center',
  },
  tabSelected: {
    backgroundColor: colors.bone,
  },
  scroll: {
    paddingBottom: spacing.x12,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.x4,
  },
  item: {
    width: '47%',
  },
  itemShape: {
    backgroundColor: colors['surface-1'],
    borderRadius: radii['r-lg'],
    padding: spacing.x4,
    gap: spacing.x3,
    minHeight: sizes.marketTileHeight,
  },
  dimmed: {
    opacity: opacity.dimmed,
  },
  price: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.x1,
  },
  gateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.x4,
    backgroundColor: colors['surface-1'],
    borderRadius: radii['r-lg'],
    padding: spacing.x6,
    // design.md 21.9 — the row is a touch target, so it says how tall it is.
    minHeight: sizes.touchMin,
  },
  rowText: {
    flex: 1,
    gap: spacing.x1,
  },
  sheetPrice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.x3,
    marginVertical: spacing.x6,
  },
  sheetSpacer: {
    height: spacing.x6,
  },
});
