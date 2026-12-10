/**
 * THE SYSTEM — the personas.
 *
 * Source of truth: docs/plan.md 7.6 (personas). A persona is a different
 * character wearing the same System. It shapes the presentation layer only:
 * the rules, bounds, economy and states are identical for every persona.
 *
 * plan.md 3 is blunt about the one line no persona may cross: the System
 * attacks what the user did, never who they are. The sarcastic persona mocks
 * the situation; it does not mock the person. That is a rule in a prompt,
 * and a rule in a prompt is only worth what holds it there.
 */

import { describe, expect, it } from 'vitest';

import { personaGuide, PERSONA_GUIDES } from '../src/engine/personas';
import { PERSONA_IDS } from '../src/engine/types';

describe('the personas', () => {
  it('are the three the app offers', () => {
    expect([...PERSONA_IDS]).toEqual(['system', 'sarcastic', 'cute']);
  });

  it('all have a guide, a voice and some rules', () => {
    for (const id of PERSONA_IDS) {
      const guide = personaGuide(id);
      expect(guide.id).toBe(id);
      expect(guide.name.length).toBeGreaterThan(0);
      expect(guide.voice.length).toBeGreaterThan(0);
      expect(guide.rules.length).toBeGreaterThan(0);
      expect(guide.examples.length).toBeGreaterThan(0);
    }
  });

  it('have one guide each, and no guide without a place in the list', () => {
    expect(Object.keys(PERSONA_GUIDES).sort()).toEqual([...PERSONA_IDS].sort());
  });

  it('never attack the person', () => {
    // The rule is in the guide itself, so the model reads it: "Mock the
    // situation, the dungeon and the excuse. Never the person."
    for (const id of PERSONA_IDS) {
      const guide = personaGuide(id);
      const text = `${guide.voice} ${guide.rules.join(' ')} ${guide.examples.join(' ')}`;
      expect(text.toLowerCase()).not.toContain('you are pathetic');
      expect(text.toLowerCase()).not.toContain('you are worthless');
      expect(text.toLowerCase()).not.toContain('you are lazy');
      // The cold persona says what happened, not who the user is.
      expect(text.toLowerCase()).not.toContain('you are a failure');
    }
  });

  it('say what happened instead of who the user is', () => {
    // design.md 16 — the System is blunt about behaviour, and the behaviour
    // is the subject. The examples are about floors, minutes and skips.
    for (const id of PERSONA_IDS) {
      for (const example of personaGuide(id).examples) {
        expect(example.toLowerCase()).not.toMatch(/\byou (are|were) (a|an|the)\b/);
      }
    }
  });

  it('keep the same bounds in every voice', () => {
    // The personas change voice, naming and framing. They never change
    // rules. Each guide says so.
    for (const id of PERSONA_IDS) {
      const rules = personaGuide(id).rules.join(' ').toLowerCase();
      expect(rules).toMatch(/same (rules|bounds|states|economy)/);
    }
  });
});
