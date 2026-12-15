/** Pure 4x4 excavation board generation. Visual only: rewards are decided by the adapter. */
import type { CityId, PlayerSnapshot, TileId } from '../shared/protocol';
import { city } from './config';
import { tileBlocker, type Rng } from './rules';

export const BOARD_SIZE = 16;
export const MIN_ACCESSIBLE = 10;
export const PITY_TILES = 3;

function pick<T>(arr: readonly T[], rng: Rng): T {
  return arr[Math.floor(rng() * arr.length)] as T;
}

/**
 * Mixed board of the city's tile types. Guarantees at least MIN_ACCESSIBLE tiles the player can mine now,
 * and some of the city's pity tile when it is mineable, so progression never deadlocks.
 */
export function generateBoard(p: PlayerSnapshot, cityId: CityId, rng: Rng): TileId[] {
  const c = city(cityId);
  const ok = (t: TileId) => tileBlocker(p, cityId, t) === null;
  const accessible = c.tileTypes.filter(ok);
  const locked = c.tileTypes.filter((t) => !ok(t));
  const tiles: TileId[] = [];
  if (ok(c.pity.tile)) for (let i = 0; i < PITY_TILES; i++) tiles.push(c.pity.tile);
  while (tiles.length < BOARD_SIZE) {
    // Accessible types are 3x as likely; locked ones still appear as goals to upgrade toward.
    const useLocked = locked.length > 0 && rng() < locked.length / (locked.length + accessible.length * 3);
    tiles.push(pick(useLocked ? locked : accessible, rng));
  }
  let have = tiles.filter(ok).length;
  for (let i = 0; i < tiles.length && have < MIN_ACCESSIBLE; i++) {
    if (!ok(tiles[i] as TileId)) { tiles[i] = pick(accessible, rng); have++; }
  }
  for (let i = tiles.length - 1; i > 0; i--) { // Fisher–Yates
    const j = Math.floor(rng() * (i + 1));
    [tiles[i], tiles[j]] = [tiles[j] as TileId, tiles[i] as TileId];
  }
  return tiles;
}
