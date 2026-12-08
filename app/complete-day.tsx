/**
 * THE SYSTEM — Complete Day.
 *
 * Source of truth: docs/design.md 15.5 (Complete Day, ceremony) and
 * docs/plan.md 5.2 (what Complete Day means and does not mean).
 *
 * The day is sealed. The tally counts up. The rewards are shown. An optional
 * debrief catches anything the phone could not verify. The plan is generated
 * while the Core pulses.
 */

import { router } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { Button } from '../src/components/Button';
import { Core } from '../src/components/core/Core';
import { Input } from '../src/components/Forms';
import { Rise } from '../src/components/motion';
import { Numeral } from '../src/components/Surfaces';
import { Chip } from '../src/components/Surfaces';
import { Text } from '../src/components/Text';
import { useCountUp } from '../src/hooks/useCountUp';
import { lastOpenDate } from '../src/domain/selectors';
import { closeInsight } from '../src/domain/insight';
import { unitWord } from '../src/domain/currency';
import { goToScreen } from '../src/services/navigation';
import { dateKey, nextDayKey } from '../src/engine/timers';
import { dayQuests, dayRewards } from '../src/engine/world';
import { isQuestDone } from '../src/engine/stateMachines';
import { useStore } from '../src/state/store';
import { colors, sizes, spacing } from '../src/theme/tokens';

type Phase = 'closing' | 'tally' | 'rewards' | 'debrief' | 'planning';

const MOODS = ['sharp', 'flat', 'heavy', 'good'];

export default function CompleteDayScreen(): React.ReactElement {
  const { state, actions, planning } = useStore();
  const { width } = useWindowDimensions();
  const [phase, setPhase] = useState<Phase>('closing');
  const [mood, setMood] = useState<string | undefined>(undefined);
  const [note, setNote] = useState('');
  const [nextDate, setNextDate] = useState<string | undefined>(undefined);
  const [closing, setClosing] = useState(false);
  const navigated = useRef(false);
  // The close is one action. A second tap while the signals are being read
  // must not close the day twice.
  const closingRef = useRef(false);

  const now = Date.now();
  // The day that is being closed is the last one the user opened. In the
  // return flow that is not today.
  const openDate = lastOpenDate(state);
  const date = openDate ?? dateKey(new Date(now));
  const plan = state.plans[date];
  // The day held the plan's quests and every sealed quest that was
  // revealed. The engine owns the list, so the tally and the ceremony
  // always count the same quests.
  const quests = plan ? dayQuests(state, plan) : [];

  const done = quests.filter((quest) => {
    const runtime = state.questRuntimes[quest.id];
    return runtime ? isQuestDone(runtime.state) : false;
  }).length;
  const total = quests.length;

  // The tally counts up once and stays. The number that was counted is the
  // number the ceremony reports: a tally that went back to zero when the
  // rewards appeared would say the user cleared nothing.
  const tallyShown = phase !== 'closing';
  const doneCount = useCountUp(tallyShown ? done : 0, 700);
  const totalCount = useCountUp(tallyShown ? total : 0, 700);

  // The engine owns the reward maths, so the ceremony and the digest always
  // show the same numbers.
  const earned = useMemo(() => dayRewards(quests, state.questRuntimes), [quests, state.questRuntimes]);

  // design.md 15.5 — "Rewards as up to three numerals with currency glyphs,
  // counting up one after another."
  const rewardsShown = phase !== 'tally';
  const xpCount = useCountUp(rewardsShown ? earned.xp : 0, 700);
  const goldCount = useCountUp(rewardsShown ? earned.gold : 0, 700, 200);
  const keysCount = useCountUp(rewardsShown ? earned.keys : 0, 700, 400);

  const best = useMemo(() => {
    const rolls = quests
      .map((quest) => state.questRuntimes[quest.id]?.roll)
      .filter((roll): roll is NonNullable<typeof roll> => Boolean(roll));
    if (rolls.includes('critical')) return 'critical';
    if (rolls.includes('bonus')) return 'bonus';
    return 'normal';
  }, [quests, state.questRuntimes]);

  useEffect(() => {
    const timers: Array<ReturnType<typeof setTimeout>> = [];
    timers.push(setTimeout(() => setPhase('tally'), 700));
    timers.push(setTimeout(() => setPhase('rewards'), 1600));
    timers.push(setTimeout(() => setPhase('debrief'), 2400));
    return () => timers.forEach(clearTimeout);
  }, []);

  // The plan lands and the ceremony is over.
  useEffect(() => {
    if (phase !== 'planning' || !nextDate) return;
    if (!state.plans[nextDate]) return;
    if (navigated.current) return;
    navigated.current = true;
    if (state.settings.revealPlanAt === 'close') {
      router.replace({ pathname: '/plan-reveal', params: { date: nextDate } });
      return;
    }
    goToScreen('/');
  }, [phase, nextDate, state.plans, state.settings.revealPlanAt]);

  // The plan never arrived. The day is closed and the user is not stuck
  // here: the next day can be written from the Space.
  const stranded = phase === 'planning' && !planning && !state.plans[nextDate ?? ''];

  const handleClose = async () => {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    try {
      const debrief =
        mood || note.trim()
          ? { ...(mood ? { mood } : {}), ...(note.trim() ? { note: note.trim() } : {}) }
          : undefined;
      const missed = state.missedTally?.dates.length ?? 0;
      const closed = await actions.closeDay(date, debrief);
      if (!closed) {
        // The day was already closed. The worker may have closed it while the
        // user was away, or the tap landed twice. A ceremony for a day that
        // is not closing is a ceremony for nothing, so the screen steps
        // aside and the Space takes over.
        closingRef.current = false;
        setClosing(false);
        goToScreen('/');
        return;
      }
      // The next day is the day after the day that was closed. A day closed
      // in the past — the user was away — does not bring yesterday back: the
      // next day is today.
      const next = nextDayKey(date, dateKey(new Date(now)));
      setNextDate(next);
      setPhase('planning');
      // The close triggers the planning call. The Core pulses until it lands.
      void actions.requestPlan(next, missed);
    } catch {
      // The day stays open. The user can try again, and nothing was lost.
      closingRef.current = false;
      setClosing(false);
    }
  };

  /**
   * The insight.
   *
   * design.md 16.6 — no line that restates what the screen already says.
   * The tally reads "2/4", so the line is only here when it adds a fact:
   * when the user's work actually gets done.
   */
  const insight = useMemo(() => {
    const times = quests
      .map((quest) => state.questRuntimes[quest.id]?.completedAt)
      .filter((at): at is number => typeof at === 'number');
    return closeInsight(state.history, times);
  }, [quests, state.questRuntimes, state.history]);

  // There is no day to close. The screen says so and gets out of the way:
  // it never runs a ceremony for a day that was not lived.
  if (!openDate) {
    return (
      <View style={styles.screen}>
        <View style={styles.empty}>
          <Text variant="display-l" align="center">
            No day to close.
          </Text>
          <Button label="Back" onPress={() => goToScreen('/')} variant="secondary" />
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {phase === 'closing' ? (
          <Rise speed="spatial-slow" style={styles.closing}>
            <Core
              state="closing"
              rank={state.economy.rank}
              size={Math.round(width * sizes.coreWidthRatio)}
              accessibilityLabel="The day is ending"
            />
            <Text variant="display-l" align="center">
              Ending the day.
            </Text>
          </Rise>
        ) : null}

        {phase !== 'closing' ? (
          <View style={styles.body}>
            <View style={styles.tally}>
              <Numeral value={`${doneCount}/${totalCount}`} size="display-xl" align="center" />
              {insight ? (
                <Text variant="body-l" color={colors['text-2']} align="center">
                  {insight}
                </Text>
              ) : null}
            </View>

            {phase !== 'tally' ? (
              <Rise style={styles.rewards}>
                <Numeral value={xpCount} unit="xp" tone="reward" size="display-l" glyph="xp" />
                <Numeral value={goldCount} unit="gold" tone="reward" size="display-l" glyph="gold" />
                <Numeral value={keysCount} unit={unitWord(keysCount, 'key')} tone="reward" size="display-l" glyph="key" />
                {best !== 'normal' ? (
                  <Text variant="label" color={colors.ember} align="center">
                    {best === 'critical' ? 'Critical roll.' : 'Bonus roll.'}
                  </Text>
                ) : null}
              </Rise>
            ) : null}

            {phase === 'debrief' || phase === 'planning' ? (
              <Rise style={styles.debrief}>
                <View style={styles.moodRow}>
                  {MOODS.map((option) => (
                    <Chip
                      key={option}
                      label={option}
                      selected={mood === option}
                      // design.md 17 — the moods are one of several, so the
                      // chip is a radio and the screen reader says which one
                      // is chosen.
                      role="radio"
                      onPress={() => setMood(option === mood ? undefined : option)}
                    />
                  ))}
                </View>
                <Input
                  label="Anything off-plan?"
                  value={note}
                  onChangeText={setNote}
                  multiline={false}
                  style={styles.note}
                />
              </Rise>
            ) : null}

            {phase === 'planning' ? (
              <Rise style={styles.planning}>
                <Core
                  state="planning"
                  rank={state.economy.rank}
                  size={Math.round(width * 0.26)}
                  accessibilityLabel="Planning the next day"
                />
                {/*
                  design.md 17 — the state of the plan changes while the
                  screen is quiet, and a screen reader has to hear it when it
                  changes. The line is also information the user needs, so
                  it is read in `text-2`: the quiet tone never carries
                  required information.
                */}
                <View
                  accessible
                  accessibilityLiveRegion="polite"
                  accessibilityRole="text"
                  style={styles.planningStatus}
                >
                  <Text variant="caption" color={colors['text-2']} align="center">
                    {planning ? 'Writing the next day.' : stranded ? 'No plan yet.' : 'Ready.'}
                  </Text>
                </View>
              </Rise>
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      <View style={styles.actions}>
        {phase === 'debrief' ? (
          <Button
            label={closing ? 'Closing.' : 'Close'}
            onPress={() => void handleClose()}
            disabled={closing}
            variant="primary"
          />
        ) : null}
        {stranded ? (
          <Button label="Continue" onPress={() => goToScreen('/')} variant="primary" />
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: spacing.x6,
    paddingTop: spacing.x16,
    paddingBottom: spacing.x8,
  },
  closing: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.x6,
  },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.x8,
  },
  tally: {
    alignItems: 'center',
    gap: spacing.x3,
  },
  rewards: {
    alignItems: 'center',
    gap: spacing.x2,
  },
  debrief: {
    width: '100%',
    gap: spacing.x4,
  },
  moodRow: {
    flexDirection: 'row',
    gap: spacing.x2,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  note: {
    width: '100%',
  },
  planning: {
    alignItems: 'center',
    gap: spacing.x3,
  },
  planningStatus: {
    alignItems: 'center',
  },
  actions: {
    paddingHorizontal: spacing.x6,
    paddingBottom: spacing.x12,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.x6,
  },
});
