import { describe, expect, it } from 'vitest';
import { TOOL_IDS, itemId } from './config';
import { CITY_FACTS, ITEM_FACTS } from './facts';
import { describeGoal, nextStep, tilesFor } from './guide';
import { CITIES } from './config';
import * as R from './rules';

const museum = { scene: 'museum' };
const kk = { scene: 'city', city: 1 as const };
const started = () => R.completeTutorial(R.register(R.newLocalState()));

describe('nextStep guide', () => {
  it('walks a new player through curator -> garden -> Khon Kaen', () => {
    expect(nextStep(null, museum).title).toMatch(/Curator/);
    const reg = R.register(R.newLocalState()).snapshot;
    expect(nextStep(reg, museum)).toMatchObject({ action: { kind: 'travel', scene: 'tutorial' } });
    const s = started().snapshot;
    expect(nextStep(s, museum)).toMatchObject({ title: 'Travel to Khon Kaen and dig', action: { kind: 'travel', scene: 'city', city: 1 } });
    const inCity = nextStep(s, kk);
    expect(inCity.title).toMatch(/12 more tiles, 3 more Fossil Fragment/);
    expect(inCity.how).toMatch(/Fossil Bed \(Brush\)/);
  });
  it('points to the Workshop when the tool goal is next and affordable, else says what is missing', () => {
    const s = R.cloneState(started());
    s.snapshot.mined[0] = 12; s.snapshot.discovered[0]![itemId('fossil_fragment')] = 3; s.snapshot.achievementMasks[0] = 3;
    s.snapshot.inventory[itemId('stone')] = 3; s.snapshot.coins = 40;
    expect(nextStep(s.snapshot, kk)).toMatchObject({ action: { kind: 'panel', panel: 'workshop' } });
    s.snapshot.inventory[itemId('stone')] = 1; s.snapshot.coins = 10;
    const st = nextStep(s.snapshot, kk);
    expect(st.title).toMatch(/materials to upgrade your Shovel to T2/);
    expect(st.how).toMatch(/30 more coins/);
    expect(st.how).toMatch(/2 more Stone/);
  });
  it('offers the Restore button once goals 1-3 are done and cost is covered', () => {
    const s = R.cloneState(started());
    s.snapshot.achievementMasks[0] = 7; s.snapshot.coins = 100; s.snapshot.inventory[itemId('stone')] = 3;
    expect(nextStep(s.snapshot, kk)).toMatchObject({ action: { kind: 'restore', city: 1 } });
  });
  it('reports the finished story', () => {
    const s = R.cloneState(started()); s.snapshot.achievementMasks = [15, 15, 15]; s.snapshot.unlockedCity = 3;
    expect(nextStep(s.snapshot, museum).title).toMatch(/finished/);
  });
  it('gives every goal of every city a plain-language how-to', () => {
    const p = started().snapshot;
    for (const c of CITIES) for (const g of c.goals) {
      const d = describeGoal(p, c, g);
      expect(d.title.length).toBeGreaterThan(5);
      expect(d.how.length).toBeGreaterThan(10);
    }
    expect(tilesFor(2, itemId('ancient_pottery'))).toContain(4); // fossil bed override in Ayutthaya
    expect(describeGoal(p, CITIES[0]!, CITIES[0]!.goals[2]).how).toMatch(/Shovel is closest/);
    expect(TOOL_IDS.shovel).toBe(2);
  });
});

describe('knowledge cards', () => {
  it('every card has EN + TH text and at least one https source', () => {
    for (const f of [...Object.values(ITEM_FACTS), ...Object.values(CITY_FACTS)]) {
      expect(f.en.length).toBeGreaterThan(40);
      expect(f.th.length).toBeGreaterThan(20);
      expect(f.sources.length).toBeGreaterThan(0);
      for (const s of f.sources) expect(s.url).toMatch(/^https:\/\//);
    }
  });
});
