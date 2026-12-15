import { describe, expect, it } from 'vitest';
import type { CityId, TileId, ToolId } from '../shared/protocol';
import { CITIES, LETTER, MAX_BATCH, TOOL_IDS, XP, city, item, itemId, tile } from './config';
import * as R from './rules';
import { generateBoard, MIN_ACCESSIBLE } from './board';

const T = { soft: 0, hardSoil: 1, smallRock: 2, hardRock: 3, fossil: 4, ancient: 5, deep: 6, crystal: 7 } as const satisfies Record<string, TileId>;
const id = itemId;
const rng = () => R.seededRng(42);
const started = () => R.completeTutorial(R.register(R.newLocalState()));
const withInv = (s: R.LocalState, inv: Record<string, number>, coins?: number) => {
  const n = R.cloneState(s);
  for (const [k, v] of Object.entries(inv)) n.snapshot.inventory[id(k)] = v;
  if (coins !== undefined) n.snapshot.coins = coins;
  return n;
};

describe('register / tutorial', () => {
  it('registers once with 100 coins and shovel T1', () => {
    const s = R.register(R.newLocalState());
    expect(s.snapshot.coins).toBe(100);
    expect(s.snapshot.toolLevels).toEqual([0, 0, 1, 0]);
    expect(() => R.register(s)).toThrow(/Already registered/);
  });
  it('tutorial: letter, +30, city 1, pickaxe+brush T1, once only', () => {
    const s = started();
    expect(s.snapshot.coins).toBe(130);
    expect(s.snapshot.inventory[LETTER]).toBe(1);
    expect(s.snapshot.unlockedCity).toBe(1);
    expect(s.snapshot.toolLevels).toEqual([1, 0, 1, 1]);
    expect(() => R.completeTutorial(s)).toThrow(/already/);
    expect(() => R.completeTutorial(R.newLocalState())).toThrow(/Register/);
  });
  it('input state is never mutated', () => {
    const s = started(); const before = JSON.stringify(s);
    R.excavate(s, 1, [T.soft, T.soft], rng());
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('excavate validation', () => {
  it('rejects before tutorial, locked city, foreign tile, locked tool, low tier, bad batch', () => {
    expect(() => R.excavate(R.register(R.newLocalState()), 1, [T.soft], rng())).toThrow(/tutorial/);
    const s = started();
    expect(() => R.excavate(s, 2, [T.soft], rng())).toThrow(/locked/);
    expect(() => R.excavate(s, 1, [T.deep], rng())).toThrow(/does not occur/);
    expect(() => R.excavate(s, 1, [], rng())).toThrow(/Batch/);
    expect(() => R.excavate(s, 1, Array(MAX_BATCH + 1).fill(T.soft), rng())).toThrow(/Batch/);
    expect(() => R.excavate(s, 1, [9 as TileId], rng())).toThrow(/Invalid tile/);
    const ayu = R.cloneState(s); ayu.snapshot.unlockedCity = 2;
    expect(R.tileBlocker(ayu.snapshot, 2, T.deep)).toMatch(/Drill \(locked\)/);
    expect(R.tileBlocker(ayu.snapshot, 2, T.hardSoil)).toMatch(/Shovel T2/);
    expect(() => R.excavate(ayu, 2, [T.soft, T.hardSoil], rng())).toThrow(/Shovel T2/);
  });
  it('one item per tile, +5 XP, mined counter', () => {
    const s = R.excavate(started(), 1, [T.soft, T.soft, T.smallRock], rng());
    const items = s.snapshot.inventory.reduce((a, b) => a + b, 0) - 1; // minus letter
    expect(items).toBe(3);
    expect(s.snapshot.mined).toEqual([3, 0, 0]);
    expect(s.snapshot.xp).toBe(3 * XP.mine);
  });
  it('first-six bundle is granted exactly once, inventory only', () => {
    let s = R.excavate(started(), 1, Array(5).fill(T.soft), rng());
    const stone5 = s.snapshot.inventory[id('stone')] ?? 0;
    s = R.excavate(s, 1, [T.fossil], rng()); // fossil bed never drops stone
    expect(s.snapshot.inventory[id('stone')]).toBe(stone5 + 6);
    expect(s.snapshot.discovered[0]?.[id('stone')]).toBe(stone5);
    const stone6 = s.snapshot.inventory[id('stone')] ?? 0;
    s = R.excavate(s, 1, Array(6).fill(T.fossil), rng());
    expect(s.snapshot.inventory[id('stone')]).toBe(stone6);
  });
  it('mining XP caps at 24 per city', () => {
    let s = started();
    for (let i = 0; i < 4; i++) s = R.excavate(s, 1, Array(8).fill(T.soft), rng());
    const mineXp = 24 * XP.mine;
    expect(s.snapshot.mined[0]).toBe(32);
    // xp = mining (capped) + achievements (mine-12 only; others unmet)
    expect(s.snapshot.xp).toBe(mineXp + 50);
  });
  it('rarity first-find XP is once per item across cities', () => {
    const s0 = started(); const p = R.cloneState(s0);
    const always = () => 0.999999; // last pool entry of fossil bed = dinosaur_skull (epic)
    const a = R.excavate(p, 1, [T.fossil], always);
    expect(a.snapshot.inventory[id('dinosaur_skull')]).toBe(1);
    expect(a.snapshot.xp).toBe(XP.mine + XP.firstEpic);
    const b = R.excavate(a, 1, [T.fossil], always);
    expect(b.snapshot.xp - a.snapshot.xp).toBe(XP.mine);
  });
});

describe('loot', () => {
  it('normalizes rarity weight across items of that rarity in the pool', () => {
    const w = R.dropWeights(1, T.soft);
    expect(w).toEqual([
      { itemId: id('soil'), weight: 1000 }, { itemId: id('stone'), weight: 1000 },
      { itemId: id('clay'), weight: 1000 }, { itemId: id('ancient_coin'), weight: 1680 },
    ]);
  });
  it('city override pool applies (Ayutthaya fossil bed has pottery, not fragments)', () => {
    const ids = R.dropWeights(2, T.fossil).map((x) => x.itemId);
    expect(ids).toContain(id('ancient_pottery'));
    expect(ids).not.toContain(id('fossil_fragment'));
  });
  it('pity guarantees fossil fragment on the 4th fossil bed and stops once goal met', () => {
    const never = () => 0; // always first pool item (clay)
    let s = started();
    for (let i = 1; i <= 4; i++) s = R.excavate(s, 1, [T.fossil], never);
    expect(s.snapshot.inventory[id('fossil_fragment')]).toBe(1);
    expect(s.pity[0]).toBe(0);
    s = R.excavate(s, 1, Array(8).fill(T.fossil), never);
    expect(s.snapshot.inventory[id('fossil_fragment')]).toBe(3);
    s = R.excavate(s, 1, Array(8).fill(T.fossil), never); // goal (3) met -> pity off
    expect(s.snapshot.inventory[id('fossil_fragment')]).toBe(3);
  });
});

describe('economy, achievements, restore', () => {
  it('sell: price, no quest items, no overspend', () => {
    const s = withInv(started(), { stone: 4 });
    const n = R.sellItem(s, id('stone'), 3);
    expect(n.snapshot.coins).toBe(s.snapshot.coins + 15);
    expect(() => R.sellItem(s, id('stone'), 5)).toThrow(/Not enough/);
    expect(() => R.sellItem(s, LETTER, 1)).toThrow(/Quest/);
    expect(() => R.sellItem(s, id('stone'), 0)).toThrow(/positive/);
    expect(() => R.sellItem(s, 99, 1)).toThrow(/Invalid/);
  });
  it('upgrade: sequential, cost consumed, locked tool rejected, max tier', () => {
    const s = withInv(started(), { stone: 3 }, 40);
    const n = R.upgradeTool(s, TOOL_IDS.shovel);
    expect(n.snapshot.toolLevels[TOOL_IDS.shovel]).toBe(2);
    expect(n.snapshot.inventory[id('stone')]).toBe(0);
    // shovel T2 sets Khon Kaen tool achievement: +20 coins
    expect(n.snapshot.coins).toBe(20);
    expect(n.snapshot.achievementMasks[0]).toBe(0b100);
    expect(() => R.upgradeTool(n, TOOL_IDS.shovel)).toThrow(/coins/);
    expect(() => R.upgradeTool(started(), TOOL_IDS.drill)).toThrow(/locked/);
    const max = R.cloneState(n); max.snapshot.toolLevels[TOOL_IDS.shovel] = 5;
    expect(() => R.upgradeTool(max, TOOL_IDS.shovel)).toThrow(/max/);
  });
  it('achievements pay exactly once and survive selling', () => {
    let s = started();
    s = R.excavate(s, 1, Array(8).fill(T.soft), rng());
    s = R.excavate(s, 1, Array(4).fill(T.soft), rng());
    expect((s.snapshot.achievementMasks[0] ?? 0) & 1).toBe(1);
    const coins = s.snapshot.coins;
    s = R.excavate(s, 1, [T.soft], rng());
    s = R.sellItem(s, id('stone'), 1);
    expect(s.snapshot.coins).toBe(coins + item(id('stone')).sellPrice!);
    expect((s.snapshot.achievementMasks[0] ?? 0) & 1).toBe(1);
  });
  it('restore requires first three flags, then pays, unlocks next city and drill, grants certificate', () => {
    const s = withInv(started(), { stone: 3 }, 500);
    expect(R.restoreBlocker(s.snapshot, 1)).toMatch(/first three/);
    const ready = R.cloneState(s); ready.snapshot.achievementMasks[0] = 7;
    const r = R.restoreCity(ready, 1);
    expect(r.snapshot.achievementMasks[0]).toBe(15);
    expect(r.snapshot.unlockedCity).toBe(2);
    expect(r.snapshot.toolLevels[TOOL_IDS.drill]).toBe(1);
    expect(r.snapshot.inventory[id('fossil_certificate')]).toBe(1);
    expect(r.snapshot.coins).toBe(500 - 60 + 20 + 60);
    expect(r.snapshot.xp).toBe(ready.snapshot.xp + 50 + 200);
    expect(() => R.restoreCity(r, 1)).toThrow(/Already restored/);
  });
});

describe('board generation', () => {
  it('always has >= MIN_ACCESSIBLE mineable tiles of the city types', () => {
    const s = started();
    for (const c of [1, 2, 3] as CityId[]) {
      const p = R.cloneState(s).snapshot; p.unlockedCity = c;
      for (let seed = 0; seed < 50; seed++) {
        const b = generateBoard(p, c, R.seededRng(seed));
        expect(b).toHaveLength(16);
        expect(b.every((t) => city(c).tileTypes.includes(t))).toBe(true);
        expect(b.filter((t) => R.tileBlocker(p, c, t) === null).length).toBeGreaterThanOrEqual(MIN_ACCESSIBLE);
      }
    }
  });
});

// ---------- complete seeded route: museum -> 3 cities -> ending ----------
const KEEP: Record<string, number> = { stone: 6, iron: 6, crystal: 2, ancient_coin: 3, relic_core: 1 };
/** Which tool the bot levels for each city's tool goal. */
const GOAL_TOOL: Record<number, ToolId> = { 1: TOOL_IDS.shovel, 2: TOOL_IDS.pickaxe, 3: TOOL_IDS.pickaxe };

export function playthrough(seed: number) {
  const r = R.seededRng(seed);
  let s = started();
  const stats = { tiles: 0, hits: 0, batches: 0, boards: 0, sells: 0, upgrades: 0, restores: 0 };
  const tryDo = (f: () => R.LocalState) => { try { s = f(); return true; } catch (e) { if (e instanceof R.RuleError) return false; throw e; } };
  for (let guard = 0; guard < 500 && !s.snapshot.finished; guard++) {
    const p = s.snapshot;
    const c = CITIES.find((x) => ((p.achievementMasks[x.id - 1] ?? 0) & 8) === 0)!;
    if (tryDo(() => R.restoreCity(s, c.id))) { stats.restores++; continue; }
    // sell surplus, keeping materials for upcoming upgrades/restores
    for (let i = 1; i <= 13; i++) {
      const extra = (p.inventory[i] ?? 0) - (KEEP[item(i).key] ?? 0);
      if (extra > 0 && tryDo(() => R.sellItem(s, i, extra))) stats.sells++;
    }
    const goal = c.goals[2];
    const tool = GOAL_TOOL[c.id]!;
    if (goal.kind === 'tool' && !R.goalMet(s.snapshot, c, goal) && tryDo(() => R.upgradeTool(s, tool))) { stats.upgrades++; continue; }
    const board = generateBoard(s.snapshot, c.id, r); stats.boards++;
    const mineable = board.filter((t) => R.tileBlocker(s.snapshot, c.id, t) === null);
    for (let i = 0; i < mineable.length; i += MAX_BATCH) {
      const batch = mineable.slice(i, i + MAX_BATCH);
      s = R.excavate(s, c.id, batch, r); stats.batches++; stats.tiles += batch.length;
      for (const t of batch) stats.hits += Math.ceil(tile(t).hp / s.snapshot.toolLevels[tile(t).tool]);
    }
  }
  return { s, stats };
}

describe('complete three-city route (seeded)', () => {
  it.each([1, 7, 42, 1234, 99999])('seed %i reaches the ending without deadlock', (seed) => {
    const { s, stats } = playthrough(seed);
    expect(s.snapshot.finished).toBe(true);
    expect(s.snapshot.achievementMasks).toEqual([15, 15, 15]);
    expect(s.snapshot.inventory[id('fossil_certificate')]).toBe(1);
    expect(s.snapshot.inventory[id('heritage_seal')]).toBe(1);
    expect(s.snapshot.coins).toBeGreaterThanOrEqual(0);
    expect(s.snapshot.inventory.every((n) => n >= 0)).toBe(true);
    console.info(`seed ${seed}: ${JSON.stringify(stats)} xp=${s.snapshot.xp}`);
  });
});
