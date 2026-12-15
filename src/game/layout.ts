/** Normalized (0..1) coordinates from docs/ASSET_LAYOUT.md, on 1536x1024 map art. Approximate; visually tuned. */
import type { CityId } from '../shared/protocol';

export const W = 1536;
export const H = 1024;
export type Rect = [x: number, y: number, w: number, h: number];
export const px = (r: Rect) => ({ x: r[0] * W, y: r[1] * H, w: r[2] * W, h: r[3] * H });
/** Rect of size w×h centered on a normalized point. */
export const around = (cx: number, cy: number, w: number, h: number): Rect => [cx - w / 2, cy - h / 2, w, h];

export const MUSEUM = {
  spawn: [0.5, 0.9] as const,
  hotspots: {
    lab: [0.03, 0.09, 0.21, 0.19] as Rect,
    collection: [0.03, 0.34, 0.2, 0.24] as Rect,
    skeleton: [0.29, 0.28, 0.38, 0.32] as Rect,
    map: [0.41, 0.14, 0.19, 0.13] as Rect,
    board: [0.73, 0.27, 0.24, 0.24] as Rect,
    workshop: [0.74, 0.67, 0.23, 0.14] as Rect,
    reception: [0.05, 0.67, 0.16, 0.12] as Rect,
    gate: [0.28, 0.02, 0.1, 0.15] as Rect,
  },
  walk: [[0.22, 0.17, 0.56, 0.81], [0.05, 0.62, 0.92, 0.2]] as Rect[],
  block: [[0.27, 0.3, 0.42, 0.36]] as Rect[],
};

interface CityLayout { spawn: readonly [number, number]; sites: Rect[]; station: Rect; exit: Rect; walk: Rect[]; block: Rect[]; mapKey: string; subtitle: string }

const ayutthayaLike = (mapKey: string, subtitle: string): CityLayout => ({
  spawn: [0.45, 0.92], mapKey, subtitle,
  sites: [around(0.25, 0.79, 0.12, 0.1), around(0.33, 0.71, 0.12, 0.09)],
  station: around(0.15, 0.66, 0.16, 0.13),
  exit: [0.4, 0.93, 0.13, 0.07],
  walk: [[0.38, 0.35, 0.13, 0.64], [0.05, 0.6, 0.45, 0.25], [0.3, 0.35, 0.4, 0.12]],
  block: [],
});

export const CITY_LAYOUT: Record<CityId, CityLayout> = {
  1: {
    spawn: [0.46, 0.9], mapKey: 'map-khon_kaen', subtitle: 'Red Earth Fossil Fields',
    sites: [around(0.17, 0.4, 0.18, 0.14), around(0.23, 0.58, 0.22, 0.14), around(0.23, 0.79, 0.26, 0.16), around(0.74, 0.82, 0.26, 0.18)],
    station: around(0.72, 0.5, 0.22, 0.14),
    exit: [0.4, 0.93, 0.13, 0.07],
    walk: [[0.42, 0.38, 0.16, 0.61], [0.08, 0.32, 0.86, 0.36], [0.05, 0.62, 0.9, 0.3]],
    block: [],
  },
  2: ayutthayaLike('map-ayutthaya', 'Old Capital Ruins'),
  3: ayutthayaLike('map-bangkok', 'River City Vaults'),
};

export const SITE_NAMES: Record<CityId, string[]> = {
  1: ['North Pit', 'Bone Trench', 'South Pit', 'Canyon Pit'],
  2: ['Temple Garden Plot', 'Brick Wall Plot'],
  3: ['Vault Plot A', 'Vault Plot B'],
};
