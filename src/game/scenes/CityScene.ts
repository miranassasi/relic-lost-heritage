import type { CityId } from '../../shared/protocol';
import { city as cityDef } from '../../state/config';
import { openPanel, store, travel } from '../../state/store';
import { ExcavationBoard } from '../ExcavationBoard';
import { CITY_LAYOUT, SITE_NAMES } from '../layout';
import { C, text } from '../ui';
import { WalkScene } from './WalkScene';

/** Shared excavation scene for every city; behaviour differs only by city config. */
export class CityScene extends WalkScene {
  private cityId: CityId = 1;
  private board: ExcavationBoard | null = null;
  constructor() { super('City'); }

  init(data: { city?: CityId }) { this.cityId = data.city ?? 1; this.board = null; }

  create() {
    const L = CITY_LAYOUT[this.cityId]; const c = cityDef(this.cityId);
    this.setupWorld(L.mapKey, L.spawn, L.walk, L.block);
    L.sites.forEach((r, i) => {
      const name = SITE_NAMES[this.cityId][i] ?? `Site ${i + 1}`;
      this.addHotspot({ id: `site${i}`, label: `⛏ ${name}`, rect: r, hint: () => 'Open excavation board', action: () => this.openBoard(name) });
    });
    this.addHotspot({ id: 'station', label: 'Field Station — City Goals', rect: L.station, action: () => openPanel('progress', this.cityId) });
    this.addHotspot({ id: 'exit', label: 'Back to World Map', rect: L.exit, action: () => void travel({ scene: 'worldmap' }) });
    this.banner(c.name, L.subtitle);
    if (this.cityId === 3) this.pin(text(this, 20, 990, 'Temporary art: Bangkok map pending (reuses Ayutthaya image)', 16, C.cream, { backgroundColor: '#2b1d12cc', padding: { x: 6, y: 2 } }).setDepth(40), 20, 990);
    const p = store.get().snapshot;
    if (!p || this.cityId > p.unlockedCity) void travel({ scene: 'worldmap' });
  }

  private openBoard(name: string) {
    if (this.board) return;
    this.stopTracking();
    this.board = new ExcavationBoard(this, this.cityId, name, () => { this.board?.destroy(); this.board = null; this.startTracking(1200); });
  }

  protected canTrack() { return !this.board; }

  update(t: number, dt: number) { if (!this.board) super.update(t, dt); }
}
