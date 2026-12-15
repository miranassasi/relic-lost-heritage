/** Typed, read-only views over src/config/balance.json (canonical; never edited here). */
import balance from '../config/balance.json';
import type { CityId, TileId, ToolId } from '../shared/protocol';

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'quest';
export type ToolKey = 'pickaxe' | 'drill' | 'shovel' | 'brush';
export type CityKey = 'khon_kaen' | 'ayutthaya' | 'bangkok';

export interface ItemDef { id: number; key: string; rarity: Rarity; sellPrice: number | null }
export interface TileDef { id: TileId; key: string; hp: number; tool: ToolId; toolKey: ToolKey; minTier: number; pool: number[] }
export interface TierDef { tier: number; name: string; power: number; coins: number; materials: Record<number, number> }

export type Goal =
  | { kind: 'mine'; count: number }
  | { kind: 'discover'; itemId: number; count: number }
  | { kind: 'tool'; tools: ToolId[]; tier: number }
  | { kind: 'restore'; coins: number; materials: Record<number, number> };

export interface CityDef {
  id: CityId; key: CityKey; name: string; weights: number[]; tileTypes: TileId[];
  goals: [Goal, Goal, Goal, Goal]; reward: number; keyItem: number | null;
  bundle: Record<number, number>; pity: { tile: TileId; item: number; every: number };
}

export const ITEM_COUNT = 17; // index 0 unused
export const MAX_BATCH: number = balance.maxBatch;
export const STARTING_COINS: number = balance.startingCoins;
export const TUTORIAL_REWARD: number = balance.tutorialReward;
export const ACHIEVEMENT_REWARD = balance.achievementReward;
export const XP = balance.xp;
export const RARITIES = balance.rarities as Exclude<Rarity, 'quest'>[];

export const ITEMS: ItemDef[] = balance.items.map((i) => ({ ...i, rarity: i.rarity as Rarity }));
const itemByKey = new Map(ITEMS.map((i) => [i.key, i]));
export function itemId(key: string): number {
  const it = itemByKey.get(key);
  if (!it) throw new Error(`Unknown item key in balance.json: ${key}`);
  return it.id;
}
export function item(id: number): ItemDef {
  const it = ITEMS.find((i) => i.id === id);
  if (!it) throw new Error(`Unknown item id ${id}`);
  return it;
}
export const QUEST_ITEMS = new Set(ITEMS.filter((i) => i.rarity === 'quest').map((i) => i.id));
export const LETTER = itemId('mysterious_letter');

export const TOOL_IDS = balance.toolIds as Record<ToolKey, ToolId>;
export const TOOL_KEYS: ToolKey[] = ['pickaxe', 'drill', 'shovel', 'brush']; // index == ToolId
export const TOOL_NAMES = ['Pickaxe', 'Drill', 'Shovel', 'Brush'];

const toMaterials = (m: Record<string, number>) =>
  Object.fromEntries(Object.entries(m).map(([k, v]) => [itemId(k), v])) as Record<number, number>;

export const TIERS: TierDef[] = balance.toolTiers.map((t) => ({ ...t, materials: toMaterials(t.materials as Record<string, number>) }));
export const tierDef = (tier: number): TierDef | undefined => TIERS.find((t) => t.tier === tier);

const TILE_IDS = balance.tileTypes as Record<string, TileId>;
export const TILES: TileDef[] = balance.tiles
  .map((t) => ({
    id: TILE_IDS[t.id] as TileId, key: t.id, hp: t.hp, minTier: t.minTier,
    tool: TOOL_IDS[t.tool as ToolKey], toolKey: t.tool as ToolKey, pool: t.pool.map(itemId),
  }))
  .sort((a, b) => a.id - b.id);
export function tile(id: TileId): TileDef {
  const t = TILES[id];
  if (!t || t.id !== id) throw new Error(`Unknown tile id ${id}`);
  return t;
}
export const TILE_NAMES: Record<string, string> = {
  soft_soil: 'Soft Soil', hard_soil: 'Hard Soil', small_rock: 'Small Rock', hard_rock: 'Hard Rock',
  fossil_bed: 'Fossil Bed', ancient_fossil_bed: 'Ancient Fossil Bed', deep_rock: 'Deep Rock', crystal_deposit: 'Crystal Deposit',
};

const CITY_NAMES: Record<CityKey, string> = { khon_kaen: 'Khon Kaen', ayutthaya: 'Ayutthaya', bangkok: 'Bangkok' };

function parseGoal(raw: Record<string, unknown>): Goal {
  if ('mine' in raw) return { kind: 'mine', count: raw.mine as number };
  if ('discover' in raw) {
    const [[k, n]] = Object.entries(raw.discover as Record<string, number>) as [[string, number]];
    return { kind: 'discover', itemId: itemId(k), count: n };
  }
  if ('tool' in raw) {
    const [[k, n]] = Object.entries(raw.tool as Record<string, number>) as [[ToolKey, number]];
    return { kind: 'tool', tools: [TOOL_IDS[k]], tier: n };
  }
  if ('anyTool' in raw) {
    const a = raw.anyTool as { types: ToolKey[]; tier: number };
    return { kind: 'tool', tools: a.types.map((t) => TOOL_IDS[t]), tier: a.tier };
  }
  if ('restore' in raw) {
    const { coins, ...mats } = raw.restore as Record<string, number>;
    return { kind: 'restore', coins: coins ?? 0, materials: toMaterials(mats) };
  }
  throw new Error(`Unknown achievement shape ${JSON.stringify(raw)}`);
}

const overrides = balance.cityPoolOverrides as Record<string, Record<string, string[]>>;
const guarantees = balance.guarantees as Record<CityKey, { first6: Record<string, number>; pity: { tile: string; item: string; every: number } }>;

export const CITIES: CityDef[] = balance.cities.map((c) => {
  const key = c.id as CityKey;
  const g = guarantees[key];
  if (c.achievements.length !== 4) throw new Error(`City ${key} must have 4 achievements`);
  return {
    id: (balance.cityIds as Record<string, CityId>)[key] as CityId,
    key, name: CITY_NAMES[key], weights: c.weights,
    tileTypes: c.tileTypes.map((t) => TILE_IDS[t] as TileId),
    goals: c.achievements.map((a) => parseGoal(a as Record<string, unknown>)) as CityDef['goals'],
    reward: c.reward, keyItem: c.key ? itemId(c.key) : null,
    bundle: toMaterials(g.first6),
    pity: { tile: TILE_IDS[g.pity.tile] as TileId, item: itemId(g.pity.item), every: g.pity.every },
  };
});
export function city(id: CityId): CityDef {
  const c = CITIES[id - 1];
  if (!c) throw new Error(`Unknown city ${id}`);
  return c;
}

/** Item pool for a tile in a city (city override takes precedence). */
export function poolFor(cityId: CityId, tileId: TileId): number[] {
  const c = city(cityId);
  const t = tile(tileId);
  const o = overrides[c.key]?.[t.key];
  return o ? o.map(itemId) : t.pool;
}

export const MUSEUM_EXHIBITS: number[] = balance.museumExhibits.map(itemId);

export const RANKS = [
  { name: 'Bronze', min: 0 }, { name: 'Silver', min: 500 }, { name: 'Gold', min: 1000 },
  { name: 'Diamond', min: 2000 }, { name: 'Master', min: 3000 },
] as const;
export function rankFor(xp: number): string {
  let r: string = RANKS[0].name;
  for (const k of RANKS) if (xp >= k.min) r = k.name;
  return r;
}
