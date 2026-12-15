/** Pure "what should I do next?" logic shared by the objective bar and the Quests panel. */
import type { CityId, PlayerSnapshot, TileId, ToolId } from '../shared/protocol';
import { CITIES, TILE_NAMES, TOOL_NAMES, city as cityDef, item, poolFor, tile, type CityDef, type Goal } from './config';
import { itemName } from './labels';
import { restoreBlocker, upgradeCost } from './rules';

export type StepAction =
  | { kind: 'travel'; city?: CityId; scene: 'museum' | 'tutorial' | 'worldmap' | 'city' }
  | { kind: 'panel'; panel: 'workshop' | 'inventory' | 'progress' }
  | { kind: 'restore'; city: CityId }
  | { kind: 'none' };

export interface Step { title: string; how: string; action: StepAction; actionLabel?: string }

const restored = (p: PlayerSnapshot, c: CityId) => ((p.achievementMasks[c - 1] ?? 0) & 8) !== 0;
/** Achievement flags are the source of truth (permanent; on chain the contract sets them). */
const flag = (p: PlayerSnapshot, c: CityId, bit: number) => ((p.achievementMasks[c - 1] ?? 0) & (1 << bit)) !== 0;

/** The city the story currently points at: lowest unlocked, not yet restored. */
export function currentCity(p: PlayerSnapshot): CityDef | null {
  return CITIES.find((c) => c.id <= p.unlockedCity && !restored(p, c.id)) ?? null;
}

/** Tile types in this city that can drop the item. */
export function tilesFor(cityId: CityId, itemId: number): TileId[] {
  return cityDef(cityId).tileTypes.filter((t) => poolFor(cityId, t).includes(itemId));
}

const tileList = (ts: TileId[]) => ts.map((t) => `${TILE_NAMES[tile(t).key]} (${TOOL_NAMES[tile(t).tool]})`).join(' or ');
const matsText = (m: Record<number, number>) => Object.entries(m).map(([id, n]) => `${n} ${itemName(Number(id))}`).join(' + ');

/** The tool to level for an "own tool at tier" goal: the one already closest. */
export function bestToolFor(p: PlayerSnapshot, tools: ToolId[]): ToolId {
  return [...tools].sort((a, b) => p.toolLevels[b] - p.toolLevels[a])[0] as ToolId;
}

/** Plain-language description + how-to for one city goal. */
export function describeGoal(p: PlayerSnapshot, c: CityDef, g: Goal): { title: string; how: string; value: number; max: number } {
  const row = c.id - 1;
  switch (g.kind) {
    case 'mine':
      return { title: `Dig ${g.count} tiles in ${c.name}`, how: 'Every tile you fully dig counts. Soft Soil (Shovel) is the quickest.', value: p.mined[row] ?? 0, max: g.count };
    case 'discover': {
      const every = c.pity.item === g.itemId ? ` You are guaranteed one at least every ${c.pity.every} ${TILE_NAMES[tile(c.pity.tile).key]} tiles.` : '';
      return { title: `Find ${g.count} × ${itemName(g.itemId)} in ${c.name}`, how: `Dig ${tileList(tilesFor(c.id, g.itemId))}.${every}`, value: p.discovered[row]?.[g.itemId] ?? 0, max: g.count };
    }
    case 'tool': {
      const t = bestToolFor(p, g.tools);
      const names = g.tools.map((x) => TOOL_NAMES[x]).join(' or ');
      return { title: `Upgrade ${names} to Tier ${g.tier}`, how: `Use the Workshop (museum, bottom-right). Upgrades go one tier at a time — ${TOOL_NAMES[t]} is closest (T${p.toolLevels[t]}).`, value: Math.max(...g.tools.map((x) => p.toolLevels[x])), max: g.tier };
    }
    case 'restore':
      return { title: `Restore ${c.name}`, how: `Costs ${g.coins} coins + ${matsText(g.materials)}. Unlocks when the other 3 goals are done.`, value: restored(p, c.id) ? 1 : 0, max: 1 };
  }
}

export function nextStep(p: PlayerSnapshot | null, at: { scene: string; city?: CityId }): Step {
  if (!p || !p.registered) return { title: 'Talk to Curator Malee in the museum', how: 'She will give you your first Shovel.', action: { kind: 'travel', scene: 'museum' }, actionLabel: 'Go to museum' };
  if (!p.tutorialDone) {
    return { title: 'Dig the sparkling soil in the garden', how: 'Walk to the top-left garden path of the museum (or click it), then click the sparkling patch with the Shovel (key 3).', action: { kind: 'travel', scene: 'tutorial' }, actionLabel: 'Go to garden' };
  }
  const c = currentCity(p);
  if (!c) return { title: 'Museum restored — you finished the story!', how: 'Keep digging for rare finds to fill the collection and climb the ranks.', action: { kind: 'none' } };
  const inCity = at.scene === 'city' && at.city === c.id;
  const goTo: StepAction = { kind: 'travel', scene: 'city', city: c.id };

  const [mine, disc, toolG] = c.goals;
  const needDig = !flag(p, c.id, 0) || !flag(p, c.id, 1);
  if (needDig) {
    const parts: string[] = [];
    if (!flag(p, c.id, 0) && mine.kind === 'mine') parts.push(`${mine.count - (p.mined[c.id - 1] ?? 0)} more tiles`);
    if (!flag(p, c.id, 1) && disc.kind === 'discover') parts.push(`${disc.count - (p.discovered[c.id - 1]?.[disc.itemId] ?? 0)} more ${itemName(disc.itemId)}`);
    const how = disc.kind === 'discover' && !flag(p, c.id, 1)
      ? `${itemName(disc.itemId)} comes from ${tileList(tilesFor(c.id, disc.itemId))}. Pick the matching tool (keys 1–4).`
      : 'Click a fenced dig site, pick the tool shown on each tile, and click until it breaks.';
    return inCity
      ? { title: `Dig in ${c.name}: ${parts.join(', ')}`, how, action: { kind: 'none' } }
      : { title: `Travel to ${c.name} and dig`, how: `Still needed: ${parts.join(', ')}.`, action: goTo, actionLabel: `Go to ${c.name}` };
  }
  if (toolG.kind === 'tool' && !flag(p, c.id, 2)) {
    const t = bestToolFor(p, toolG.tools);
    const cost = upgradeCost(p.toolLevels[t]);
    const short = cost && (p.coins < cost.coins || Object.entries(cost.materials).some(([id, n]) => (p.inventory[Number(id)] ?? 0) < n));
    if (cost && !short) return { title: `Upgrade your ${TOOL_NAMES[t]} to T${cost.tier}`, how: `You can afford it now: ${cost.coins} coins + ${matsText(cost.materials)}.`, action: { kind: 'panel', panel: 'workshop' }, actionLabel: 'Open Workshop' };
    if (cost) {
      const need: string[] = [];
      if (p.coins < cost.coins) need.push(`${cost.coins - p.coins} more coins (sell spare finds)`);
      for (const [id, n] of Object.entries(cost.materials)) {
        const have = p.inventory[Number(id)] ?? 0;
        if (have < n) need.push(`${n - have} more ${itemName(Number(id))} (from ${tileList(tilesFor(c.id, Number(id)).length ? tilesFor(c.id, Number(id)) : [])})`);
      }
      return { title: `Get materials to upgrade your ${TOOL_NAMES[t]} to T${cost.tier}`, how: `Need ${need.join(', ')}.`, action: p.coins < cost.coins ? { kind: 'panel', panel: 'inventory' } : inCity ? { kind: 'none' } : goTo, actionLabel: p.coins < cost.coins ? 'Sell finds' : inCity ? undefined : `Go to ${c.name}` };
    }
  }
  const why = restoreBlocker(p, c.id);
  if (!why) return { title: `Restore ${c.name}!`, how: 'All three goals are done and you can pay the cost. Restoring unlocks the next city.', action: { kind: 'restore', city: c.id }, actionLabel: `Restore ${c.name}` };
  const g = c.goals[3];
  const lowCoins = g.kind === 'restore' && p.coins < g.coins;
  return { title: `Collect the restoration cost for ${c.name}`, how: `${why} ${lowCoins ? 'Sell spare finds in Bag & Sell.' : `Keep digging in ${c.name}.`}`, action: lowCoins ? { kind: 'panel', panel: 'inventory' } : inCity ? { kind: 'none' } : goTo, actionLabel: lowCoins ? 'Sell finds' : inCity ? undefined : `Go to ${c.name}` };
}

export const rarityOf = (id: number) => item(id).rarity;
