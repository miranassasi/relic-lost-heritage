/**
 * Pure RELIC game rules (local mode). Mirrors docs/INTEGRATION.md so local and chain behave alike.
 * Every function validates first, then returns a NEW state; inputs are never mutated.
 * Throws RuleError with a player-readable message on any rejected action (no partial effects).
 */
import type { CityId, PlayerSnapshot, TileId, ToolId, TradeOffer } from '../shared/protocol';
import {
  ACHIEVEMENT_REWARD, CITIES, ITEM_COUNT, LETTER, MAX_BATCH, QUEST_ITEMS, RARITIES, STARTING_COINS,
  TIERS, TOOL_IDS, TOOL_NAMES, TUTORIAL_REWARD, XP, city, item, poolFor, tierDef, tile,
  type CityDef, type Goal,
} from './config';

export class RuleError extends Error {
  constructor(message: string) { super(message); this.name = 'RuleError'; }
}
const fail = (msg: string): never => { throw new RuleError(msg); };

/** Random source returning a float in [0, 1). Local mode only; never claimed to be fair/verifiable. */
export type Rng = () => number;

/** Full local player state. `snapshot` is the protocol shape; the rest is local-only bookkeeping. */
export interface LocalState {
  snapshot: PlayerSnapshot;
  /** Consecutive eligible pity harvests without the target, per city (index city-1). */
  pity: [number, number, number];
}

export const MAX_U32 = 4_294_967_295;

export function emptySnapshot(): PlayerSnapshot {
  return {
    registered: false, tutorialDone: false, coins: 0, xp: 0, unlockedCity: 0, finished: false,
    toolLevels: [0, 0, 0, 0], inventory: Array(ITEM_COUNT).fill(0),
    discovered: [0, 1, 2].map(() => Array(ITEM_COUNT).fill(0)), mined: [0, 0, 0], achievementMasks: [0, 0, 0],
  };
}
export function newLocalState(): LocalState { return { snapshot: emptySnapshot(), pity: [0, 0, 0] }; }

export function cloneState(s: LocalState): LocalState {
  const p = s.snapshot;
  return {
    pity: [...s.pity] as LocalState['pity'],
    snapshot: {
      ...p, toolLevels: [...p.toolLevels] as PlayerSnapshot['toolLevels'], inventory: [...p.inventory],
      discovered: p.discovered.map((r) => [...r]), mined: [...p.mined], achievementMasks: [...p.achievementMasks],
    },
  };
}

// ---------- helpers ----------
const ci = (c: CityId) => c - 1; // row index
const at = (arr: number[], i: number) => arr[i] ?? 0;
function add(arr: number[], i: number, n: number) { arr[i] = at(arr, i) + n; }

function requireActive(p: PlayerSnapshot) {
  if (!p.registered) fail('Register first.');
  if (!p.tutorialDone) fail('Finish the museum tutorial first.');
}
function isCityId(n: number): n is CityId { return n === 1 || n === 2 || n === 3; }
function requireCity(p: PlayerSnapshot, c: number): CityId {
  if (!isCityId(c)) fail(`Unknown city ${c}.`);
  if (c > p.unlockedCity) fail(`${city(c as CityId).name} is still locked.`);
  return c as CityId;
}
function requireItemId(id: number, what = 'item'): void {
  if (!Number.isInteger(id) || id < 1 || id >= ITEM_COUNT) fail(`Invalid ${what} id ${id}.`);
}
function requireQty(q: number): void {
  if (!Number.isInteger(q) || q < 1 || q > MAX_U32) fail('Quantity must be a positive whole number.');
}
export function totalDiscovered(p: PlayerSnapshot, itemId: number): number {
  return p.discovered.reduce((s, row) => s + at(row, itemId), 0);
}
function hasMaterials(p: PlayerSnapshot, coins: number, mats: Record<number, number>): string | null {
  if (p.coins < coins) return `Need ${coins} coins (have ${p.coins}).`;
  for (const [id, n] of Object.entries(mats)) {
    const have = at(p.inventory, Number(id));
    if (have < n) return `Need ${n} ${item(Number(id)).key.replace(/_/g, ' ')} (have ${have}).`;
  }
  return null;
}
function spend(p: PlayerSnapshot, coins: number, mats: Record<number, number>) {
  p.coins -= coins;
  for (const [id, n] of Object.entries(mats)) add(p.inventory, Number(id), -n);
}

// ---------- achievements ----------
export function goalMet(p: PlayerSnapshot, c: CityDef, goal: Goal): boolean {
  switch (goal.kind) {
    case 'mine': return at(p.mined, ci(c.id)) >= goal.count;
    case 'discover': return at(p.discovered[ci(c.id)] ?? [], goal.itemId) >= goal.count;
    case 'tool': return goal.tools.some((t) => p.toolLevels[t] >= goal.tier);
    case 'restore': return ((p.achievementMasks[ci(c.id)] ?? 0) & 8) !== 0;
  }
}
/** Evaluate flags bit0..bit2 for unlocked cities; each newly set flag pays once. */
function evaluateAchievements(p: PlayerSnapshot) {
  for (const c of CITIES) {
    if (c.id > p.unlockedCity) continue;
    for (let bit = 0; bit < 3; bit++) {
      const mask = p.achievementMasks[ci(c.id)] ?? 0;
      if (mask & (1 << bit)) continue;
      if (goalMet(p, c, c.goals[bit] as Goal)) {
        p.achievementMasks[ci(c.id)] = mask | (1 << bit);
        p.coins += ACHIEVEMENT_REWARD.coins;
        p.xp += ACHIEVEMENT_REWARD.xp;
      }
    }
  }
}

// ---------- loot ----------
/** Integer weights for each pool item: rarityWeight * 60 / (items of that rarity in pool). */
export function dropWeights(cityId: CityId, tileId: TileId): { itemId: number; weight: number }[] {
  const pool = poolFor(cityId, tileId);
  const c = city(cityId);
  const count = new Map<string, number>();
  for (const id of pool) count.set(item(id).rarity, (count.get(item(id).rarity) ?? 0) + 1);
  return pool.map((id) => {
    const r = item(id).rarity;
    const ri = RARITIES.indexOf(r as (typeof RARITIES)[number]);
    const w = ri < 0 ? 0 : at(c.weights, ri);
    return { itemId: id, weight: (w * 60) / (count.get(r) ?? 1) };
  });
}
export function rollDrop(cityId: CityId, tileId: TileId, rng: Rng): number {
  const ws = dropWeights(cityId, tileId);
  const total = ws.reduce((s, w) => s + w.weight, 0);
  let r = Math.floor(rng() * total);
  for (const w of ws) { if (r < w.weight) return w.itemId; r -= w.weight; }
  return (ws[ws.length - 1] as { itemId: number }).itemId;
}

// ---------- actions ----------
export function register(s: LocalState): LocalState {
  if (s.snapshot.registered) fail('Already registered.');
  const n = cloneState(s); const p = n.snapshot;
  p.registered = true; p.coins = STARTING_COINS; p.toolLevels[TOOL_IDS.shovel] = 1;
  return n;
}

export function completeTutorial(s: LocalState): LocalState {
  if (!s.snapshot.registered) fail('Register first.');
  if (s.snapshot.tutorialDone) fail('Tutorial already completed.');
  const n = cloneState(s); const p = n.snapshot;
  p.tutorialDone = true; p.coins += TUTORIAL_REWARD; add(p.inventory, LETTER, 1);
  p.unlockedCity = 1;
  p.toolLevels[TOOL_IDS.pickaxe] = Math.max(1, p.toolLevels[TOOL_IDS.pickaxe]);
  p.toolLevels[TOOL_IDS.brush] = Math.max(1, p.toolLevels[TOOL_IDS.brush]);
  evaluateAchievements(p);
  return n;
}

/** Why a tile cannot be mined right now, or null if it can. */
export function tileBlocker(p: PlayerSnapshot, cityId: CityId, tileId: TileId): string | null {
  const c = city(cityId);
  if (!c.tileTypes.includes(tileId)) return `That ground type does not occur in ${c.name}.`;
  const t = tile(tileId);
  const lvl = p.toolLevels[t.tool];
  if (lvl < 1) return `Needs ${TOOL_NAMES[t.tool]} (locked).`;
  if (lvl < t.minTier) return `Needs ${TOOL_NAMES[t.tool]} T${t.minTier} (yours is T${lvl}).`;
  return null;
}

export function excavate(s: LocalState, cityId: CityId, tiles: TileId[], rng: Rng): LocalState {
  requireActive(s.snapshot);
  const cid = requireCity(s.snapshot, cityId);
  if (!Array.isArray(tiles) || tiles.length < 1 || tiles.length > MAX_BATCH) fail(`Batch must hold 1–${MAX_BATCH} tiles.`);
  for (const t of tiles) {
    if (!Number.isInteger(t) || t < 0 || t > 7) fail(`Invalid tile id ${t}.`);
    const b = tileBlocker(s.snapshot, cid, t); if (b) fail(b);
  }
  const n = cloneState(s); const p = n.snapshot; const c = city(cid); const row = ci(cid);
  for (const t of tiles) {
    add(p.mined, row, 1);
    const mined = at(p.mined, row);
    if (mined <= XP.mineCapPerCity) p.xp += XP.mine;
    if (mined === 6) for (const [id, q] of Object.entries(c.bundle)) add(p.inventory, Number(id), q);

    // Pity: only for the city's pity tile while the discovery goal is unmet.
    const goal = c.goals[1];
    const goalNeed = goal.kind === 'discover' && goal.itemId === c.pity.item ? goal.count : Infinity;
    const eligible = t === c.pity.tile && at(p.discovered[row] ?? [], c.pity.item) < goalNeed;
    let drop: number;
    if (eligible && (n.pity[row] ?? 0) + 1 >= c.pity.every) drop = c.pity.item;
    else drop = rollDrop(cid, t, rng);
    if (eligible) n.pity[row] = drop === c.pity.item ? 0 : (n.pity[row] ?? 0) + 1;

    const def = item(drop);
    if (totalDiscovered(p, drop) === 0) {
      if (def.rarity === 'rare') p.xp += XP.firstRare;
      else if (def.rarity === 'epic') p.xp += XP.firstEpic;
      else if (def.rarity === 'legendary') p.xp += XP.firstLegendary;
    }
    add(p.inventory, drop, 1);
    add(p.discovered[row] as number[], drop, 1);
  }
  evaluateAchievements(p);
  return n;
}

export function sellItem(s: LocalState, itemId: number, qty: number): LocalState {
  if (!s.snapshot.registered) fail('Register first.');
  requireItemId(itemId); requireQty(qty);
  if (QUEST_ITEMS.has(itemId)) fail('Quest items cannot be sold.');
  const price = item(itemId).sellPrice ?? fail('This item cannot be sold.');
  if (at(s.snapshot.inventory, itemId) < qty) fail('Not enough of that item.');
  const n = cloneState(s); const p = n.snapshot;
  add(p.inventory, itemId, -qty); p.coins += price * qty;
  evaluateAchievements(p);
  return n;
}

export function upgradeCost(level: number) { return level >= 1 && level < TIERS.length ? tierDef(level + 1) ?? null : null; }

export function upgradeTool(s: LocalState, toolId: ToolId): LocalState {
  requireActive(s.snapshot);
  if (!Number.isInteger(toolId) || toolId < 0 || toolId > 3) fail(`Invalid tool ${toolId}.`);
  const lvl = s.snapshot.toolLevels[toolId];
  if (lvl < 1) fail(`${TOOL_NAMES[toolId]} is locked.`);
  const next = upgradeCost(lvl) ?? fail(`${TOOL_NAMES[toolId]} is already at max tier.`);
  const why = hasMaterials(s.snapshot, next.coins, next.materials); if (why) fail(why);
  const n = cloneState(s); const p = n.snapshot;
  spend(p, next.coins, next.materials);
  p.toolLevels[toolId] = next.tier; p.xp += XP.upgrade;
  evaluateAchievements(p);
  return n;
}

export function restoreBlocker(p: PlayerSnapshot, cityId: CityId): string | null {
  if (!p.tutorialDone) return 'Finish the tutorial first.';
  if (cityId > p.unlockedCity) return 'City is locked.';
  const mask = p.achievementMasks[ci(cityId)] ?? 0;
  if (mask & 8) return 'Already restored.';
  if ((mask & 7) !== 7) return 'Complete the first three goals first.';
  const g = city(cityId).goals[3];
  if (g.kind !== 'restore') return 'Restore goal misconfigured.';
  if (cityId === 2) {
    const k1 = CITIES[0]?.keyItem; // restoring 2 unlocks 3, which needs both certificates
    if (k1 && at(p.inventory, k1) < 1) return 'Missing the Khon Kaen certificate.';
  }
  return hasMaterials(p, g.coins, g.materials);
}

export function restoreCity(s: LocalState, cityId: CityId): LocalState {
  requireActive(s.snapshot);
  const cid = requireCity(s.snapshot, cityId);
  const why = restoreBlocker(s.snapshot, cid); if (why) fail(why);
  const n = cloneState(s); const p = n.snapshot; const c = city(cid);
  const g = c.goals[3] as Extract<Goal, { kind: 'restore' }>;
  spend(p, g.coins, g.materials);
  p.achievementMasks[ci(cid)] = (p.achievementMasks[ci(cid)] ?? 0) | 8;
  p.coins += ACHIEVEMENT_REWARD.coins; p.xp += ACHIEVEMENT_REWARD.xp; // fourth achievement
  p.coins += c.reward; p.xp += XP.city; // city completion bonus
  if (c.keyItem) add(p.inventory, c.keyItem, 1);
  if (cid < 3 && p.unlockedCity === cid) {
    const nextCity = (cid + 1) as CityId;
    if (nextCity === 3) {
      const keys = CITIES.map((x) => x.keyItem).filter((k): k is number => k !== null);
      if (keys.some((k) => at(p.inventory, k) < 1)) fail('Bangkok needs both quest certificates.');
    }
    p.unlockedCity = nextCity;
    if (nextCity === 2) p.toolLevels[TOOL_IDS.drill] = Math.max(1, p.toolLevels[TOOL_IDS.drill]);
  }
  if (CITIES.every((x) => ((p.achievementMasks[ci(x.id)] ?? 0) & 8) !== 0)) p.finished = true;
  evaluateAchievements(p);
  return n;
}

// ---------- trading (escrow) ----------
export interface StoredOffer extends TradeOffer { makerProfile: string }

function validateOfferItems(give: number, giveQty: number, want: number, wantQty: number) {
  requireItemId(give, 'give item'); requireItemId(want, 'want item');
  requireQty(giveQty); requireQty(wantQty);
  if (give === want) fail('Give and want items must differ.');
  if (QUEST_ITEMS.has(give) || QUEST_ITEMS.has(want)) fail('Quest items cannot be traded.');
}

/** Maker escrows `giveQty` of `give` at creation. */
export function createOffer(maker: LocalState, give: number, giveQty: number, want: number, wantQty: number): LocalState {
  requireActive(maker.snapshot);
  validateOfferItems(give, giveQty, want, wantQty);
  if (at(maker.snapshot.inventory, give) < giveQty) fail('Not enough items to escrow.');
  const n = cloneState(maker); add(n.snapshot.inventory, give, -giveQty);
  return n;
}

/** Atomic swap. Returns new maker and taker states. Caller sets offer status before persisting. */
export function acceptOffer(offer: StoredOffer, maker: LocalState, taker: LocalState, takerProfile: string): { maker: LocalState; taker: LocalState } {
  requireActive(taker.snapshot);
  if (offer.status !== 'open') fail('Offer is not open.');
  if (offer.makerProfile === takerProfile) fail('You cannot accept your own offer.');
  if (at(taker.snapshot.inventory, offer.wantItem) < offer.wantQty) fail('Not enough items to accept this offer.');
  const m = cloneState(maker); const t = cloneState(taker);
  add(t.snapshot.inventory, offer.wantItem, -offer.wantQty);
  add(t.snapshot.inventory, offer.giveItem, offer.giveQty);
  add(m.snapshot.inventory, offer.wantItem, offer.wantQty);
  return { maker: m, taker: t };
}

export function cancelOffer(offer: StoredOffer, maker: LocalState, callerProfile: string): LocalState {
  if (offer.status !== 'open') fail('Offer is not open.');
  if (offer.makerProfile !== callerProfile) fail('Only the maker can cancel this offer.');
  const m = cloneState(maker); add(m.snapshot.inventory, offer.giveItem, offer.giveQty);
  return m;
}

/** Deterministic seeded PRNG (mulberry32) for tests and reproducible local runs. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
