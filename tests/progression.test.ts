/**
 * THE SYSTEM — the economy and the progression.
 *
 * Source of truth: docs/plan.md 9 (rewards and economy), 8 (real losses),
 * 7.5 (stats, ranks, classes and titles) and 20 (the unlock window).
 *
 * The economy is the part of the app the user feels first: the purse, the
 * roll, the keys, the collection, the title at the end of it. These tests
 * hold the promises the engine makes in that layer down — the money is never
 * taken for nothing, a reward the market sold is a reward the market pays,
 * and an earned unlock gets its moment.
 */

import { describe, expect, it } from 'vitest';

import { applyPenalty, createEconomy, missedDayPenalty } from '../src/engine/economy';
import { completedSets, guaranteedPull, poolHasRareOrBetter } from '../src/engine/gates';
import { validatePlan } from '../src/engine/validator';
import {
  acceptQuest,
  activatePlan,
  applyWeeklyReview,
  buyMarketItem,
  classChangeGate,
  classIdOf,
  clearShownUnlock,
  createWorld,
  marketPurchaseReady,
  partialQuest,
  pullGate,
  startQuest,
} from '../src/engine/world';
import type { MarketStockItem } from '../src/engine/types';
import { mulberry32 } from '../src/engine/economy';
import { CLASS_CHANGE_RULES } from '../src/engine/budgets';
import { validPlan } from './fixtures';

const NOW = new Date(2026, 0, 1, 7, 0).getTime();

function start(plan = validPlan()) {
  return activatePlan(createWorld(NOW), plan, NOW);
}

/** A market item of the kind the tests need. */
function stock(overrides: Partial<MarketStockItem> = {}): MarketStockItem {
  return {
    id: 'm1',
    name: 'Streak shield',
    type: 'streak-shield',
    price: 100,
    currency: 'gold',
    description: 'Absorbs one missed day.',
    effect: { type: 'shield-missed-day' },
    ...overrides,
  };
}

describe('the unlock window', () => {
  it('plays a moment for every title a review earned', () => {
    // The window held one entry. A review that earned four titles played one
    // moment and dropped the other three into the list without a word.
    const state = applyWeeklyReview(
      start(),
      {
        titles: [
          { id: 't1', name: 'Dawn Runner', description: 'Ran before six.' },
          { id: 't2', name: 'Night Shift', description: 'Works after dark.' },
        ],
      },
      '2026-01-08',
    );
    expect(state.pendingUnlocks).toHaveLength(2);

    const first = clearShownUnlock(state);
    expect(first.pendingUnlocks?.[0]?.name).toBe('Night Shift');
    const second = clearShownUnlock(first);
    expect(second.pendingUnlocks).toBeUndefined();
    // The titles stay in the list: the window is a moment, not a record.
    expect(second.titles).toHaveLength(2);
  });

  it('keeps an unlock that arrives while another one is waiting', () => {
    const first = applyWeeklyReview(
      start(),
      { titles: [{ id: 't1', name: 'Dawn Runner', description: 'Ran before six.' }] },
      '2026-01-08',
    );
    const second = applyWeeklyReview(
      first,
      { titles: [{ id: 't2', name: 'Night Shift', description: 'Works after dark.' }] },
      '2026-01-15',
    );
    expect(second.pendingUnlocks).toHaveLength(2);
  });

  it('puts a class behind the titles that are already waiting', () => {
    // The class took the title's place: one slot, and the class overwrote it.
    const state = applyWeeklyReview(
      start(),
      {
        titles: [{ id: 't1', name: 'Dawn Runner', description: 'Ran before six.' }],
        class: { id: 'c1', name: 'Builder', description: 'Ships every week.' },
      },
      '2026-01-08',
    );
    expect(state.pendingUnlocks?.map((unlock) => unlock.kind)).toEqual(['title', 'class']);
  });
});

describe('the class gate', () => {
  /** A digest of a day with cleared quests in it. */
  function day(date: string, cleared: number) {
    return {
      date,
      dayType: 'normal' as const,
      focus: 'A day',
      focusNeed: 'health',
      daysMissed: 0,
      quests: Array.from({ length: cleared }, (_, index) => ({
        questId: `q${index}`,
        title: `Quest ${index}`,
        needTag: 'health',
        state: 'completed' as const,
        predicted: 0.8,
        actual: 1,
      })),
      dungeons: [],
      rewards: { xp: 0, gold: 0, keys: 0 },
      penalties: { xp: 0, gold: 0, rankDrop: false },
    };
  }

  /** A world that already holds a class, earned on a day. */
  function withClass(earnedAt: string, cleared = 0) {
    return {
      ...start(),
      profile: {
        ...start().profile,
        class: { id: 'builder', name: 'Builder', description: 'Ships every week.', earnedAt },
      },
      history: [day('2026-01-02', cleared)],
    };
  }

  it('gives the first class without a gate', () => {
    // The world has no class yet, and the review that proposes one has
    // already read a week of days.
    const state = applyWeeklyReview(
      start(),
      { class: { id: 'builder', name: 'Builder', description: 'Ships every week.' } },
      '2026-01-08',
    );
    expect(state.profile.class?.id).toBe('builder');
    expect(state.pendingUnlocks?.map((unlock) => unlock.kind)).toEqual(['class']);
  });

  it('refuses a new class inside the cooldown', () => {
    // plan.md 7.5 and 14.4 — a class change is a gated act. A class that
    // turns over every week is not identity.
    const state = withClass('2026-01-08');
    const gate = classChangeGate(state, 'apprentice', '2026-01-10');
    expect(gate.ok).toBe(false);
    expect(gate.reason).toContain('2026-01-15');

    const applied = applyWeeklyReview(
      state,
      { class: { id: 'apprentice', name: 'Apprentice', description: 'Still learning.' } },
      '2026-01-10',
    );
    expect(applied.profile.class?.id).toBe('builder');
    expect(applied.pendingUnlocks).toBeUndefined();
  });

  it('refuses a new class that no work stands behind', () => {
    const state = withClass('2026-01-01', 2);
    const gate = classChangeGate(state, 'apprentice', '2026-01-20');
    expect(gate.ok).toBe(false);
    expect(gate.reason).toContain(String(CLASS_CHANGE_RULES.evidenceQuests));
  });

  it('lets a class change through once the gate is open', () => {
    const state = withClass('2026-01-01', CLASS_CHANGE_RULES.evidenceQuests);
    const gate = classChangeGate(state, 'apprentice', '2026-01-20');
    expect(gate.ok).toBe(true);

    const applied = applyWeeklyReview(
      state,
      { class: { id: 'apprentice', name: 'Apprentice', description: 'Still learning.' } },
      '2026-01-20',
    );
    expect(applied.profile.class?.id).toBe('apprentice');
    expect(applied.profile.class?.earnedAt).toBe('2026-01-20');
    expect(applied.pendingUnlocks?.map((unlock) => unlock.kind)).toEqual(['class']);
  });

  it('does not let the same class restart the clock', () => {
    // A model that repeats itself must not keep the gate open for itself.
    const state = withClass('2026-01-01', 0);
    const applied = applyWeeklyReview(
      state,
      { class: { id: 'builder', name: 'Builder', description: 'Ships every week, now.' } },
      '2026-01-05',
    );
    expect(applied.profile.class?.earnedAt).toBe('2026-01-01');
    expect(applied.profile.class?.description).toBe('Ships every week, now.');
    // And the gate is still shut for a different class.
    expect(classChangeGate(applied, 'apprentice', '2026-01-05').ok).toBe(false);
  });

  it('derives the id of a class the same way everywhere', () => {
    expect(classIdOf({ id: 'c1', name: 'Builder' })).toBe('c1');
    expect(classIdOf({ id: '  ', name: 'Night Runner' })).toBe('night-runner');
    expect(classIdOf({ name: 'Night Runner' })).toBe('night-runner');
  });
});

describe('the sets the AI names', () => {
  it('does not let a review shrink a set', () => {
    // The size is the set's contract. A review that wrote six where the set
    // holds twelve would let the set be "finished" at six and pay its title
    // early.
    const state = {
      ...start(),
      codexSets: [
        {
          id: 'hall',
          name: 'The Hall Relics',
          theme: 'relics of the days you kept',
          size: 12,
          completionReward: 'Every relic in the hall is yours.',
        },
      ],
    };
    const reviewed = applyWeeklyReview(
      state,
      {
        sets: [
          {
            id: 'hall',
            name: 'The Hall Relics',
            theme: 'relics of the days you kept',
            size: 6,
            completionReward: 'Every relic in the hall is yours.',
          },
        ],
      },
      '2026-01-08',
    );
    expect(reviewed.codexSets[0]?.size).toBe(12);
  });

  it('keeps the line the finished set carries', () => {
    // The title says this line. A review that left it empty would hand the
    // user a title with nothing to say.
    const state = {
      ...start(),
      codexSets: [
        {
          id: 'hall',
          name: 'The Hall Relics',
          theme: 'relics of the days you kept',
          size: 12,
          completionReward: 'Every relic in the hall is yours.',
        },
      ],
    };
    const reviewed = applyWeeklyReview(
      state,
      {
        sets: [
          {
            id: 'hall',
            name: 'The Hall Relics',
            theme: 'relics of the days you kept',
            size: 12,
            completionReward: '',
          },
        ],
      },
      '2026-01-08',
    );
    expect(reviewed.codexSets[0]?.completionReward).toBe('Every relic in the hall is yours.');
  });

  it('keeps the name of a set that was authored', () => {
    // plan.md 12.3 — the world bible holds the sets so the AI cannot rename
    // one or contradict it.
    const state = {
      ...start(),
      codexSets: [
        {
          id: 'hall',
          name: 'The Hall Relics',
          theme: 'relics of the days you kept',
          size: 12,
          completionReward: 'Every relic in the hall is yours.',
          authored: true,
        },
      ],
    };
    const reviewed = applyWeeklyReview(
      state,
      {
        sets: [
          {
            id: 'hall',
            name: 'Hall',
            theme: 'relics',
            size: 12,
            completionReward: 'The hall is full.',
          },
        ],
      },
      '2026-01-08',
    );
    expect(reviewed.codexSets[0]?.name).toBe('The Hall Relics');
    expect(reviewed.codexSets[0]?.theme).toBe('relics of the days you kept');
    // The line may be sharpened.
    expect(reviewed.codexSets[0]?.completionReward).toBe('The hall is full.');
  });

  it('lets the first review name a set the pool only implied', () => {
    const state = {
      ...start(),
      codexSets: [
        {
          id: 'hall',
          name: 'Hall',
          theme: 'relics of the days you kept',
          size: 12,
          completionReward: 'Every entry of Hall is yours. The set is complete.',
        },
      ],
    };
    const reviewed = applyWeeklyReview(
      state,
      {
        sets: [
          {
            id: 'hall',
            name: 'The Hall Relics',
            theme: 'relics of the days you kept',
            size: 12,
            completionReward: 'Every relic in the hall is yours.',
          },
        ],
      },
      '2026-01-08',
    );
    expect(reviewed.codexSets[0]?.name).toBe('The Hall Relics');
    expect(reviewed.codexSets[0]?.authored).toBe(true);
  });
});

describe('the xp boost', () => {
  it('applies to a partial quest', () => {
    // The market says "multiplies xp by 1.5 for 60 minutes". A quest that is
    // half done inside that window is xp the boost touches: the coins were
    // paid and the boost was running.
    let state = start();
    state = { ...state, boost: { multiplier: 1.5, until: NOW + 60_000 } };
    state = acceptQuest(state, 'f1', NOW);
    state = startQuest(state, 'f1', NOW);
    state = partialQuest(state, 'f1', NOW);
    // Half of forty xp is twenty, and the boost makes it thirty.
    expect(state.questRuntimes.f1?.paid?.xp).toBe(30);
  });

  it('does not apply once it has run out', () => {
    let state = start();
    state = { ...state, boost: { multiplier: 1.5, until: NOW - 1 } };
    state = acceptQuest(state, 'f1', NOW);
    state = startQuest(state, 'f1', NOW);
    state = partialQuest(state, 'f1', NOW);
    expect(state.questRuntimes.f1?.paid?.xp).toBe(20);
  });

  it('is not sold as a boost that does nothing', () => {
    // A boost that multiplies nothing, or that lasts no time, is a purchase
    // that steals: the code clamps it and the coins are gone.
    const state = start();
    const dead = stock({
      id: 'm-boost',
      type: 'xp-boost',
      effect: { type: 'xp-boost', multiplier: 1, minutes: 30 },
    });
    expect(marketPurchaseReady(state, dead, NOW).ok).toBe(false);
    const expired = stock({
      id: 'm-boost-2',
      type: 'xp-boost',
      effect: { type: 'xp-boost', multiplier: 1.5, minutes: 0 },
    });
    expect(marketPurchaseReady(state, expired, NOW).ok).toBe(false);
    const good = stock({
      id: 'm-boost-3',
      type: 'xp-boost',
      effect: { type: 'xp-boost', multiplier: 1.5, minutes: 30 },
    });
    expect(marketPurchaseReady(state, good, NOW).ok).toBe(true);
  });

  it('is refused by the validator when it does nothing', () => {
    const plan = validPlan();
    plan.marketStock = [
      stock({
        id: 'm-boost',
        type: 'xp-boost',
        effect: { type: 'xp-boost', multiplier: 1, minutes: 30 },
      }),
    ];
    const result = validatePlan(plan, { mode: 'standard' });
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.path === 'marketStock.m-boost.effect')).toBe(true);
  });
});

describe('the shard exchange', () => {
  const pool = [
    { id: 'hall:one', name: 'One', description: 'A relic.', rarity: 'rare' as const, glyph: 'seal' },
    { id: 'hall:two', name: 'Two', description: 'A relic.', rarity: 'rare' as const, glyph: 'seal' },
  ];

  it('does not sell a collectible the user already has', () => {
    // A duplicate comes back as shards, and fewer shards than the exchange
    // cost: the user pays for the same thing twice.
    const pull = guaranteedPull(pool, mulberry32(1), ['hall:one']);
    expect(pull?.item.id).toBe('hall:two');
  });

  it('gives nothing when every rare entry is already won', () => {
    expect(guaranteedPull(pool, mulberry32(1), ['hall:one', 'hall:two'])).toBeNull();
    expect(poolHasRareOrBetter(pool, ['hall:one', 'hall:two'])).toBe(false);
  });

  it('refuses the purchase when the Gate has nothing new to give', () => {
    const state = {
      ...start(),
      economy: { ...createEconomy(), shards: 500 },
      gatePool: pool,
      codex: [
        {
          id: 'hall:one',
          setId: 'hall',
          name: 'One',
          description: 'A relic.',
          rarity: 'rare' as const,
          glyph: 'seal',
        },
        {
          id: 'hall:two',
          setId: 'hall',
          name: 'Two',
          description: 'A relic.',
          rarity: 'rare' as const,
          glyph: 'seal',
        },
      ],
      marketStock: [stock({ id: 'm-shards', type: 'shard-exchange', currency: 'shards', price: 50 })],
    };
    const ready = marketPurchaseReady(state, state.marketStock[0]!, NOW);
    expect(ready.ok).toBe(false);

    const bought = buyMarketItem(state, 'm-shards', NOW);
    expect(bought.ok).toBe(false);
    // The shards are still in the purse.
    expect(bought.state.economy.shards).toBe(500);
  });
});

describe('the market', () => {
  it('refuses a reroll for a quest the day no longer has', () => {
    const state = start();
    const item = stock({
      id: 'm-reroll',
      type: 'quest-reroll',
      effect: { type: 'reroll-quest', questId: 'gone' },
    });
    const ready = marketPurchaseReady(state, item, NOW);
    expect(ready.ok).toBe(false);
    expect(ready.error).toBeTruthy();
  });

  it('refuses a pass for a day that is not in the book', () => {
    const state = start();
    const item = stock({
      id: 'm-pass',
      type: 'rest-day-pass',
      effect: { type: 'rest-day', date: '2026-02-01' },
    });
    expect(marketPurchaseReady(state, item, NOW).ok).toBe(false);
  });

  it('refuses a lift when nothing is cooling down', () => {
    const state = start();
    const item = stock({
      id: 'm-lift',
      type: 'cooldown-lift',
      effect: { type: 'lift-cooldown', minutes: 60 },
    });
    expect(marketPurchaseReady(state, item, NOW).ok).toBe(false);
  });
});

describe('the streak shield', () => {
  it('absorbs the missed day in the engine', () => {
    // The rule lived in two places: the engine knew how to absorb a loss and
    // the world knew how to absorb a missed day. Only one of them ran.
    const economy = {
      ...createEconomy(),
      xp: 1000,
      gold: 500,
      bankedXp: 880,
      bankedGold: 500,
      streakShields: 1,
    };
    const result = missedDayPenalty(economy, 'no-mercy', '2026-W01');
    expect(result.absorbed).toBe(true);
    expect(result.xpLost).toBe(0);
    expect(result.goldLost).toBe(0);
    expect(result.rankDrop).toBe(false);
    expect(result.economy.streakShields).toBe(0);
  });

  it('absorbs a missed day in standard mode too', () => {
    // Standard mode costs nothing, but the streak still breaks. The shield
    // absorbs the missed day, not the coins.
    const economy = { ...createEconomy(), streakShields: 1, streak: 4 };
    const result = missedDayPenalty(economy, 'standard', '2026-W01');
    expect(result.absorbed).toBe(true);
    expect(result.economy.streakShields).toBe(0);
  });

  it('is not a rule of the loss itself', () => {
    // A loss is a loss. The shield belongs to the missed day, and a quest
    // stake is never absorbed by a shield the user bought for a missed day.
    const economy = { ...createEconomy(), xp: 1000, gold: 500, bankedXp: 880, bankedGold: 500, streakShields: 1 };
    const result = applyPenalty(economy, {
      xp: 100,
      gold: 50,
      weekKey: '2026-W01',
      weeklyCutCap: 0.25,
    });
    expect(result.economy.streakShields).toBe(1);
    expect(result.xpLost).toBeGreaterThan(0);
  });
});

describe('a finished set', () => {
  const pool = [
    { id: 'hall:one', name: 'One', description: 'A relic.', rarity: 'common' as const, glyph: 'seal' },
    { id: 'hall:two', name: 'Two', description: 'A relic.', rarity: 'rare' as const, glyph: 'seal' },
  ];

  it('is finished when every entry of it is won', () => {
    const codex = [
      { id: 'hall:one', setId: 'hall' },
      { id: 'hall:two', setId: 'hall' },
    ];
    expect(completedSets(codex, pool, [{ id: 'hall', size: 2 }])).toEqual(['hall']);
    expect(completedSets([{ id: 'hall:one', setId: 'hall' }], pool, [{ id: 'hall', size: 2 }])).toEqual([]);
  });

  it('grants a title when the set is finished', () => {
    // plan.md 9.4 — "Completion rewards. Finishing a set grants a title, a
    // rank-up trial or a new quest dungeon." The review promised it every
    // week and nothing ever paid it.
    const state = {
      ...start(),
      economy: { ...createEconomy(), keys: 10 },
      gatePool: pool,
      codexSets: [
        {
          id: 'hall',
          name: 'The Hall Relics',
          theme: 'relics of the days you kept',
          size: 2,
          completionReward: 'Every relic in the hall is yours.',
        },
      ],
    };
    const won = pullGate(state, NOW, mulberry32(3));
    // The pool holds two entries and the user won one of them.
    expect(won.codex).toHaveLength(1);
    expect(won.titles).toHaveLength(0);

    const finished = pullGate(won, NOW + 1000, mulberry32(9));
    expect(finished.codex).toHaveLength(2);
    const title = finished.titles.find((entry) => entry.id === 'set:hall:keeper');
    expect(title?.name).toBe('Keeper of the Hall Relics');
    expect(title?.description).toBe('Every relic in the hall is yours.');
    // And the title waits for its window, like every other unlock.
    expect(finished.pendingUnlocks?.[0]?.name).toBe('Keeper of the Hall Relics');
  });

  it('grants the title once', () => {
    const state = {
      ...start(),
      economy: { ...createEconomy(), keys: 10 },
      gatePool: pool,
      codexSets: [
        {
          id: 'hall',
          name: 'The Hall Relics',
          theme: 'relics of the days you kept',
          size: 2,
          completionReward: 'Every relic in the hall is yours.',
        },
      ],
    };
    let won = pullGate(state, NOW, mulberry32(3));
    won = pullGate(won, NOW + 1000, mulberry32(9));
    expect(won.titles).toHaveLength(1);
    expect(won.pendingUnlocks).toHaveLength(1);
  });

  it('is not finished while the set still owes entries', () => {
    // The set's size is its contract: six entries. A night that holds two
    // of them does not make a set of six "finished", and the reward must not
    // be paid early.
    const six = [
      { id: 'hall:one', name: 'One', description: 'A relic.', rarity: 'common' as const, glyph: 'seal' },
      { id: 'hall:two', name: 'Two', description: 'A relic.', rarity: 'common' as const, glyph: 'seal' },
    ];
    const state = {
      ...start(),
      economy: { ...createEconomy(), keys: 10 },
      gatePool: six,
      codexSets: [
        {
          id: 'hall',
          name: 'The Hall Relics',
          theme: 'relics of the days you kept',
          size: 6,
          completionReward: 'Every relic in the hall is yours.',
        },
      ],
    };
    let won = pullGate(state, NOW, mulberry32(3));
    won = pullGate(won, NOW + 1000, mulberry32(9));
    // Both entries of the pool are won, but the set has six.
    expect(won.codex).toHaveLength(2);
    expect(won.titles).toHaveLength(0);
  });
});
