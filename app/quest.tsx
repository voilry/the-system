/**
 * THE SYSTEM — the quest window.
 *
 * Source of truth: docs/design.md 15.3 (Quest). A full-screen sheet. The
 * target is the hero numeral, the cue is a single line, stakes and reward
 * are one chip each, and the two-minute version is always available.
 */

import { useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import { Button } from '../src/components/Button';
import { Core } from '../src/components/core/Core';
import { Glyph } from '../src/components/Glyph';
import { Moment } from '../src/components/Moment';
import { Rise } from '../src/components/motion';
import { CurrencyChip, Numeral } from '../src/components/Surfaces';
import { Text } from '../src/components/Text';
import { currentPlan, isBossQuest } from '../src/domain/selectors';
import { dungeonGateLine } from '../src/domain/lines';
import { replyLine, replyMomentFor } from '../src/domain/replies';
import { countNoun } from '../src/engine/copy';
import { questStakesFor, smallerQuestReward } from '../src/engine/economy';
import { isQuestDone, isQuestFailed, isQuestLive } from '../src/engine/stateMachines';
import {
  formatClock,
  pastDeadline,
  questProgress,
  questTimerLabel,
  remainingMinutes,
  remainingSeconds as remainingSecondsOf,
} from '../src/engine/timers';
import { dungeonBroken, dungeonWaitReason, findQuest, isFloorLocked } from '../src/engine/world';
import { haptics } from '../src/services/haptics';
import { leaveScreen } from '../src/services/navigation';
import { useStore } from '../src/state/store';
import { colors, radii, sizes, spacing } from '../src/theme/tokens';

export default function QuestScreen(): React.ReactElement {
  const { questId } = useLocalSearchParams<{ questId: string }>();
  const { state, actions } = useStore();
  const { width } = useWindowDimensions();
  const [now, setNow] = useState(Date.now());
  const [celebrate, setCelebrate] = useState(false);
  const [dodged, setDodged] = useState(false);
  // A rank that moved is a bigger event than the completion itself. The
  // moment is told, so it can be felt differently (design.md 9).
  const [rankUp, setRankUp] = useState(false);

  const plan = useMemo(() => currentPlan(state, now), [state, now]);
  const quest = useMemo(
    () => findQuest(plan, questId),
    [plan, questId],
  );
  const dungeon = useMemo(
    () => plan?.dungeons.find((entry) => entry.id === quest?.floorId),
    [plan, quest?.floorId],
  );
  // design.md 15.3 — the header names the dungeon and the floor.
  const floor = useMemo(
    () => plan?.dungeons.flatMap((entry) => entry.floors).find((entry) => entry.id === quest?.id),
    [plan, quest?.id],
  );
  const runtime = quest ? state.questRuntimes[quest.id] : undefined;
  // Whether the quest is on the clock. It is read before the early return,
  // because the countdown's tick is a hook and a hook cannot move.
  const running = runtime?.state === 'in-progress';
  // The clock runs from the moment the quest is taken on, not from the
  // moment it is started: the time in between is the user's, and the screen
  // shows it running down.
  const onClock = runtime ? isQuestLive(runtime.state) : false;
  // The engine decides which floor is the boss (a plan may not flag one, and
  // then the last floor is the boss). The screen asks it, so the celebration
  // for a cleared boss is the same celebration the engine's clear produced.
  const boss = useMemo(() => isBossQuest(plan, quest), [plan, quest]);
  // The dungeon this floor belongs to collapsed. The reason a floor is
  // closed is not always the same one, and the screen says the true one.
  const broken = dungeonBroken(state, quest);
  // A dungeon that is shut says when it opens, or what it waits for. The
  // floor under it is locked for that reason, not for the floor above it.
  const gate = useMemo(
    () => (dungeon ? dungeonGateLine(dungeon, dungeonWaitReason(state, dungeon, now), now) : undefined),
    [dungeon, state, now],
  );

  /**
   * The clock.
   *
   * The countdown is the only thing on this screen that moves by itself, and
   * it only moves while the quest is on the clock. design.md 15.3 — "While
   * running, the Core's liquid fill is shown behind the numeral and the
   * screen stays calm. Nothing else moves."
   */
  useEffect(() => {
    setNow(Date.now());
    if (!onClock) return undefined;
    const handle = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(handle);
  }, [onClock]);

  /**
   * The clock ran out.
   *
   * The engine owns the expiry — the screen asks for it rather than
   * deciding it, so the world and the screen cannot tell different stories
   * about the same quest.
   */
  const outOfTime = runtime ? pastDeadline(runtime, now) : false;
  useEffect(() => {
    if (!outOfTime) return;
    actions.expireOverdue();
  }, [outOfTime, actions]);

  // plan.md 7.6 — the reply lines are pre-written by the plan and code picks
  // the matching one. The line is shown when the quest ends.
  //
  // The hook sits above the early return on purpose: a quest that appears or
  // disappears between two renders must not change the number of hooks.
  const line = useMemo(() => {
    if (!quest) return undefined;
    const moment = replyMomentFor(state, runtime);
    if (!moment) return undefined;
    return replyLine({
      moment,
      ...(runtime ? { runtime } : {}),
      ...(plan ? { plan } : {}),
      quest,
      state,
    });
  }, [state, quest, runtime, plan]);

  if (!quest) {
    return (
      <View style={styles.fallback}>
        <Text variant="display-l" align="center">
          This quest is gone.
        </Text>
        <Button label="Back" onPress={() => leaveScreen('/today')} variant="secondary" />
      </View>
    );
  }

  const done = runtime ? isQuestDone(runtime.state) : false;
  const closed = runtime ? isQuestFailed(runtime.state) : false;
  const partial = runtime?.state === 'partial';
  // A quest that is already closed is not locked. The engine locks the floors
  // under a broken dungeon, and the floor the user put down is one of them —
  // but a finished quest has nothing left to lock.
  const locked = !closed && isFloorLocked(state, quest, now);
  // The two-minute version is a smaller quest with its own title, target and
  // clock. Once it is taken, the screen shows the smaller thing.
  const small = runtime?.usedTwoMinute === true;
  const title = small ? quest.twoMinute.title : quest.title;
  const target = small ? quest.twoMinute.target : quest.target;
  // What the quest pays. The two-minute version is worth a quarter of the
  // quest it stands in for, and it carries no stake: it is the way into the
  // work, not a bet on it.
  const written = small ? smallerQuestReward(quest.reward) : quest.reward;
  // The run carries the clock it is on. The two-minute version runs on its
  // own window, so the countdown follows the run and not the plan.
  const timerKind = runtime?.timerKind ?? quest.timer.kind;
  const remaining = runtime ? remainingMinutes(runtime, now, timerKind) : quest.timer.minutes;
  // The clock counts the seconds. The words around it round up to the
  // minute, because "11 minutes left" is what a person says.
  const remainingSeconds = runtime
    ? remainingSecondsOf(runtime, now, timerKind)
    : quest.timer.minutes * 60;
  const progress = running && runtime ? questProgress(runtime, quest, now) : 0;

  // plan.md 8 — every dodge raises the stake in the modes that raise it.
  // The number the user sees is the number the next dodge will cost: the
  // engine owns the arithmetic, so the screen cannot quote a wrong price.
  const dodgeCount = runtime?.declines ?? 0;
  const stakes = quest.stakes && !small
    ? questStakesFor(quest.stakes, state.profile.mode, dodgeCount)
    : undefined;
  /**
   * What the quest paid.
   *
   * The written reward is not the paid one: the visible roll multiplies it
   * and a bought boost multiplies the xp again. The engine records what the
   * purse received, and the celebration shows that number.
   */
  const payout = runtime?.paid ?? {
    xp: partial ? Math.round(written.xp * 0.5) : written.xp,
    gold: partial ? Math.round(written.gold * 0.5) : written.gold,
    keys: written.keys,
  };
  // No Mercy hands the quest back. The screen has to say so, or the quest
  // looks like it was never touched.
  const returned = dodgeCount > 0 && runtime?.state === 'offered';

  // One step at a time. Accepting and starting in the same tap started the
  // timer before the user had read the quest.
  const primaryLabel = done
    ? 'Done'
    : closed
      ? 'Done'
      : running
        ? 'Done'
        : runtime?.state === 'accepted'
          ? 'Start'
          : 'Accept';

  const handlePrimary = () => {
    if (done || closed) {
      leaveScreen('/today');
      return;
    }
    if (running) {
      const outcome = actions.completeQuest(quest.id);
      // The clock ran out: the quest expired instead of being completed, and
      // there is nothing to celebrate.
      if (outcome?.expired) return;
      // The engine refused: the quest was not completed, so there is nothing
      // to celebrate and nothing to pay. A moment that shows a reward the
      // purse never received is a lie the user can check.
      if (!outcome) return;
      // A rank that moved is a bigger event than the completion itself:
      // design.md 9 gives it a heavy impact and then a success.
      setRankUp(Boolean(outcome.rankUp));
      setCelebrate(true);
      return;
    }
    if (runtime?.state === 'accepted') {
      actions.startQuest(quest.id);
      return;
    }
    // The engine refused: the floor is locked or the deadline has passed.
    // There is no tap to feel for a quest that was not taken on.
    if (!actions.acceptQuest(quest.id)) return;
    // Accepting a quest is a medium impact.
    haptics.impact('medium');
  };

  // plan.md 5.2 and 7.1 — a quest ends in one of four states, and "partial"
  // is one of them. Half done pays half the base reward and counts as a
  // cleared floor. The day is honest about what happened.
  const handlePartial = () => {
    const outcome = actions.partialQuest(quest.id);
    if (outcome?.expired) return;
    // The engine refused: the quest is not half done, so there is nothing to
    // show and nothing to pay.
    if (!outcome) return;
    setRankUp(Boolean(outcome.rankUp));
    setCelebrate(true);
  };

  /**
   * plan.md 7.1 and 8 — the quest can be dodged.
   *
   * The stakes are on the screen before the choice is made, so the dodge is
   * an informed one. The System's line about it is written by the plan; in
   * Standard the dodge is only noted.
   */
  const handleDecline = () => {
    // The engine refused: the quest was not put down, so there is no dodge
    // to show and no price to put on the screen.
    if (!actions.declineQuest(quest.id)) return;
    setDodged(true);
  };

  // The line for the dodge is read after the fact, so it is taken from the
  // moment itself rather than from the quest's state.
  const dodgeLine = useMemo(() => {
    if (!dodged) return undefined;
    return replyLine({
      moment: 'dodged',
      ...(runtime ? { runtime } : {}),
      ...(plan ? { plan } : {}),
      quest,
      state,
    });
  }, [dodged, runtime, plan, quest, state]);

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => leaveScreen('/today')}
          hitSlop={12}
          style={styles.back}
        >
          <Glyph name="back" size={sizes.glyphGrid} color={colors['text-1']} />
        </Pressable>
        <Text variant="caption" color={colors['text-2']}>
          {dungeon?.name ?? 'Quest'}
          {floor ? ` · ${floor.title}` : ''}
        </Text>
      </View>

      <Rise style={styles.body}>
        <Text variant="display-m" align="center">
          {title}
        </Text>

        <View style={styles.hero}>
          <Core
            state={running ? 'quest' : 'idle'}
            rank={state.economy.rank}
            size={Math.round(width * sizes.coreWidthRatio)}
            progress={Math.max(0, Math.min(1, progress))}
            accessibilityLabel={
              running
                ? `Quest in progress, ${countNoun(remaining, 'minute')} left`
                : done
                  ? `Quest finished, ${title}`
                  : closed
                    ? `Quest closed, ${title}`
                    : `${title}, ${questTimerLabel(quest)}`
            }
          />
          <Numeral
            value={target.value}
            unit={target.unit}
            size="display-xl"
            align="center"
          />
          <Text variant="label" color={colors['text-2']} align="center">
            {running ? formatClock(remainingSeconds) : small ? '2 min' : questTimerLabel(quest)}
          </Text>
        </View>

        <Text variant="body" color={colors['text-2']} align="center">
          {quest.cue}
        </Text>

        {returned ? (
          // plan.md 8 — No Mercy hands the quest back. The line says it
          // plainly, and the stake chip below shows the new price.
          <Text variant="caption" color={colors.ember} align="center">
            {dodgeCount === 1
              ? 'Dodged once. It comes back.'
              : `Dodged ${countNoun(dodgeCount, 'time')}. It comes back.`}
          </Text>
        ) : null}

        <View style={styles.chips}>
          {written.xp + written.gold + written.keys > 0 ? (
            <CurrencyChip amounts={written} tone="reward" />
          ) : null}
          {stakes ? <CurrencyChip amounts={stakes} tone="stakes" /> : null}
        </View>
      </Rise>

      <View style={styles.actions}>
        {locked && !running && !done ? (
          <Text variant="caption" color={colors['text-3']} align="center">
            {broken
              ? 'The dungeon collapsed here.'
              : (gate ?? 'The floor above has to be cleared first.')}
          </Text>
        ) : null}
        {closed ? (
          // The quest is over. The screen says how it ended, so the closed
          // quest is not the same as one that was never touched.
          <Text variant="caption" color={colors['text-3']} align="center">
            {runtime?.state === 'declined' ? 'You put this one down.' : 'The clock ran out.'}
          </Text>
        ) : null}
        {closed && line ? (
          // plan.md 7.6 — the System says the line it wrote for this moment.
          // A quest that timed out has a line of its own, and it was never
          // spoken.
          <Text variant="body" color={colors['text-2']} align="center">
            {line}
          </Text>
        ) : null}
        <Button
          label={primaryLabel}
          onPress={handlePrimary}
          disabled={locked && !running && !done}
          variant="primary"
        />
        {running ? (
          <Button label="Half done" onPress={handlePartial} variant="quiet" />
        ) : null}
        {!running && !done && !closed && !locked ? (
          // The way into a quest that is too big today. A locked floor has no
          // door: the dungeon is in the way.
          <Button
            label="Two-minute version"
            onPress={() => actions.useTwoMinuteVersion(quest.id)}
            variant="secondary"
          />
        ) : null}
        {!running && !done && !closed && !locked ? (
          // The way out of the quest without doing it. The stakes are on
          // screen, so the choice is informed.
          <Button label="Decline" onPress={handleDecline} variant="quiet" />
        ) : null}
      </View>

      <Moment
        visible={celebrate}
        // A boss and a rank up are the two moments design.md 9 says are
        // heavier than the event that caused them. They get the bigger
        // choreography and the heavy beat.
        importance={rankUp || boss ? 'medium' : 'small'}
        bloom={colors.sage}
        haptic={rankUp || boss ? 'heavy-success' : 'success'}
        onDone={() => {
          setCelebrate(false);
          setRankUp(false);
          leaveScreen('/today');
        }}
      >
        <View style={styles.celebration}>
          <Text variant="display-m" align="center" color={colors.bone}>
            {partial ? 'Half done' : 'Quest complete'}
          </Text>
          {/* What the purse received: the roll and the boost are in it. */}
          <CurrencyChip amounts={payout} tone="reward" />
          {line ? (
            <Text variant="body" align="center" color={colors['text-2']}>
              {line}
            </Text>
          ) : null}
        </View>
      </Moment>

      <Moment
        visible={dodged}
        importance="small"
        bloom={colors.clay}
        haptic="warning"
        onDone={() => {
          setDodged(false);
          leaveScreen('/today');
        }}
      >
        <View style={styles.celebration}>
          <Text variant="display-m" align="center" color={colors.bone}>
            Dodged.
          </Text>
          {runtime?.paidStakes ? (
            // What the dodge actually cost. The engine knows: the mode's
            // multiplier, the weekly cap and the purse all applied.
            <CurrencyChip amounts={runtime.paidStakes} tone="stakes" />
          ) : null}
          {dodgeLine ? (
            <Text variant="body" align="center" color={colors['text-2']}>
              {dodgeLine}
            </Text>
          ) : null}
        </View>
      </Moment>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: 'transparent',
    paddingTop: spacing.x12,
    paddingBottom: spacing.x12,
    paddingHorizontal: spacing.x6,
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
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.x6,
  },
  hero: {
    alignItems: 'center',
    gap: spacing.x3,
  },
  chips: {
    flexDirection: 'row',
    gap: spacing.x2,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  actions: {
    gap: spacing.x2,
  },
  celebration: {
    alignItems: 'center',
    gap: spacing.x4,
    backgroundColor: colors['surface-1'],
    borderRadius: radii['r-xl'],
    padding: spacing.x8,
  },
  fallback: {
    flex: 1,
    backgroundColor: colors.space,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.x6,
    padding: spacing.x6,
  },
});
